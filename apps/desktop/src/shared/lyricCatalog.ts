/**
 * 歌词动效（make_lyric_motion）的主题 / 模板目录 —— 和引擎 resources/mg/kit/lyric.js 一一对应。
 *
 * 为什么要在 TS 侧再写一份：工具要在**调用之前**认出「深海」「打字」这种中文名、校验 lines 里的指定、
 * 给模型列清单（mg_reference topic=lyrics）。引擎在渲染进程的场景页面里，这边读不到它的注册表。
 * 加模板时两边一起加（自检 tmp-audit/lyric-check.cjs 会比对，少了会报错）。
 */

export const LYRIC_GROUPS = ['layout', 'enter', 'hold', 'exit', 'cam', 'decor', 'bg', 'trans', 'under', 'meta'] as const
export type LyricGroup = (typeof LYRIC_GROUPS)[number]

export const LYRIC_GROUP_ZH: Record<LyricGroup, string> = {
  layout: '版式',
  enter: '入场',
  hold: '停留',
  exit: '退场',
  cam: '运镜',
  decor: '装饰',
  bg: '背景',
  trans: '转场',
  under: '垫底',
  meta: '标注'
}

export const LYRIC_GROUP_HINT: Record<LyricGroup, string> = {
  layout: '一个镜头里字怎么摆',
  enter: '字怎么出来',
  hold: '字停着时的小动作',
  exit: '字怎么走',
  cam: '整个镜头怎么缓慢移动（长镜头靠它不死图）',
  decor: '字周围的装饰',
  bg: '底下一直在走的背景层（按段落换一套，和歌词无关）',
  trans: '切镜那一下的短动作（闪、扫、抖、墨点）',
  under: '垫在歌词后面的超大低对比字（画面「不空」主要靠它：同一句画两遍，一遍巨大垫底、一遍小而清楚，字号差十倍）',
  meta: '歌词旁边的等宽小字 + 细线（行号 / 时间码 / 字数 / 注释），把文字锁在一条轴线上，一帧立刻像排过版'
}

/** 按句指定时能用的组（背景是按段落的，不按句） */
export const LYRIC_LINE_GROUPS: readonly LyricGroup[] = ['layout', 'enter', 'hold', 'exit', 'cam', 'decor', 'trans', 'under', 'meta'] as const

export type LyricTheme = {
  key: string
  name: string
  desc: string
  dark: boolean
}

/** 10 套主题（深底的可以做透明叠加层） */
export const LYRIC_THEMES: readonly LyricTheme[] = [
  { key: 'inkWhite', name: '墨白', desc: '近黑底 + 白字 + 一点朱红，细线和留白，最通用', dark: true },
  { key: 'paperInk', name: '宣纸墨', desc: '米黄宣纸 + 墨黑毛笔字 + 朱砂印，国风 / 古诗词 / 抒情', dark: false },
  { key: 'guochao', name: '国潮红', desc: '朱红 + 墨黑 + 米白，厚重标题字、方框印章，热血 / 燃', dark: true },
  { key: 'celadon', name: '青瓷', desc: '青灰釉色 + 墨字 + 细线，清冷 / 文艺 / 慢歌', dark: false },
  { key: 'neonNight', name: '霓虹夜', desc: '深蓝紫夜色 + 荧光粉青 + 发光大字，夜景 / 城市 / 电子', dark: true },
  { key: 'cream', name: '奶油', desc: '奶油底 + 暖棕字 + 圆头标题，可爱 / 生活 / vlog 大字', dark: false },
  { key: 'darkGold', name: '暗金', desc: '墨黑 + 烫金 + 宋体，高级感 / 商业 / 年度总结', dark: true },
  { key: 'film', name: '胶片', desc: '灰褐底 + 米白字 + 颗粒角标，纪录 / 回忆 / 旧时光', dark: true },
  { key: 'fluo', name: '荧光', desc: '纯黑 + 荧光绿黄 + 极粗黑体，快节奏 / 卡点 / 说唱', dark: true },
  { key: 'mist', name: '雾蓝', desc: '灰蓝 + 白字 + 大留白，清冷 / 治愈 / 民谣', dark: true },
  {
    key: 'reelInk',
    name: '图文片黑白',
    desc: '灰白纸墙 + 近黑粗体 + 一点朱红，逐词大字和马克笔高亮，镜头之间多数硬切、偶尔甩镜进画 —— 病毒式图文片那套',
    dark: false
  }
] as const

