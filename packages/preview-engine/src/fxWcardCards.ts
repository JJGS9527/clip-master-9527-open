/**
 * 白卡讲解的卡片表（53 种，编号见 project-schema WCARD_CARDS）：每种卡 = 外框 + 一列部件（fxWcardStack.ts 的骨架）。
 * box 是可用区域：卡片宽度占满 box.w，高度按内容算（valign 决定靠上 / 居中 / 靠下）。t = 卡片出现后的秒数。返回实际画出的框。
 */
import { drawLine, fillRR, prog, type Box } from './fxCleanKit'
import type { Ctx } from './fxWcardKit'
import { pCells } from './fxWcardVs'
import { pGrid, pRows, pTags, pTriple } from './fxWcardRows'
import { pBars, pDate, pGrowth, pPrice, pRing, pShare, pStars, pTimeline } from './fxWcardData'
import { pAvatar, pChat, pCite, pComment, pImage, pInput, pNotify, pSearch } from './fxWcardProof'
import { pBig, pButton, pIcon, pKicker, pNote, pSource, pTitle, stack, type CardSpec, type K, type Part, type WcardCardOpts } from './fxWcardStack'

export type { WcardCardOpts } from './fxWcardStack'

const item0 = (k: K): string => k.o.items[0]?.text ?? ''
/** 清单类表头：灰色栏目字 + 可选标题 */
const head = (k: K): Part[] => [pKicker(k, 'mute'), pTitle(k, { size: 0.054, lines: 2 })]
/** 大引号 */
const quoteMark = (k: K): Part => ({ h: k.S * 0.075 * k.tt, draw: (x, y) => drawLine(k.c, '“', x - k.S * 0.006, y + k.S * 0.075 * k.tt, 'left', { size: k.S * 0.17 * k.tt, weight: 900, color: k.th.accent }) })
/** 报纸刊头：栏目名（宋体粗字）+ 日期 + 一道粗线 */
const masthead = (k: K): Part => ({
  h: k.S * 0.075,
  draw: (x, y, w, t) => {
    drawLine(k.c, k.o.kicker || 'NEWS', x, y + k.S * 0.028, 'left', { size: k.S * 0.036 * k.tt, weight: 900, color: k.ink, fam: 'serif' })
    if (k.o.note) drawLine(k.c, k.o.note, x + w, y + k.S * 0.028, 'right', { size: k.S * 0.026 * k.ts, weight: 600, color: k.mute })
    fillRR(k.c, { x, y: y + k.S * 0.058, w: w * prog(t, 0.1, 0.5), h: k.S * 0.006 }, 0, k.ink)
  }
})

const white = (build: (k: K) => Part[]): CardSpec => ({ chrome: 'white', build })
const dark = (build: (k: K) => Part[]): CardSpec => ({ chrome: 'dark', build })
const paper = (build: (k: K) => Part[]): CardSpec => ({ chrome: 'none', build })
const listOf = (icon: Parameters<typeof pRows>[1], value = false): CardSpec => paper((k) => [...head(k), pRows(k, icon, { value })])

