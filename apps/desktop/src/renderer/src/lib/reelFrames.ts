/**
 * Vox2 图文片的排版层：一镜 = 一张大画布上的几组（groups），每组按构图（frame）摆、按真宽量字，几组摆在画布上不同的地方，
 * 镜头按旁白在组之间摇过去（引擎 reel.js 的 BOARD / focusPlan）。底没写就配真实材质。
 *
 * ## 为什么改成这样
 *
 * 上一版（第三版）把「风格 ≠ 模板」理解成了「每镜换一种静态版式」：12 种构图都摆在画面里面、固定的几个坐标，
 * 没写底就配程序画的纯色底，纯字海报 / 特写 / 满版 / 俯拍还把运镜换成了匀速小推 —— 结果镜头没地方可去（只能原地小推）、
 * 底全是代码画的纯色、字的位置是写死的数字（竖屏里「股价不足 2 美元」一张卡就占了大半个画面，压到人像、推出画面）。
 * 用户原话：「现在为什么连那种平移镜头的效果都没有了」「人像被压着」「现在的背景都是代码生成的纯色背景了」。
 *
 * 教程里的做法（EarnEdits / Instagram / MagnatesMedia）是一张大桌面上摆几组东西，镜头按旁白一组一组摇过去，
 * 构图的变化来自**镜头怎么取景**，不是每一镜换一张海报。所以这里：
 * - 一组 = 一个主体 + 它的字（大字、标签、衬条），按构图在一个画面大小的格子里摆好；**字按引擎的真宽量**，放不下先折行、再缩字，
 *   缩到最小字号还放不下就报出来（make_reel_scene 退回，不落地）；
 * - 几组按方向（右 / 下 / 斜…）一格一格往外排，相邻两组隔开 1.3 个画面：镜头落在一组上时，别的组整个在画面外面，不会被切半截；
 * - 每组的时间：写了 say 按旁白，没写按字数排；组里的东西在镜头摇到那里时进场；
 * - 横屏竖屏各一套摆法（竖屏上下叠、横屏左右分）；
 * - 底没写就配真实材质照片（按配色档和构图挑，不和上一镜重样），程序画的底只在点名时用；
 * - 不再改运镜：镜头一律是聚焦跟拍（引擎按组取景）。
 *
 * 纯函数（量字靠调用方传进来的引擎函数），不碰 store / window；tmp-audit 的自检台直接打包进 Node 跑。
 */
import { REEL_FRAMES, REEL_MATERIAL_BGS, REEL_PROGRAM_BGS } from '../../../shared/reelScene'

type Raw = Record<string, unknown>

/** 量字 / 量贴纸用的引擎函数（reel.js 的同名导出；渲染层用真画布量，离线自检用估的） */
export type ReelLayoutEngine = {
  fitTextItem: (it: Raw, W: number, H: number, maxW: number, opts?: Raw) => { text: string; size: number; lines: number; width: number; fits: boolean; wrapped: boolean; shrunk: boolean }
  itemBox: (it: Raw, W: number, H: number) => { x: number; y: number; w: number; h: number }
  stickerSize: (it: Raw, W: number, H: number, img: null) => { w: number; h: number }
}

/** 一组的设置（make_reel_scene 的 shots[].groups[]，元件拍平进 items、带 __g） */
export type GroupMeta = {
  say?: string
  at?: number
  /** 这一组停多久（没写 say 时按它排；不写按字数） */
  sec?: number
  frame?: string
  side?: 'left' | 'right'
  view?: string
  place?: string
  z?: number
  ease?: string
  /** applySay 换算出来的开口时间（这一镜里的秒） */
  __at?: number
}

/** 排版要用到的镜头字段（reelSceneTools 的 Shot 是它的超集） */
export type FrameShot = {
  d: number
  bg: Raw
  cam: Raw
  trans: string
  /** 模型自己写了 trans（没写的 autoTransitions 轮着配） */
  transGiven?: boolean
  transAuto?: boolean
  whipDir?: string
  dir?: string
  /** 第六版：形状过渡的颜色（程序配色块圆盖时带上下一镜的底色） */
  transColor?: string
  items: Raw[]
  recipe?: string
  frame?: string
  side?: 'left' | 'right'
  /** 模型自己写了底 / 运镜 / 时长 */
  bgGiven?: boolean
  camGiven?: boolean
  dGiven?: boolean
  /** 一镜几组（元件带 __g = 第几组） */
  groups?: GroupMeta[]
}

export type GroupNote = { frame: string; auto: boolean; place?: string; at: number; items: number }
export type FrameNote = {
  /** 这一镜（单组）或第一组的构图：REEL_FRAMES 的 key；recipe = 配方自己排；custom = 元件位置全是手写的 */
  frame: string
  side?: 'left' | 'right'
  /** 程序挑的（没写 frame） */
  auto: boolean
  /** 按构图摆了几个元件 */
  placed: number
  /** 底：配的是什么、是不是程序挑的 */
  bg?: string
  bgAuto?: boolean
  /** 大画布：每组的构图、摆在上一组的哪边、第几秒摇到 */
  groups?: GroupNote[]
  /** 量字时折了行 / 缩了字的 */
  fits: string[]
}

/**
 * 排版时就能判定的问题：make_reel_scene 直接退回。
 * fit = 缩到最小字号也放不下（need / max 是要的宽和能给的宽，px）；time = 这一组开始得太晚、这一镜里没时间给它（need = 开始的秒、max = 镜长）。
 */
export type BoardIssue = { what: 'fit' | 'time'; block: true; shot: number; group?: number; item: number; kind: string; text: string; need: number; max: number }

export const FRAME_KEYS: ReadonlySet<string> = new Set(REEL_FRAMES.map((f) => f.key))
const FRAME_NAME: Record<string, string> = Object.fromEntries(REEL_FRAMES.map((f) => [f.key, f.name]))
export const frameName = (key: string): string => FRAME_NAME[key] ?? (key === 'recipe' ? '配方' : key === 'custom' ? '手写位置' : key)

/** 内容 → 1..99991 的种子（FNV-1a）：同样的镜头表同一套随机，换了文案 / 素材就换一套 */
export function contentSeed(value: unknown): number {
  const s = typeof value === 'string' ? value : JSON.stringify(value ?? '')
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return (h % 99991) + 1
}

const rnd = (seed: number, i: number, salt: number): number => {
  const x = Math.sin((seed % 100000) * 0.0001 + (i + 1) * 12.9898 + (salt + 1) * 78.233) * 43758.5453
  return x - Math.floor(x)
}
const r3 = (v: number): number => Math.round(v * 1000) / 1000
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const TAU_F = Math.PI * 2

const TEXTY = new Set(['label', 'band', 'tiles', 'sign', 'counter', 'badge'])
/** 自己有排版的大件：新闻卡、地图、图表、小图标组 —— 一组里没有贴纸时它们当主体（第六版：清单、线稿符号也是） */
const CARD_KINDS = new Set(['doc', 'map', 'bars', 'line', 'compare', 'icons', 'screen', 'checklist', 'symbol'])
/** 当「大字」摆的：title，和第六版的动态排版 phrase（一句话一块，按构图放在大字的位置） */
const HEAD_KINDS = new Set(['title', 'phrase'])
/** 模型没摆过的元件（x、y 都没写）才按构图摆 */
const free = (it: Raw): boolean => it.x === undefined && it.y === undefined
const textLen = (it: Raw): number => [...String(it.text ?? '').replace(/[|=~\s]/g, '')].length

/** 默认时长：跟着屏幕上的字数和元件数走（以前不写就是 3 秒，全片一样长、节奏是平的） */
export function autoShotSec(items: Raw[]): number {
  const chars = items.reduce((n, it) => n + textLen(it), 0)
  const sec = 1.8 + chars * 0.11 + Math.max(0, items.length - 2) * 0.3
  return Math.round(Math.min(4.8, Math.max(1.6, sec)) * 10) / 10
}

/** 一组要停多久：字数 + 镜头摇过来的那一下（第一组没有） */
export function groupSec(items: Raw[], first: boolean): number {
  return Math.round(Math.max(2.2, autoShotSec(items) + (first ? 0 : 0.7)) * 10) / 10
}

// ── 方向 ────────────────────────────────────────────────────────────

/** 相邻两组隔多远（画面数）：镜头落在一组上（哪怕往后让到 0.6 倍）时，邻组整个在画面外面 */
export const GROUP_STEP = 1.3
/** 后面几组的东西比组开始（镜头起步）晚多少秒进场：一记摇过去 1–1.8 秒，进场动画落在镜头快到的时候 */
export const PAN_LEAD = 0.5
const PLACE_VEC: Record<string, [number, number]> = {
  right: [1, 0],
  down: [0, 1],
  left: [-1, 0],
  up: [0, -1],
  downright: [1, 1],
  upright: [1, -1],
  downleft: [-1, 1],
  upleft: [-1, -1]
}
/** 不写 place 时轮着走：竖屏多往下摇、横屏多往右摇，中间插一记斜的 */
const AUTO_PLACES = { portrait: ['down', 'right', 'down', 'downright', 'right'], landscape: ['right', 'downright', 'right', 'down', 'right'] }

// ── 底 ─────────────────────────────────────────────────────────────

