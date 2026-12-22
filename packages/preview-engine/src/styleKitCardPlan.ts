/**
 * 字幕 → MG 卡片编排（纯函数，不碰 DOM）：把字幕按 1–3 句分组，每组按内容挑一种 MG 演示 / 卡片 / 动效，
 * 并从原话里取出要上屏的字（数字和单位、对比两边、人名、问题、关键词…）。
 * 规则按中文口播写：数字、百分比、金额、时长、天数、订阅 / 播放 / 点击率 / 留存、对比、因果、步骤、提问、警告、技巧、
 * 引语、人名、缩略图 / 标题 / 剪辑 / 镜头 / 选题 / 增长 / 目标 / 排名 / 观众 / 开头钩子 / 坚持 / 定义 / 取舍。
 */

export type SubCue = { startMs: number; endMs: number; text: string }
export const KIT_CARDS = [
  ['stat', '大数字'], ['percent', '百分比环'], ['money', '金额卡'], ['clock', '时长表盘'], ['calendar', '日历天数'],
  ['vs', '左右对比'], ['beforeAfter', '前后对照'], ['steps', '步骤编号'], ['checklist', '清单打勾'], ['question', '提问卡'],
  ['warning', '别这样做'], ['tip', '技巧灯泡'], ['quote', '引语卡'], ['person', '人物名片'], ['cause', '因果箭头'],
  ['subscribe', '订阅计数'], ['views', '播放曲线'], ['ctr', '点击率仪表'], ['retention', '留存曲线'], ['thumbnail', '缩略图模型'],
  ['search', '搜索框'], ['editline', '剪辑时间线'], ['camera', '取景框'], ['idea', '选题气泡'], ['up', '增长箭头'],
  ['down', '下滑箭头'], ['target', '目标靶心'], ['podium', '排名领奖台'], ['comment', '观众评论'], ['hook', '开头钩子'],
  ['loop', '循环坚持'], ['define', '概念定义'], ['balance', '取舍天平'], ['keyword', '关键词卡']
] as const
export type KitCardKind = typeof KIT_CARDS[number][0]
export type KitCard = {
  kind: KitCardKind
  /** 第几句到第几句（从 0 数，含两头） */
  from: number
  to: number
  startMs: number
  endMs: number
  text: string
  /** 上屏的主字（关键词 / 数字 / 问题…） */
  title: string
  value?: string
  unit?: string
  label?: string
  left?: string
  right?: string
  items?: string[]
  who?: string
  /** 同类卡片的第几种变体（相邻同类时换个画法） */
  variant: number
  /** 这组里出现的关键词（1–3 个） */
  keywords: string[]
  /** 右栏两条：关键词、重点词（和卡片主字不重复） */
  side: string[]
  /** 窄格子里卡片下面那行字 */
  sub: string
}

const TERMS = [
  '缩略图', '标题', '剪辑', '镜头', '相机', '麦克风', '灯光', '布光', '背景', '画面', '转场', '字幕', '音效', '配乐', '节奏', '剪映', 'B-roll', '素材',
  '频道', '订阅者', '订阅', '粉丝', '观众', '播放量', '观看时长', '浏览量', '点击率', '留存率', '留存', '算法', '推荐', '搜索', '关键词', '标签', '简介',
  '选题', '点子', '创意', '内容', '故事', '钩子', '开头', '结尾', '前几秒', '片头', '片尾', '脚本', '大纲', '讲稿', '提词器', '风格', '人设', '定位', '赛道', '利基',
  '变现', '收入', '广告', '赞助', '品牌', '课程', '会员', '合作', '涨粉', '增长', '数据', '分析', '后台', 'YouTube Studio', '短视频', '长视频', 'Shorts',
  '教育类', '知识', '教学', '专家', '经验', '技巧', '秘诀', '习惯', '系统', '计划', '目标', '复盘', '反馈', '评论', '社区', '情绪', '好奇心', '心理学',
  '信任', '价值', '质量', '数量', '一致性', '坚持', '原创', '模仿', '包装', '封面', '信息', '视觉', '色彩', '文字', '表情', '构图', '对比度', '设计'
].sort((a, b) => b.length - a.length)
const NAMES = ['艾普莉恩·奥特', '艾普莉恩', '野兽先生', 'MrBeast', '马克·罗伯', '马克罗伯', '瑞恩·特拉汉', '瑞恩', '迈克医生', '保罗', '凯西', '科林', '萨米']
const FILLER = /^(所以|但是|但|而且|然后|因为|如果|其实|就是|那么|我们|你们|你|我|他|她|它|这|那|也|就|还|都|只是|会|要|能|可以|是|在|把|让|给|对|一个|这个|那个|这些|那些|还有|于是|当然|并且|甚至|比如|例如|首先|最后|接着)+/
const TAIL = /(了|的|吧|呢|啊|吗|呀|哦|嘛|。|，|！|？|、)+$/

