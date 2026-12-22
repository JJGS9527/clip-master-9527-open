/**
 * 「审」这一类工具的纯函数部分：发布前文案风险召回、逐字稿完播线索、独立审片的取帧与上下文。
 *
 * - scan_copy_risk：字幕 / 口播转写 / 包装文字里的风险**召回线索**（联系方式、导流动作、绝对化宣传、医疗功效、金融承诺…）
 * - script_signals：逐字稿的完播风险线索（超长句、书面语、自问自答、重复说法、语速突变、长停顿、开头 5 秒信号）
 * - independent_review：挑审片时间点 + 每帧的文字上下文 + 审片员提示词（真正调模型在 agentTools 里）
 *
 * 分工和 agentPlanTools 一样：**代码只负责召回和定位，判断交给模型**。
 * 词面命中不等于违规（「我最喜欢」不是绝对化宣传、医学科普可以说「治疗」），所以这里的输出一律叫「线索」，
 * 每条都带「为什么可能有问题」和「怎么改」的方向，最后由模型结合完整语义决定要不要报给用户。
 * 思路参考 dbskill 的发布前排雷与逻辑延续检查（CC BY-NC 4.0，只借思路），规则和词表为本软件自写。
 */

import { clipEndFrame, getTimeline, type Clip, type Project } from '@kb/project-schema'
import {
  effectAssetById,
  effectControls,
  motionAssetById,
  motionControls,
  stickerAssetById,
  stickerControls,
  type MotionParamDef
} from '@kb/preview-engine'
import { anchorContext, normalizeForMatch, sentencesOf, subtitleItems } from './agentPlanTools'
import { formatTimecode } from './time'

// ── 画面上会出现的文字：字幕 / 口播 / 包装 ──

export type TextSource = '字幕' | '口播' | '包装'

export type TextSpan = {
  source: TextSource
  text: string
  startFrame: number
  endFrame: number
  /** 包装文字：组件名 · 参数名 */
  ref?: string
  clipId?: string
}

type PackHost = { kind: 'motion' | 'sticker' | 'effect'; id: string; name: string; controls: MotionParamDef[]; params: Record<string, unknown> }

function packHostOf(clip: Clip): PackHost | null {
  if (clip.motion) {
    const def = motionAssetById(clip.motion.id)
    if (def) return { kind: 'motion', id: def.id, name: def.name, controls: motionControls(def), params: clip.motion.params ?? {} }
  }
  if (clip.sticker) {
    const def = stickerAssetById(clip.sticker.id)
    if (def) return { kind: 'sticker', id: def.id, name: def.name, controls: stickerControls(def), params: clip.sticker.params ?? {} }
  }
  if (clip.effect) {
    const def = effectAssetById(clip.effect.id)
    if (def) return { kind: 'effect', id: def.id, name: def.name, controls: effectControls(def), params: clip.effect.params ?? {} }
  }
  return null
}

/** 一条包装片段在画面上显示的文字（参数没改就是组件默认文案 —— 默认文案也会出现在成片里） */
export function packagingTexts(clip: Clip): Array<{ key: string; label: string; text: string }> {
  const host = packHostOf(clip)
  if (!host) return []
  const out: Array<{ key: string; label: string; text: string }> = []
  for (const control of host.controls) {
    // 内部数据（笔迹 / 跟踪数据 / 智能遮罩）是 text 参数但不上屏
    if (control.type !== 'text' || control.hidden) continue
    const raw = host.params[control.key] ?? control.default
    const value = typeof raw === 'string' ? raw.replace(/\*\*|==|~~/g, '').trim() : ''
    if (value) out.push({ key: control.key, label: control.label ?? control.key, text: value })
  }
  return out
}

/** 时间线上所有会出现在成片里的文字（字幕、带转写的口播句、包装文字），按时间排好 */
export function collectTextSpans(project: Project, scope: 'all' | 'subtitles' | 'speech' | 'packaging' = 'all'): TextSpan[] {
  const spans: TextSpan[] = []
  if (scope === 'all' || scope === 'subtitles') {
    for (const item of subtitleItems(project)) {
      spans.push({ source: '字幕', text: item.text, startFrame: item.clip.startFrame, endFrame: clipEndFrame(item.clip), clipId: item.clip.id })
    }
  }
  if (scope === 'all' || scope === 'speech') {
    for (const sentence of sentencesOf(anchorContext(project))) {
      spans.push({ source: '口播', text: sentence.text, startFrame: sentence.startFrame, endFrame: sentence.endFrame, clipId: sentence.hostClipId })
    }
  }
  if (scope === 'all' || scope === 'packaging') {
    for (const clip of getTimeline(project).clips) {
      const host = packHostOf(clip)
      if (!host) continue
      for (const entry of packagingTexts(clip)) {
        spans.push({ source: '包装', text: entry.text, startFrame: clip.startFrame, endFrame: clipEndFrame(clip), ref: `${host.name} · ${entry.label}`, clipId: clip.id })
      }
    }
  }
  return spans.sort((a, b) => a.startFrame - b.startFrame)
}