/** 没写底时按配色档轮着挑的真实材质（都是 REEL_MATERIAL_BGS 里的） */
const LOOK_MATERIALS: Record<string, string[]> = {
  scrapbook: ['kraft', 'cardboard', 'cork', 'paper', 'sky', 'linen'],
  crimson: ['velvet', 'leather', 'darkwood', 'blackmarble'],
  inkDoc: ['paper', 'concrete', 'plaster', 'crumple', 'linen', 'grid'],
  orangeChat: ['paper', 'cardboard', 'kraft', 'plaster'],
  luxe: ['blackmarble', 'leather', 'velvet', 'darkwood', 'marble'],
  vintage: ['kraft', 'crumple', 'linen', 'cardboard', 'darkwood', 'cork']
}
/**
 * 动态排版风（第六版）不写底时轮着配的影棚：白的为主，隔几镜一整屏强调色绿、偶尔一镜黑（参考片六条就是这三种轮着来）。
 * 底色一换，自动过渡就倾向用色块圆盖 / 收成圆点把颜色接过去（见 autoTransitions）。
 */
const KINETIC_BGS: ReadonlyArray<Raw> = [
  { kind: 'studio' },
  { kind: 'studio' },
  { kind: 'studio', tint: '#14c25a' },
  { kind: 'studio' },
  { kind: 'studio', tint: '#141414', edge: 0.3 },
  { kind: 'studio', tint: '#14c25a' }
]
/** 构图偏好的材质（在配色档那一组之前先试） */
const FRAME_MATERIALS: Record<string, string[]> = {
  flatlay: ['wood', 'darkwood', 'mat', 'cork'],
  grid: ['mat', 'wood', 'cork'],
  card: ['cork', 'wood', 'kraft'],
  macro: ['linen', 'velvet', 'marble'],
  type: ['plaster', 'concrete', 'blackmarble'],
  stage: ['darkwood', 'blackmarble', 'velvet'],
  fan: ['velvet', 'felt', 'mat', 'darkwood'],
  stack: ['wood', 'cork', 'darkwood', 'kraft'],
  orbit: ['darkwood', 'velvet', 'sky', 'blackmarble'],
  depth: ['concrete', 'plaster', 'darkwood', 'sky'],
  pinboard: ['cork', 'wood', 'kraft'],
  screen: ['darkwood', 'blackmarble', 'concrete'],
  collage: ['paper', 'kraft', 'cork', 'wood']
}

// ── 摆法 ────────────────────────────────────────────────────────────

type Ctx = {
  W: number
  H: number
  portrait: boolean
  /** 能摆东西的上下沿（画面高的比例）：顶留一点、底到字幕带上沿 */
  top: number
  bottom: number
  side: 'left' | 'right'
  seed: number
  salt: number
  engine: ReelLayoutEngine
  aspectOf: (asset: string) => number | undefined
  fits: string[]
  issues: BoardIssue[]
  shot: number
  group?: number
}

/** 字按真宽量：放不下先折行、再缩字；缩到最小也放不下记一条问题。只改没手写 size 的元件的字号 */
function fitText(it: Raw, maxWFrac: number, c: Ctx, index: number): void {
  // 动态排版自己按 w 等比缩（大小词一起缩，不折行 —— 折行会把排好的大小词拆散）：这里只告诉它这一栏多宽
  if (it.kind === 'phrase') {
    if (it.w === undefined) it.w = r3(clamp(maxWFrac, 0.3, 0.92))
    return
  }
  if (!(it.kind === 'title' || it.kind === 'label' || it.kind === 'band' || it.kind === 'sign')) return
  const maxW = c.W * maxWFrac
  const res = c.engine.fitTextItem(it, c.W, c.H, maxW)
  if (res.wrapped) it.text = res.text
  if (res.shrunk) it.size = r3(res.size)
  if (res.wrapped || res.shrunk) c.fits.push(`「${plain(it.text).slice(0, 10)}」${res.wrapped ? `折成 ${res.lines} 行` : ''}${res.wrapped && res.shrunk ? '、' : ''}${res.shrunk ? `字号缩到 ${r3(res.size)}` : ''}`)
  if (!res.fits) {
    c.issues.push({ what: 'fit', block: true, shot: c.shot, group: c.group, item: index, kind: String(it.kind), text: plain(it.text).slice(0, 14), need: Math.round(res.width), max: Math.round(maxW) })
  }
}
const plain = (v: unknown): string => String(v ?? '').replace(/==|~~/g, '').replace(/\|/g, '')

/** 一个元件摆上去有多高（画面高的比例） */
function heightOf(it: Raw, c: Ctx): number {
  if (it.kind === 'sticker') {
    const s = c.engine.stickerSize({ ...it, __aspect: c.aspectOf(String(it.asset ?? '')) }, c.W, c.H, null)
    // 照片卡外面一圈白边 + 卷角投影
    return (s.h * (it.frame === 'print' ? 1.09 : 1.02)) / c.H
  }
  const b = c.engine.itemBox(it, c.W, c.H)
  return b.h / c.H
}
function widthOf(it: Raw, c: Ctx): number {
  if (it.kind === 'sticker') return c.engine.stickerSize({ ...it, __aspect: c.aspectOf(String(it.asset ?? '')) }, c.W, c.H, null).w / c.W
  return c.engine.itemBox(it, c.W, c.H).w / c.W
}

/**
 * 竖着叠一列：元件从上到下、居中在 cx，上下沿 [y0, y1]，间距 gap（画面高的比例）。
 * 先按列宽量字（折行 / 缩字），再按真高叠；叠不下就先缩主体（贴纸 / 卡片）的高，还不下再按比例压间距。
 */
function column(entries: Raw[], cx: number, colW: number, y0: number, y1: number, gap: number, c: Ctx, idx: (it: Raw) => number): void {
  if (!entries.length) return
  for (const it of entries) {
    if (it.kind === 'title' || it.kind === 'label' || it.kind === 'band' || it.kind === 'sign' || it.kind === 'phrase') fitText(it, colW, c, idx(it))
    if (it.kind === 'band') it.align = 'center'
  }
  const span = Math.max(0.1, y1 - y0)
  const fixedH = (): number => entries.reduce((s, it) => s + (it.kind === 'sticker' || CARD_KINDS.has(String(it.kind)) ? 0 : heightOf(it, c)), 0)
  const bigs = entries.filter((it) => it.kind === 'sticker' || CARD_KINDS.has(String(it.kind)))
  // 主体能占的高：总高减掉字和间距，平均分给几个主体
  if (bigs.length) {
    const room = span - fixedH() - gap * (entries.length - 1)
    const each = clamp(room / bigs.length, 0.12, 0.7)
    for (const it of bigs) {
      if (it.kind === 'sticker') {
        if (it.maxH === undefined || Number(it.maxH) > each) it.maxH = r3(each)
        if (it.w === undefined) it.w = r3(Math.min(colW, 0.9))
      } else if (it.w === undefined) it.w = r3(Math.min(colW, it.kind === 'icons' ? colW : 0.86))
    }
  }
  let total = entries.reduce((s, it) => s + heightOf(it, c), 0)
  let g = gap
  if (total + g * (entries.length - 1) > span) g = Math.max(0.006, (span - total) / Math.max(1, entries.length - 1))
  total += g * (entries.length - 1)
  let y = y0 + Math.max(0, (span - total) / 2)
  for (const it of entries) {
    const h = heightOf(it, c)
    it.x = r3(cx)
    it.y = r3(y + h / 2)
    y += h + g
  }
}