const SPECS: Record<string, CardSpec> = {
  hook: white((k) => [pKicker(k, 'red'), pTitle(k)]),
  'hook-q': white((k) => [pIcon(k, 'question', 0.042), pKicker(k, 'accent'), pTitle(k)]),
  'hook-num': white((k) => [pKicker(k, 'red'), pBig(k, item0(k), { size: 0.17 }), pTitle(k, { size: 0.05 })]),
  'hook-myth': white((k) => [pKicker(k, 'mute'), pTitle(k, { text: k.o.note, size: 0.04, color: k.mute, strike: true, lines: 2 }), pTitle(k)]),
  'hook-you': white((k) => [pKicker(k, 'pill'), pTitle(k)]),
  'hook-warn': white((k) => [pKicker(k, 'pillRed', k.o.kicker || '注意'), pTitle(k)]),
  'hook-secret': dark((k) => [pIcon(k, 'lock', 0.036), pKicker(k, 'accent'), pTitle(k)]),
  title: white((k) => [pKicker(k, 'pill'), pTitle(k, { size: 0.07 })]),
  agenda: white((k) => [pKicker(k, 'mute'), pTitle(k, { size: 0.05, lines: 2 }), pRows(k, 'num')]),
  quote: white((k) => [quoteMark(k), pTitle(k, { size: 0.058, lines: 4 }), pNote(k)]),
  key: white((k) => [pKicker(k, 'pill', k.o.kicker || '划重点'), pTitle(k, { mark: true }), pNote(k)]),
  triple: paper((k) => [pKicker(k, 'mute'), pTriple(k)]),
  keyword: white((k) => [pKicker(k, 'mute'), pBig(k, k.o.title, { size: 0.2, count: false }), pNote(k, { size: 0.036, color: k.ink })]),
  define: white((k) => [pKicker(k, 'accent', k.o.kicker || '什么是'), pTitle(k, { size: 0.09, lines: 1 }), pNote(k, { size: 0.036, lines: 3, color: k.ink })]),
  tip: white((k) => [pIcon(k, 'bulb', 0.04), pKicker(k, 'accent', k.o.kicker || '小贴士'), pTitle(k, { size: 0.05 })]),
  insight: dark((k) => [pKicker(k, 'accent'), pTitle(k, { size: 0.058 })]),
  list: listOf('mark'),
  steps: listOf('num'),
  points: listOf('dot'),
  checklist: listOf('box'),
  rank: listOf('medal', true),
  avoid: listOf('warn'),
  grid: paper((k) => [...head(k), pGrid(k)]),
  tags: paper((k) => [...head(k), pTags(k)]),
  compare: paper((k) => [...head(k), pCells(k, 'compare')]),
  before: paper((k) => [...head(k), pCells(k, 'before')]),
  versus: paper((k) => [pTitle(k, { size: 0.054, lines: 2 }), pCells(k, 'versus')]),
  proscons: paper((k) => [...head(k), pCells(k, 'proscons')]),
  choice: paper((k) => [...head(k), pCells(k, 'choice')]),
  stat: white((k) => [pKicker(k, 'mute'), pBig(k, item0(k)), pTitle(k, { size: 0.05 }), pSource(k)]),
  ring: white((k) => [pKicker(k, 'mute', k.o.kicker, 'center'), pRing(k, item0(k)), pTitle(k, { size: 0.046, align: 'center', lines: 2 }), pSource(k)]),
  bars: white((k) => [pKicker(k, 'mute'), pTitle(k, { size: 0.05, lines: 2 }), pBars(k), pSource(k)]),
  progress: white((k) => [pKicker(k, 'mute'), pTitle(k, { size: 0.05, lines: 2 }), pBars(k, true), pSource(k)]),
  price: white((k) => [pKicker(k, 'pillRed'), pTitle(k, { size: 0.05, lines: 2 }), pPrice(k), pNote(k)]),
  timeline: white((k) => [pKicker(k, 'mute'), pTitle(k, { size: 0.05, lines: 2 }), pTimeline(k)]),
  growth: white((k) => [pKicker(k, 'mute'), pTitle(k, { size: 0.05, lines: 2 }), pGrowth(k), pSource(k)]),
  share: white((k) => [pKicker(k, 'mute'), pTitle(k, { size: 0.05, lines: 2 }), pShare(k), pSource(k)]),
  date: white((k) => [pKicker(k, 'red'), pDate(k)]),
  rating: white((k) => [pKicker(k, 'mute'), pTitle(k, { size: 0.05, lines: 2 }), pStars(k), pNote(k)]),
  shot: white((k) => [pKicker(k, 'mute'), pTitle(k, { size: 0.05, lines: 2 }), pImage(k), pSource(k)]),
  chat: white((k) => [pKicker(k, 'mute'), pChat(k)]),
  comment: white((k) => [pKicker(k, 'mute'), pComment(k)]),
  cite: white((k) => [pKicker(k, 'accent'), pCite(k), pNote(k)]),
  search: paper((k) => [pKicker(k, 'mute'), pSearch(k)]),
  notify: white((k) => [pNotify(k)]),
  news: white((k) => [masthead(k), pTitle(k, { size: 0.062, fam: 'serif', weight: 900 }), pSource(k)]),
  cred: white((k) => [pKicker(k, 'mute'), pTitle(k, { size: 0.07, lines: 1 }), pRows(k, 'mark')]),
  cta: white((k) => [pKicker(k, 'red'), pTitle(k), pButton(k, k.o.note)]),
  follow: white((k) => [pAvatar(k, k.o.kicker), pTitle(k, { size: 0.056 }), pButton(k, k.o.note || '关注', { icon: '  +' })]),
  dm: white((k) => [pKicker(k, 'accent'), pTitle(k), pButton(k, k.o.note || '发私信')]),
  ask: white((k) => [pKicker(k, 'red'), pTitle(k), pInput(k), pNote(k)]),
  get: white((k) => [pIcon(k, 'gift', 0.04), pKicker(k, 'accent'), pTitle(k, { size: 0.062, lines: 2 }), pRows(k, 'mark'), pButton(k, k.o.note)]),
  next: dark((k) => [pIcon(k, 'play', 0.04), pKicker(k, 'pill'), pTitle(k), pNote(k)])
}
export const WCARD_SPEC_IDS = new Set(Object.keys(SPECS))