// ── 发布前文案风险召回 ──

export type RiskLevel = '建议优先处理' | '需确认' | '可能触发机器审核'

type RiskRule = {
  id: string
  category: string
  /** machine = 平台机器可能识别的信号；content = 内容本身的实质问题线索 */
  layer: 'machine' | 'content'
  re: RegExp
  /** 只有带货 / 推广语境才算（个人偏好、叙事、科普里出现不报） */
  commerceOnly?: boolean
  /** 不管什么语境都建议优先处理（隐私、赌博） */
  severe?: boolean
  why: string
  fix: string
}

/** 推广语境的词：句子里有这些，「最 / 第一」「功效」类才按宣传看 */
const COMMERCE = /(买|购买|下单|拍下|链接|小黄车|橱窗|直播间|店铺|价格|原价|到手|优惠|折扣|券|团购|包邮|多少钱|[0-9一二三四五六七八九十百千]+\s*(元|块钱?)|产品|这款|这支|这瓶|这个牌子|品牌|同款|种草|入手|回购|推荐你|安利)/

const RULES: RiskRule[] = [
  {
    id: 'phone',
    category: '联系方式',
    layer: 'machine',
    re: /(?<!\d)1[3-9]\d{9}(?!\d)/,
    why: '完整手机号，平台会按联系方式 / 站外导流识别',
    fix: '删掉号码；要让人联系就用平台内的私信、预约或企业号组件'
  },
  {
    id: 'im-id',
    category: '联系方式',
    layer: 'machine',
    re: /(微信号?|威信|薇信|vx|v信|wx|企微|qq号?|扣扣)\s*[:：是]?\s*[a-z0-9_-]{5,}/i,
    why: '带账号的微信 / QQ，属于典型站外导流',
    fix: '删掉账号；确实要获客就走平台允许的企业号 / 私信组件'
  },
  {
    id: 'lead',
    category: '导流动作',
    layer: 'machine',
    re: /(加我(微信|vx|v)?|加微信|私信(我|领|获取|扣)|主页(有|见|领|看)|后台回复|评论区?(扣|打)\s*[1１]|扣\s*[1１]|领取资料|免费领|进群|拉群|扫码|扫一扫)/i,
    why: '「私信 / 主页领 / 扣 1 领资料」这类引导动作，容易被识别成导流或诱导互动',
    fix: '只说内容本身；要发资料用平台的群聊 / 粉丝群 / 合集功能，不要写成交换条件'
  },
  {
    id: 'url',
    category: '外链',
    layer: 'machine',
    re: /(https?:\/\/|www\.)[^\s，。]+|\b[a-z0-9-]{2,}\.(com|cn|net|top|xyz|cc|io|vip)\b/i,
    why: '完整网址，平台通常不允许普通内容带外链',
    fix: '删掉网址，或改成站内可看的内容'
  },
  {
    id: 'qr',
    category: '二维码',
    layer: 'machine',
    re: /二维码|扫码|扫一扫/,
    why: '提到二维码——要确认画面里有没有真的露出码、码通向哪里',
    fix: '画面里的码用遮挡贴纸或马赛克；口播里的「扫码领取」改掉'
  },
  {
    id: 'cross-platform',
    category: '跨平台导流',
    layer: 'machine',
    re: /(淘宝|天猫|拼多多|闲鱼|京东|抖店|小红书|快手|b站|视频号|公众号)[^。！？]{0,6}(搜|去|下单|买|链接|店铺|同款|私信|关注)/i,
    why: '「去某平台搜 / 下单」是跨平台导流（在对应平台内部则没问题）',
    fix: '按发布平台改成站内说法；在别的平台发布时删掉这类引导'
  },
  {
    id: 'absolute',
    category: '绝对化宣传',
    layer: 'content',
    commerceOnly: true,
    re: /(最好用|最好的|最佳|最强|最便宜|最低价|全网最低|全网第一|销量第一|行业第一|第一品牌|顶级|极致|唯一|首选|国家级|世界级|史上最|万能|百分之百有效|100%\s*有效|永久(有效|保值|不掉))/i,
    why: '推广语境里的「最 / 第一 / 唯一」属于广告法里的绝对化用语，需要能证明（榜单、时间、范围、来源）',
    fix: '删掉或改成可验证的说法（「我用过的几款里最顺手」「2026 年 9 月某榜单同类第 1」）'
  },
  {
    id: 'medical',
    category: '医疗功效',
    layer: 'content',
    re: /(治疗|治愈|根治|疗效|药到病除|包治|抗癌|防癌|降血压|降血糖|降血脂|消炎|杀菌|排毒|祛斑|淡斑|祛痘|生发|防脱|增高|丰胸|壮阳|提高免疫力|延年益寿|无副作用|零副作用|医院同款|处方级)/,
    why: '普通商品（化妆品、食品、器材）不能宣称治疗 / 预防疾病或确定的医疗效果；科普和个人就医经历可以提，但别和具体产品绑在一起',
    fix: '改成客观参数或真实体验（「成分里有 5% 烟酰胺」「我用了两周的感受」），删掉疗效词'
  },
  {
    id: 'finance',
    category: '金融承诺',
    layer: 'content',
    re: /(稳赚|稳赚不赔|保本|保收益|保证收益|零风险|无风险|躺赚|暴富|必涨|稳涨|内幕消息|跟我买|带你赚|年化\s*\d+(\.\d+)?\s*%|收益率?\s*\d+(\.\d+)?\s*%)/,
    why: '承诺收益 / 保本 / 带人买属于金融营销的高风险表述；只讲市场和概念没问题',
    fix: '删掉收益承诺，改成历史数据 + 来源 + 风险提示；「不构成投资建议」放片尾资料来源卡（add_source_credits）'
  },
  {
    id: 'education',
    category: '教育承诺',
    layer: 'content',
    re: /(保过|包过|必过|押中|押题|保证提分|提分保证|不过退款|包就业|包分配|保录取|内部名额)/,
    why: '升学 / 考证 / 就业的效果承诺属于教育培训广告的禁止表述',
    fix: '删掉承诺，改成真实的方法和往期数据（带来源）'
  },
  {
    id: 'endorsement',
    category: '权威背书',
    layer: 'content',
    commerceOnly: true,
    re: /(央视推荐|cctv\s*推荐|国家推荐|专家推荐|医生推荐|医生都在用|明星同款|官方认证|权威认证|诺贝尔)/i,
    why: '推广里的权威背书需要真实授权和证明，拿不出就是虚假宣传',
    fix: '删掉，或换成能证明的事实（检测报告编号、授权信息）'
  },
  {
    id: 'sales',
    category: '销量 / 口碑数据',
    layer: 'content',
    commerceOnly: true,
    re: /(卖爆|卖断货|断货王|\d+\s*万\s*(人|个人)?都在用|回购率\s*\d+|好评率\s*\d+|复购率\s*\d+)/,
    why: '销量、回购率、好评率要有来源和统计口径',
    fix: '补上来源和时间（「某平台 9 月销量页」），或删掉'
  },
  {
    id: 'urgency',
    category: '限时 / 稀缺',
    layer: 'content',
    commerceOnly: true,
    re: /(限时|最后\s*\d+\s*(个|单|名|件)|仅剩|秒杀|今天下单|马上涨价|错过再等一年)/,
    why: '限时、限量要有真实的截止时间和数量，编造的紧迫感属于虚假宣传',
    fix: '写清真实的活动时间和范围，没有就删掉'
  },
  {
    id: 'superstition',
    category: '玄学占卜',
    layer: 'machine',
    re: /(算命|占卜|八字|看风水|改运|转运|开光|化煞|招财符|塔罗)/,
    why: '名单型词，可能触发机器审核；提供收费占卜、承诺转运 / 消灾等确定结果才是实质问题',
    fix: '文化讨论可以保留；有收费服务或确定性承诺就删掉'
  },
  {
    id: 'vpn',
    category: '网络访问',
    layer: 'machine',
    re: /(翻墙|梯子|科学上网|\bvpn\b|机场节点|代理节点|外网账号|海外账号代注册)/i,
    why: '名单型词，可能触发机器审核；给出工具、节点、购买渠道或代注册服务才是实质问题',
    fix: '只提现象可以；删掉工具名、下载 / 购买方式和操作步骤'
  },
  {
    id: 'gambling',
    category: '赌博',
    layer: 'content',
    severe: true,
    re: /(赌博|博彩|菠菜|百家乐|下注|赌球|网赌)/,
    why: '涉及赌博（反诈提醒、新闻讨论除外）',
    fix: '反诈 / 新闻语境要写清立场，不给平台名、方法和渠道；否则删掉'
  },
  {
    id: 'id-card',
    category: '隐私信息',
    layer: 'content',
    severe: true,
    re: /(?<!\d)\d{17}[\dxX](?!\d)/,
    why: '疑似身份证号',
    fix: '打码或删掉'
  },
  {
    id: 'bank-card',
    category: '隐私信息',
    layer: 'content',
    severe: true,
    re: /(?<!\d)(?:62|4\d|5[1-5])\d{14,17}(?!\d)/,
    why: '疑似银行卡号',
    fix: '打码或删掉'
  },
  {
    id: 'plate',
    category: '隐私信息',
    layer: 'content',
    severe: true,
    re: /[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼][A-HJ-NP-Z][A-HJ-NP-Z0-9]{4,5}[A-HJ-NP-Z0-9挂学警港澳]/,
    why: '疑似完整车牌号',
    fix: '文字里删掉；画面里用遮挡贴纸或马赛克'
  },
  {
    id: 'self-harm',
    category: '自伤话题',
    layer: 'machine',
    re: /(自杀|轻生|割腕|跳楼|不想活)/,
    why: '敏感话题可能触发审核；情感 / 心理内容要避免方法细节',
    fix: '不描述方法和细节；可以在结尾给出求助渠道（如 12356 心理援助热线）'
  }
]

