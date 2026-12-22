/**
 * 17 个口播题材的包装预设。
 *
 * 数据来自调研报告 C（tmp-audit/research/C-genre-packaging.md）第 19 节「题材预设速查」和各题材节，
 * 'finance-doc'（财经时政长视频）例外：取自参考作品实测（见 financeDocGuide.ts / financeDocSkill.ts）。
 * 落成软件里能直接用的字段：字幕样式 / 动画 id、字体 key（fontKit.FONT_FACES）、内置包装组件 id
 * （builtinDocs.ts 的 kb-*）、音效 id（sfxCatalog）。长文说明在 genreGuides.ts（由脚本从报告生成）。
 *
 * 用法：
 * - 对话输入框的「题材」下拉选中后，每轮往 system 段注入 {@link genrePresetPrompt}（约 700 字）；
 * - 细节由模型按需 load_skill(name="genre-packaging", ref="<题材 id>") 取长文；
 * - plan_packaging 按题材挑组件和音效。
 *
 * 所有值都是「默认」：单条视频的内容和用户的创作者画像优先。
 */

import { genreAssocLines } from '../../../shared/footageLexicon'

export type GenreId =
  | 'beauty'
  | 'vlog'
  | 'finance'
  | 'emotion'
  | 'science'
  | 'law'
  | 'fashion'
  | 'food'
  | 'fitness'
  | 'reading'
  | 'career'
  | 'parenting'
  | 'tech'
  | 'home'
  | 'pet'
  | 'education'
  | 'finance-doc'

/**
 * 可量化的节奏基线。
 *
 * `cutInterval` / `punch` 那两个字段是给人看的自由文本，模型读了也只能照感觉办。
 * 这一组是从参考片**量出来的数**：模型可以直接拿它算时长、算该切几刀、
 * 校验自己排的字幕是不是太长太密。只有做过测量的题材才填。
 */
export type GenrePace = {
  /** 口播语速（字/秒）。估时长、算信息卡停留都用它 */
  charsPerSec: number
  /** 硬切密度（刀/分钟） */
  cutsPerMin: number
  /** 硬切间隔的中位数（秒）—— 比平均值更能描述手感 */
  cutMedianSec: number
  /** 开场 60 秒内的硬切数（开头总是比全片密） */
  openingCuts: number
  /** 每条字幕的字数 */
  subtitleChars: number
  /** 每条字幕的停留（秒） */
  subtitleHoldSec: number
  /** 每隔多少秒给一个段落气口（>0.9s 的停顿，观众换气、也是章节落点） */
  breathEverySec: number
  /** 正片时长区间（分钟） */
  lengthMin: [number, number]
  /** 这些数是从哪儿量出来的 */
  from: string
}

export type GenrePreset = {
  id: GenreId
  name: string
  /** 细分方向，一句话 */
  scope: string
  /** 主战场画幅。不填 = 竖屏短视频（软件默认） */
  orientation?: 'portrait' | 'landscape'
  /** 触发词：用户说到这些时推荐这个题材 */
  aliases: string[]
  palette: {
    /** 卡片 / 画面底色 */
    bg: string
    /** 主色（色条、胶囊、图表主系列） */
    primary: string
    /** 强调色（关键词、数字、重点） */
    accent: string
    /** 涨 / 跌（只有财经用） */
    up?: string
    down?: string
  }
  /** 报告推荐的字体（显示名，未必装在本机） */
  fonts: string
  /** 软件里的字体档：fontKit.FONT_FACES 的 key */
  fontKey: { title: 'sans' | 'serif' | 'round' | 'kai' | 'mono'; body: 'sans' | 'serif' | 'round' | 'kai' | 'mono' }
  subtitle: {
    /** SubtitlePanel STYLE_PRESETS 的 id */
    style: string
    /** SubtitlePanel ANIM_PRESETS 的 id */
    anim: string
    accentMode: 'color' | 'scale' | 'block' | 'underline'
    color: string
    accentColor: string
    strokeColor: string
    /**
     * 字号倍率。引擎的字号 = 画面高 × style 的 ratio × scale。
     * ratio 是按**高**算的，所以同一套预设搬到横屏字会小掉四成多 —— 横屏题材必须自己填这个。
     */
    scale?: number
    /** 字幕中心线（占画面高）。不填走引擎默认 0.86 */
    y?: number
    note: string
  }
  /** 画面变化间隔 */
  cutInterval: string
  /** 推镜习惯 */
  punch: string
  /** 量出来的节奏基线（只有做过测量的题材才有） */
  pace?: GenrePace
  /** 素材插入规则：哪些话留给人、其余说什么插什么（只有逐格标注过参考片的题材才有） */
  footage?: string
  bgm: string
  /** 开头 3 秒的钩子写法 */
  hooks: string[]
  /** 推荐叙事弧（story-arcs 引用里的 token） */
  arcs: string[]
  /** 推荐的内置包装组件 id，按常用程度排 */
  components: string[]
  /** 推荐音效 id */
  sfx: string[]
  /** 必带合规组件（显示名） */
  badges: string[]
  /** 合规角标的默认文案（kb-compliance-badge 的 text 参数） */
  badgeTexts: string[]
  /**
   * 免责声明（财经「不构成投资建议」、普法「不构成法律意见」）。
   * **只放片尾资料来源卡**（add_source_credits 不传 disclaimer 时按题材自动带上），不进正片画面 ——
   * 用户的原话：「这个怎么可以出现在正片当中，就算要出现也是出现在资料来源的片段当中」。
   */
  disclaimer?: string
  /** 这个题材最容易踩的红线，一句一条 */
  redlines: string[]
}