export type LyricPart = { key: string; name: string; desc?: string }

/** 模板清单（键名 + 中文名；desc 只给需要解释的） */
export const LYRIC_PARTS: Record<LyricGroup, readonly LyricPart[]> = {
  layout: [
    { key: 'center', name: '居中大字', desc: '一行或两行居中，最稳的主力版式' },
    { key: 'vcols', name: '竖排', desc: '右起竖排，中文天然读法，国风 / 抒情' },
    { key: 'soloChar', name: '单字特写', desc: '挑一个关键字撑满画面，其余小字排在旁边' },
    { key: 'stagger', name: '错落阶梯', desc: '按词分行、左右错开' },
    { key: 'grid', name: '满版字格', desc: '方块字铺满画面，当前的字亮、其余压暗' },
    { key: 'leftBlock', name: '左版心', desc: '左对齐 + 细线 + 行号，杂志 / 纪录感' },
    { key: 'band', name: '色块横条', desc: '强调色横条压住字，综艺花字' },
    { key: 'quote', name: '引号金句', desc: '大引号包住一句话' },
    { key: 'split', name: '上下分栏', desc: '一句切两半，中间一条细线' },
    { key: 'echoStack', name: '叠影', desc: '重复几层错开叠着，回声感' },
    { key: 'ruleBeat', name: '竖线节奏', desc: '词与词之间插竖线，像节拍器' },
    { key: 'pinyinNote', name: '注记小字', desc: '大字旁压一行小注（要给 note）' },
    { key: 'couplet', name: '对联', desc: '左右两列竖排对称' },
    { key: 'inkMark', name: '墨点圈注', desc: '旁边一笔墨点 / 圈注 / 波浪线' },
    { key: 'lower', name: '下方字幕条', desc: '压在下三分之一，叠加层最稳' },
    { key: 'marquee', name: '流动横幅', desc: '横向滚过画面，快节奏过渡句' },
    { key: 'knockout', name: '反白镂空', desc: '实色块压住整行、字是挖空的 —— 最抓眼的强调句' },
    { key: 'arc', name: '弧形', desc: '一句话排成一道弧，字跟着转' },
    { key: 'diag', name: '斜排', desc: '基线斜着走，冲劲、不稳感' },
    { key: 'waveLine', name: '波浪行', desc: '字排在一条会起伏的波浪上，俏皮 / 民谣' },
    { key: 'mirror', name: '倒影', desc: '下面一层倒着的虚影，像水面' },
    { key: 'ransom', name: '拼贴字', desc: '每个字大小角度颜色都不同，像剪报拼的' },
    { key: 'burst', name: '放射单字', desc: '一个关键字钉在中间，其它字朝四周散开' },
    { key: 'karaoke', name: '跟唱行', desc: '整句摆好，唱到哪个字就把那个字填成亮色（歌词 MV 标志处理）' },
    { key: 'ticket', name: '票根', desc: '一张带齿孔的小票 / 标签，复古、纪念感' },
    { key: 'spotlight', name: '聚光', desc: '一束光打在字上，四周压暗' },
    { key: 'cornerBig', name: '角落大字', desc: '顶到角上的超大字，故意出一点框，杂志封面感' },
    { key: 'bookPage', name: '信纸', desc: '横格纸上写字，左边一条红线，日记 / 回忆' },
    { key: 'columns', name: '三栏', desc: '几列竖排高低错开，像书页' },
    { key: 'bigNum', name: '数字特写', desc: '句子里的数字放大成主角' },
    { key: 'cropGiant', name: '见切大字', desc: '超大字贴边出血只露大半截（低对比），歌词小而清楚压在它让出的那一侧 —— 最通用的「有设计感」构图' },
    { key: 'kanjiFocus', name: '一字压底', desc: '一个汉字放到比画面还大、低对比居中垫底，整句小字横跨它的腰，字号差 13 倍' },
    { key: 'poster', name: '海报', desc: '固定边距 + 顶部标注行 + 撑满宽度的多行大字 + 对角 accent 圆 + 底部三栏信息，一帧十来个元素' },
    { key: 'bandHide', name: '帯遮挡', desc: '每行配一条满幅色块压住下半截、带内滚着小字 —— 层级不靠字号靠遮挡' },
    { key: 'subtitleBar', name: '字幕带', desc: '上下黑边压成宽银幕、背后巨字垫底、歌词坐在底条里，很电影感' },
    { key: 'scaleSteps', name: '级数递增', desc: '一句话切几段、字号等比放大 2~2.8 倍共享一条基线，视线被推着走' },
    { key: 'wordCloud', name: '满版词云', desc: '中间一句主歌词压住全场，上下八九行词墙从画幅外铺到画幅外、行字号差三四倍，一帧三四十个元素' },
    { key: 'markerLine', name: '马克笔高亮行', desc: '一行字，句尾那两三个字被强调色块从词尾向词首擦过去盖住、盖住的立刻反白 —— 全片最重要的那一句' },
    { key: 'engraveWall', name: '墙面刻字', desc: '字像刻在水泥墙上，一侧一道硬投影，字色只比底色暗两成 —— 金句 / 设问' },
    { key: 'cutoutCollage', name: '剪贴拼贴', desc: '歌词坐在几张歪着的剪贴纸片上，纸片带白边和偏移硬投影，像从杂志上剪下来贴的' },
    { key: 'stampRow', name: '邮票排', desc: '每个字装进一张带齿孔的小邮票，一张一张弹出来 —— 列举 / 数数 / 短句重音（2–6 字）' }
  ],
  enter: [
    { key: 'riseFade', name: '逐字浮现' },
    { key: 'type', name: '打字' },
    { key: 'beatPop', name: '卡点弹出' },
    { key: 'slamIn', name: '砸下' },
    { key: 'bounceIn', name: '弹跳' },
    { key: 'inkIn', name: '墨入' },
    { key: 'focus', name: '对焦' },
    { key: 'wipeStroke', name: '竖刷擦出' },
    { key: 'brushWipe', name: '笔锋扫出' },
    { key: 'strokeGrow', name: '描边生长' },
    { key: 'glowIn', name: '点亮' },
    { key: 'shear', name: '斜切滑入' },
    { key: 'slideIn', name: '整句滑入' },
    { key: 'flip', name: '翻入' },
    { key: 'cut', name: '直切' },
    { key: 'scramble', name: '乱序落位', desc: '每个字从随机方向、随机先后落位' },
    { key: 'dropIn', name: '逐字坠落', desc: '一个个从上面掉下来弹一下' },
    { key: 'splitIn', name: '左右收拢', desc: '奇偶字从两边飞进来合成一句' },
    { key: 'squash', name: '挤压弹入', desc: '压扁再弹回来，很有弹性' },
    { key: 'glitchIn', name: '故障闪入', desc: '红青错位 + 抖动 + 闪几下才稳住' },
    { key: 'maskUp', name: '遮罩上推', desc: '像被一层布从下往上揭开' },
    { key: 'rotIn', name: '旋入' },
    { key: 'blowIn', name: '爆入', desc: '从很大猛缩到正常，带一点虚' },
    { key: 'expand', name: '中心展开', desc: '先叠在中间再各自散到位置' },
    { key: 'swipeIn', name: '横扫入', desc: '整句带残影从一侧扫进来' },
    { key: 'unfold', name: '展开', desc: '横向从一条线拉开，高级感' },
    { key: 'assemble', name: '分解集合', desc: '每个字先拆成偏旁散在四周、各自带旋转飞回来拼成字（独体字 / 标点退回整字飞入）' },
    { key: 'strokeIn', name: '笔画依次', desc: '一个字的偏旁按顺序一件件落位，像在写字' },
    { key: 'blurRise', name: '模糊升起', desc: '从下方一边升一边放大一边由虚变实，强 ease-out —— 实测 0.47 秒到位，图文片的主力入场' },
    { key: 'markerWipe', name: '高亮刷出', desc: '一笔刷过去，字一个一个硬切出现（没有淡入）—— 像马克笔把字刷在纸上' }
  ],
  hold: [
    { key: 'still', name: '静止' },
    { key: 'breathe', name: '呼吸' },
    { key: 'drift', name: '微漂' },
    { key: 'beatPulse', name: '随拍脉动' },
    { key: 'jitter', name: '轻抖' },
    { key: 'weight', name: '字重呼吸' },
    { key: 'wave', name: '波浪', desc: '一串字像波浪一样起伏' },
    { key: 'float', name: '浮动', desc: '每个字各自慢慢飘，幅度小但画面活' },
    { key: 'tremble', name: '颤抖', desc: '一直在抖，情绪很满的句子用' },
    { key: 'shine', name: '流光', desc: '一道高光顺着字扫过去' },
    { key: 'swell', name: '逐字涨落', desc: '一个字一个字涨起来又落下，跟拍子' },
    { key: 'tilt', name: '摇摆' }
  ],
  exit: [
    { key: 'riseOut', name: '上移淡出' },
    { key: 'sink', name: '下沉' },
    { key: 'blurOut', name: '虚化' },
    { key: 'zoomOut', name: '推远' },
    { key: 'wipeOut', name: '擦除' },
    { key: 'inkOut', name: '墨散' },
    { key: 'shatter', name: '碎散' },
    { key: 'bounceOut', name: '弹走' },
    { key: 'cut', name: '直切' },
    { key: 'fallOut', name: '坠落', desc: '带加速掉下去，还会转' },
    { key: 'spinOut', name: '旋出' },
    { key: 'stretchOut', name: '拉长', desc: '横向拉成一条线消失' },
    { key: 'maskDown', name: '遮罩下收' },
    { key: 'glitchOut', name: '故障散' },
    { key: 'collapse', name: '向中心收拢' },
    { key: 'flashOut', name: '闪白消失', desc: '猛亮一下然后没了，卡点收尾' },
    { key: 'explode', name: '爆散', desc: '字炸成偏旁级的碎片朝四周飞散、带旋转和虚化' },
    { key: 'strokeFall', name: '笔画坠落', desc: '偏旁一件件掉下去，先拆再散' },
    { key: 'slabOut', name: '整句虚移出', desc: '整句朝一侧带残影移出去（下一句从另一侧刷进来）—— 实测两句交叉只有 0.27 秒' }
  ],
  cam: [
    { key: 'push', name: '慢推' },
    { key: 'pull', name: '慢拉' },
    { key: 'drift', name: '平移' },
    { key: 'rise', name: '上移' },
    { key: 'sway', name: '轻摆' },
    { key: 'beatZoom', name: '随拍缩放' },
    { key: 'still', name: '不动' },
    { key: 'zoomIn', name: '快推', desc: '一上来就推进去，到后面慢下来' },
    { key: 'rotDrift', name: '旋转漂移', desc: '一边极慢地转一边移' },
    { key: 'whip', name: '甩镜', desc: '开头猛甩一下进画，立刻定住' },
    { key: 'handheld', name: '手持', desc: '像手端着拍，一直有细微的晃' },
    { key: 'dollyBeat', name: '随拍推进', desc: '每个拍点往前顶一下' },
    { key: 'pushParallax', name: '缓推视差', desc: '极慢推近同时略微上移 —— 图文片每个镜头都在推，不推就是张海报配旁白' },
    { key: 'panThrough', name: '横移穿字', desc: '匀速横移（刻意不加缓动），一句话走完刚好出画 —— 长句铺得比画面宽时用' }
  ],
  decor: [
    { key: 'none', name: '无' },
    { key: 'corner', name: '四角标记' },
    { key: 'sideRule', name: '侧边细线' },
    { key: 'underline', name: '下划线' },
    { key: 'inkDots', name: '墨点' },
    { key: 'grid', name: '网格' },
    { key: 'label', name: '角标小字' },
    { key: 'seal', name: '印章' },
    { key: 'brackets', name: '方括号', desc: '左右两个厚括号把句子夹住' },
    { key: 'cross', name: '准星', desc: '四个方向的十字刻线' },
    { key: 'arrowMark', name: '箭头', desc: '一支箭划进来指向句子' },
    { key: 'tape', name: '胶带', desc: '两段半透明胶带斜贴在字块的角上' },
    { key: 'scribble', name: '涂画', desc: '手写的波浪线，批注感' },
    { key: 'ticks', name: '刻度', desc: '一排细刻度 + 一个滑块，像仪表' },
    { key: 'ring', name: '圆圈', desc: '一笔画的圆圈把字圈起来' }
  ],
  bg: [
    { key: 'none', name: '纯底' },
    { key: 'gradient', name: '流光', desc: '两团大色光慢慢走，画面始终有呼吸' },
    { key: 'ghost', name: '巨字残影', desc: '这一镜的头一个字放到满屏，极淡，慢慢转' },
    { key: 'grid', name: '网格', desc: '细网格缓慢推移，纪录 / 科技感' },
    { key: 'rings', name: '圆环', desc: '每个拍点炸开一圈，卡点感最直接' },
    { key: 'stripes', name: '斜纹', desc: '粗斜纹横着走，说唱 / 国潮' },
    { key: 'dust', name: '浮尘', desc: '细小颗粒缓慢上浮，抒情 / 回忆' },
    { key: 'ink', name: '水墨', desc: '几团墨色慢慢洇开收拢' },
    { key: 'wave', name: '声波', desc: '底部一排条子跟着歌的响度跳' },
    { key: 'beam', name: '光束', desc: '几道光从中心慢慢扫，舞台 / 电子' },
    { key: 'scan', name: '扫描线', desc: '一条亮带从上往下走 + 细扫描线' },
    { key: 'paper', name: '纸片', desc: '几张歪着的纸 / 色块叠在底下' },
    { key: 'bokeh', name: '光斑', desc: '虚焦光点慢慢飘，甜 / vlog' },
    { key: 'vign', name: '暗角', desc: '四周压暗、中间亮，跟着歌呼吸' },
    { key: 'rippleCut', name: '剪纸波纹', desc: '一圈圈手撕纸的同心波纹从中间慢慢推出来，强调色和底色交替' },
    { key: 'radialBurst', name: '放射条纹', desc: '从中心散开的同色深浅条纹极慢旋转，比纯色底有压迫感' }
  ],
  trans: [
    { key: 'flash', name: '闪一下' },
    { key: 'bars', name: '色块扫过' },
    { key: 'wipe', name: '直线擦过', desc: '两帧合成：一条线扫过去，线左边还是上一镜的画面，右边是新的' },
    { key: 'push', name: '整屏推走', desc: '两帧合成：上一镜被新的一镜整屏推出去' },
    { key: 'irisIn', name: '圆形揭开', desc: '两帧合成：一个圆从中间长开，圆里是新的一镜' },
    { key: 'blinds', name: '百叶', desc: '两帧合成：横向百叶一条条翻成新的一镜' },
    { key: 'crossfade', name: '叠化', desc: '两帧合成：上一镜和新的一镜交叉淡入淡出' },
    { key: 'ink', name: '墨点炸开' },
    { key: 'shake', name: '整屏抖' },
    { key: 'punch', name: '推一下' },
    { key: 'slide', name: '整屏推移' },
    { key: 'spin', name: '旋入' },
    { key: 'curtain', name: '幕布' },
    { key: 'glitch', name: '故障条' },
    { key: 'dotOut', name: '圆收' },
    { key: 'crashBlack', name: '黑场爆点', desc: '切一下黑 + 猛推一下，转折 / 反转那一瞬用，全片两三次就够' },
    { key: 'blink', name: '眨眼黑场', desc: '先黑两帧再硬切进来（不渐变）—— 图文片里常见的那一刀' }
  ],
  under: [
    { key: 'none', name: '不垫' },
    { key: 'giantChar', name: '巨字', desc: '句中一个关键字放到比画面还大，低对比垫底，慢慢收一点' },
    { key: 'cropLine', name: '见切整句', desc: '整句放大顶在画面边上、只露大半截' },
    { key: 'bigNumber', name: '巨大数字', desc: '半个画面高的数字（第几句 / 句里的数字），纪录 / 杂志感' },
    { key: 'repeatRows', name: '重复行墙', desc: '整句横向重复铺成几排，极淡，慢慢横飘' },
    { key: 'zoomEcho', name: '同心回声', desc: '同一句等比放大叠成好几层，从密集里跳出主文字' },
    { key: 'bandPlate', name: '色块底板', desc: '一条占三成高的色块压在后面，主文字骑在边界上' },
    { key: 'ghostRepeat', name: '幽灵词墙', desc: '整句横向重复铺成几排、极低对比，逐行交替方向慢慢横飘 —— 画面空的时候垫它' }
  ],
  meta: [
    { key: 'none', name: '不标' },
    { key: 'lineNo', name: '行号', desc: '文字上方 No.03 + 字数 + 一条从 0 长到文字宽的细线' },
    { key: 'timecode', name: '时间码', desc: '文字下方时间码 + CUT 号 + 贯通细线，纪录 / 胶片感' },
    { key: 'noteSide', name: '侧注', desc: '文字左侧竖排小字（注释 / 翻译 / 段落名）+ 一条竖线' },
    { key: 'leader', name: '引出线', desc: '从文字角上引一条折线出去、线尾标一行小字，图纸感' },
    { key: 'corner', name: '角标组', desc: '文字四角的坐标式小字（X/Y 数值 + 段落 + BPM），HUD 感' }
  ]
}