export type RiskFinding = {
  level: RiskLevel
  category: string
  where: TextSource
  time: string
  startSec: number
  text: string
  hit: string
  why: string
  fix: string
  ref?: string
  /** 同一句话在别的来源里也出现了（字幕和口播通常是同一句） */
  alsoIn?: TextSource[]
}

export type RiskDisclosure = { item: string; why: string; fix: string }

export type RiskScanResult = {
  scanned: Record<TextSource, number>
  findings: RiskFinding[]
  disclosures: RiskDisclosure[]
  truncated: number
}

const COMPLIANCE_ID = 'kb-compliance-badge'

/**
 * 时间线上已经有的合规 / 免责文字（判断「缺不缺免责 / 广告标识」）。
 * 片尾资料来源卡（kb-source-list）也算：免责声明本来就该放那里，不挂在正片上（add_source_credits 会按题材带上）。
 */
function badgeTexts(project: Project): string[] {
  const out: string[] = []
  for (const clip of getTimeline(project).clips) {
    const id = clip.sticker?.id ?? clip.motion?.id
    if (id !== COMPLIANCE_ID && id !== 'kb-risk-bar' && id !== 'kb-source-list') continue
    for (const entry of packagingTexts(clip)) out.push(entry.text)
  }
  return out
}

export function scanCopyRisk(
  project: Project,
  opts: {
    scope?: 'all' | 'subtitles' | 'speech' | 'packaging'
    commercial?: boolean
    genre?: string
    limit?: number
    /** 设置「合规角标」（false = 关，默认）；不传按开着算 */
    complianceBadge?: boolean
    /** 设置「片尾卡脚注」（false = 关，默认）；不传按开着算 */
    endCardNote?: boolean
  } = {}
): RiskScanResult {
  const fps = Math.max(1, project.fps)
  const spans = collectTextSpans(project, opts.scope ?? 'all')
  const scanned: Record<TextSource, number> = { 字幕: 0, 口播: 0, 包装: 0 }
  for (const span of spans) scanned[span.source] += 1
  const raw: RiskFinding[] = []
  for (const span of spans) {
    const commerce = opts.commercial === true || COMMERCE.test(span.text)
    for (const rule of RULES) {
      if (rule.commerceOnly && !commerce) continue
      const hit = rule.re.exec(span.text)
      if (!hit) continue
      const level: RiskLevel =
        rule.layer === 'machine'
          ? '可能触发机器审核'
          : rule.severe || (commerce && (rule.id === 'medical' || rule.id === 'finance' || rule.id === 'education' || rule.id === 'absolute'))
            ? '建议优先处理'
            : '需确认'
      raw.push({
        level,
        category: rule.category,
        where: span.source,
        time: formatTimecode(span.startFrame, fps),
        startSec: Number((span.startFrame / fps).toFixed(2)),
        text: span.text.length > 60 ? `${span.text.slice(0, 58)}…` : span.text,
        hit: hit[0],
        why: rule.why,
        fix: rule.fix,
        ...(span.ref ? { ref: span.ref } : {})
      })
    }
  }
  // 字幕基本就是口播的同一句：同类、同命中词、时间相差 <1.5 s 的合并成一条，记下另一个来源
  const findings: RiskFinding[] = []
  const rank: Record<TextSource, number> = { 口播: 0, 字幕: 1, 包装: 2 }
  for (const item of raw.sort((a, b) => a.startSec - b.startSec || rank[a.where] - rank[b.where])) {
    const dup = findings.find((other) => other.category === item.category && other.hit === item.hit && Math.abs(other.startSec - item.startSec) < 1.5)
    if (dup) {
      if (dup.where !== item.where && !(dup.alsoIn ?? []).includes(item.where)) dup.alsoIn = [...(dup.alsoIn ?? []), item.where]
      continue
    }
    findings.push(item)
  }
  const order: Record<RiskLevel, number> = { 建议优先处理: 0, 需确认: 1, 可能触发机器审核: 2 }
  findings.sort((a, b) => order[a.level] - order[b.level] || a.startSec - b.startSec)
  const limit = Math.max(5, Math.min(80, opts.limit ?? 40))

  // 该有的标识：题材要求的免责、商业合作披露、AI 生成声明
  const disclosures: RiskDisclosure[] = []
  const badges = badgeTexts(project).join(' ')
  const genre = (opts.genre ?? '').trim()
  /**
   * 「设置 → AI 剪辑 → 角标与片尾」两个开关（默认都关；不传按开着算，和老行为一致）。
   * 关着时照样把缺的标识列出来（让用户知道），但修法改成「默认不加、提醒用户」—— 不再催着 AI 自己补。
   */
  const noteOff = opts.endCardNote === false
  const badgeOff = opts.complianceBadge === false
  const noteFix = (text: string): string =>
    noteOff
      ? `设置里「片尾卡脚注」是关的（默认不加），不用自己补；在汇报里提一句，用户要的话 add_source_credits 传 disclaimer「${text}」（只放片尾资料来源卡，不要挂在正片上）`
      : `调 add_source_credits：片尾资料来源卡会带上「${text}」。不要挂在正片画面上`
  if ((genre === 'finance' || genre === 'finance-doc') && !/投资建议|投资有风险|风险提示/.test(badges)) {
    disclosures.push({
      item: '缺「不构成投资建议」免责声明',
      why: '财经内容要说明不构成投资建议',
      fix: noteFix('本内容仅供参考，不构成投资建议')
    })
  }
  if (genre === 'law' && !/普法|法律意见|法律建议/.test(badges)) {
    disclosures.push({
      item: '缺「仅为普法，不构成法律意见」声明',
      why: '普法内容要说明不是针对个案的法律意见',
      fix: noteFix('仅为普法，不构成法律意见')
    })
  }
  if (opts.commercial === true && !/广告|合作|赞助|推广/.test(badges)) {
    disclosures.push({
      item: '没看到「广告 / 合作」标识',
      why: '有商业合作（付费、赠品、佣金）时要披露利益关系',
      fix: badgeOff
        ? '设置里「合规角标」是关的（默认不加），画面上不自己补；在汇报里提醒用户发布时勾选平台的「商业合作」声明，用户要画面标识再加 kb-compliance-badge「广告」'
        : '确认有合作就加 kb-compliance-badge「广告」或「品牌合作」，并在发布页勾选商业合作'
    })
  }
  const timeline = getTimeline(project)
  const usedAssets = new Set(timeline.clips.map((clip) => clip.assetId))
  const synthetic = project.assets.filter((asset) => usedAssets.has(asset.id) && (asset.synthesized === 'image' || asset.synthesized === 'video' || asset.synthesized === 'tts'))
  if (synthetic.length && !/AI|人工智能/.test(badges)) {
    const kinds = [...new Set(synthetic.map((asset) => (asset.synthesized === 'tts' ? 'AI 配音' : 'AI 生成画面')))].join('、')
    disclosures.push({
      item: `用了${kinds}，没看到「内容由 AI 生成」标识`,
      why: '按《人工智能生成合成内容标识办法》和平台规则，AI 生成的画面 / 声音要显式标识',
      fix: badgeOff
        ? '设置里「合规角标」是关的（默认不加），画面上不自己补；在汇报里提醒用户发布时勾选平台的「AI 生成」声明，用户要画面标识再加 kb-compliance-badge「内容由 AI 生成」'
        : '发布时勾选平台的「AI 生成」声明，或画面角落加 kb-compliance-badge「内容由 AI 生成」'
    })
  }
  return { scanned, findings: findings.slice(0, limit), disclosures, truncated: Math.max(0, findings.length - limit) }
}