export const GENRE_PRESETS: GenrePreset[] = [
  {
    id: 'beauty',
    name: '美妆',
    scope: '护肤测评 / 彩妆试色 / 成分党',
    aliases: ['美妆', '护肤', '彩妆', '试色', '成分', '口红', '粉底', '面霜', '种草', '测评'],
    palette: { bg: '#FFF8F0', primary: '#8B6914', accent: '#FF4D79' },
    fonts: '标题 得意黑 / 思源宋体 Heavy；正文 思源黑体',
    fontKey: { title: 'sans', body: 'sans' },
    subtitle: {
      style: 'outline',
      anim: 'pop',
      accentMode: 'color',
      color: '#FFFFFF',
      accentColor: '#FF4D79',
      strokeColor: '#1A1A1A',
      note: '白字 #1A1A1A 描边；成分名 / 浓度用玫红强调，价格 / 肤质用黄 #FFD84D'
    },
    cutInterval: '2–3 s 一次变化；试色每个色号 0.6–1.0 s 卡点',
    punch: '上脸 / 质地段 1.2–1.3×',
    bgm: 'Chill pop / R&B / Lo-fi，90–110 BPM',
    hooks: ['结果前置（先闪上脸 / 空瓶画面）', '痛点提问（黄黑皮千万别买这支）', '反差平替（30 块 vs 300 块）', '数字（用空 3 瓶才敢说）'],
    arcs: ['pas', 'bab', 'listicle'],
    components: ['kb-product-card', 'kb-callout-line', 'kb-price-tag', 'kb-stamp', 'kb-rating', 'kb-tag-pill', 'kb-before-after', 'kb-compliance-badge'],
    sfx: ['sparkle', 'ding', 'drip', 'whoosh', 'stamp', 'error'],
    badges: ['广告 / 合作角标', '未修图角标'],
    badgeTexts: ['未修图 · 无滤镜', '广告'],
    redlines: ['不说「药妆 / 医学护肤品」、不暗示治疗', '功效词要和备案一致', '前后对比同光同机位不修图']
  },
  {
    id: 'vlog',
    name: 'vlog',
    scope: '日常 / 旅行 / city walk',
    aliases: ['vlog', '日常', '旅行', 'citywalk', 'city walk', '探店', '出游', '记录'],
    palette: { bg: '#F4EDE4', primary: '#E8A33D', accent: '#FFD84D' },
    fonts: '霞鹜文楷 / 思源黑体 Regular',
    fontKey: { title: 'kai', body: 'sans' },
    subtitle: {
      style: 'shadow',
      anim: 'fade',
      accentMode: 'color',
      color: '#FFFFFF',
      accentColor: '#FFD84D',
      strokeColor: '#3A2F25',
      note: '小字号柔阴影，不要粗描边；时间地点做落款'
    },
    cutInterval: '2–4 s（city walk 3–6 s）',
    punch: '少用，慢推为主',
    bgm: '民谣 / Lo-fi / city pop',
    hooks: ['最好看的一个镜头先放', '一句悬念（今天差点回不来）', '结果预告（一天花了 58 块）'],
    arcs: ['timeline', 'story_circle', 'three_act'],
    components: ['kb-date-stamp', 'kb-rec-frame', 'kb-chapter-card', 'kb-item-list', 'kb-tag-pill', 'kb-thought-bubble'],
    sfx: ['shutter', 'whoosh-soft', 'type', 'chime', 'birds'],
    badges: ['路人 / 车牌打码', '合作角标'],
    badgeTexts: ['合作'],
    redlines: ['路人脸、车牌、门牌打码', '探店有合作要标']
  },
  {
    id: 'finance',
    name: '财经',
    scope: '股票基金 / 宏观 / 理财科普',
    aliases: ['财经', '股票', '基金', '理财', '宏观', '经济', 'A股', '美股', '投资', '利率', '房贷'],
    palette: { bg: '#0B1F3A', primary: '#D4AF37', accent: '#D4AF37', up: '#F23645', down: '#089981' },
    fonts: '思源黑体 Heavy + Barlow 窄体数字',
    fontKey: { title: 'sans', body: 'sans' },
    subtitle: {
      style: 'bar',
      anim: 'none',
      accentMode: 'color',
      color: '#FFFFFF',
      accentColor: '#D4AF37',
      strokeColor: '#0B1F3A',
      note: '白字黑边或深蓝底条；数字用金色强调；A 股红涨绿跌'
    },
    cutInterval: '2–3 s',
    punch: '关键数字处 1.15–1.2×',
    bgm: '商务电子，100–120 BPM',
    hooks: ['惊人数字（3 个月跌了 40%）', '反常识（降息反而要小心）', '直接提问（你的钱正在变少吗）'],
    arcs: ['myth_buster', 'how_it_works', 'hook_payoff'],
    components: ['kb-big-number', 'kb-sparkline', 'kb-bar-chart', 'kb-ticker-tape', 'kb-news-flash', 'kb-column-badge', 'kb-compliance-badge', 'kb-risk-bar', 'kb-question-card'],
    sfx: ['data', 'tick', 'ding', 'coin', 'riser', 'type'],
    badges: ['数据来源角标（图表上写明来源和时点）'],
    badgeTexts: ['数据来源：公开资料'],
    disclaimer: '本内容仅供参考，不构成投资建议；市场有风险，投资需谨慎',
    redlines: ['不荐股、不承诺收益、不喊「稳赚」', '数据写清来源和时点', '免责声明只放片尾资料来源卡，正片画面里不挂']
  },
  {
    // 和上面的 finance 不是一回事：finance 是竖屏短视频（2–3 秒一切、60 秒讲一个点），
    // 这个是 16:9 横屏长片（15–35 分钟、一件事讲到底），节奏、画幅、组件全都不一样。
    id: 'finance-doc',
    name: '财经时政深度解说',
    scope: '横屏长视频 / 一期讲透一件事 / 宏观与地缘 / 资本与产业史',
    orientation: 'landscape',
    aliases: [
      '深度解说',
      '长视频',
      '横屏',
      '时政',
      '地缘',
      '宏观',
      '产业史',
      '金融史',
      '复盘',
      '讲透',
      '深度',
      '纪录',
      '财经解说',
      '小lin',
      '小Lin'
    ],
    palette: { bg: '#16171A', primary: '#E3C27E', accent: '#E8CFA0', up: '#F23645', down: '#089981' },
    fonts: '标题 思源黑体 Heavy（宽字距）；数字 Barlow 窄体；英文副标 衬线小字大字距',
    fontKey: { title: 'sans', body: 'sans' },
    subtitle: {
      style: 'outline',
      anim: 'none',
      accentMode: 'color',
      color: '#FFFFFF',
      accentColor: '#E5F86E',
      strokeColor: '#101216',
      // 实测：字高占画面 5.5–6.8%，中心线在 86–88%。outline 的 ratio 是 0.046，所以要 ×1.35 才够
      scale: 1.35,
      y: 0.87,
      note: '白色粗体 + 深色强描边，单行居中，绝不折成两行；整期只换一次强调色（亮黄绿），强调句不超过 1/10'
    },
    cutInterval: '硬切约每 3 秒一刀（中位 3.1 s，全片 14 刀/分钟）；开场 60 秒加密到 16 刀',
    punch: '少用推镜；用「图表逐步长出来 + 镜头在大图上推进」代替推镜',
    pace: {
      charsPerSec: 5.65,
      cutsPerMin: 13.9,
      cutMedianSec: 3.1,
      openingCuts: 16,
      subtitleChars: 7.7,
      subtitleHoldSec: 1.27,
      breathEverySec: 29,
      lengthMin: [15, 35],
      from: '小lin说 9 支作品实测（共 222 分钟，SRT 逐条统计 + ffmpeg 场景检测）'
    },
    // 小lin说 7 支作品 1222 个镜头逐格标注（台词 × 画面类型）的结论，详见 finance-doc 技能的 footage-rules
    footage:
      '主播只占约 1/3 时长，只在提问、转折、表态、打比方、总结、卖关子时出镜（一次 5–6 秒）；其余说到什么给什么：' +
      '人 → 新闻画面、东西和场景 → 实拍、公司 → 标识、年份 → 老照片老新闻片，一镜 1–3 秒、一个名词一镜连着切；' +
      '「宣布 / 报道 / 文件里写了」→ 原文截图（高亮 + 中文译注）；数字 / 地点 / 机制 → 图表、地图、关系图停 5–13 秒，角落挂主播圆头像。' +
      '排素材用 suggest_broll profile="explainer"，一章一章排',
    bgm: '极淡的弦乐 / 氛围垫底，只在章节过渡和数字揭晓时抬起来；口播段几乎听不见',
    hooks: [
      '先打招呼再直接抛结论（朋友们 / 你知道吗 / Hi~，然后一句话给判断）',
      '开场 15 秒内密集抛最震撼的那几个数字（人类史上最大的 IPO、GDP 掉了 80%、两天跌回解放前）',
      '指认画面（你就看这白银的走势图）',
      '交代为什么现在讲（太多朋友留言说想让我聊聊了）',
      '报今天的提纲（今天我们就从三件事说起）'
    ],
    arcs: ['chaptered', 'how_it_works', 'timeline', 'three_act'],
    components: [
      'fin-chapter-axis',
      'fin-term-card',
      'fin-eco-layers',
      'fin-quote-doc',
      'fin-causal-chain',
      'fin-split-bar',
      'fin-rank-table',
      'fin-flow-globe',
      'fin-person-card',
      'fin-dual-stat',
      'kb-compliance-badge'
    ],
    sfx: ['data', 'tick', 'type', 'riser', 'whoosh-soft', 'chime'],
    badges: ['数据来源角标（每张图表都要）', '引用原文标出处'],
    badgeTexts: ['数据来源：公开资料'],
    disclaimer: '本内容仅供参考，不构成投资建议',
    redlines: [
      '每个数字都要能指回出处，图表上就写明来源和时点',
      '引用原文必须是真的原文：截图 + 出处，译文单独标成「译」不要混进原文',
      '时政只讲已公开的事实与各方公开表态，不替任何一方下价值判断',
      '不荐股、不承诺收益；免责声明放片尾资料来源卡，正片画面里不挂',
      '历史影像、外媒素材标明出处与年份，做旧处理不能改变事实'
    ]
  },
  {
    id: 'emotion',
    name: '情感',
    scope: '两性 / 情感语录 / 深夜电台',
    aliases: ['情感', '恋爱', '婚姻', '分手', '语录', '电台', '治愈', '心理', '两性'],
    palette: { bg: '#0F1B2D', primary: '#3A3350', accent: '#E8D3A2' },
    fonts: '思源宋体 / 霞鹜文楷',
    fontKey: { title: 'serif', body: 'serif' },
    subtitle: {
      style: 'shadow',
      anim: 'type',
      accentMode: 'color',
      color: '#F5EFE6',
      accentColor: '#E8D3A2',
      strokeColor: '#0F1B2D',
      note: '慢字幕逐字淡入、柔阴影；金句整屏'
    },
    cutInterval: '3–6 s',
    punch: '全程慢推 ≤1.1×，不用猛推',
    bgm: '钢琴 / 弦乐 / 氛围',
    hooks: ['扎心问句（你是不是总在等他先开口）', '故事开头（那天她删掉了所有照片）', '金句先行'],
    arcs: ['story_spine', 'man_in_hole', 'three_act'],
    components: ['kb-golden-quote', 'kb-chat-bubbles', 'kb-date-stamp', 'kb-quote-card', 'kb-thought-bubble'],
    sfx: ['chime', 'rain', 'heartbeat', 'page', 'notify'],
    badges: [],
    badgeTexts: [],
    redlines: ['不贩卖焦虑、不物化性别、不教唆极端行为', '聊天截图里的个人信息打码']
  },
  {
    id: 'science',
    name: '科普',
    scope: '知识 / 历史 / 冷知识 / B 站知识区',
    aliases: ['科普', '知识', '历史', '冷知识', '原理', '为什么', '科学', '讲解'],
    palette: { bg: '#0B1E3F', primary: '#3B82F6', accent: '#FFD400' },
    fonts: '思源黑体；历史题材 思源宋体',
    fontKey: { title: 'sans', body: 'sans' },
    subtitle: {
      style: 'outline',
      anim: 'pop',
      accentMode: 'color',
      color: '#FFFFFF',
      accentColor: '#FFD400',
      strokeColor: '#0B1020',
      note: '白字黑边，逐词高亮可选（karaoke）'
    },
    cutInterval: '2–4 s（B 站长视频 5–8 s）',
    punch: '强调句 1.2×',
    bgm: '纪录片弦乐 / 悬疑',
    hooks: ['反常识提问（为什么飞机不走直线）', '惊人数字', '揭秘（这个设计藏了 100 年）'],
    arcs: ['how_it_works', 'myth_buster', 'timeline'],
    components: ['kb-question-card', 'kb-big-number', 'kb-timeline', 'kb-chapter-card', 'kb-quote-card', 'kb-mark-circle', 'kb-checklist', 'kb-compliance-badge'],
    sfx: ['question', 'riser', 'tension', 'data', 'page', 'ding'],
    badges: ['数据 / 论文来源角标', '地图审图号', 'AI 生成标识（用了 AI 画面时）'],
    badgeTexts: ['数据来源：公开资料', '部分画面由 AI 生成'],
    redlines: ['地图用标准底图（含南海诸岛、台湾），不自绘国界', '数据写来源', 'AI 生成画面要标识']
  },
  {
    id: 'law',
    name: '法律',
    scope: '普法 / 案例解读 / 律师口播',
    aliases: ['法律', '普法', '律师', '案例', '判决', '维权', '合同', '劳动法', '民法典'],
    palette: { bg: '#0A2540', primary: '#C9A227', accent: '#D93025' },
    fonts: '思源黑体；法条用思源宋体',
    fontKey: { title: 'sans', body: 'sans' },
    subtitle: {
      style: 'outline',
      anim: 'none',
      accentMode: 'underline',
      color: '#FFFFFF',
      accentColor: '#D93025',
      strokeColor: '#0A2540',
      note: '白字黑边，重点用红色马克笔划线'
    },
    cutInterval: '3–4 s',
    punch: '念法条处 1.15×',
    bgm: '沉稳钢琴 / 轻悬疑',
    hooks: ['情景提问（被辞退了能拿几个月工资）', '反常识（签了字也不一定有效）', '案例开头'],
    arcs: ['myth_buster', 'man_in_hole', 'how_it_works'],
    components: ['kb-lower-third', 'kb-quote-card', 'kb-timeline', 'kb-question-card', 'kb-mark-circle', 'kb-compliance-badge', 'kb-chat-bubbles', 'kb-stamp'],
    sfx: ['stamp', 'page', 'tension', 'type'],
    badges: ['律师身份条（含执业机构）'],
    badgeTexts: [],
    disclaimer: '仅为普法，不构成法律意见',
    redlines: ['法条原文要准确并写出处', '案例当事人信息打码', '不承诺胜诉']
  },
  {
    id: 'fashion',
    name: '穿搭',
    scope: 'OOTD / 身材穿搭 / 单品推荐',
    aliases: ['穿搭', 'ootd', '搭配', '单品', '衣服', '显瘦', '通勤', '时尚'],
    palette: { bg: '#C4B6A6', primary: '#A3B5C4', accent: '#FFFFFF' },
    fonts: '得意黑 / 思源宋体 Heavy',
    fontKey: { title: 'serif', body: 'sans' },
    subtitle: {
      style: 'shadow',
      anim: 'fade',
      accentMode: 'block',
      color: '#FFFFFF',
      accentColor: '#A3B5C4',
      strokeColor: '#2B2B2B',
      note: '简洁白字柔阴影；单品信息用胶囊'
    },
    cutInterval: '换装每拍 0.4–0.9 s',
    punch: '少用',
    bgm: 'Future bass / K-pop，110–128 BPM',
    hooks: ['前后对比（普通 vs 会穿）', '身材痛点（小个子别这样穿）', '数字（一件穿出 7 天）'],
    arcs: ['listicle', 'bab'],
    components: ['kb-callout-line', 'kb-price-tag', 'kb-tag-pill', 'kb-item-list', 'kb-before-after'],
    sfx: ['shutter', 'whoosh', 'snap', 'sparkle'],
    badges: ['广告角标', '价格标日期'],
    badgeTexts: ['广告'],
    redlines: ['价格写日期', '不做身材羞辱']
  },
  {
    id: 'food',
    name: '美食',
    scope: '探店 / 家常菜教程 / 测评吃播',
    aliases: ['美食', '探店', '做饭', '菜谱', '教程', '吃播', '家常菜', '甜品', '餐厅'],
    palette: { bg: '#FFF3E0', primary: '#E4572E', accent: '#FFC857' },
    fonts: '抖音美好体 / 思源黑体 Heavy',
    fontKey: { title: 'sans', body: 'sans' },
    subtitle: {
      style: 'outline',
      anim: 'pop',
      accentMode: 'color',
      color: '#FFFFFF',
      accentColor: '#FFC857',
      strokeColor: '#6B2A12',
      note: '白字黑边或暖橙描边'
    },
    cutInterval: '1.5–3 s',
    punch: '爆浆 / 拉丝特写处推',
    bgm: 'funk / jazz hop',
    hooks: ['成品特写先放', '价格反差（人均 30 吃到撑）', '一句结论（这家不排队不值）'],
    arcs: ['how_it_works', 'listicle'],
    components: ['kb-step-card', 'kb-item-list', 'kb-countdown-ring', 'kb-price-tag', 'kb-rating', 'kb-stamp', 'kb-date-stamp'],
    sfx: ['fire', 'drip', 'ding', 'cash', 'tick'],
    badges: ['探店合作角标'],
    badgeTexts: ['合作探店'],
    redlines: ['探店合作要标', '不夸大功效（「吃了能降血糖」）']
  },
  {
    id: 'fitness',
    name: '健身',
    scope: '减脂增肌教程 / 动作讲解 / 跟练打卡 / 饮食',
    aliases: ['健身', '减脂', '增肌', '训练', '跟练', '动作', '瑜伽', '跑步', '体态'],
    palette: { bg: '#0D0D0D', primary: '#C6FF00', accent: '#FF5F1F' },
    fonts: '得意黑 / 抖音美好体 + Anton',
    fontKey: { title: 'sans', body: 'sans' },
    subtitle: {
      style: 'outline',
      anim: 'stamp',
      accentMode: 'scale',
      color: '#FFFFFF',
      accentColor: '#C6FF00',
      strokeColor: '#000000',
      note: '粗黑体彩色描边；动作名 / 组数放大'
    },
    cutInterval: '讲解 3–4 s，集锦 1–2 s',
    punch: '动作要点 1.2×',
    bgm: 'EDM / Phonk，120–150 BPM',
    hooks: ['错误动作先放（你这样练是在伤膝盖）', '结果对比（30 天前后）', '数字（每天 8 分钟）'],
    arcs: ['bab', 'listicle', 'man_in_hole'],
    components: ['kb-set-counter', 'kb-countdown-ring', 'kb-pros-cons', 'kb-step-card', 'kb-risk-bar', 'kb-big-number'],
    sfx: ['whistle', 'tick', 'punch', 'impact', 'correct', 'error'],
    badges: ['安全提示条'],
    badgeTexts: ['量力而行，有伤病请遵医嘱'],
    redlines: ['不承诺「7 天瘦 10 斤」', '高风险动作要有安全提示']
  },
  {
    id: 'reading',
    name: '读书',
    scope: '书单 / 拆书 / 个人成长 / 课程引流',
    aliases: ['读书', '书单', '拆书', '成长', '认知', '好书', '阅读'],
    palette: { bg: '#F5EFE6', primary: '#3A3A3A', accent: '#E8B84B' },
    fonts: '思源宋体 / 霞鹜文楷',
    fontKey: { title: 'serif', body: 'serif' },
    subtitle: {
      style: 'outline',
      anim: 'fade',
      accentMode: 'color',
      color: '#FFFFFF',
      accentColor: '#E8B84B',
      strokeColor: '#2A2A2A',
      note: '白字深描边；金句整屏停留'
    },
    cutInterval: '3–5 s',
    punch: '金句处 1.2×',
    bgm: '钢琴 / Lo-fi',
    hooks: ['金句先行', '反常识（越努力越穷的原因）', '书名 + 一句承诺（读完这本我辞职了）'],
    arcs: ['origin', 'story_spine', 'listicle'],
    components: ['kb-golden-quote', 'kb-quote-card', 'kb-product-card', 'kb-chapter-card', 'kb-checklist'],
    sfx: ['page', 'chime', 'ding'],
    badges: ['带货时加广告角标'],
    badgeTexts: ['广告'],
    redlines: ['书摘写出处', '不夸大课程效果']
  },
  {
    id: 'career',
    name: '职场',
    scope: '求职面试 / 技能 / 打工人吐槽 / 副业',
    aliases: ['职场', '面试', '求职', '工作', '打工', '副业', '老板', '同事', '升职', '简历'],
    palette: { bg: '#1F4E79', primary: '#FF8A00', accent: '#FFD400' },
    fonts: '思源黑体 / 抖音美好体',
    fontKey: { title: 'sans', body: 'sans' },
    subtitle: {
      style: 'outline',
      anim: 'karaoke',
      accentMode: 'scale',
      color: '#FFFFFF',
      accentColor: '#FFD400',
      strokeColor: '#0B1020',
      note: '逐词高亮，金句放大'
    },
    cutInterval: '2–3 s',
    punch: '金句 1.25×',
    bgm: 'Lo-fi / 综艺',
    hooks: ['情景复现（老板问你期望薪资时）', '话术对错（千万别这样回）', '数字（涨薪 30% 的 3 句话）'],
    arcs: ['myth_buster', 'listicle', 'pas'],
    components: ['kb-chat-bubbles', 'kb-pros-cons', 'kb-big-number', 'kb-checklist', 'kb-golden-quote', 'kb-question-card'],
    sfx: ['notify', 'type', 'ding', 'error', 'correct', 'boing'],
    badges: ['聊天截图打码'],
    badgeTexts: [],
    redlines: ['截图里的公司名、人名打码', '不教违规操作']
  },
  {
    id: 'parenting',
    name: '母婴',
    scope: '育儿知识 / 好物测评 / 辅食 / 孕期',
    aliases: ['母婴', '育儿', '宝宝', '辅食', '孕期', '带娃', '亲子', '奶粉'],
    palette: { bg: '#FFF4D6', primary: '#BFE3F5', accent: '#F9D5E5' },
    fonts: '站酷快乐体 / 资源圆体',
    fontKey: { title: 'round', body: 'round' },
    subtitle: {
      style: 'card',
      anim: 'pop',
      accentMode: 'color',
      color: '#3A3A3A',
      accentColor: '#E26D8F',
      strokeColor: '#FFFFFF',
      note: '圆角底框深灰字，柔和不刺眼'
    },
    cutInterval: '3–4 s',
    punch: '少用',
    bgm: '木琴 / 钢片琴',
    hooks: ['新手误区（90% 的妈妈都做错了）', '月龄提问（6 个月能吃蛋黄吗）', '好物结论先行'],
    arcs: ['how_it_works', 'pas', 'listicle'],
    components: ['kb-risk-bar', 'kb-tag-pill', 'kb-item-list', 'kb-step-card', 'kb-product-card', 'kb-rating', 'kb-thought-bubble'],
    sfx: ['bubble', 'chime', 'pop', 'ding'],
    badges: ['安全提示条', '孩子面部 / 隐私打码'],
    badgeTexts: ['具体请遵医嘱'],
    redlines: ['不替代医嘱', '婴幼儿配方食品广告有严格限制', '孩子隐私打码']
  },
  {
    id: 'tech',
    name: '科技数码',
    scope: '测评 / 开箱 / 参数对比 / AI 工具教程',
    aliases: ['科技', '数码', '手机', '电脑', '开箱', '测评', '参数', 'AI', '工具', '教程', '软件'],
    palette: { bg: '#0D0D12', primary: '#2D7BFF', accent: '#00E5FF' },
    fonts: '思源黑体 + JetBrains Mono',
    fontKey: { title: 'sans', body: 'sans' },
    subtitle: {
      style: 'minimal',
      anim: 'fade',
      accentMode: 'color',
      color: '#FFFFFF',
      accentColor: '#00E5FF',
      strokeColor: '#000000',
      note: '深底白字可省描边；参数用青色'
    },
    cutInterval: '2–3 s',
    punch: '关键参数处 1.2×',
    bgm: '电子 / 未来感',
    hooks: ['结论先行（别买，等下一代）', '参数反差（3000 块打 8000 块）', '实测数字'],
    arcs: ['how_it_works', 'listicle', 'bab'],
    components: ['kb-compare-table', 'kb-big-number', 'kb-callout-line', 'kb-bar-chart', 'kb-pros-cons', 'kb-rating', 'kb-product-card', 'kb-compliance-badge'],
    sfx: ['data', 'click', 'laser', 'robot', 'unlock', 'whoosh'],
    badges: ['广告角标', '测试条件说明'],
    badgeTexts: ['测试条件：室温 25℃，出厂系统', '广告'],
    redlines: ['跑分 / 续航写测试条件', '商单标广告']
  },
  {
    id: 'home',
    name: '房产装修',
    scope: '买房攻略 / 楼盘测评 / 装修避坑 / 家居改造',
    aliases: ['房产', '买房', '楼盘', '装修', '家居', '改造', '户型', '避坑', '软装'],
    palette: { bg: '#F7F3EE', primary: '#C8A27A', accent: '#C9A227' },
    fonts: '思源黑体 / 得意黑',
    fontKey: { title: 'sans', body: 'sans' },
    subtitle: {
      style: 'outline',
      anim: 'up',
      accentMode: 'color',
      color: '#FFFFFF',
      accentColor: '#C9A227',
      strokeColor: '#2A2118',
      note: '白字黑边；面积 / 价格用金色'
    },
    cutInterval: '3–4 s',
    punch: '亮点处 1.2×',
    bgm: 'Chillhop / 钢琴',
    hooks: ['避坑警告（这 3 个地方千万别省）', '前后对比', '价格数字（10 万装出 30 万效果）'],
    arcs: ['bab', 'man_in_hole', 'listicle'],
    components: ['kb-before-after', 'kb-item-list', 'kb-step-card', 'kb-timeline', 'kb-pros-cons', 'kb-risk-bar', 'kb-big-number', 'kb-callout-line'],
    sfx: ['knock', 'wood', 'ding', 'cash', 'whoosh'],
    badges: ['面积口径（建面 / 套内）', '合作角标'],
    badgeTexts: ['面积为建筑面积', '合作'],
    redlines: ['面积写口径', '不承诺升值', '楼盘合作要标']
  },
  {
    id: 'pet',
    name: '宠物',
    scope: '萌宠日常 / 养宠知识 / 用品测评',
    aliases: ['宠物', '猫', '狗', '萌宠', '铲屎', '养猫', '养狗', '喵', '汪'],
    palette: { bg: '#D9B99B', primary: '#F6A04D', accent: '#FFE14D' },
    fonts: '站酷快乐体 / 抖音美好体',
    fontKey: { title: 'round', body: 'round' },
    subtitle: {
      style: 'outline',
      anim: 'jump',
      accentMode: 'scale',
      color: '#FFFFFF',
      accentColor: '#FFE14D',
      strokeColor: '#3B2A1A',
      note: '白字黑边 + 内心 OS 气泡'
    },
    cutInterval: '1.5–3 s',
    punch: '名场面三连推 1.0 / 1.18 / 1.32×',
    bgm: '尤克里里 / 卡通',
    hooks: ['名场面先放', '内心 OS（本喵不想上班）', '知识反差（猫其实不能喝牛奶）'],
    arcs: ['three_act', 'story_circle'],
    components: ['kb-thought-bubble', 'kb-tag-pill', 'kb-rating', 'kb-product-card', 'kb-item-list'],
    sfx: ['boing', 'pop', 'cat', 'dog', 'slide-whistle', 'trombone'],
    badges: ['用品合作加广告角标'],
    badgeTexts: ['广告'],
    redlines: ['不展示虐待或危险行为', '用药问题请遵兽医']
  },
  {
    id: 'education',
    name: '教育',
    scope: '考研 / 英语 / K12 学习方法 / 考公',
    aliases: ['教育', '考研', '英语', '学习', '考公', '单词', '数学', '网课', '备考', '学习方法'],
    palette: { bg: '#EAF2FB', primary: '#1F2937', accent: '#FFE400' },
    fonts: '思源黑体 / 得意黑',
    fontKey: { title: 'sans', body: 'sans' },
    subtitle: {
      style: 'outline',
      anim: 'none',
      accentMode: 'block',
      color: '#FFFFFF',
      accentColor: '#FF2C2C',
      strokeColor: '#0B1020',
      note: '白字黑边，双语上下两行；重点红底块'
    },
    cutInterval: '2–4 s',
    punch: '例题处 1.2×',
    bgm: '专注 Lo-fi，比人声低 22–25 dB',
    hooks: ['错题先放（这道题 90% 的人错）', '方法承诺（3 步背完 3500 词）', '倒计时（距考研 86 天）'],
    arcs: ['myth_buster', 'how_it_works', 'listicle'],
    components: ['kb-word-card', 'kb-checklist', 'kb-mark-circle', 'kb-mark-arrow', 'kb-question-card', 'kb-countdown-ring', 'kb-step-card', 'kb-pros-cons'],
    sfx: ['correct', 'error', 'ding', 'page', 'tick'],
    badges: ['不承诺提分', 'AI 生成标识（用了 AI 讲解画面时）'],
    badgeTexts: ['部分画面由 AI 生成'],
    redlines: ['不承诺提分 / 保过', '涉及未成年人不做付费诱导']
  }
]

