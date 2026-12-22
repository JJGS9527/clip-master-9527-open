/**
 * 三维动效 风格16「青柠手绘」· 大字文字类（8 款）：片名登场、一句大字、关键词贴纸、大数字、清单、左右对比、章节页、落版。
 * 大字一律是「剪纸字」：一个个从上面落下来、带回弹贴好、略歪，奶油黄填色 + 错开的玫红勾边（见 fxEb7HandKit blockWords）；
 * 结尾逐个往下掉、缩小、淡掉（exit: 'self'）。小字用霞鹜漫黑（手写感），深墨绿。
 */
import { Sel, T } from './fxWgKit'
import { H, c01, count, lerp } from './fxEb7SaasKit'
import {
  BIG,
  FONT_OPTIONS,
  H_ICONS,
  artIcon,
  blob,
  blockWords,
  confetti,
  dot,
  fontOf,
  inkLine,
  kin,
  list,
  misreg,
  note,
  noteW,
  plate,
  scribbleRing,
  setH,
  sparkle,
  squiggle,
  stick,
  tick,
  tiltOf,
  type BlockO,
  type HFont,
  type HSx,
  type HandDesign
} from './fxEb7HandKit'

const TONES: Array<[string, string]> = [
  ['cut', '奶油黄剪纸字 + 玫红勾边（默认）'],
  ['ink', '深墨字 + 错开的薄荷底影'],
  ['pop', '玫红字 + 奶油黄勾边']
]
const toneOf = (sx: HSx): BlockO['tone'] => {
  const t = sx.s('tone', 'cut')
  return t === 'ink' || t === 'pop' ? t : 'cut'
}
const P_FONT = Sel('font', '大字字体', 'look', 'dy', FONT_OPTIONS)
const P_TONE = Sel('tone', '大字颜色', 'look', 'cut', TONES)

/** 一个词画成「两次印刷」：先印错开的底影色，再印主色（贴纸、节点上的字用） */
export function inkWord(sx: HSx, s: string, x: number, y: number, size: number, o: { font?: HFont; color?: string; shadow?: string | null; align?: CanvasTextAlign; maxW?: number } = {}): number {
  if (!s) return 0
  const { c } = sx
  const font = o.font ?? 'dy'
  let fs = size
  setH(c, fs, font)
  let w = c.measureText(s).width
  if (o.maxW && w > o.maxW) {
    fs *= o.maxW / w
    setH(c, fs, font)
    w = o.maxW
  }
  c.textAlign = o.align ?? 'center'
  c.textBaseline = 'middle'
  const [dx, dy] = misreg(sx, Math.max(0.5, fs / (sx.u * 6)))
  if (o.shadow !== null) {
    c.fillStyle = o.shadow ?? sx.pal.art
    c.fillText(s, x - dx, y - dy)
  }
  c.fillStyle = o.color ?? sx.pal.ink
  c.fillText(s, x, y)
  return w
}

/** 胶带条：一小条块面 + 上面一行字（居中在 x, y），返回宽 */
export function tape(sx: HSx, s: string, x: number, y: number, o: { size: number; fill?: string; color?: string; seed?: number; rot?: number; font?: 'mk' | 'dy' | 'wide'; maxW?: number }): number {
  const { c, u, pal } = sx
  const font = o.font ?? 'mk'
  const tw = Math.min(o.maxW ?? Infinity, noteW(c, s, o.size, font))
  const bw = tw + u * 3.2
  const bh = o.size * 1.7
  c.save()
  c.translate(x, y)
  c.rotate(o.rot ?? 0)
  plate(sx, -bw / 2, -bh / 2, bw, bh, bh * 0.22, { fill: o.fill ?? pal.pop, line: null, seed: o.seed ?? 5 })
  note(sx, s, 0, u * 0.1, { size: o.size, color: o.color ?? pal.paper, align: 'center', font, maxW: o.maxW })
  c.restore()
  return bw
}