// ── 逐字稿完播线索 ──

const WRITTEN = /(针对|鉴于|基于以上|基于此|综上所述|综上|此外|进而|从而|与此同时|总而言之|值得注意的是|显而易见|由此可见|换言之|亦即|予以|之所以.{1,12}是因为)/
const SELF_QA_OPEN = /(你以为|难道|是不是|你知道吗|你有没有想过|凭什么|为什么)[^。！]*[？?]$/
const SELF_QA_ANSWER = /^(其实|不是|答案|因为|原因|很简单)/
const GREETING = /^(大家好|哈喽|hello|嗨|今天(给大家|跟大家|我们)|欢迎来到|我是.{1,8}[，,]今天)/i
const HOOK_NUMBER = /\d|[一二三四五六七八九十百千万亿两]+(倍|个|天|年|块|元|万|次|%)|百分之/
const HOOK_CONTRAST = /(但是|其实|没想到|居然|竟然|千万别|别再|错了|真相|99%|九成)/

export type ScriptFlag = { time: string; startSec: number; text: string; flags: string[] }

export type ScriptSignals = {
  sentences: number
  speechSec: number
  medianRate: number
  hook: { text: string; signals: string[]; warnings: string[] }
  flagged: ScriptFlag[]
  repeats: Array<{ phrase: string; count: number; times: string[] }>
}