const BY_ID = new Map(GENRE_PRESETS.map((item) => [item.id, item]))

export function genrePreset(id: string | null | undefined): GenrePreset | undefined {
  if (!id) return undefined
  return BY_ID.get(id as GenreId) ?? GENRE_PRESETS.find((item) => item.name === id || item.aliases.includes(id))
}

export function isGenreId(id: unknown): id is GenreId {
  return typeof id === 'string' && BY_ID.has(id as GenreId)
}

/** 从一段话里猜题材（给「没选题材」时的建议用；命中别名最多的那个） */
export function guessGenre(text: string): GenrePreset | undefined {
  const lower = text.toLowerCase()
  let best: GenrePreset | undefined
  let bestHits = 0
  for (const preset of GENRE_PRESETS) {
    const hits = preset.aliases.filter((alias) => lower.includes(alias.toLowerCase())).length
    if (hits > bestHits) {
      best = preset
      bestHits = hits
    }
  }
  return best
}

/** 这个题材的免责声明（片尾资料来源卡用，见 add_source_credits）；没有就是空串 */
export function genreDisclaimer(id: string | null | undefined): string {
  return genrePreset(id)?.disclaimer ?? ''
}

/**
 * 注入 system 段的题材摘要。
 *
 * 选了题材才有内容；没选时返回一行占位 —— system 段条数必须每轮固定（refreshSystem 的前提）。
 */