/** 情绪 → 推荐主题（用户说「燃一点」「清冷」时挑） */
export const LYRIC_MOODS: ReadonlyArray<{ key: string; name: string; words: string[]; themes: string[] }> = [
  { key: 'calm', name: '清冷抒情', words: ['抒情', '安静', '清冷', '治愈', '柔和', '温柔', '慢歌', '民谣'], themes: ['mist', 'celadon', 'darkGold', 'paperInk'] },
  { key: 'burn', name: '热血燃', words: ['燃', '热血', '激昂', '爆发', '摇滚', '国潮'], themes: ['guochao', 'fluo', 'inkWhite'] },
  { key: 'sad', name: '伤感', words: ['伤感', '难过', '失恋', '回忆', '怀旧'], themes: ['film', 'mist', 'inkWhite', 'darkGold'] },
  { key: 'guofeng', name: '国风', words: ['国风', '古风', '古诗', '传统', '中式', '水墨'], themes: ['paperInk', 'guochao', 'celadon'] },
  { key: 'city', name: '都市电子', words: ['夜景', '城市', '电子', '赛博', '科技', 'edm', '夜店'], themes: ['neonNight', 'fluo', 'inkWhite'] },
  { key: 'cute', name: '可爱俏皮', words: ['可爱', '俏皮', '元气', '欢快', '甜', 'vlog', '生活'], themes: ['cream', 'celadon'] },
  { key: 'rap', name: '说唱卡点', words: ['说唱', 'rap', '卡点', '快节奏', '嘻哈'], themes: ['fluo', 'guochao', 'inkWhite'] },
  { key: 'premium', name: '高级商业', words: ['高级', '商业', '品牌', '年度', '总结', '大气'], themes: ['darkGold', 'inkWhite', 'mist'] },
  {
    key: 'reel',
    name: '图文混剪',
    words: ['图文', '病毒', 'reels', 'reel', '纪录拼贴', '剪贴', '马克笔', '爆款图文'],
    themes: ['reelInk', 'inkWhite', 'film']
  }
]