function median(values: number[]): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/** 常见的口头套话不算「重复说法」（它们是口癖，归 koubo-cleanup 管） */
const REPEAT_IGNORE = /^(就是说|然后呢|那么我们|我们可以|的时候|大家可以|这个东西|其实就是|也就是说|所以说|那个那个)$/

export function scriptSignals(project: Project, opts: { limit?: number } = {}): ScriptSignals {
  const fps = Math.max(1, project.fps)
  const sentences = sentencesOf(anchorContext(project))
  const rates: number[] = []
  const rows = sentences.map((sentence) => {
    const chars = normalizeForMatch(sentence.text).length
    const sec = Math.max(0.2, (sentence.endFrame - sentence.startFrame) / fps)
    const rate = chars / sec
    if (sec >= 1.2) rates.push(rate)
    return { sentence, chars, sec, rate }
  })
  const med = median(rates)
  const flagged: ScriptFlag[] = []
  rows.forEach((row, index) => {
    const flags: string[] = []
    const text = row.sentence.text
    if (row.chars > 30) flags.push(`单句 ${row.chars} 字，念着容易卡，考虑拆开`)
    const written = WRITTEN.exec(text)
    if (written) flags.push(`书面语「${written[0]}」`)
    const next = rows[index + 1]
    if (SELF_QA_OPEN.test(text) && next && SELF_QA_ANSWER.test(next.sentence.text)) flags.push('自问自答（偶尔可以，连用会烦）')
    if (med > 0 && row.sec >= 1.2) {
      if (row.rate < med * 0.6) flags.push(`语速明显变慢（${row.rate.toFixed(1)} 字/秒，全片中位 ${med.toFixed(1)}）`)
      else if (row.rate > med * 1.5) flags.push(`语速明显变快（${row.rate.toFixed(1)} 字/秒，全片中位 ${med.toFixed(1)}）`)
    }
    if (row.sentence.gapBeforeMs >= 1200) flags.push(`前面停了 ${(row.sentence.gapBeforeMs / 1000).toFixed(1)} s`)
    if (flags.length) {
      flagged.push({ time: formatTimecode(row.sentence.startFrame, fps), startSec: Number((row.sentence.startFrame / fps).toFixed(2)), text, flags })
    }
  })
  // 连续自问自答 ≥2 次再强调一下
  const qa = flagged.filter((item) => item.flags.some((flag) => flag.startsWith('自问自答')))
  if (qa.length >= 2) qa.forEach((item) => (item.flags = item.flags.map((flag) => (flag.startsWith('自问自答') ? `自问自答（全片 ${qa.length} 处，已经偏多）` : flag))))

  // 重复说法：同一个 4 字片段出现在 ≥3 句里
  const seen = new Map<string, Set<number>>()
  rows.forEach((row, index) => {
    const norm = normalizeForMatch(row.sentence.text)
    const local = new Set<string>()
    for (let i = 0; i + 4 <= norm.length; i += 1) local.add(norm.slice(i, i + 4))
    for (const gram of local) {
      if (/^\d+$/.test(gram) || REPEAT_IGNORE.test(gram)) continue
      const set = seen.get(gram) ?? new Set<number>()
      set.add(index)
      seen.set(gram, set)
    }
  })
  // 出现在同一批句子里、首尾重叠 3 个字的 4 字片段拼回整个说法（「说白了就」+「白了就是」→「说白了就是」）
  const groups = new Map<string, { grams: string[]; set: Set<number> }>()
  for (const [gram, set] of seen) {
    if (set.size < 3) continue
    const key = [...set].sort((a, b) => a - b).join(',')
    const group = groups.get(key) ?? { grams: [], set }
    group.grams.push(gram)
    groups.set(key, group)
  }
  const phrases: Array<{ phrase: string; set: Set<number> }> = []
  for (const { grams, set } of groups.values()) {
    const pool = [...grams]
    while (pool.length) {
      let phrase = pool.shift() as string
      let grew = true
      while (grew) {
        grew = false
        for (let i = 0; i < pool.length; i += 1) {
          const gram = pool[i]
          if (phrase.endsWith(gram.slice(0, 3))) phrase += gram.slice(3)
          else if (gram.endsWith(phrase.slice(0, 3))) phrase = gram.slice(0, 1) + phrase
          else continue
          pool.splice(i, 1)
          grew = true
          break
        }
      }
      phrases.push({ phrase, set })
    }
  }
  const repeats = phrases
    .sort((a, b) => b.set.size - a.set.size || b.phrase.length - a.phrase.length)
    .reduce<Array<{ phrase: string; count: number; times: string[] }>>((acc, { phrase, set }) => {
      // 长说法的子串不重复报
      if (acc.length >= 6 || acc.some((item) => item.phrase.includes(phrase) || phrase.includes(item.phrase))) return acc
      acc.push({ phrase, count: set.size, times: [...set].slice(0, 5).map((i) => formatTimecode(rows[i].sentence.startFrame, fps)) })
      return acc
    }, [])

  // 开头 5 秒
  const first = rows[0]
  const hookRows = first ? rows.filter((row) => row.sentence.startFrame <= first.sentence.startFrame + 5 * fps) : []
  const hookText = hookRows.map((row) => row.sentence.text).join('')
  const signals: string[] = []
  const warnings: string[] = []
  if (hookText) {
    if (HOOK_NUMBER.test(hookText)) signals.push('有数字')
    if (/[？?]|为什么|怎么|凭什么/.test(hookText)) signals.push('有问句 / 悬念')
    if (HOOK_CONTRAST.test(hookText)) signals.push('有反差 / 转折词')
    if (/你/.test(hookText)) signals.push('对观众说话（第二人称）')
    if (GREETING.test(hookRows[0].sentence.text)) warnings.push('开头是寒暄 / 自我介绍，前 3 秒没有钩子——删掉或挪到钩子后面')
    if (!signals.length) warnings.push('前 5 秒没有数字、问句、反差词，也没直接对观众说话——钩子可能偏弱')
    if (hookRows[0].chars > 22) warnings.push(`第一句 ${hookRows[0].chars} 字，偏长`)
    const startSec = first.sentence.startFrame / fps
    if (startSec > 1.2) warnings.push(`第一句话在 ${startSec.toFixed(1)} s 才开始，片头有空白`)
  }
  const limit = Math.max(5, Math.min(80, opts.limit ?? 40))
  return {
    sentences: rows.length,
    speechSec: Number(rows.reduce((sum, row) => sum + row.sec, 0).toFixed(1)),
    medianRate: Number(med.toFixed(1)),
    hook: { text: hookText.length > 80 ? `${hookText.slice(0, 78)}…` : hookText, signals, warnings },
    flagged: flagged.slice(0, limit),
    repeats
  }
}