/** 一组按构图摆（原地改元件的 x / y / w / maxH / size / text / layer）；返回摆了几个 */
function arrange(frame: string, items: Raw[], c: Ctx, idx: (it: Raw) => number): number {
  const freeItems = items.filter(free)
  if (!freeItems.length) return 0
  const subjects = freeItems.filter((it) => it.kind === 'sticker')
  const cards = freeItems.filter((it) => CARD_KINDS.has(String(it.kind)))
  const heads = freeItems.filter((it) => HEAD_KINDS.has(String(it.kind)))
  const texts = freeItems.filter((it) => TEXTY.has(String(it.kind)))
  const stamps = freeItems.filter((it) => it.kind === 'stamp')
  const P = c.portrait
  const top = c.top + 0.02
  const bottom = c.bottom - 0.015
  const gap = P ? 0.022 : 0.03
  const jx = (k: number, amp: number): number => (rnd(c.seed, c.salt * 13 + k, 21) * 2 - 1) * amp
  const sideX = (left: number, right: number): number => (c.side === 'left' ? left : right)
  const head = heads[0]
  const restHeads = heads.slice(1)
  const body = [...subjects, ...cards]
  // 物件默认在中景、字在前景（同层后写的盖先写的；不写层的话贴纸会盖住写在它前面的大字）
  for (const it of [...subjects, ...cards]) if (it.layer === undefined) it.layer = 'mid'
  const col = (list: Raw[], cx: number, colW: number, y0 = top, y1 = bottom): void => column(list.filter(Boolean), cx, colW, y0, y1, gap, c, idx)

  const stack = (headScale = 1): void => {
    if (head && headScale !== 1 && head.size === undefined) head.size = r3((P ? 0.085 : 0.1) * headScale)
    if (head && head.size === undefined && !P) head.size = 0.1
    // 两三个主体：一排并着放（竖屏两个一排、横屏三个一排），字照样上下
    if (body.length >= 2) {
      const n = body.length
      const per = P ? Math.min(2, n) : Math.min(3, n)
      const rows = Math.ceil(n / per)
      const span = P ? 0.84 : 0.7
      const w = (span - 0.04 * (per - 1)) / per
      const headH = head ? (fitText(head, P ? 0.86 : 0.8, c, idx(head)), heightOf(head, c)) : 0
      const textH = [...restHeads, ...texts].reduce((s, it) => (fitText(it, P ? 0.84 : 0.7, c, idx(it)), s + heightOf(it, c) + gap), 0)
      const room = bottom - top - headH - textH - gap * 2
      const rowH = clamp((room - gap * (rows - 1)) / rows, 0.12, 0.5)
      let y = top + (head ? headH + gap : 0)
      if (head) {
        head.x = 0.5
        head.y = r3(top + headH / 2)
      }
      body.forEach((it, k) => {
        const r = Math.floor(k / per)
        const inRow = Math.min(per, n - r * per)
        const ci = k % per
        if (it.kind === 'sticker') {
          if (it.w === undefined) it.w = r3(w)
          if (it.maxH === undefined) it.maxH = r3(rowH)
        } else if (it.w === undefined) it.w = r3(w)
        it.x = r3(0.5 + (ci - (inRow - 1) / 2) * (w + 0.04))
        it.y = r3(y + r * (rowH + gap) + rowH / 2)
      })
      y += rows * rowH + (rows - 1) * gap + gap
      col([...restHeads, ...texts], 0.5, P ? 0.84 : 0.7, y, bottom)
      return
    }
    col([head, ...body, ...restHeads, ...texts] as Raw[], r3(0.5 + jx(1, 0.02)), P ? 0.86 : 0.74)
  }

  const sideBySide = (): boolean => {
    const subj = body[0]
    if (!subj) return false
    const colW = P ? 0.44 : 0.5
    const sx = sideX(P ? 0.29 : 0.3, P ? 0.71 : 0.7)
    const tx = sideX(P ? 0.74 : 0.69, P ? 0.26 : 0.31)
    // 字要装得进这一栏（折行 / 缩字以后）；装不下改上下叠
    const colItems = [head, ...restHeads, ...texts].filter(Boolean) as Raw[]
    const probe = colItems.map((it) => ({ ...it }))
    const local: BoardIssue[] = []
    const cc: Ctx = { ...c, issues: local, fits: [] }
    for (const it of probe) fitText(it, colW, cc, 0)
    if (local.length) return false
    if (subj.kind === 'sticker') {
      if (subj.w === undefined) subj.w = P ? 0.46 : 0.36
      if (subj.maxH === undefined) subj.maxH = r3(Math.min(P ? 0.5 : 0.7, bottom - top))
    } else if (subj.w === undefined) subj.w = P ? 0.5 : 0.46
    subj.x = r3(sx)
    subj.y = r3((top + bottom) / 2 + jx(2, 0.02))
    for (const extra of body.slice(1)) colItems.push(extra)
    col(colItems, r3(tx), colW)
    return true
  }

  switch (frame) {
    case 'side':
      if (!sideBySide()) stack()
      break
    case 'low':
      stack(1.3)
      break
    case 'behind': {
      const subj = body[0]
      if (!head || !subj) {
        stack()
        break
      }
      // 大字在中景、物件在前景：物件站在字前面挡住一截（字至少露出大半）
      if (head.size === undefined) head.size = P ? 0.15 : 0.2
      head.layer = 'mid'
      fitText(head, 0.9, c, idx(head))
      subj.layer = 'fg'
      if (subj.kind === 'sticker') {
        if (subj.w === undefined) subj.w = P ? 0.6 : 0.4
        if (subj.maxH === undefined) subj.maxH = P ? 0.5 : 0.62
      }
      const hh = heightOf(head, c)
      const sh = heightOf(subj, c)
      const restH = [...restHeads, ...texts].reduce((s, it) => (fitText(it, P ? 0.84 : 0.7, c, idx(it)), s + heightOf(it, c) + gap), 0)
      const span = bottom - top
      /**
       * 物件从字的七成高处开始挡：大字的外框上下还有描边 / 厚度那一圈，字形本身只占中间一段 ——
       * 按 0.55 挡，真机里「1969」只露出上面四成多，读不出来了。
       */
      const show = 0.7
      const y0 = top + Math.max(0, (span - (hh * show + sh + restH)) / 2)
      head.x = 0.5
      head.y = r3(y0 + hh / 2)
      subj.x = r3(0.5 + jx(3, 0.03))
      subj.y = r3(y0 + hh * show + sh / 2)
      col([...restHeads, ...texts, ...body.slice(1)], 0.5, P ? 0.84 : 0.7, y0 + hh * show + sh + gap, bottom)
      break
    }
    case 'macro': {
      const subj = body[0]
      if (!subj) {
        stack()
        break
      }
      if (subj.kind === 'sticker') {
        if (subj.w === undefined) subj.w = P ? 0.86 : 0.52
        if (subj.maxH === undefined) subj.maxH = P ? 0.56 : 0.72
        if (subj.rot === undefined) subj.rot = r3(jx(4, 4))
      }
      if (P) {
        if (head && head.size === undefined) head.size = 0.06
        col([head, subj, ...restHeads, ...texts, ...body.slice(1)] as Raw[], 0.5, 0.86)
      } else {
        subj.x = r3(sideX(0.38, 0.62))
        subj.y = r3((top + bottom) / 2)
        if (head && head.size === undefined) head.size = 0.07
        col([head, ...restHeads, ...texts, ...body.slice(1)] as Raw[], r3(sideX(0.82, 0.18)), 0.3)
      }
      break
    }
    case 'full': {
      // 底图就是画面：大字缩到角上，标签在下三分之一
      if (head) {
        if (head.size === undefined) head.size = P ? 0.062 : 0.075
        head.align = c.side === 'left' ? 'left' : 'right'
        fitText(head, 0.8, c, idx(head))
        head.x = r3(sideX(0.08, 0.92))
        head.y = r3(top + heightOf(head, c) / 2 + 0.01)
      }
      for (const it of body) {
        if (it.kind === 'sticker' && it.w === undefined) it.w = P ? 0.34 : 0.24
        if (it.kind === 'sticker' && it.maxH === undefined) it.maxH = 0.3
      }
      const lower = [...body, ...restHeads, ...texts]
      col(lower, 0.5, P ? 0.82 : 0.6, top + (bottom - top) * 0.5, bottom)
      break
    }
    case 'type': {
      if (head && head.size === undefined) head.size = P ? 0.12 : 0.15
      for (const it of body) {
        if (it.kind === 'sticker' && it.w === undefined) it.w = P ? 0.3 : 0.2
        if (it.kind === 'sticker' && it.maxH === undefined) it.maxH = 0.22
      }
      col([...body, head, ...restHeads, ...texts] as Raw[], 0.5, 0.88)
      break
    }
    case 'flatlay': {
      // 俯拍桌面：几样东西散开、各带一点角度，标题在上、字在下（按真高留出上下两块）
      const headH = head ? (fitText(head, 0.84, c, idx(head)), heightOf(head, c)) : 0
      const lowH = [...restHeads, ...texts].reduce((s, it) => (fitText(it, P ? 0.8 : 0.6, c, idx(it)), s + heightOf(it, c) + gap), 0)
      const y0 = top + (head ? headH + gap : 0)
      const y1 = bottom - lowH
      const n = Math.max(1, body.length)
      const cols = P ? (n <= 2 ? n : 2) : Math.min(3, n)
      const rows = Math.ceil(n / cols)
      const cw = (P ? 0.84 : 0.72) / cols
      const rh = Math.max(0.12, (y1 - y0) / rows)
      body.forEach((it, k) => {
        const r = Math.floor(k / cols)
        const ci = k % cols
        const inRow = Math.min(cols, n - r * cols)
        if (it.kind === 'sticker') {
          if (it.w === undefined) it.w = r3(cw * 0.9)
          if (it.maxH === undefined) it.maxH = r3(rh * 0.86)
          if (it.rot === undefined) it.rot = r3(jx(10 + k, 12))
        } else if (it.w === undefined) it.w = r3(cw * 0.9)
        it.x = r3(0.5 + (ci - (inRow - 1) / 2) * cw + jx(20 + k, cw * 0.06))
        it.y = r3(y0 + rh * (r + 0.5) + jx(30 + k, rh * 0.05))
      })
      if (head) {
        head.x = 0.5
        head.y = r3(top + headH / 2)
      }
      col([...restHeads, ...texts], 0.5, P ? 0.8 : 0.6, y1, bottom)
      break
    }
    case 'grid':
      stack()
      // 排列：一个一个落下来（没写 delay / say 的才排）
      body.forEach((it, k) => {
        if (it.__rel === undefined && it.__abs === undefined) it.__rel = r3(0.15 + 0.3 * k)
      })
      break
    case 'stage': {
      /**
       * 站在光里：字都在上面，主体在最下面、底边落在 0.74 一线。
       * 以前先按上中下叠好再把主体往下挪，挪下去正好坐在下面那条衬条上（真机里「锐龙翻身」整条压在芯片中间）。
       */
      const subj = body[0]
      if (body.length !== 1 || !subj) {
        stack()
        break
      }
      col([head, ...restHeads, ...texts, subj] as Raw[], r3(0.5 + jx(1, 0.02)), P ? 0.86 : 0.74)
      if (subj.kind === 'sticker') {
        const h = heightOf(subj, c)
        const want = clamp(0.74 - h / 2, top + h / 2, bottom - h / 2)
        if (Number(subj.y) < want) subj.y = r3(want)
      }
      break
    }
    case 'fan': {
      // 扇形铺开：三到七张卡 / 钱 / 票据捏着下沿铺开。标题在上、说明在下，中间留给扇子。
      if (body.length < 3) {
        stack()
        break
      }
      const headH = head ? (fitText(head, 0.86, c, idx(head)), heightOf(head, c)) : 0
      const low = [...restHeads, ...texts]
      const lowH = low.reduce((s, it) => (fitText(it, P ? 0.82 : 0.58, c, idx(it)), s + heightOf(it, c) + gap), 0)
      const y0 = top + (head ? headH + gap : 0)
      const y1 = bottom - lowH - (low.length ? gap : 0)
      const n = body.length
      const mid = (n - 1) / 2
      const span = P ? 0.68 : 0.62
      const ww = P ? clamp(0.42 - Math.max(0, n - 4) * 0.035, 0.27, 0.42) : clamp(0.27 - Math.max(0, n - 5) * 0.02, 0.18, 0.27)
      const baseY = y0 + (y1 - y0) * 0.54
      body.forEach((it, k) => {
        const q = (k - mid) / Math.max(1, mid)
        if (it.kind === 'sticker') {
          if (it.w === undefined) it.w = r3(ww)
          if (it.maxH === undefined) it.maxH = r3(Math.max(0.18, (y1 - y0) * 0.72))
        } else if (it.w === undefined) it.w = r3(ww)
        it.x = r3(0.5 + q * span * 0.5)
        it.y = r3(baseY + Math.abs(q) * (P ? 0.055 : 0.08))
        if (it.rot === undefined) it.rot = r3(q * (P ? 19 : 15) + jx(50 + k, 2))
        if (it.z === undefined) it.z = r3(0.94 + (1 - Math.abs(q)) * 0.12)
        if (it.__rel === undefined && it.__abs === undefined) it.__rel = r3(0.06 + k * 0.1)
      })
      if (head) {
        head.x = 0.5
        head.y = r3(top + headH / 2)
      }
      col(low, 0.5, P ? 0.82 : 0.58, y1 + gap, bottom)
      break
    }
    case 'stack': {
      // 叠放：同一摞里的东西故意重叠，后写的压在上面；位置、角度和大小只错一点。
      if (body.length < 2) {
        stack()
        break
      }
      const headH = head ? (fitText(head, 0.86, c, idx(head)), heightOf(head, c)) : 0
      const low = [...restHeads, ...texts]
      const lowH = low.reduce((s, it) => (fitText(it, P ? 0.82 : 0.42, c, idx(it)), s + heightOf(it, c) + gap), 0)
      const y0 = top + (head ? headH + gap : 0)
      const y1 = bottom - lowH - (low.length ? gap : 0)
      const n = body.length
      body.forEach((it, k) => {
        const q = n === 1 ? 1 : k / (n - 1)
        const ww = (P ? 0.62 : 0.4) * (0.9 + q * 0.1)
        if (it.kind === 'sticker') {
          if (it.w === undefined) it.w = r3(ww)
          if (it.maxH === undefined) it.maxH = r3(Math.max(0.2, (y1 - y0) * 0.78))
          if (it.frame === 'print' && it.tape === undefined) it.tape = k === n - 1 ? 'top' : 'none'
        } else if (it.w === undefined) it.w = r3(ww)
        it.x = r3(0.5 + (k - (n - 1) / 2) * (P ? 0.025 : 0.035) + jx(60 + k, 0.012))
        it.y = r3((y0 + y1) / 2 + (k - (n - 1) / 2) * (P ? 0.018 : 0.025))
        if (it.rot === undefined) it.rot = r3((k - (n - 1) / 2) * 3.5 + jx(70 + k, 2.5))
        if (it.z === undefined) it.z = r3(0.9 + q * 0.18)
        if (it.__rel === undefined && it.__abs === undefined) it.__rel = r3(k * 0.16)
      })
      if (head) {
        head.x = 0.5
        head.y = r3(top + headH / 2)
      }
      col(low, P ? 0.5 : sideX(0.76, 0.24), P ? 0.82 : 0.38, y1 + gap, bottom)
      break
    }
    case 'orbit': {
      // 环绕：第一个是主角，其余缩小后绕一圈；远半圈 z 小、近半圈 z 大。
      if (body.length < 3) {
        stack()
        break
      }
      const headH = head ? (fitText(head, 0.86, c, idx(head)), heightOf(head, c)) : 0
      const low = [...restHeads, ...texts]
      const lowH = low.reduce((s, it) => (fitText(it, P ? 0.82 : 0.55, c, idx(it)), s + heightOf(it, c) + gap), 0)
      const y0 = top + (head ? headH + gap : 0)
      const y1 = bottom - lowH - (low.length ? gap : 0)
      const cy = (y0 + y1) / 2
      const center = body[0] as Raw
      if (center.kind === 'sticker') {
        if (center.w === undefined) center.w = P ? 0.42 : 0.28
        if (center.maxH === undefined) center.maxH = r3((y1 - y0) * 0.58)
      } else if (center.w === undefined) center.w = P ? 0.46 : 0.32
      center.x = 0.5
      center.y = r3(cy)
      if (center.z === undefined) center.z = 1.06
      body.slice(1).forEach((it, j) => {
        const n = body.length - 1
        const a = -Math.PI / 2 + (TAU_F * j) / n
        const zz = Math.sin(a)
        const ww = (P ? 0.23 : 0.17) * (1 + 0.12 * zz)
        if (it.kind === 'sticker') {
          if (it.w === undefined) it.w = r3(ww)
          if (it.maxH === undefined) it.maxH = r3((y1 - y0) * 0.3)
        } else if (it.w === undefined) it.w = r3(ww)
        it.x = r3(0.5 + Math.cos(a) * (P ? 0.31 : 0.29))
        it.y = r3(cy + Math.sin(a) * (y1 - y0) * 0.34)
        if (it.rot === undefined) it.rot = r3(Math.cos(a) * 7)
        if (it.z === undefined) it.z = r3(0.86 + (zz + 1) * 0.14)
        if (it.__rel === undefined && it.__abs === undefined) it.__rel = r3(0.18 + j * 0.1)
      })
      if (head) {
        head.x = 0.5
        head.y = r3(top + headH / 2)
      }
      col(low, 0.5, P ? 0.82 : 0.55, y1 + gap, bottom)
      break
    }
    case 'depth': {
      // 纵深队列：远的在上面 / 对角线另一头，越到前面越大、z 越高。镜头一推一摇会一层层擦过去。
      if (body.length < 2) {
        stack()
        break
      }
      const headH = head ? (fitText(head, P ? 0.68 : 0.42, c, idx(head)), heightOf(head, c)) : 0
      const low = [...restHeads, ...texts]
      const lowH = low.reduce((s, it) => (fitText(it, P ? 0.72 : 0.42, c, idx(it)), s + heightOf(it, c) + gap), 0)
      const y0 = top + (head ? headH * 0.65 : 0)
      const y1 = bottom - lowH - (low.length ? gap : 0)
      const side = c.side === 'left' ? -1 : 1
      body.forEach((it, k) => {
        const q = body.length === 1 ? 1 : k / (body.length - 1)
        const ww = lerp(P ? 0.2 : 0.14, P ? 0.54 : 0.38, q)
        if (it.kind === 'sticker') {
          if (it.w === undefined) it.w = r3(ww)
          if (it.maxH === undefined) it.maxH = r3(lerp(0.16, Math.max(0.25, (y1 - y0) * 0.55), q))
        } else if (it.w === undefined) it.w = r3(ww)
        it.x = r3(0.5 + side * lerp(-0.24, 0.2, q))
        it.y = r3(lerp(y0 + 0.09, y1 - 0.1, q))
        if (it.rot === undefined) it.rot = r3(side * lerp(-8, 5, q) + jx(80 + k, 2))
        if (it.z === undefined) it.z = r3(lerp(0.72, 1.38, q))
        if (it.__rel === undefined && it.__abs === undefined) it.__rel = r3(0.06 + k * 0.13)
      })
      if (head) {
        head.align = c.side === 'left' ? 'right' : 'left'
        head.x = c.side === 'left' ? 0.92 : 0.08
        head.y = r3(top + headH / 2)
      }
      col(low, c.side === 'left' ? 0.72 : 0.28, P ? 0.55 : 0.38, y1 + gap, bottom)
      break
    }
    case 'pinboard': {
      // 调查板：两三列大小不一的照片 / 文件，钉在软木板上；圈注和箭头由调用方照常叠在上面。
      if (body.length < 2) {
        for (const it of subjects) {
          if (it.frame === undefined) it.frame = 'print'
          if (it.pin === undefined) it.pin = true
        }
        stack()
        break
      }
      const headH = head ? (fitText(head, 0.84, c, idx(head)), heightOf(head, c)) : 0
      const low = [...restHeads, ...texts]
      const lowH = low.reduce((s, it) => (fitText(it, P ? 0.82 : 0.55, c, idx(it)), s + heightOf(it, c) + gap), 0)
      const y0 = top + (head ? headH + gap : 0)
      const y1 = bottom - lowH - (low.length ? gap : 0)
      const n = body.length
      const cols = P ? 2 : Math.min(3, n)
      const rows = Math.ceil(n / cols)
      const cw = (P ? 0.82 : 0.72) / cols
      const rh = (y1 - y0) / rows
      body.forEach((it, k) => {
        const r = Math.floor(k / cols)
        const ci = k % cols
        const inRow = Math.min(cols, n - r * cols)
        if (it.kind === 'sticker') {
          if (it.frame === undefined) it.frame = 'print'
          if (it.pin === undefined) it.pin = k % 3 === 0 ? (k % 2 ? '#2a6fbb' : '#c92d2d') : true
          if (it.tape === undefined) it.tape = 'none'
          if (it.w === undefined) it.w = r3(cw * (0.78 + 0.12 * rnd(c.seed, c.salt + k, 84)))
          if (it.maxH === undefined) it.maxH = r3(rh * 0.78)
        } else if (it.w === undefined) it.w = r3(cw * 0.86)
        it.x = r3(0.5 + (ci - (inRow - 1) / 2) * cw + jx(90 + k, cw * 0.07))
        it.y = r3(y0 + rh * (r + 0.5) + jx(100 + k, rh * 0.06))
        if (it.rot === undefined) it.rot = r3(jx(110 + k, 7))
        if (it.__rel === undefined && it.__abs === undefined) it.__rel = r3(0.08 + k * 0.13)
      })
      if (head) {
        head.align = c.side === 'left' ? 'left' : 'right'
        head.x = c.side === 'left' ? 0.08 : 0.92
        head.y = r3(top + headH / 2)
      }
      col(low, 0.5, P ? 0.82 : 0.55, y1 + gap, bottom)
      break
    }
    case 'screen': {
      // 设备主屏：设备占主位，别的贴纸 / 标签从屏幕边上探进来。
      const device = body.find((it) => it.kind === 'screen')
      if (!device) {
        stack()
        break
      }
      const headH = head ? (fitText(head, 0.84, c, idx(head)), heightOf(head, c)) : 0
      const low = [...restHeads, ...texts]
      const lowH = low.reduce((s, it) => (fitText(it, P ? 0.82 : 0.42, c, idx(it)), s + heightOf(it, c) + gap), 0)
      const y0 = top + (head ? headH + gap : 0)
      const y1 = bottom - lowH - (low.length ? gap : 0)
      if (device.w === undefined) device.w = P ? 0.78 : 0.6
      device.x = 0.5
      device.y = r3((y0 + y1) / 2)
      device.layer = 'mid'
      const extras = body.filter((it) => it !== device)
      extras.forEach((it, k) => {
        const side = k % 2 ? 1 : -1
        const row = Math.floor(k / 2)
        if (it.kind === 'sticker') {
          if (it.w === undefined) it.w = P ? 0.24 : 0.17
          if (it.maxH === undefined) it.maxH = 0.2
        } else if (it.w === undefined) it.w = P ? 0.27 : 0.2
        it.x = r3(0.5 + side * (P ? 0.34 : 0.38))
        it.y = r3(clamp((y0 + y1) / 2 + (row - (extras.length - 2) / 4) * (P ? 0.22 : 0.26), y0 + 0.08, y1 - 0.08))
        if (it.rot === undefined) it.rot = side * (4 + row * 2)
        it.z = it.z === undefined ? 1.18 : it.z
        it.layer = it.layer ?? 'fg'
        if (it.__rel === undefined && it.__abs === undefined) it.__rel = r3(0.25 + k * 0.13)
      })
      if (head) {
        head.x = 0.5
        head.y = r3(top + headH / 2)
      }
      col(low, P ? 0.5 : sideX(0.78, 0.22), P ? 0.82 : 0.4, y1 + gap, bottom)
      break
    }
    case 'collage': {
      // 密集拼贴：一个大焦点 + 几个从角上探进来的小图，不对称、有重叠；大字仍留一块能读的地方。
      if (body.length < 2) {
        stack()
        break
      }
      const headH = head ? (fitText(head, P ? 0.72 : 0.42, c, idx(head)), heightOf(head, c)) : 0
      const low = [...restHeads, ...texts]
      const lowH = low.reduce((s, it) => (fitText(it, P ? 0.72 : 0.4, c, idx(it)), s + heightOf(it, c) + gap), 0)
      const y0 = top + (head ? headH * 0.6 : 0)
      const y1 = bottom - lowH - (low.length ? gap : 0)
      const posP: Array<[number, number, number, number]> = [
        [0.43, 0.5, 0.6, -4],
        [0.77, 0.3, 0.3, 7],
        [0.75, 0.66, 0.28, -7],
        [0.22, 0.72, 0.3, 8],
        [0.2, 0.3, 0.25, -9],
        [0.52, 0.78, 0.25, 5]
      ]
      const posL: Array<[number, number, number, number]> = [
        [0.42, 0.52, 0.43, -3],
        [0.76, 0.3, 0.24, 7],
        [0.78, 0.7, 0.23, -6],
        [0.2, 0.7, 0.24, 8],
        [0.18, 0.31, 0.21, -8],
        [0.55, 0.78, 0.2, 5]
      ]
      const pos = P ? posP : posL
      // 第 7 张起先填前六个槽之间的空当（上中、左右两侧、下面两角、上面两角），不贴着已有的槽叠成一团
      const gapP: Array<[number, number, number, number]> = [
        [0.5, 0.1, 0.2, 6],
        [0.87, 0.48, 0.18, -8],
        [0.13, 0.5, 0.18, 9],
        [0.84, 0.92, 0.18, -5],
        [0.17, 0.94, 0.18, 7],
        [0.87, 0.08, 0.16, -6],
        [0.13, 0.08, 0.16, 8]
      ]
      const gapL: Array<[number, number, number, number]> = [
        [0.5, 0.1, 0.15, 6],
        [0.91, 0.5, 0.14, -8],
        [0.09, 0.5, 0.14, 9],
        [0.86, 0.92, 0.14, -5],
        [0.3, 0.94, 0.14, 7],
        [0.92, 0.1, 0.12, -6],
        [0.08, 0.1, 0.12, 8]
      ]
      const gaps = P ? gapP : gapL
      body.forEach((it, k) => {
        let v: [number, number, number, number]
        if (k < pos.length) v = pos[k] as [number, number, number, number]
        else if (k < pos.length + gaps.length) v = gaps[k - pos.length] as [number, number, number, number]
        else {
          // 空当也用完了：沿外圈继续排唯一槽位，不复用第 1 张的位置；数量越多图越小。
          const extra = k - pos.length - gaps.length
          const m = Math.max(1, body.length - pos.length - gaps.length)
          const a = -Math.PI / 2 + (TAU_F * extra) / m + (P ? 0.18 : 0.1)
          v = [0.5 + Math.cos(a) * (P ? 0.35 : 0.4), 0.52 + Math.sin(a) * 0.38, P ? 0.16 : 0.12, (extra % 2 ? 1 : -1) * (7 + (extra % 3) * 2)]
        }
        const yy = y0 + v[1] * (y1 - y0)
        if (it.kind === 'sticker') {
          if (it.w === undefined) it.w = v[2]
          if (it.maxH === undefined) it.maxH = r3((y1 - y0) * (k === 0 ? 0.68 : 0.36))
          if (it.frame === 'print' && it.tape === undefined) it.tape = k % 2 ? 'corners' : 'top'
        } else if (it.w === undefined) it.w = v[2]
        it.x = r3(v[0] + jx(120 + k, 0.015))
        it.y = r3(yy + jx(130 + k, 0.012))
        if (it.rot === undefined) it.rot = r3(v[3] + jx(140 + k, 2))
        if (it.z === undefined) it.z = r3(k === 0 ? 0.98 : 1.06 + (k % 2) * 0.08)
        if (it.__rel === undefined && it.__abs === undefined) it.__rel = r3(k * 0.11)
      })
      if (head) {
        head.align = c.side === 'left' ? 'left' : 'right'
        head.x = c.side === 'left' ? 0.07 : 0.93
        head.y = r3(top + headH / 2)
        head.layer = 'fg'
      }
      col(low, c.side === 'left' ? 0.72 : 0.28, P ? 0.62 : 0.36, y1 + gap, bottom)
      break
    }
    case 'card': {
      for (const it of subjects) {
        if (it.frame === undefined) it.frame = 'print'
        if (it.tape === undefined) it.tape = 'top'
        if (it.rot === undefined) it.rot = r3(jx(5, 3))
        if (it.w === undefined) it.w = P ? 0.72 : 0.42
      }
      stack()
      break
    }
    default:
      // hero / split：上大字、中主体、下字
      stack()
  }
  // 印章：斜盖在主体的右上角（主体是人像时别压在脸上 —— 排版检查会查）
  const subj = body[0]
  stamps.forEach((it, k) => {
    if (subj && typeof subj.x === 'number' && typeof subj.y === 'number') {
      const w = widthOf(subj, c)
      const h = heightOf(subj, c)
      it.x = r3(clamp(Number(subj.x) + w * 0.38, 0.12, 0.88))
      it.y = r3(clamp(Number(subj.y) + h * (0.3 + 0.12 * k), top + 0.04, bottom - 0.04))
    } else {
      it.x = 0.5
      it.y = r3(clamp(bottom - 0.08 - 0.08 * k, top, bottom))
    }
  })
  return freeItems.length
}