export const HAND_TEXT: HandDesign[] = [
  {
    id: 'title',
    cn: '片名登场',
    note: '剪纸大字一个个落下来贴好（奶油黄 + 错开的玫红勾边），上面一张歪着的玫红小标签，下面一行手写小字，四周弹出几颗四角星、大字下面画一条薄荷波浪线',
    cat: 'text',
    sec: 4.5,
    still: 1.9,
    exit: 'self',
    params: [T('text', '大字（**重点**换色，/ 换行）', '视频，**也能写成代码**'), T('kicker', '上面的小标签（空 = 不要）', 'AI × VIDEO'), T('sub', '下面一行小字（空 = 不要）', '最近 GitHub 上最火的视频开源项目'), P_FONT, P_TONE],
    sounds: [
      { at: 0.1, sfx: 'pop', gain: -14 },
      { at: 0.7, sfx: 'sparkle', gain: -16 }
    ],
    draw: (sx) => {
      const { w, h, u, pal } = sx
      const kick = sx.s('kicker')
      const sub = sx.s('sub')
      const cy = h * (sx.P ? 0.45 : 0.49) + (kick ? u * 1.6 : 0) - (sub ? u * 2.2 : 0)
      const L = blockWords(sx, sx.s('text'), w / 2, cy, { size: BIG(sx, 1.18), maxW: w * (sx.P ? 0.86 : 0.8), font: fontOf(sx), tone: toneOf(sx), at: 0.2 })
      const ko = sx.out(L.toks.length, L.toks.length + 1)
      const top = L.box.y
      const bot = L.box.y + L.box.h
      if (kick) stick(sx, w / 2, top - u * 3.2, kin(sx, 0, 0.5) * (1 - ko), () => tape(sx, kick, w / 2, top - u * 3.2, { size: u * 2, font: 'wide', rot: -0.05, seed: 8 }))
      squiggle(sx, w / 2 - L.box.w * 0.36, w / 2 + L.box.w * 0.36, bot + u * 1.4, pal.art, u * 0.8, kin(sx, 0.75, 0.6) * (1 - ko), { seed: 4 })
      if (sub) {
        const k = kin(sx, 0.95, 0.5)
        note(sx, sub, w / 2, bot + u * 5.8 + (1 - k) * u, { size: u * 2.9, color: pal.onBg, align: 'center', a: c01(k * 2) * (1 - ko), maxW: w * 0.86 })
      }
      confetti(sx, w / 2, (top + bot) / 2, L.box.w / 2 + u * 6, L.box.h / 2 + u * 5, 7, kin(sx, 0.6, 1) * (1 - ko), 3)
    }
  },
  {
    id: 'line',
    cn: '一句大字',
    note: '一句话的剪纸大字逐个贴上来，**重点词**换成玫红，再手画一个圈（或波浪线）把它圈出来；下面可以跟一行手写小字',
    cat: 'text',
    sec: 4,
    still: 1.7,
    exit: 'self',
    params: [
      T('text', '大字（**重点**换色并圈出来，/ 换行）', '**一句话**，生成一条视频'),
      T('sub', '下面一行小字（空 = 不要）', ''),
      Sel('mark', '重点词标记', 'look', 'ring', [
        ['ring', '手画圈'],
        ['under', '波浪线'],
        ['none', '不要']
      ]),
      P_FONT,
      P_TONE
    ],
    sounds: [{ at: 0.05, sfx: 'pop', gain: -15 }],
    draw: (sx) => {
      const { w, h, u, pal } = sx
      const sub = sx.s('sub')
      const L = blockWords(sx, sx.s('text'), w / 2, h * 0.48 - (sub ? u * 2 : 0), { size: BIG(sx), maxW: w * (sx.P ? 0.86 : 0.8), font: fontOf(sx), tone: toneOf(sx), at: 0.05 })
      const n = L.toks.length
      const ko = sx.out(n, n + 1)
      const mark = sx.s('mark', 'ring')
      const his = L.toks.filter((t) => t.hi)
      if (his.length && mark !== 'none') {
        const st = Math.min(0.06, 1.1 / Math.max(1, n))
        const at = 0.05 + (his[his.length - 1].i + 1) * st + 0.25
        const byLine = new Map<number, { x0: number; x1: number; y: number }>()
        for (const t of his) {
          const b = byLine.get(t.line)
          if (b) {
            b.x0 = Math.min(b.x0, t.x)
            b.x1 = Math.max(b.x1, t.x + t.w)
          } else byLine.set(t.line, { x0: t.x, x1: t.x + t.w, y: t.y })
        }
        let i = 0
        for (const b of byLine.values()) {
          const k = kin(sx, at + i * 0.3, 0.55) * (1 - ko)
          if (mark === 'under') squiggle(sx, b.x0, b.x1, b.y + L.size * 0.62, pal.artInk, u * 0.75, k, { seed: 7 + i })
          else scribbleRing(sx, (b.x0 + b.x1) / 2, b.y, (b.x1 - b.x0) / 2 + L.size * 0.22, L.size * 0.66, pal.artInk, u * 0.62, k, 5 + i)
          i += 1
        }
      }
      if (sub) {
        const k = kin(sx, 0.8, 0.5)
        note(sx, sub, w / 2, L.box.y + L.box.h + u * 4.2 + (1 - k) * u, { size: u * 2.9, color: pal.onBg, align: 'center', a: c01(k * 2) * (1 - ko), maxW: w * 0.86 })
      }
    }
  },
  {
    id: 'sticker',
    cn: '关键词贴纸',
    note: '一张大贴纸「啪」地拍上来（略歪、带回弹）：左边线稿图标，中间关键词（深墨 + 错开的薄荷底影），下面一条玫红胶带写说明，角上一枚小圆章；讲项目名、新概念时用',
    cat: 'text',
    sec: 4,
    still: 1.3,
    params: [
      T('word', '关键词', 'Remotion'),
      T('note', '下面的说明（空 = 不要）', '用 React 写视频'),
      Sel('icon', '图标', 'look', 'code', H_ICONS),
      T('tag', '角上小圆章（空 = 不要）', '开源'),
      Sel('paper', '贴纸颜色', 'look', 'paper', [
        ['paper', '奶油黄'],
        ['art', '薄荷'],
        ['pop', '玫红']
      ]),
      P_FONT
    ],
    sounds: [
      { at: 0.05, sfx: 'stamp', gain: -12 },
      { at: 0.55, sfx: 'pop', gain: -17 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const word = sx.s('word')
      const desc = sx.s('note')
      const tag = sx.s('tag')
      const kind = sx.s('paper', 'paper')
      const fill = kind === 'art' ? pal.artFill : kind === 'pop' ? pal.pop : pal.paper
      const fg = kind === 'pop' ? pal.paper : pal.ink
      const fs = BIG(sx, sx.P ? 0.92 : 1)
      setH(c, fs, fontOf(sx))
      const ww = Math.min(c.measureText(word).width, w * (sx.P ? 0.62 : 0.6))
      const ic = fs * 0.95
      const bw = ww + ic + u * 9
      const bh = fs * 1.75
      const cx = w / 2
      const cy = h * 0.46
      const rot = tiltOf(word.length + 3, 0.045)
      const k = kin(sx, 0, 0.55)
      stick(sx, cx, cy, k, () => {
        c.save()
        c.translate(cx, cy)
        c.rotate(rot)
        plate(sx, -bw / 2, -bh / 2, bw, bh, u * 2.2, { fill, seed: 4, lw: u * 0.5 })
        artIcon(sx, sx.s('icon', 'code'), -bw / 2 + u * 3 + ic / 2, 0, ic, { fill: kind === 'art' ? pal.paper : pal.artFill, color: kind === 'pop' ? pal.paper : pal.artInk, seed: 6 })
        inkWord(sx, word, -bw / 2 + u * 5 + ic + ww / 2, u * 0.2, fs, { font: fontOf(sx), color: fg, shadow: kind === 'art' ? pal.paper : kind === 'pop' ? pal.ink : pal.art, maxW: ww })
        c.restore()
      }, { rot: -0.22 })
      if (desc) {
        const kd = kin(sx, 0.45, 0.5)
        stick(sx, cx, cy + bh / 2 + u * 3.8, kd, () => tape(sx, desc, cx + u * 2, cy + bh / 2 + u * 3.8, { size: u * 3, rot: 0.025, seed: 9, maxW: w * 0.8 }))
      }
      if (tag) {
        const kt = kin(sx, 0.7, 0.45)
        const tx = cx + bw / 2 - u * 1.5
        const ty = cy - bh / 2 - u * 0.6
        stick(sx, tx, ty, kt, () => {
          blob(sx, tx, ty, u * 3.2, { fill: pal.pop, line: pal.paper, seed: 12 })
          note(sx, tag, tx, ty + u * 0.1, { size: u * (tag.length > 2 ? 1.5 : 1.9), color: pal.paper, align: 'center', font: 'dy', maxW: u * 5 })
        }, { rot: 0.5 })
      }
      confetti(sx, cx, cy, bw / 2 + u * 5, bh / 2 + u * 4, 5, kin(sx, 0.5, 0.9), 11)
    }
  },
  {
    id: 'count',
    cn: '大数字',
    note: '一个大数字从 0 数上去（宽粗字体，奶油黄 + 玫红勾边），单位小一号跟在后面，数完手画一个圈圈住、弹出星星，下面一行说明',
    cat: 'text',
    sec: 4.5,
    still: 2.2,
    params: [T('value', '数字（可带小数 / 逗号）', '97,800'), T('prefix', '前缀（空 = 不要）', ''), T('unit', '单位', '颗星'), T('label', '下面的说明', 'OpenCut 在 GitHub 上的星数')],
    sounds: [
      { at: 0.2, sfx: 'number-roll', gain: -15 },
      { at: 1.6, sfx: 'ding', gain: -14 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const raw = sx.s('value', '0')
      const unit = sx.s('unit')
      const pre = sx.s('prefix')
      const label = sx.s('label')
      const kc = c01((sx.T - 0.2) / 1.4)
      const ease = 1 - Math.pow(1 - kc, 3)
      const shown = count(raw, ease)
      let fs = BIG(sx, sx.P ? 1.45 : 1.7)
      setH(c, fs, 'wide')
      const full = `${pre}${raw}`
      let nw = c.measureText(full).width
      setH(c, fs * 0.42, 'dy')
      const uw = unit ? c.measureText(unit).width + u * 1.2 : 0
      const maxW = w * (sx.P ? 0.7 : 0.74)
      if (nw + uw > maxW) {
        fs *= maxW / (nw + uw)
        setH(c, fs, 'wide')
        nw = c.measureText(full).width
      }
      const uw2 = unit ? (uw * fs) / BIG(sx, sx.P ? 1.45 : 1.7) : 0
      const cy = h * (label ? 0.44 : 0.5)
      const x0 = w / 2 - (nw + uw2) / 2
      const k = kin(sx, 0, 0.45)
      const ko = sx.out(0, 1)
      const a = c01(k * 3) * (1 - ko)
      if (a > 0.003) {
        c.save()
        c.globalAlpha *= a
        c.translate(w / 2, cy)
        const s = lerp(0.6, 1, 1 - Math.pow(1 - k, 3)) * (1 - ko * 0.2)
        c.scale(s, s)
        c.translate(-w / 2, -cy)
        setH(c, fs, 'wide')
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        const [dx, dy] = misreg(sx, fs / (u * 7))
        const txt = `${pre}${shown}`
        c.fillStyle = pal.paper
        c.fillText(txt, x0, cy)
        c.strokeStyle = pal.line
        c.lineWidth = Math.max(2, fs * 0.045)
        c.lineJoin = 'round'
        c.strokeText(txt, x0 + dx, cy + dy)
        if (unit) {
          setH(c, fs * 0.42, 'dy')
          c.fillStyle = pal.onBg
          c.fillText(unit, x0 + nw + u * 1.2, cy + fs * 0.18)
        }
        c.restore()
      }
      const kr = kin(sx, 1.55, 0.6) * (1 - ko)
      scribbleRing(sx, w / 2, cy, Math.min(w * 0.46, (nw + uw2) / 2 + u * 4), fs * 0.72, pal.artInk, u * 0.65, kr, 9)
      confetti(sx, w / 2, cy, (nw + uw2) / 2 + u * 7, fs * 0.9, 6, kin(sx, 1.65, 0.8) * (1 - ko), 13)
      if (label) {
        const kl = kin(sx, 0.6, 0.5)
        note(sx, label, w / 2, cy + fs * 0.95 + u * 2.8 + (1 - kl) * u, { size: u * 3, color: pal.onBg, align: 'center', a: c01(kl * 2) * (1 - ko), maxW: w * 0.86 })
      }
    }
  },
  {
    id: 'list',
    cn: '清单',
    note: '上面一行标题（深墨大字），下面三到五条奶油黄纸条一条条贴上来，每条前面一个手画方框、贴好就打上薄荷勾（或写序号 / 圆点）',
    cat: 'text',
    sec: 5,
    still: 2.6,
    params: [
      T('title', '标题（空 = 不要）', '它们都在解决同一件事'),
      T('items', '条目（/ 分开，最多 5 条）', '写代码就能出视频/AI 能看懂、能改/渲染结果每次一样'),
      Sel('mark', '前面画什么', 'look', 'check', [
        ['check', '方框 + 打勾'],
        ['num', '序号'],
        ['dot', '圆点']
      ])
    ],
    sounds: [
      { at: 0.4, sfx: 'pop', gain: -17 },
      { at: 0.75, sfx: 'pop', gain: -18 },
      { at: 1.1, sfx: 'pop', gain: -18 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const title = sx.s('title')
      const items = list(sx.s('items')).slice(0, 5)
      const mark = sx.s('mark', 'check')
      const n = Math.max(1, items.length)
      const rowH = Math.min(u * 11, (h * (title ? 0.62 : 0.76)) / n)
      const fs = Math.min(u * 3.8, rowH * 0.42)
      const bw = Math.min(w * (sx.P ? 0.9 : 0.74), Math.max(...items.map((s) => noteW(c, s, fs))) + u * 14)
      const top = h / 2 - (n * rowH) / 2 + (title ? u * 5.5 : 0)
      if (title) blockWords(sx, title, w / 2, top - u * 6.5, { size: BIG(sx, 0.72), maxW: w * 0.86, lines: 2, tone: 'ink', at: 0 })
      items.forEach((s, i) => {
        const at = 0.35 + i * 0.35
        const k = kin(sx, at, 0.5) * (1 - sx.out(i, n))
        const y = top + rowH * (i + 0.5)
        const x = w / 2 - bw / 2 + (H(i, 4) - 0.5) * u * 1.4
        const rot = tiltOf(i * 7 + 1, 0.016)
        stick(sx, w / 2, y, k, () => {
          c.save()
          c.translate(w / 2, y)
          c.rotate(rot)
          c.translate(-w / 2, -y)
          plate(sx, x, y - rowH * 0.38, bw, rowH * 0.76, u * 1.2, { seed: 20 + i, lw: u * 0.36 })
          const bx = x + u * 3.6
          if (mark === 'num') {
            blob(sx, bx, y, rowH * 0.24, { fill: pal.pop, line: null, seed: 30 + i })
            note(sx, String(i + 1), bx, y + u * 0.1, { size: fs * 0.9, color: pal.paper, align: 'center', font: 'wide' })
          } else if (mark === 'dot') blob(sx, bx, y, rowH * 0.12, { fill: pal.art, line: null, seed: 30 + i })
          else {
            const b = rowH * 0.4
            plate(sx, bx - b / 2, y - b / 2, b, b, u * 0.4, { fill: pal.paper, line: pal.ink, lw: u * 0.28, off: 0, seed: 40 + i })
            tick(sx, bx + u * 0.3, y - u * 0.2, b * 1.15, pal.art, kin(sx, at + 0.3, 0.3), 50 + i)
          }
          note(sx, s, bx + u * 3.8, y + u * 0.15, { size: fs, color: pal.ink, maxW: bw - u * 10 })
          c.restore()
        }, { rot: 0.08, from: 0.6 })
      })
    }
  },
  {
    id: 'versus',
    cn: '左右对比',
    note: '两张略歪的纸卡左右（竖屏上下）各一张：线稿图标 + 名字 + 几条要点逐条出来，中间一团玫红「VS」最后拍上去；对比两个项目 / 两种做法',
    cat: 'text',
    sec: 5.5,
    still: 2.8,
    params: [
      T('left', '左边（上边）名字', 'Remotion'),
      T('leftItems', '左边要点（/ 分开）', '写 React 组件/按帧算画面/商用要看授权'),
      Sel('leftIcon', '左边图标', 'look', 'code', H_ICONS),
      T('right', '右边（下边）名字', 'HyperFrames'),
      T('rightItems', '右边要点（/ 分开）', '写 HTML + CSS/GSAP 时间轴/Apache-2.0'),
      Sel('rightIcon', '右边图标', 'look', 'browser', H_ICONS),
      T('vs', '中间的字', 'VS')
    ],
    sounds: [
      { at: 0.05, sfx: 'pop', gain: -15 },
      { at: 0.35, sfx: 'pop', gain: -15 },
      { at: 1.9, sfx: 'stamp', gain: -12 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const P = sx.P
      const cw = P ? w * 0.84 : w * 0.38
      const ch = P ? h * 0.34 : h * 0.62
      const side = (i: number): void => {
        const name = sx.s(i ? 'right' : 'left')
        const its = list(sx.s(i ? 'rightItems' : 'leftItems')).slice(0, 4)
        const icon = sx.s(i ? 'rightIcon' : 'leftIcon', i ? 'browser' : 'code')
        const cx = P ? w / 2 : w * (i ? 0.73 : 0.27)
        const cy = P ? h * (i ? 0.71 : 0.27) : h * 0.5
        const x = cx - cw / 2
        const y = cy - ch / 2
        const k = kin(sx, i * 0.3, 0.55)
        const rot = (i ? 1 : -1) * 0.025
        stick(sx, cx, cy, k, () => {
          c.save()
          c.translate(cx, cy)
          c.rotate(rot)
          c.translate(-cx, -cy)
          plate(sx, x, y, cw, ch, u * 2, { fill: i ? pal.paper : pal.artFill, seed: 60 + i })
          const ic = u * 5.2
          const hy = y + u * 5.2
          artIcon(sx, icon, x + u * 4.6, hy, ic, { fill: i ? pal.artFill : pal.paper, seed: 62 + i })
          inkWord(sx, name, x + u * 8.4, hy + u * 0.2, u * 4.8, { color: pal.ink, shadow: i ? pal.art : pal.paper, align: 'left', maxW: cw - u * 10 })
          const fs = Math.min(u * 3.3, (ch - u * 12) / Math.max(1, its.length) / 1.6)
          its.forEach((s, j) => {
            const kj = kin(sx, 0.7 + i * 0.25 + j * 0.28, 0.4)
            const yy = hy + u * 6.6 + j * fs * 1.7
            dot(c, x + u * 4.2, yy, u * 0.55 * kj, i ? pal.pop : pal.artInk)
            note(sx, s, x + u * 6.2 + (1 - kj) * u, yy + u * 0.1, { size: fs, color: pal.ink, a: c01(kj * 2), maxW: cw - u * 8.5 })
          })
          c.restore()
        }, { rot: (i ? 1 : -1) * 0.2 })
      }
      side(0)
      side(1)
      const vs = sx.s('vs', 'VS')
      if (vs) {
        const k = kin(sx, 1.85, 0.5)
        const vx = w / 2
        const vy = h / 2
        stick(sx, vx, vy, k, () => {
          blob(sx, vx, vy, u * 5.2, { fill: pal.pop, line: pal.paper, seed: 70 })
          note(sx, vs, vx, vy + u * 0.2, { size: u * 3.8, color: pal.paper, align: 'center', font: 'wide', maxW: u * 8 })
        }, { rot: 0.6, from: 0.2 })
        confetti(sx, vx, vy, u * 8, u * 8, 4, kin(sx, 1.95, 0.7), 71)
      }
    }
  },
  {
    id: 'chapter',
    cn: '章节页',
    note: '换大段落时整屏一页：大号章节数字（薄荷填色 + 玫红勾边，后面垫一个奶油黄手画圆），旁边剪纸大字章节名，下面一行手写小字，星星点缀',
    cat: 'text',
    sec: 3.5,
    still: 1.5,
    exit: 'self',
    params: [T('num', '章节号', '01'), T('title', '章节名', '视频即代码'), T('sub', '下面一行小字（空 = 不要）', 'Remotion · HyperFrames · Motion Canvas'), P_FONT],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
      { at: 0.3, sfx: 'stamp', gain: -13 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const P = sx.P
      const num = sx.s('num', '01')
      const sub = sx.s('sub')
      const ko = sx.out(0, 1)
      const nx = P ? w / 2 : w * 0.27
      const ny = P ? h * 0.3 : h * 0.47
      const nr = u * (P ? 12 : 13)
      const k = kin(sx, 0, 0.6)
      stick(sx, nx, ny, k * (1 - ko), () => {
        blob(sx, nx, ny, nr, { fill: pal.paper, line: null, seed: 80 })
        const fs = nr * 1.05
        setH(c, fs, 'wide')
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        const [dx, dy] = misreg(sx, 1.6)
        c.fillStyle = pal.art
        c.fillText(num, nx, ny + fs * 0.05)
        c.strokeStyle = pal.line
        c.lineWidth = Math.max(2, fs * 0.05)
        c.lineJoin = 'round'
        c.strokeText(num, nx + dx, ny + fs * 0.05 + dy)
      }, { rot: -0.4 })
      sparkle(sx, nx + nr * 0.86, ny - nr * 0.8, u * 2.6, pal.pop, { k: kin(sx, 0.4, 0.5) * (1 - ko), seed: 81, line: pal.paper })
      sparkle(sx, nx - nr * 0.95, ny + nr * 0.62, u * 1.6, pal.paper, { k: kin(sx, 0.55, 0.5) * (1 - ko), seed: 82 })
      const tx = P ? w / 2 : w * 0.47
      const ty = P ? h * 0.6 : h * 0.44
      const L = blockWords(sx, sx.s('title'), tx, ty, { size: BIG(sx, P ? 1 : 1.05), maxW: P ? w * 0.86 : w * 0.48, lines: 2, align: P ? 'center' : 'left', font: fontOf(sx), at: 0.25 })
      if (sub) {
        const kk = kin(sx, 0.75, 0.5)
        note(sx, sub, tx, L.box.y + L.box.h + u * 3.8 + (1 - kk) * u, { size: u * 2.8, color: pal.onBg, align: P ? 'center' : 'left', a: c01(kk * 2) * (1 - ko), maxW: P ? w * 0.86 : w * 0.48 })
      }
      inkLine(sx, [[tx - (P ? L.box.w / 2 : 0), L.box.y - u * 2], [tx + (P ? L.box.w / 2 : L.box.w), L.box.y - u * 2]], pal.art, u * 0.7, { k: kin(sx, 0.45, 0.5) * (1 - ko), seed: 83 })
    }
  },
  {
    id: 'end',
    cn: '落版',
    note: '片尾一句剪纸大字 + 下面一条玫红胶带（品牌 / 账号），四周一圈手画的放射短线一笔笔画出来、星星弹出；最后一句用',
    cat: 'text',
    sec: 4.5,
    still: 1.9,
    exit: 'self',
    params: [T('title', '大字', '把视频，**写成代码**'), T('sub', '胶带上的字（空 = 不要）', '剪辑高手9527'), P_FONT, P_TONE],
    sounds: [
      { at: 0.1, sfx: 'pop', gain: -14 },
      { at: 0.8, sfx: 'ta-da', gain: -15 }
    ],
    draw: (sx) => {
      const { w, h, u, pal } = sx
      const sub = sx.s('sub')
      const L = blockWords(sx, sx.s('title'), w / 2, h * 0.46, { size: BIG(sx, 1.1), maxW: w * 0.82, font: fontOf(sx), tone: toneOf(sx), at: 0.1 })
      const n = L.toks.length
      const ko = sx.out(n, n + 1)
      const cx = w / 2
      const cy = L.box.y + L.box.h / 2
      const rx = L.box.w / 2 + u * 6
      const ry = L.box.h / 2 + u * 5
      const rays = 14
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2 + 0.2
        const k = kin(sx, 0.7 + i * 0.03, 0.3) * (1 - ko)
        const r0 = 1.02
        const r1 = 1.02 + 0.16 + 0.1 * H(i, 90)
        inkLine(sx, [[cx + Math.cos(a) * rx * r0, cy + Math.sin(a) * ry * r0], [cx + Math.cos(a) * rx * r1, cy + Math.sin(a) * ry * r1]], i % 2 ? pal.art : pal.line, u * 0.6, { k, seed: 91 + i })
      }
      confetti(sx, cx, cy, rx * 1.3, ry * 1.3, 8, kin(sx, 0.9, 1) * (1 - ko), 92)
      if (sub) stick(sx, cx, L.box.y + L.box.h + u * 4.2, kin(sx, 1, 0.5) * (1 - ko), () => tape(sx, sub, cx, L.box.y + L.box.h + u * 4.2, { size: u * 3, rot: -0.03, seed: 93, maxW: w * 0.7 }))
    }
  }
]