// ── 独立审片：挑时间点 + 每帧的文字上下文 ──

export function reviewTimes(project: Project, wanted: number[] = [], max = 8): number[] {
  const fps = Math.max(1, project.fps)
  const timeline = getTimeline(project)
  const end = Math.max(0, ...timeline.clips.map((clip) => clipEndFrame(clip))) / fps
  if (end <= 0) return []
  const clamp = (sec: number): number => Math.min(Math.max(0, end - 0.1), Math.max(0, sec))
  let picks: number[]
  if (wanted.length) picks = wanted.map(clamp)
  else {
    // 开头（钩子落定）、每个包装组件的中段、全片中点、结尾前
    picks = [Math.min(1.2, end * 0.1), end * 0.5, Math.max(0, end - 1)]
    const packs = timeline.clips
      .filter((clip) => clip.motion || clip.sticker)
      .map((clip) => (clip.startFrame + clipEndFrame(clip)) / 2 / fps)
      .sort((a, b) => a - b)
    // 组件多的时候均匀抽，别只看前半段
    const room = Math.max(0, max - picks.length)
    const step = packs.length > room ? packs.length / Math.max(1, room) : 1
    for (let i = 0; i < packs.length && picks.length < max; i += step) picks.push(packs[Math.floor(i)])
    picks = picks.map(clamp)
  }
  const out: number[] = []
  for (const sec of picks.sort((a, b) => a - b)) {
    if (out.every((other) => Math.abs(other - sec) >= 0.8)) out.push(Number(sec.toFixed(2)))
  }
  return out.slice(0, max)
}