const CN_NUM: Record<string, number> = { 零: 0, 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 百: 100, 千: 1000, 万: 10000 }
function cnToNum(s: string): number | null {
  if (!s) return null
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s)
  let total = 0, cur = 0
  for (const ch of s) {
    const v = CN_NUM[ch]
    if (v === undefined) return null
    if (v >= 10) { total += (cur || 1) * v; cur = 0 } else cur = v
  }
  return total + cur
}

/** 1–3 句一组：到句号 / 问号 / 叹号且已有 2 句，或满 3 句就收；单句里有数字、提问、引语也可以单独成组 */
export function groupCues(cues: readonly SubCue[]): Array<[number, number]> {
  const out: Array<[number, number]> = []
  let start = 0
  for (let i = 0; i < cues.length; i += 1) {
    const size = i - start + 1
    const text = (cues[i] as SubCue).text.trim()
    const ends = /[。！？!?…]$/.test(text)
    const strong = /\d|[？?]|“/.test(text)
    if (size >= 3 || (ends && size >= 2) || (ends && strong) || i === cues.length - 1) {
      out.push([start, i])
      start = i + 1
    }
  }
  return out
}

function keywordsOf(text: string): string[] {
  const hit: string[] = []
  for (const t of TERMS) if (text.includes(t) && !hit.some((h) => h.includes(t))) hit.push(t)
  for (const n of NAMES) if (text.includes(n) && !hit.some((h) => h.includes(n))) hit.unshift(n)
  if (hit.length) return hit.slice(0, 3)
  return [phraseOf(text)]
}
/** 一句里最有内容的那一截（去掉开头的连接词、代词，结尾的语气词），最多 8 个字 */
export function phraseOf(text: string): string {
  const parts = text.split(/[，。！？、；：,.!?;:\n“”"]/).map((s) => s.trim()).filter(Boolean)
  const scored = parts.map((p) => p.replace(FILLER, '').replace(TAIL, '')).filter((p) => p.length >= 2)
  const best = scored.sort((a, b) => Math.abs(a.length - 6) - Math.abs(b.length - 6))[0] ?? text.replace(FILLER, '')
  return [...best].slice(0, 8).join('')
}
const clip = (s: string, n: number): string => [...s.replace(FILLER, '').replace(TAIL, '').trim()].slice(0, n).join('')

type Draft = Omit<KitCard, 'from' | 'to' | 'startMs' | 'endMs' | 'text' | 'variant' | 'keywords' | 'side' | 'sub'>
const NUM = /(\$\s?[\d,.]+[KkMm万]?|[\d,.]+\s?[KkMm万千百亿]?|[零一两二三四五六七八九十百千万]{1,5})\s*(%|％|美元|美金|块钱|块|元|倍|个|种|条|步|次|件|位|部|集|秒钟|秒|分钟|小时|天|周|星期|个月|月|年|订阅者|订阅|粉丝|播放|观看|万)?/
function numberIn(text: string): { raw: string; value: number; unit: string; at: number } | null {
  const re = new RegExp(NUM.source, 'g')
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const raw = (m[1] ?? '').replace(/\s/g, '')
    const unit = m[2] ?? ''
    if (!raw) continue
    if (/^[零一两二三四五六七八九十百千万]+$/.test(raw) && !unit) continue
    if (raw === '一' && /^(个|种|条|次|件|位)$/.test(unit)) continue
    const digits = raw.replace(/[$,]/g, '')
    let value = /^[\d.]+[KkMm万千百亿]?$/.test(digits) ? parseFloat(digits) * (/[Kk千]$/.test(digits) ? 1000 : /[Mm]$/.test(digits) ? 1e6 : /万$/.test(digits) ? 1e4 : /亿$/.test(digits) ? 1e8 : /百$/.test(digits) ? 100 : 1) : cnToNum(raw) ?? NaN
    if (!Number.isFinite(value)) continue
    if (unit === '万') value *= 1e4
    return { raw: m[0].trim(), value, unit, at: m.index }
  }
  return null
}
function labelNear(text: string, at: number, raw: string): string {
  const after = text.slice(at + raw.length).split(/[，。！？、,.!?]/)[0] ?? ''
  const before = text.slice(0, at).split(/[，。！？、,.!?]/).pop() ?? ''
  return clip(after.length >= 2 ? after : before, 10) || clip(before, 10)
}

function draft(text: string): Draft {
  const kw = keywordsOf(text)
  const main = kw[0] ?? phraseOf(text)
  const q = /“([^”]{4,40})”/.exec(text)
  if (q) {
    const who = NAMES.find((n) => text.includes(n)) ?? (/(\S{1,6})(说|讲|提到)/.exec(text.slice(0, q.index))?.[1] ?? '')
    return { kind: 'quote', title: q[1] as string, who: who.replace(FILLER, '') }
  }
  const num = numberIn(text)
  if (/%|％|百分之/.test(text) && num) return { kind: /点击率|CTR/i.test(text) ? 'ctr' : 'percent', title: main, value: String(num.value), unit: '%', label: labelNear(text, num.at, num.raw) }
  if (num && (/\$|美元|美金|块钱|元/.test(num.raw + num.unit) || /收入|赚|花了|预算|价格|成本/.test(text))) return { kind: 'money', title: main, value: num.raw.replace(/美元|美金|块钱|元/, ''), unit: /\$|美元|美金/.test(text) ? '$' : '¥', label: labelNear(text, num.at, num.raw) }
  if (num && (/订阅|粉丝/.test(num.unit) || /订阅|粉丝/.test(text))) return { kind: 'subscribe', title: main, value: num.raw.replace(/订阅者|订阅|粉丝/, ''), label: '订阅者' }
  if (num && (/播放|观看/.test(num.unit) || /播放量|浏览量|观看次数/.test(text))) return { kind: 'views', title: main, value: num.raw, label: labelNear(text, num.at, num.raw) }
  if (num && /秒|分钟|小时/.test(num.unit)) return { kind: 'clock', title: main, value: String(num.value), unit: num.unit, label: labelNear(text, num.at, num.raw) }
  if (num && /天|周|星期|月|年/.test(num.unit)) return { kind: 'calendar', title: main, value: String(num.value), unit: num.unit, label: labelNear(text, num.at, num.raw) }
  if (/点击率|CTR/i.test(text)) return { kind: 'ctr', title: main, value: '8', unit: '%', label: '点击率' }
  if (/留存|看完|流失|跳出|划走|离开/.test(text)) return { kind: 'retention', title: main, label: /看完/.test(text) ? '看完率' : '观众留存' }
  if (num && /个|种|条|步|件|部分|阶段/.test(num.unit) && num.value >= 2 && num.value <= 9)
    return { kind: 'steps', title: main, value: String(num.value), items: Array.from({ length: num.value }, (_, i) => `${i + 1}`), label: labelNear(text, num.at, num.raw) }
  if (/^(首先|第一|第二|第三|第四|第五|然后|接着|最后|第一步|下一步)/.test(text.trim()) || /第[一二三四五六七八九十\d]+[步个点条]/.test(text)) {
    const n = /第([一二三四五六七八九十\d]+)/.exec(text)
    return { kind: 'steps', title: main, value: String(n ? cnToNum(n[1] as string) ?? 1 : 1), label: clip(text.replace(/^(首先|第一|第二|第三|然后|接着|最后)/, ''), 12) }
  }
  if (num && num.value >= 2) return { kind: 'stat', title: main, value: num.raw, unit: num.unit, label: labelNear(text, num.at, num.raw) }
  const vs = /(.{2,14}?)(而不是|不是|相比|比起|与其|对比|vs|VS|反而)(.{2,16})/.exec(text)
  if (vs && !/[？?]/.test(text)) {
    const a = clip(vs[1] as string, 8), b = clip(vs[3] as string, 8)
    if (a && b) return { kind: /反而|与其/.test(vs[2] as string) ? 'beforeAfter' : 'vs', title: main, left: vs[2] === '而不是' || vs[2] === '不是' ? b : a, right: vs[2] === '而不是' || vs[2] === '不是' ? a : b }
  }
  if (/[？?]$|为什么|怎么|如何|是不是|要不要|有没有|什么/.test(text) && /[？?]/.test(text)) return { kind: 'question', title: clip(text.split(/[？?]/)[0]?.split(/[，,]/).pop() ?? text, 14) }
  if (/因为|所以|导致|就会|结果|于是|这样一来|才能/.test(text)) {
    const m = /(.{2,14}?)(所以|导致|就会|结果|于是|才能)(.{2,16})/.exec(text)
    if (m) return { kind: 'cause', title: main, left: clip((m[1] as string).replace(/^因为/, ''), 8), right: clip(m[3] as string, 8) }
  }
  if (/不要|别|千万|错误|失败|没人|不能|最糟|踩坑|坑|问题是|浪费/.test(text)) return { kind: 'warning', title: clip(phraseOf(text), 10) }
  if (/技巧|秘诀|关键|记住|一定要|建议|诀窍|法则|规则|窍门|重点/.test(text)) return { kind: 'tip', title: main, label: clip(phraseOf(text), 12) }
  const name = NAMES.find((n) => text.includes(n))
  if (name) return { kind: 'person', title: name, label: clip(text.split(name)[1] ?? '', 10) || 'YouTube 创作者' }
  if (/缩略图|封面/.test(text)) return { kind: 'thumbnail', title: main }
  if (/搜索|关键词|标题|SEO|排名第一/.test(text)) return { kind: 'search', title: /标题/.test(text) ? clip(phraseOf(text), 10) : main }
  if (/剪辑|剪掉|剪切|转场|B-roll|时间线|粗剪|精剪|剪映/.test(text)) return { kind: 'editline', title: main }
  if (/镜头|相机|摄像|拍摄|灯光|布光|麦克风|收音|取景/.test(text)) return { kind: 'camera', title: main }
  if (/选题|点子|想法|创意|灵感/.test(text)) return { kind: 'idea', title: main }
  if (/增长|涨|翻倍|爆了|爆火|起飞|突破|成长/.test(text)) return { kind: 'up', title: main }
  if (/下降|掉粉|减少|下滑|没起色|停滞|低谷|瓶颈/.test(text)) return { kind: 'down', title: main }
  if (/目标|目的|想要|梦想|计划/.test(text)) return { kind: 'target', title: main }
  if (/第一名|排名|最好|顶尖|最成功|冠军|头部/.test(text)) return { kind: 'podium', title: main }
  if (/观众|评论|有人问|粉丝说|大家都/.test(text)) return { kind: 'comment', title: clip(phraseOf(text), 12) }
  if (/钩子|开头|前几秒|吸引|抓住/.test(text)) return { kind: 'hook', title: main }
  if (/每周|每天|反复|坚持|循环|一直|持续|迭代/.test(text)) return { kind: 'loop', title: main }
  if (/是指|意思是|叫做|也就是|定义|本质/.test(text)) return { kind: 'define', title: main, label: clip(text.split(/是指|意思是|叫做|也就是|定义|本质/)[1] ?? '', 14) }
  if (/平衡|取舍|权衡|一方面|兼顾/.test(text)) return { kind: 'balance', title: main, left: '质量', right: '数量' }
  if (/清单|准备|需要|要有|包括|还有/.test(text)) return { kind: 'checklist', title: main, items: kw.length > 1 ? kw : [main, phraseOf(text)] }
  return { kind: 'keyword', title: main }
}

/** 整篇字幕 → 每组一张卡（相邻同类换变体；连续三张都是关键词卡时第二张起轮换别的展示） */
export function planKitCards(cues: readonly SubCue[]): KitCard[] {
  const groups = groupCues(cues)
  const cards: KitCard[] = []
  const counter = new Map<string, number>()
  const FALLBACK: KitCardKind[] = ['keyword', 'idea', 'tip', 'define', 'target', 'hook', 'comment']
  // 话题类卡片（不靠数字的）最近 3 张里出现过就换一种展示，同一个话题讲很久时画面不重复
  const TOPICAL = new Set<KitCardKind>(['editline', 'camera', 'thumbnail', 'search', 'idea', 'keyword', 'tip', 'warning', 'up', 'down', 'target', 'hook', 'loop', 'comment', 'define', 'person'])
  const ALT: KitCardKind[] = ['keyword', 'define', 'tip', 'checklist', 'idea', 'target', 'hook', 'comment', 'loop', 'question', 'warning', 'up']
  groups.forEach(([from, to], gi) => {
    const text = cues.slice(from, to + 1).map((c) => c.text.replace(/\s*\n\s*/g, '')).join('')
    const d = draft(text)
    // 整组都是语气词、连接词时（「好的。」「对。」）主字退回原话开头几个字
    if (!d.title || !d.title.trim()) d.title = clip(text, 8) || [...text.replace(/[，。！？、\s]/g, '')].slice(0, 8).join('') || '…'
    const prev = cards[cards.length - 1]
    if (prev && prev.kind === 'keyword' && d.kind === 'keyword') d.kind = FALLBACK[gi % FALLBACK.length] as KitCardKind
    const recent = cards.slice(-3).map((c) => c.kind)
    if (TOPICAL.has(d.kind) && recent.includes(d.kind)) {
      const pick = ALT.map((_, j) => ALT[(gi + j) % ALT.length] as KitCardKind).find((k) => !recent.includes(k) && k !== d.kind)
      if (pick) {
        d.kind = pick
        if (pick === 'checklist' && !d.items) d.items = keywordsOf(text)
        if (pick === 'question' && !/[？?]/.test(text)) d.title = clip(phraseOf(text), 12)
      }
    }
    const n = counter.get(d.kind) ?? 0
    counter.set(d.kind, n + 1)
    cards.push({
      ...d, from, to, startMs: (cues[from] as SubCue).startMs, endMs: (cues[to] as SubCue).endMs, text,
      variant: prev && prev.kind === d.kind ? (prev.variant + 1) % 3 : n % 3,
      keywords: keywordsOf(text),
      ...sideOf(text, d.title, d.label)
    })
  })
  return cards
}

function sideOf(text: string, title: string, label?: string): { side: string[]; sub: string } {
  const kw = keywordsOf(text).filter((k) => k !== title && !title.includes(k))
  const phrases = text.split(/[，。！？、；：,.!?;:“”]/).map((x) => x.trim().replace(FILLER, '').replace(TAIL, '')).filter((x) => x.length >= 2 && x.length <= 12 && x !== title && !title.includes(x))
  const side: string[] = []
  for (const s of [...kw, ...phrases]) if (s && !side.includes(s) && side.length < 2) side.push(s)
  const sub = label && label !== title ? label : phrases.find((p) => !side.includes(p)) ?? ''
  return { side, sub }
}

/** SRT 文本 → 字幕句 */
export function parseSrt(srt: string): SubCue[] {
  const ms = (s: string): number => { const m = /(\d+):(\d+):(\d+)[,.](\d+)/.exec(s); return m ? ((+(m[1] as string) * 60 + +(m[2] as string)) * 60 + +(m[3] as string)) * 1000 + +(m[4] as string) : 0 }
  return srt.replace(/\r/g, '').split(/\n\n+/).map((b) => {
    const lines = b.split('\n').filter(Boolean)
    const i = lines.findIndex((l) => l.includes('-->'))
    if (i < 0) return null
    const [a, c] = (lines[i] as string).split('-->')
    return { startMs: ms(a ?? ''), endMs: ms(c ?? ''), text: lines.slice(i + 1).join('\n').trim() }
  }).filter((x): x is SubCue => Boolean(x && x.text))
}