const norm = (s: unknown): string => String(s ?? '').trim().toLowerCase().replace(/\s+/g, '')

export function resolveLyricTheme(value: unknown): string | null {
  const v = norm(value)
  if (!v) return null
  const hit =
    LYRIC_THEMES.find((t) => norm(t.key) === v) ??
    LYRIC_THEMES.find((t) => norm(t.name) === v) ??
    LYRIC_THEMES.find((t) => norm(t.name).includes(v) || v.includes(norm(t.name)))
  if (hit) return hit.key
  // 说的是情绪（「燃一点」「清冷」）：取那一档的第一个主题
  for (const m of LYRIC_MOODS) if (m.words.some((w) => v.includes(norm(w)))) return m.themes[0]
  return null
}

/** 说的是情绪时，这一档推荐哪些主题 */
export function lyricMoodThemes(value: unknown): { name: string; themes: string[] } | null {
  const v = norm(value)
  if (!v) return null
  for (const m of LYRIC_MOODS) if (m.words.some((w) => v.includes(norm(w))) || norm(m.name).includes(v)) return { name: m.name, themes: m.themes }
  return null
}

export function resolveLyricPart(group: LyricGroup, value: unknown): string | null {
  const v = norm(value)
  if (!v) return null
  const list = LYRIC_PARTS[group] ?? []
  return (
    list.find((p) => norm(p.key) === v)?.key ??
    list.find((p) => norm(p.name) === v)?.key ??
    list.find((p) => norm(p.name).includes(v))?.key ??
    list.find((p) => v.includes(norm(p.name)) && norm(p.name).length >= 2)?.key ??
    null
  )
}

export function lyricPartName(group: LyricGroup, key: string | null | undefined): string {
  if (!key) return ''
  return LYRIC_PARTS[group]?.find((p) => p.key === key)?.name ?? key
}

export function lyricThemeName(key: string | null | undefined): string {
  return (key && LYRIC_THEMES.find((t) => t.key === key)?.name) || String(key ?? '')
}

export const lyricThemeDark = (key: string | null | undefined): boolean => Boolean(key && LYRIC_THEMES.find((t) => t.key === key)?.dark)