export type ReviewFrameContext = { timeSec: number; time: string; subtitle: string; speech: string; packaging: string[] }

export function reviewContexts(project: Project, times: number[]): ReviewFrameContext[] {
  const fps = Math.max(1, project.fps)
  const spans = collectTextSpans(project, 'all')
  const timeline = getTimeline(project)
  return times.map((sec) => {
    const frame = Math.round(sec * fps)
    const at = (span: TextSpan): boolean => span.startFrame <= frame && frame < span.endFrame
    const packs = timeline.clips
      .filter((clip) => (clip.motion || clip.sticker) && clip.startFrame <= frame && frame < clipEndFrame(clip))
      .map((clip) => {
        const host = packHostOf(clip)
        const texts = packagingTexts(clip).map((entry) => entry.text)
        return host ? `${host.name}${texts.length ? `（${texts.slice(0, 3).join(' / ')}）` : ''}` : ''
      })
      .filter(Boolean)
    return {
      timeSec: Number(sec.toFixed(2)),
      time: formatTimecode(frame, fps),
      subtitle: spans.filter((span) => span.source === '字幕' && at(span)).map((span) => span.text).join(' / '),
      speech: spans.filter((span) => span.source === '口播' && at(span)).map((span) => span.text).join(' / '),
      packaging: packs
    }
  })
}