/** 按内容挑候选构图（没写 frame 时）：不和上一组 / 上一镜重样，用得少的优先 */
function candidates(items: Raw[], portrait: boolean, hasPhotoBg: boolean): string[] {
  const stickers = items.filter((it) => it.kind === 'sticker')
  const titles = items.filter((it) => HEAD_KINDS.has(String(it.kind)))
  const texts = items.filter((it) => TEXTY.has(String(it.kind)))
  const cards = items.filter((it) => CARD_KINDS.has(String(it.kind)))
  const screens = items.filter((it) => it.kind === 'screen')
  const bodies = stickers.length + cards.length
  if (!items.some(free)) return ['custom']
  if (screens.length) return bodies >= 3 ? ['screen', 'collage', 'orbit'] : ['screen', portrait ? 'hero' : 'side']
  if (!stickers.length && !cards.length) return hasPhotoBg ? ['full', 'type'] : ['type']
  if (!stickers.length) return cards.length >= 3 ? ['pinboard', 'collage', 'grid'] : portrait ? ['hero', 'low', 'stack'] : ['side', 'hero', 'stack']
  if (bodies >= 5) return ['collage', 'fan', 'pinboard', 'orbit', 'flatlay', 'grid']
  if (bodies === 4) return ['fan', 'collage', 'orbit', 'pinboard', 'flatlay', 'grid']
  if (bodies === 3) return ['fan', 'orbit', 'collage', 'flatlay', 'grid', 'depth']
  if (bodies === 2) return ['stack', 'depth', 'grid', 'collage', 'hero', 'flatlay']
  const out = portrait ? ['hero', 'side', 'low', 'card', 'stage'] : ['side', 'hero', 'card', 'stage']
  if (titles.length) out.push('behind')
  if (titles.length <= 1 && texts.length <= 1) out.push('macro')
  if (hasPhotoBg) out.push('full')
  if (stickers.some((it) => it.frame === 'print')) return ['card', 'pinboard', 'stack', ...out.filter((f) => f !== 'card')]
  return out
}