/**
 * 每种卡片用到哪些字段、哪些外观调节起作用（动效 / 视频效果按它开参数，用不上的不开）：
 * f 字段（t 标题 / k 栏目小字 / n 补充说明 / i 条目 / s 来源）；tone 有卡片底色（白卡 / 深色卡）可换。
 */
export type WcardKnobs = { f: string; tone: boolean; text: boolean; font: boolean; radius: boolean; shadow: boolean; stagger: boolean; count: boolean }
const FIELDS: Record<string, string> = {
  hook: 'kt', 'hook-q': 'kt', 'hook-num': 'kit', 'hook-myth': 'knt', 'hook-you': 'kt', 'hook-warn': 'kt', 'hook-secret': 'kt', title: 'kt', agenda: 'kti',
  quote: 'tn', key: 'ktn', triple: 'ki', keyword: 'ktn', define: 'ktn', tip: 'kt', insight: 'kt',
  list: 'kti', steps: 'kti', points: 'kti', checklist: 'kti', rank: 'kti', grid: 'kti', tags: 'kti', avoid: 'kti',
  compare: 'kti', before: 'kti', versus: 'kti', proscons: 'kti', choice: 'kti',
  stat: 'kits', ring: 'kits', bars: 'ktis', progress: 'ktis', price: 'ktin', timeline: 'kti', growth: 'ktis', share: 'ktis', date: 'ktin', rating: 'ktin',
  shot: 'kts', chat: 'ki', comment: 'ki', cite: 'ktn', search: 'kti', notify: 'ktn', news: 'ktns',
  cred: 'kti', cta: 'ktn', follow: 'ktn', dm: 'ktn', ask: 'ktn', get: 'ktin', next: 'ktn'
}
const NO_TEXT = new Set(['hook-num', 'stat', 'ring', 'growth', 'hook-myth'])
const NO_FONT = new Set(['chat', 'comment', 'cite', 'news'])
const NO_RADIUS = new Set(['triple', 'search', 'tags'])
const NO_SHADOW = new Set(['triple', 'versus'])
const COUNTS = new Set(['hook-num', 'stat', 'ring', 'bars', 'progress', 'growth', 'rating'])
export const WCARD_KNOBS: Record<string, WcardKnobs> = Object.fromEntries(
  Object.entries(SPECS).map(([id, spec]) => {
    const f = FIELDS[id] ?? 'kt'
    return [
      id,
      {
        f,
        tone: spec.chrome !== 'none',
        text: /[ni]/.test(f) && !NO_TEXT.has(id),
        font: !NO_FONT.has(id),
        radius: !NO_RADIUS.has(id),
        shadow: !NO_SHADOW.has(id),
        stagger: id !== 'notify',
        count: COUNTS.has(id)
      }
    ]
  })
)
/** 卡片原本的底色（白卡 / 深色卡 / 直接写在纸面上） */
export const wcardChrome = (id: string): 'white' | 'dark' | 'none' => SPECS[id]?.chrome ?? 'white'

export function drawWcardCard(c: Ctx, o: WcardCardOpts): Box {
  const spec = SPECS[o.id]
  if (!spec) return { x: o.box.x, y: o.box.y, w: 0, h: 0 }
  return stack(c, o, spec)
}