/** 审片员的系统提示词：新上下文，看不到制作过程，只看画面和每帧对应的文字 */
export const REVIEW_RUBRIC = `你是短视频成片的独立审片员。你只看到几张**合成后**的画面和每张画面对应的文字信息，没有参与制作，也不知道制作者的想法——像第一次看这条片子的观众加上一个挑剔的剪辑师那样审。

每张都要看，不要只看第一张。按三级出问题：
P0（必须修）：字幕、卡片、贴纸挡住人脸或画面主体；文字出画、被裁、互相压住；错字，或画面文字和口播明显对不上；黑屏、穿帮、画面变形拉伸；同屏两个大卡片抢位置；
  商业推广内容缺广告标识；画面里露出手机号、二维码、证件、车牌、订单等隐私；
  免责声明（「不构成投资建议」「仅为普法」这类）出现在正片画面里 —— 它只该放在片尾资料来源卡（财经 / 法律片尾卡里没有它也算这一条）。
P1（应该修）：要读的字太小（字幕低于画面短边约 5%、辅助字低于约 3%）或对比不够（浅字压浅底、字压在花背景上）；
  元素进了平台按钮区（竖屏：顶部约 1/16 是页签；右侧约 1/5、从 1/3 高度往下是头像点赞栏；底部约 1/8 是昵称和文案）；主信息卡和人脸在同一侧；配色和题材不搭或颜色太乱；
  同一个组件或手法反复出现像模板；同屏主体超过 3 组显得乱；扫光、闪光太多显得廉价；
  **画面单调**：大部分画面都是同一张脸 + 字幕、没有任何素材 / 分屏 / 景别变化（口播讲到具体的东西却从不给画面，像简单拼接）；
  圆头像或半屏的人物格没框住脸（框到胸口、脸被切掉）；插入的素材和那句口播对不上；「字在人后」的大字被人挡得读不出来。
P2（可以更好）：构图、留白、节奏、文案措辞上的建议；哪几句适合补素材 / 分屏 / 推近。

输出（简体中文，只写问题清单和结论）：
- 每条一行：[P0/P1/P2] 时间 · 画面位置 · 问题 · 建议怎么改（给方向：挪到哪一侧、缩到多大、换什么颜色、删掉哪个）。
- 同一个问题在几张里都有就合并成一条，列出所有时间。没有问题的类别不写。
- 最后一行写结论：「可以交付」或「修完 P0/P1 再交付」，并写共几条 P0、几条 P1。
不要夸奖，不要复述画面内容，不要猜测看不到的东西；拿不准的写「待确认」并说明要看什么。`

/** 审片请求的用户消息：客观背景 + 每帧的文字上下文 */
export function reviewUserMessage(input: { brief?: string; focus?: string; width: number; height: number; contexts: ReviewFrameContext[] }): string {
  const lines: string[] = []
  const orientation = input.height > input.width ? '竖屏' : input.height === input.width ? '方屏' : '横屏'
  lines.push(`画幅：${input.width}×${input.height}（${orientation}）。`)
  if (input.brief?.trim()) lines.push(`背景：${input.brief.trim()}`)
  if (input.focus?.trim()) lines.push(`这次重点看：${input.focus.trim()}`)
  lines.push('下面按顺序是每张画面的时间和对应文字（图片顺序与此一致）：')
  input.contexts.forEach((ctx, index) => {
    const parts = [`第 ${index + 1} 张 · ${ctx.time}`]
    if (ctx.speech) parts.push(`口播：${ctx.speech}`)
    if (ctx.subtitle) parts.push(`字幕：${ctx.subtitle}`)
    if (ctx.packaging.length) parts.push(`包装：${ctx.packaging.join('；')}`)
    lines.push(`- ${parts.join(' | ')}`)
  })
  return lines.join('\n')
}