/**
 * 给整个镜头表排版（原地改 shots）：
 * - 一镜几组（groups）：每组按构图摆好、量好字，按方向一格一格往外排（隔 GROUP_STEP 个画面），元件带上 group，
 *   时间按 say / at / 字数排，镜头上写 groups（每组的取景、远近）交给引擎；
 * - 一镜只有 items：元件都在画面里的当一组（镜头整组取景）；有摆在画外的（「镜头摇过去找它」那种手写）照老口径不动；
 * - 没写底就配真实材质（按配色档 + 构图，不和上一镜重样），程序画的底只有点名才用。
 * 返回每镜的说明和「放不下」的问题（make_reel_scene 有问题就退回）。
 */
export function layoutBoards(
  shots: FrameShot[],
  seed: number,
  opts: {
    engine: ReelLayoutEngine
    /** 素材名 → 高 / 宽（抠图时量的） */
    aspectOf?: (asset: string) => number | undefined
    width: number
    height: number
    /** 安全区（画面高的比例）：顶 / 字幕带上沿 */
    safeTop?: number
    safeBottom?: number
    look?: string
    /** 声明了、但没用在贴纸 / 新闻卡上的图片（满版场景没写底时用它们当底） */
    sparePhotos?: string[]
  }
): { notes: FrameNote[]; issues: BoardIssue[] } {
  const W = opts.width
  const H = opts.height
  const portrait = W / Math.max(1, H) < 1
  const aspectOf = opts.aspectOf ?? (() => undefined)
  const safeTop = opts.safeTop ?? 0.05
  const safeBottom = opts.safeBottom ?? 0.95
  const notes: FrameNote[] = []
  const issues: BoardIssue[] = []
  const used = new Map<string, number>()
  const spare = [...(opts.sparePhotos ?? [])]
  let prevFrame = ''
  let prevBg = ''
  let lastSide: 'left' | 'right' = rnd(seed, 0, 3) < 0.5 ? 'right' : 'left'
  const pickFrame = (list: string[], nextFixed: string | undefined, salt: number): string => {
    if (list.length === 1) return list[0] as string
    const pool = list.filter((f) => f !== prevFrame && f !== nextFixed)
    const scored = (pool.length ? pool : list).map((f, k) => ({ f, score: (used.get(f) ?? 0) + rnd(seed, salt * 17 + k, 9) * 0.9 }))
    scored.sort((a, b) => a.score - b.score)
    return (scored[0] as { f: string }).f
  }

  shots.forEach((shot, si) => {
    const fits: string[] = []
    const groupsMeta = Array.isArray(shot.groups) && shot.groups.length ? shot.groups : null
    const photoBg = Boolean(shot.bgGiven && shot.bg.kind === 'asset')
    const ctxBase = (group: number | undefined, side: 'left' | 'right', salt: number): Ctx => ({
      W, H, portrait, top: safeTop, bottom: safeBottom, side, seed, salt, engine: opts.engine, aspectOf, fits, issues, shot: si, group
    })
    const idxOf = (it: Raw): number => shot.items.indexOf(it)
    const note: FrameNote = { frame: '', auto: false, placed: 0, fits }

    if (groupsMeta) {
      // ── 大画布：几组 ──
      const n = groupsMeta.length
      const members = groupsMeta.map((_, g) => shot.items.filter((it) => it.__g === g))
      // ① 每组的构图 + 摆位置（格子里的坐标 0–1）
      const frames: string[] = []
      members.forEach((items, g) => {
        const meta = groupsMeta[g] as GroupMeta
        let frame = meta.frame && FRAME_KEYS.has(meta.frame) ? meta.frame : ''
        const auto = !frame
        if (!frame) frame = pickFrame(candidates(items, portrait, photoBg), groupsMeta[g + 1]?.frame, si * 31 + g)
        const side: 'left' | 'right' = meta.side ?? (lastSide === 'left' ? 'right' : 'left')
        if (['side', 'macro', 'full'].includes(frame)) lastSide = side
        const placed = frame === 'custom' ? 0 : arrange(frame, items, ctxBase(g, side, si * 7 + g), idxOf)
        note.placed += placed
        frames.push(frame)
        used.set(frame, (used.get(frame) ?? 0) + 1)
        prevFrame = frame
          ; (meta as Raw).__frame = frame
          ; (meta as Raw).__auto = auto
      })
      // ② 每组摆在画布的哪一格：按 place 一格一格往外走（隔 GROUP_STEP 个画面）
      const auto = portrait ? AUTO_PLACES.portrait : AUTO_PLACES.landscape
      let cx = 0
      let cy = 0
      const cells: Array<[number, number]> = [[0, 0]]
      const taken = new Set(['0,0'])
      for (let g = 1; g < n; g += 1) {
        const meta = groupsMeta[g] as GroupMeta
        let place = meta.place && PLACE_VEC[meta.place] ? meta.place : (auto[(g - 1 + (seed % 2)) % auto.length] as string)
        let v = PLACE_VEC[place] as [number, number]
        // 别摆回已经有组的格子（手写的 place 绕回去了就顺着往右 / 往下让）
        let guard = 0
        while (taken.has(`${cx + v[0]},${cy + v[1]}`) && guard < 6) {
          place = portrait ? 'down' : 'right'
          v = PLACE_VEC[place] as [number, number]
          cx += v[0]
          cy += v[1]
          guard += 1
        }
        cx += v[0]
        cy += v[1]
        taken.add(`${cx},${cy}`)
        cells.push([cx, cy])
          ; (meta as Raw).__place = place
      }
      // ③ 时间：say / at 给了的按它，没给的按字数接着排；镜头上没写 d 的按排出来的总长
      const starts: number[] = []
      let t = 0
      const timed = (meta: GroupMeta): number | undefined => (typeof meta.__at === 'number' ? meta.__at : typeof meta.at === 'number' ? meta.at : undefined)
      members.forEach((items, g) => {
        const meta = groupsMeta[g] as GroupMeta
        const given = timed(meta)
        const s = given !== undefined ? Math.max(0, given) : g === 0 ? 0 : t
        starts.push(Math.round(s * 100) / 100)
        t = s + (typeof meta.sec === 'number' && meta.sec > 0 ? meta.sec : groupSec(items, g === 0))
      })
      if (!shot.dGiven) shot.d = Math.round(Math.max(t, (starts[starts.length - 1] ?? 0) + 1.6) * 100) / 100
      else if (t > shot.d + 0.05 && groupsMeta.every((m) => timed(m) === undefined)) {
        // 写了 d、又没写每组的时间：按 d 等比压
        const k = shot.d / t
        for (let g = 1; g < starts.length; g += 1) starts[g] = Math.round((starts[g] as number) * k * 100) / 100
      }
      // 组的开始时间要在这一镜里（最后一组至少还有 1.2 秒）
      starts.forEach((s, g) => {
        if (s > shot.d - 1.2) {
          issues.push({ what: 'time', block: true, shot: si, group: g, item: -1, kind: 'group', text: `第 ${g + 1} 组`, need: Math.round(s * 100) / 100, max: Math.round(shot.d * 100) / 100 })
        }
      })
      // ④ 拍平：格子坐标 + 组的偏移；组里元件的 delay 是相对这一组开始的
      members.forEach((items, g) => {
        const [gx, gy] = cells[g] as [number, number]
        const s = starts[g] as number
        // 后面几组：镜头先摇起来，东西在镜头快到的时候进场（进场动画落在画面里，不在半路上演完）
        const lead = g === 0 ? 0 : PAN_LEAD
        const head = items.find((it) => HEAD_KINDS.has(String(it.kind)))
        let textK = 0
        for (const it of items) {
          if (typeof it.x === 'number') it.x = r3(Number(it.x) + gx * GROUP_STEP)
          if (typeof it.y === 'number') it.y = r3(Number(it.y) + gy * GROUP_STEP)
          it.group = g
          // 组里写的 outAt（这一组的第几秒走）也换成这一镜的秒
          if (typeof it.outAt === 'number') it.outAt = r3(s + Number(it.outAt))
          if (typeof it.__abs === 'number') it.delay = it.__abs
          else if (typeof it.delay === 'number') it.delay = r3(s + Number(it.delay))
          else if (typeof it.__rel === 'number') it.delay = r3(s + lead + Number(it.__rel))
          else {
            // 没写时间：主体先到（镜头冲着它摇过去），大字跟上，标签一张张接着出
            const rel = it.kind === 'sticker' || CARD_KINDS.has(String(it.kind)) ? 0.05 : it === head ? 0.15 : it.kind === 'stamp' ? 0.95 : 0.45 + 0.35 * textK++
            it.delay = r3(s + lead + rel)
          }
          delete it.__abs
          delete it.__rel
          delete it.__g
        }
      })
      shot.groups = groupsMeta.map((meta, g) => {
        const out: Raw = {}
        if (meta.view) out.view = meta.view
        if (typeof meta.z === 'number') out.z = meta.z
        if (meta.ease) out.ease = meta.ease
        out.at = starts[g]
        out.frame = (meta as Raw).__frame
        if ((meta as Raw).__place) out.place = (meta as Raw).__place
        return out as GroupMeta
      })
      note.frame = frames[0] ?? 'custom'
      note.auto = Boolean((groupsMeta[0] as Raw | undefined)?.__auto)
      note.groups = groupsMeta.map((meta, g) => ({
        frame: String((meta as Raw).__frame),
        auto: Boolean((meta as Raw).__auto),
        ...((meta as Raw).__place ? { place: String((meta as Raw).__place) } : {}),
        at: starts[g] as number,
        items: (members[g] as Raw[]).length
      }))
      shot.frame = note.frame
    } else {
      // ── 只有 items：都在画面里的当一组（整组取景）；有摆在画外的照老口径 ──
      const inFrame = shot.items.every((it) => {
        const x = typeof it.x === 'number' ? it.x : 0.5
        const y = typeof it.y === 'number' ? it.y : 0.5
        return x > -0.05 && x < 1.05 && y > -0.05 && y < 1.05
      })
      let frame = shot.frame && FRAME_KEYS.has(shot.frame) ? shot.frame : ''
      note.auto = !frame
      if (!frame) frame = shot.recipe ? 'recipe' : pickFrame(candidates(shot.items, portrait, photoBg), shots[si + 1]?.frame, si)
      const side: 'left' | 'right' = shot.side ?? (lastSide === 'left' ? 'right' : 'left')
      if (['side', 'macro', 'full', 'card'].includes(frame)) {
        lastSide = side
        note.side = side
      }
      if (frame !== 'recipe' && frame !== 'custom') note.placed = arrange(frame, shot.items, ctxBase(undefined, side, si), idxOf)
      else {
        // 配方 / 手写位置：只量字（宽了折行 / 缩字），位置不动
        const c = ctxBase(undefined, side, si)
        for (const it of shot.items) fitText(it, 0.9, c, idxOf(it))
      }
      for (const it of shot.items) {
        if (typeof it.__abs === 'number') it.delay = it.__abs
        // 排列构图的「一个一个落下来」：没写 delay 的按错开的秒数
        else if (typeof it.__rel === 'number' && it.delay === undefined) it.delay = it.__rel
        delete it.__abs
        delete it.__rel
      }
      // 都在画面里：整组一个目标（镜头整组取景，字不会被推出去）；有手写画外位置的照老口径，一个一个追
      if (inFrame && shot.items.some((it) => it.kind !== 'cloud' && it.kind !== 'rain')) {
        for (const it of shot.items) it.group = 0
        shot.groups = [{ at: 0, frame } as GroupMeta]
      }
      note.frame = frame
      shot.frame = frame
      used.set(frame, (used.get(frame) ?? 0) + 1)
      prevFrame = frame
    }

    // ── 底：没写就配真实材质；程序画的只在点名时用（动态排版风配影棚）──
    if (!shot.bgGiven && opts.look === 'kinetic') {
      const pick = KINETIC_BGS[si % KINETIC_BGS.length] as Raw
      shot.bg = { ...pick }
      note.bg = pick.tint ? `studio:${String(pick.tint)}` : 'studio'
      note.bgAuto = true
    } else if (!shot.bgGiven) {
      const frameKey = note.groups?.[0]?.frame ?? note.frame
      let kind = ''
      if (frameKey === 'full' && spare.length) {
        const asset = spare.shift() as string
        shot.bg = { kind: 'asset', asset }
        kind = 'asset'
      } else {
        const prefs = [...(FRAME_MATERIALS[frameKey] ?? []), ...(LOOK_MATERIALS[opts.look ?? ''] ?? LOOK_MATERIALS.inkDoc ?? [])]
        const list = prefs.filter((k) => REEL_MATERIAL_BGS.has(k) && !REEL_PROGRAM_BGS.has(k))
        kind = list.find((k) => k !== prevBg) ?? list[0] ?? 'paper'
        shot.bg = { kind }
      }
      note.bg = kind === 'asset' ? `asset:${String(shot.bg.asset)}` : kind
      note.bgAuto = true
    } else note.bg = String(shot.bg.kind ?? '')
    prevBg = String(shot.bg.kind === 'asset' ? `asset:${String(shot.bg.asset)}` : shot.bg.kind)
    notes.push(note)
  })
  return { notes, issues }
}