export function genrePresetPrompt(
  id: string | null | undefined,
  /**
   * 「设置 → AI 剪辑 → 角标与片尾」的两个开关（默认都关）。这里不读 store（这个文件要能打包进 Node 自检），由调用方传。
   * 不传 = 都关：题材的合规角标不再写成「必带」，免责声明也不再说「不传也会带上」。
   */
  options?: { complianceBadge?: boolean; endCardNote?: boolean }
): string {
  const preset = genrePreset(id)
  if (!preset) return '\n<genre_preset>用户没有指定题材。需要按题材包装时，可以从内容判断并建议一个（genre-packaging 技能），但要先问用户。</genre_preset>'
  const p = preset.palette
  const s = preset.subtitle
  return [
    '',
    `<genre_preset id="${preset.id}">`,
    `用户为这个会话选了题材「${preset.name}」（${preset.scope}）。包装、字幕、节奏默认按下面走；用户的明确要求和创作者画像优先。`,
    `- 配色：底 ${p.bg} · 主 ${p.primary} · 强调 ${p.accent}${p.up ? ` · 涨 ${p.up} 跌 ${p.down}（A 股红涨绿跌）` : ''}`,
    `- 字体：${preset.fonts}（软件字体档 标题 ${preset.fontKey.title} / 正文 ${preset.fontKey.body}）`,
    preset.orientation
      ? `- 画幅：${preset.orientation === 'landscape' ? '16:9 横屏（软件默认是竖屏，开工前先 set_project_format preset="landscape"）' : '9:16 竖屏'}`
      : '',
    `- 字幕：style=${s.style} anim=${s.anim} accentMode=${s.accentMode} color=${s.color} accentColor=${s.accentColor} strokeColor=${s.strokeColor}${s.scale ? ` scale=${s.scale}` : ''}${s.y ? ` y=${s.y}` : ''}；${s.note}`,
    `- 节奏：${preset.cutInterval}；推镜：${preset.punch}；配乐：${preset.bgm}`,
    preset.pace
      ? [
        `- 量化基线（${preset.pace.from}）：语速 ${preset.pace.charsPerSec} 字/秒 · 硬切 ${preset.pace.cutsPerMin} 刀/分钟（中位间隔 ${preset.pace.cutMedianSec}s）· 开场 60 秒 ${preset.pace.openingCuts} 刀`,
        `  · 字幕每条 ${preset.pace.subtitleChars} 字停留 ${preset.pace.subtitleHoldSec}s · 每约 ${preset.pace.breathEverySec} 秒一个段落气口 · 正片 ${preset.pace.lengthMin[0]}–${preset.pace.lengthMin[1]} 分钟`,
        `  这些是**默认靶子**，不是硬指标：用它估时长（字数 ÷ ${preset.pace.charsPerSec}）、估该切几刀（分钟数 × ${preset.pace.cutsPerMin}）、以及检查自己排的字幕有没有超长超密。偏离要有理由。`
      ].join('\n')
      : '',
    preset.footage ? `- 素材：${preset.footage}` : '',
    // 联想示例取自联想词库（shared/footageLexicon.ts 的 GENRE_TOPICS）：每个题材都有，找素材时照着把台词想成拍得到的画面
    ...((): string[] => {
      const lines = genreAssocLines(preset.id)
      return lines.length ? [`- 找素材的联想（台词 → 拍得到的画面 → 检索词；素材库、联网、音效都按这个想）：${lines.join('；')}`] : []
    })(),
    `- 钩子：${preset.hooks.join(' / ')}；叙事弧：${preset.arcs.join(' / ')}`,
    `- 常用组件：${preset.components.join('、')}`,
    `- 音效：${preset.sfx.join('、')}`,
    preset.badges.length
      ? options?.complianceBadge
        ? `- 合规角标（用户在设置里开了）：${preset.badges.join('；')}`
        : `- 合规角标：用户在设置里关了（默认）。这个题材常见的「${preset.badges.join('；')}」里，` +
        '属于画面角上常驻小字的（广告 / 合作 / AI 生成 / 未修图 / 安全提示这类）不要主动加，用户在对话里要了再加；' +
        '打码、图表上写来源和时点、口径 / 测试条件说明这些不是角标，照常做'
      : '',
    preset.disclaimer
      ? options?.endCardNote
        ? `- 免责声明「${preset.disclaimer}」**只放片尾资料来源卡**（add_source_credits 不传 disclaimer 也会按题材带上），` +
        '不要写进正片画面（标题、标签卡、贴纸、MG 场景、全程角标都不放）'
        : `- 免责声明「${preset.disclaimer}」：用户在设置里关了片尾卡脚注（默认），不要主动加；用户要了才传 add_source_credits 的 disclaimer（只放片尾卡，不进正片画面）`
      : '',
    `- 红线：${preset.redlines.join('；')}`,
    `完整规格（结构、封面、合规细则）用 load_skill(name="genre-packaging", ref="${preset.id}") 取。`,
    '</genre_preset>'
  ]
    .filter(Boolean)
    .join('\n')
}