// ── 第五版：没写的入场 / 过渡按内容轮着配 ─────────────────────────

/**
 * 物件的入场按构图挑（用户：「素材也只有简单的入场」）：俯拍桌面、排列是一张张发出来 / 掉下来，照片卡是拍上去 / 显影，
 * 展台是从地平线后面冒出来，特写是由远及近……其余的轮着用飞入、掉落、弹跳、翻入、滑入、旋入。
 */
const STICKER_ENTERS: Record<string, string[]> = {
  flatlay: ['deal', 'drop', 'deal', 'stick'],
  grid: ['deal', 'drop', 'bounce'],
  card: ['stick', 'develop', 'swing'],
  stage: ['emerge', 'zoom', 'rise'],
  macro: ['zoom', 'blur', 'slide'],
  behind: ['rise', 'emerge', 'fly'],
  full: ['slide', 'stick', 'pop'],
  type: ['bounce', 'pop', 'spin'],
  fan: ['deal', 'deal', 'drop', 'slide'],
  stack: ['drop', 'stick', 'deal'],
  orbit: ['zoom', 'pop', 'spin'],
  depth: ['zoom', 'slide', 'fly'],
  pinboard: ['stick', 'swing', 'develop'],
  screen: ['zoom', 'rise', 'slide'],
  collage: ['stick', 'deal', 'drop', 'develop'],
  default: ['fly', 'drop', 'bounce', 'flip', 'slide', 'spin', 'pop', 'zoom', 'stick']
}
/** 大字按字型挑：实心底块逐词、打字机逐字、衬线由虚变实、手写擦出来、粗字砸下来 / 弹出来 */
const TITLE_ENTERS: Record<string, string[]> = {
  boxed: ['words', 'slam', 'wipe'],
  mono: ['type', 'glitch', 'type'],
  serif: ['blur', 'wipe', 'type'],
  script: ['wipe', 'blur'],
  flat: ['words', 'slam', 'pop', 'zoom'],
  block: ['slam', 'pop', 'words', 'bounce'],
  // 第七版：空心描边字乱序拼出 / 逐字（「SAY」「MICHELIN GUIDE」）
  outline: ['scramble', 'type', 'pop']
}
const OTHER_ENTERS: Record<string, string[]> = {
  label: ['slide', 'unfold', 'pop', 'wipe', 'stick'],
  doc: ['rise', 'stick', 'unfold', 'slide'],
  screen: ['rise', 'zoom', 'slide', 'emerge'],
  counter: ['pop', 'bounce', 'slam'],
  badge: ['pop', 'bounce', 'stick'],
  map: ['rise', 'unfold'],
  bars: ['rise', 'unfold', 'wipe'],
  line: ['rise', 'wipe'],
  compare: ['rise', 'slide'],
  // 第六版：形状 / 符号默认从点长出来（引擎不写也是 grow），这里只在程序配的时候偶尔换成弹出
  shape: ['grow', 'grow', 'pop'],
  symbol: ['grow', 'pop', 'grow'],
  // 第七版：界面一弹出来（气泡 / 通知 / 弹窗），搜索框里的字打出来
  ui: ['pop', 'rise', 'bounce', 'slide']
}
/** 动态排版风（look:"kinetic"）的入场：参考片里物件干净地升起 / 由虚变实 / 由远及近，形状和符号从一个点长出来 */
const KINETIC_ENTERS: Record<string, string[]> = {
  sticker: ['rise', 'blur', 'zoom', 'rise', 'pop', 'slide'],
  screen: ['rise', 'zoom', 'slide'],
  title: ['blur', 'words', 'rise'],
  label: ['wipe', 'slide', 'blur'],
  band: ['wipe'],
  shape: ['grow'],
  symbol: ['grow', 'grow', 'zoom'],
  doc: ['rise', 'slide'],
  icons: ['rise'],
  counter: ['blur', 'rise'],
  badge: ['grow', 'pop']
}

/**
 * 给没写 enter 的元件配入场（原地改）：按种类 / 构图 / 字型挑一张表，表里轮着用（同一种元件相邻两个不一样）。
 * 返回配了几个。自己有节奏的（方块数字、签名、衬条、印章、圈注、箭头、图标组、云、雨）不动。
 */
export function autoEnters(shots: FrameShot[], seed: number, look?: string): number {
  const turn = new Map<string, number>()
  const last = new Map<string, string>()
  const kinetic = look === 'kinetic'
  let n = 0
  const pick = (key: string, list: string[]): string => {
    const k = turn.get(key) ?? Math.floor(rnd(seed, key.length, 41) * list.length)
    let v = list[k % list.length] as string
    if (v === last.get(key) && list.length > 1) v = list[(k + 1) % list.length] as string
    turn.set(key, k + 1)
    last.set(key, v)
    return v
  }
  shots.forEach((shot) => {
    const frameOf = (it: Raw): string => {
      const g = typeof it.group === 'number' ? shot.groups?.[it.group] : undefined
      return String((g as Raw | undefined)?.frame ?? shot.frame ?? 'default')
    }
    for (const it of shot.items) {
      if (it.enter !== undefined) continue
      const kind = String(it.kind)
      if (it.layer === 'near' || it.layer === 'bg') {
        // 贴着镜头的前景道具 / 底本来就在那里，别再弹一下进场
        it.enter = 'none'
        continue
      }
      let list: string[] | undefined
      let key = kind
      if (kinetic && KINETIC_ENTERS[kind]) {
        // 动态排版风：物件 / 卡片干净地升起、由虚变实、由远及近，形状 / 符号从点长出来；不砸、不发牌、不贴胶带
        key = `kinetic:${kind}`
        list = KINETIC_ENTERS[kind]
      } else if (kind === 'sticker') {
        const frame = frameOf(it)
        key = `sticker:${frame}`
        list = it.pin ? ['swing'] : it.frame === 'print' ? STICKER_ENTERS.card : (STICKER_ENTERS[frame] ?? STICKER_ENTERS.default)
      } else if (kind === 'title') {
        const face = String(it.face ?? 'block')
        key = `title:${face}`
        list = TITLE_ENTERS[face] ?? TITLE_ENTERS.block
      } else list = OTHER_ENTERS[kind]
      if (!list || !list.length) continue
      it.enter = pick(key, list)
      n += 1
    }
  })
  return n
}

/**
 * 没写 trans 的镜头按内容轮着配过渡（用户：「讲解主打一个镜头连续……前一个展示和后一个展示的过渡，过渡方式有非常多」）。
 * 权重：镜头连续的（推镜 / 甩镜 / 前景划过 / 虚焦）和物件参与的（穿越 / 匹配剪 / 推进物件）最多，图形转场其次，光效、故障点一两次，留几刀硬切当节奏。
 * gap = 同一种至少隔几镜再用；need：要上一镜有物件（穿越 / 推进物件 / 碎裂）、两镜都有物件（匹配剪）。
 * 这一镜放了 content:"prev" 的屏幕就用画中画拉出。返回 [{ shot, trans }]（原地改 shots，标 transAuto）。
 */
const AUTO_TRANS: ReadonlyArray<{ key: string; w: number; gap: number; need?: 'prev' | 'both' }> = [
  { key: 'push', w: 3, gap: 3 },
  { key: 'whip', w: 3, gap: 3 },
  { key: 'pass', w: 4, gap: 2 },
  { key: 'defocus', w: 2, gap: 3 },
  { key: 'through', w: 4, gap: 2, need: 'prev' },
  { key: 'match', w: 3, gap: 3, need: 'both' },
  { key: 'zoomin', w: 2, gap: 3, need: 'prev' },
  { key: 'cover', w: 2, gap: 3 },
  { key: 'slice', w: 1.6, gap: 4 },
  { key: 'iris', w: 1.4, gap: 4 },
  { key: 'grow', w: 1.4, gap: 4 },
  { key: 'blocks', w: 1.4, gap: 4 },
  { key: 'cloud', w: 1, gap: 5 },
  { key: 'spin', w: 1, gap: 5 },
  { key: 'flip', w: 0.9, gap: 6 },
  { key: 'shatter', w: 0.8, gap: 6, need: 'prev' },
  { key: 'tear', w: 0.9, gap: 5 },
  { key: 'page', w: 0.9, gap: 5 },
  { key: 'leak', w: 0.8, gap: 6 },
  { key: 'glitch', w: 0.6, gap: 7 },
  // 第七版（22 条 Vox / EarnEdits）：负片闪是大切点的常客；卷帘门 / 幕布 / 老电视 / 鼓成球是点缀，一条片子一两次
  { key: 'negative', w: 1.2, gap: 4 },
  { key: 'tv', w: 0.5, gap: 8 },
  { key: 'shutter', w: 0.5, gap: 8 },
  { key: 'curtain', w: 0.4, gap: 9 },
  { key: 'sphere', w: 0.5, gap: 8, need: 'both' },
  { key: 'cut', w: 2.4, gap: 1 }
]
/**
 * 动态排版风（第六版）的自动过渡：形状接形状为主 —— 收成圆点、卡片横滑、圆形展开、虚焦，液体灌满点一两次；
 * 推进物件 / 匹配剪要有物件；硬切极少（参考片六条除了片尾 logo 几乎没有硬切）。底色变了的切点直接用色块圆盖（见 autoTransitions）。
 */
const KINETIC_AUTO_TRANS: ReadonlyArray<{ key: string; w: number; gap: number; need?: 'prev' | 'both' }> = [
  { key: 'dot', w: 4, gap: 2 },
  { key: 'slide', w: 2.4, gap: 3 },
  { key: 'iris', w: 2, gap: 3 },
  { key: 'defocus', w: 2.4, gap: 2 },
  { key: 'bloom', w: 1.6, gap: 3 },
  { key: 'zoomin', w: 2, gap: 3, need: 'prev' },
  { key: 'match', w: 1.6, gap: 4, need: 'both' },
  { key: 'liquid', w: 0.8, gap: 6 },
  { key: 'cut', w: 0.6, gap: 3 }
]
const PAIR_DIRS: Record<string, string[]> = {
  pass: ['left', 'up', 'right'],
  cover: ['up', 'left'],
  blocks: ['up', 'right', 'down'],
  spin: ['right', 'left'],
  flip: ['right', 'left'],
  bloom: ['up', 'left', 'up', 'right'],
  slide: ['left', 'left', 'up']
}
const OBJECT_KINDS_F = new Set(['sticker', 'screen', 'doc', 'map', 'bars', 'line', 'compare'])
const hasObject = (shot: FrameShot | undefined): boolean =>
  Boolean(shot && shot.items.some((it) => OBJECT_KINDS_F.has(String(it.kind)) && it.layer !== 'near' && it.layer !== 'bg' && it.layer !== 'over'))
export function autoTransitions(shots: FrameShot[], seed: number, look?: string): Array<{ shot: number; trans: string }> {
  const out: Array<{ shot: number; trans: string }> = []
  const lastAt = new Map<string, number>()
  const dirTurn = new Map<string, number>()
  const kinetic = look === 'kinetic'
  const pool0 = kinetic ? KINETIC_AUTO_TRANS : AUTO_TRANS
  /** 一镜的底是什么颜色（影棚 / 纯色卡；别的底 null）：动态排版里底色一换就用颜色把它接过去 */
  const bgColor = (s: FrameShot | undefined): string | null => {
    if (!s || !s.bg) return null
    const k = String(s.bg.kind ?? '')
    if (k === 'studio') return String(s.bg.tint ?? '#f7f7f5').toLowerCase()
    if (k === 'card') return String(s.bg.tint ?? '#14c25a').toLowerCase()
    return null
  }
  shots.forEach((shot, i) => {
    if (i === 0) return
    if (shot.transGiven) {
      lastAt.set(shot.trans, i)
      return
    }
    const prev = shots[i - 1]
    let pickKey = ''
    if (shot.items.some((it) => it.kind === 'screen' && it.content === 'prev' && !it.__screenTimed)) pickKey = 'screen'
    else if (kinetic && bgColor(shot) && bgColor(prev) && bgColor(shot) !== bgColor(prev) && lastAt.get('bloom') !== i - 1) {
      // 底色换了（白 → 绿 / 绿 → 黑）：大圆带着新底色长进来盖满，看着就是「这块颜色变成了下一幕的底」
      pickKey = 'bloom'
      if (!shot.transColor) shot.transColor = bgColor(shot) as string
    } else {
      const prevTrans = shots[i - 1]?.trans
      const pool = pool0.filter((t) => {
        if (t.key === prevTrans && t.key !== 'cut') return false
        const at = lastAt.get(t.key)
        if (at !== undefined && i - at < t.gap) return false
        if (t.need === 'prev' && !hasObject(prev)) return false
        if (t.need === 'both' && !(hasObject(prev) && hasObject(shot))) return false
        // 太短的镜头别配要时间的过渡（画中画 / 万物生长 / 匹配剪各要大半秒）
        if (shot.d < 1.2 && ['grow', 'match', 'screen', 'shatter', 'through', 'sphere', 'curtain'].includes(t.key)) return false
        return true
      })
      const total = pool.reduce((sum, t) => sum + t.w, 0)
      let r = rnd(seed, i * 7 + 3, 43) * total
      for (const t of pool) {
        r -= t.w
        if (r <= 0) {
          pickKey = t.key
          break
        }
      }
      if (!pickKey) pickKey = pool[pool.length - 1]?.key ?? 'cut'
    }
    shot.trans = pickKey
    shot.transAuto = true
    const dirs = PAIR_DIRS[pickKey]
    if (dirs && !shot.dir) {
      const k = dirTurn.get(pickKey) ?? Math.floor(rnd(seed, i, 44) * dirs.length)
      shot.dir = dirs[k % dirs.length]
      dirTurn.set(pickKey, k + 1)
    }
    if (pickKey === 'whip' && !shot.whipDir) {
      const k = dirTurn.get('whip') ?? 0
      shot.whipDir = ['up', 'left', 'down', 'right'][k % 4]
      dirTurn.set('whip', k + 1)
    }
    lastAt.set(pickKey, i)
    out.push({ shot: i, trans: pickKey })
  })
  return out
}

/** 给模型看的一行：「第 3 镜 3 组：字在物件后 → 右边 左右分栏 → 下面 纯字海报（底 kraft 程序配的）」 */
export function frameLine(note: FrameNote, index: number): string {
  if (note.groups && note.groups.length > 1) {
    const parts = note.groups.map((g, k) => `${k ? `→${g.place ? `${PLACE_ZH[g.place] ?? g.place} ` : ''}` : ''}${frameName(g.frame)}${g.auto ? '·程序挑' : ''}（${g.at} 秒）`)
    return `第 ${index + 1} 镜 ${note.groups.length} 组：${parts.join(' ')}${note.bg ? `；底 ${note.bg}${note.bgAuto ? '（程序配的真实材质）' : ''}` : ''}`
  }
  const bits = [
    note.auto && note.frame !== 'recipe' ? '程序挑的' : '',
    note.side ? (note.side === 'left' ? '物件 / 字在左' : '物件 / 字在右') : '',
    note.placed ? `摆了 ${note.placed} 个没写位置的元件` : '',
    note.bg ? `底 ${note.bg}${note.bgAuto ? '（程序配的真实材质）' : ''}` : ''
  ].filter(Boolean)
  return `第 ${index + 1} 镜 ${frameName(note.frame)}${bits.length ? `（${bits.join('，')}）` : ''}`
}
const PLACE_ZH: Record<string, string> = { right: '右边', down: '下面', left: '左边', up: '上面', downright: '右下', upright: '右上', downleft: '左下', upleft: '左上' }
