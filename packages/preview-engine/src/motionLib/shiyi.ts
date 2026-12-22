/**
 * 口播动效 · 参考成片包装（sy-）：从一位口播剪辑博主的成片里逐帧看出来的文字包装——
 * 奶黄关键词大字、上下两行大字、逐字砸落、白字残影弹出、波浪扭曲入场、侧滑标题、金粉显现、头部手写词、
 * 逐笔手写、错位两行小字、要点小字、红色横幅、便利贴、左上序号、软件图标、雏菊光斑、胸前小卡、
 * 角落水印、小字 + 大关键词、毛玻璃面板标题、纸团展开转场、道具四散。
 *
 * 颜色量自参考帧：关键词奶黄 #FCFB8C、投影 #24292C、横幅红 #EC1E35、珊瑚红 #F27D83、
 * 便签胶带 #F9CC9B、便签标题 #FAFD9C、汗滴蓝 #9BEBFC。
 * 尺寸按 m.u（短边 1%）算；竖屏是主场景，横屏字号收 15%、按头像附近的位置换算。
 */
import type { MotionAssetDef } from '../motion'
import { handSpec, handWriteSeconds, measureHandText, paintHandText, type HandStyle } from '../handLetter'
import { E, P, TAU, bell, clamp, fillRR, fract, hash, lerp, mixColor, motion, rgba, richChars, rr, seg, setFont, shade, shakeAt, sparkle, type C, type Fam, type M } from './kit'

const CREAM = '#FCFB8C'
const SHADOW = 'rgba(28,32,36,0.88)'
const INK = '#1E2226'

// ── 逐字排版（硬投影：先画全部投影，再画描边，最后填色，后一个字的投影不会压到前一个字） ─────

type GFx = { a?: number; dx?: number; dy?: number; s?: number; sx?: number; sy?: number; r?: number; blur?: number; color?: string } | null

type GO = {
  size: number
  weight?: number
  fam?: Fam
  color: string
  /** `**词**` 的颜色 */
  hi?: string
  /** 投影颜色；偏移 / 模糊都按字号倍数 */
  shadow?: string
  sdx?: number
  sdy?: number
  sblur?: number
  stroke?: string
  sw?: number
  align?: 'left' | 'center' | 'right'
  maxW?: number
  /** 字距（字号倍数） */
  ls?: number
}

type GLayout = { size: number; xs: number[]; ws: number[]; total: number; left: number; list: string[]; hi: boolean[] }

function layoutGlyphs(c: C, s: string, x: number, o: GO): GLayout {
  const { list, hi } = richChars(s)
  let size = o.size
  const measureAll = (): { ws: number[]; total: number } => {
    setFont(c, size, o.weight ?? 900, o.fam ?? 'sans')
    const ws = list.map((ch) => c.measureText(ch).width)
    const total = ws.reduce((a, b) => a + b, 0) + (o.ls ?? 0) * size * Math.max(0, list.length - 1)
    return { ws, total }
  }
  let { ws, total } = measureAll()
  if (o.maxW && total > o.maxW && total > 0) {
    size *= o.maxW / total
      ; ({ ws, total } = measureAll())
  }
  const align = o.align ?? 'center'
  const left = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x
  let cur = left
  const gap = (o.ls ?? 0) * size
  const xs = ws.map((w) => {
    const cx = cur + w / 2
    cur += w + gap
    return cx
  })
  return { size, xs, ws, total, left, list, hi }
}

function drawGlyphs(c: C, L: GLayout, y: number, o: GO, fx?: (i: number, n: number) => GFx): void {
  const n = L.list.length
  if (!n) return
  const fxs = L.list.map((_, i) => (fx ? fx(i, n) : {}))
  const base = c.globalAlpha
  const pass = (kind: 'shadow' | 'stroke' | 'fill'): void => {
    for (let i = 0; i < n; i += 1) {
      const f = fxs[i]
      const ch = L.list[i]
      if (f === null || !ch.trim()) continue
      const a = clamp(f.a ?? 1)
      if (a <= 0.003) continue
      c.save()
      c.globalAlpha = base * a
      c.translate(L.xs[i] + (f.dx ?? 0), y + (f.dy ?? 0))
      if (f.r) c.rotate(f.r)
      const sx = (f.s ?? 1) * (f.sx ?? 1)
      const sy = (f.s ?? 1) * (f.sy ?? 1)
      if (sx !== 1 || sy !== 1) c.scale(sx, sy)
      setFont(c, L.size, o.weight ?? 900, o.fam ?? 'sans')
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.lineJoin = 'round'
      const blur = f.blur ?? 0
      if (kind === 'shadow') {
        const sb = (o.sblur ?? 0.05) * L.size + blur
        if (sb > 0.4) c.filter = `blur(${sb.toFixed(1)}px)`
        c.fillStyle = o.shadow as string
        c.fillText(ch, (o.sdx ?? 0.045) * L.size, (o.sdy ?? 0.06) * L.size)
      } else {
        if (blur > 0.4) c.filter = `blur(${blur.toFixed(1)}px)`
        if (kind === 'stroke') {
          c.strokeStyle = o.stroke as string
          c.lineWidth = (o.sw ?? 0.1) * L.size
          c.strokeText(ch, 0, 0)
        } else {
          c.fillStyle = f.color ?? (L.hi[i] && o.hi ? o.hi : o.color)
          c.fillText(ch, 0, 0)
        }
      }
      c.restore()
    }
  }
  if (o.shadow) pass('shadow')
  if (o.stroke) pass('stroke')
  pass('fill')
}

/** 一行字：排版 + 画，返回排版（宽度、每个字的位置） */
function glyphLine(c: C, s: string, x: number, y: number, o: GO, fx?: (i: number, n: number) => GFx): GLayout {
  const L = layoutGlyphs(c, s, x, o)
  drawGlyphs(c, L, y, o, fx)
  return L
}

// ── 版式 ──────────────────────────────────────────────────────────────

const POS: Array<[string, string]> = [
  ['chest', '胸前'],
  ['center', '画面中间'],
  ['top', '顶部'],
  ['low', '字幕上方']
]

/** 竖屏 / 横屏的几档高度 */
function posY(m: M, pos: string): number {
  const P0: Record<string, number> = { chest: 0.62, center: 0.5, top: 0.12, low: 0.72 }
  const L0: Record<string, number> = { chest: 0.7, center: 0.5, top: 0.16, low: 0.8 }
  return m.h * ((m.P ? P0 : L0)[pos] ?? (m.P ? 0.62 : 0.7))
}

/** 字号：参数按 u（短边 1%），横屏收 15% */
const sz = (m: M, n: number): number => m.u * n * (m.P ? 1 : 0.85)

/** 「竖屏画宽」尺度：横屏里头像附近的偏移按它算，不会被拉到画面两头 */
const span = (m: M): number => Math.min(m.w, m.h * 0.5625)

const FACE = [P.num('faceX', '人脸中心·水平', 0.5, 0, 1, 0.005), P.num('faceY', '人脸中心·垂直', 0.34, 0, 1, 0.005)]

/** 整组绕 (cx,cy) 缩放后画 */
function scaled(c: C, cx: number, cy: number, s: number, draw: () => void): void {
  if (s <= 0.002) return
  c.save()
  c.translate(cx, cy)
  c.scale(s, s)
  c.translate(-cx, -cy)
  draw()
  c.restore()
}

/** 列表文案：| / 换行 / 、分隔 */
const items = (s: string): string[] =>
  s
    .split(/\s*(?:\||\n)\s*/)
    .map((x) => x.trim())
    .filter(Boolean)

export const SHIYI: MotionAssetDef[] = [
  // ── 关键词大字 ──────────────────────────────────────────────────────
  motion({
    id: 'sy-keyword',
    name: '关键词大字·奶黄投影',
    cat: 'talk',
    sec: 2.5,
    build: 0.5,
    exit: 0.22,
    note: '口播里一个重点词：奶黄色超粗大字压在胸前，深灰硬投影往右下偏，弹出 / 由小变大 / 模糊显现 / 砸下 / 抖入 / 淡入六种入场。**词** 换强调色。「大杂烩」「实力不详」「给素材就行」这种一句话里的关键词用',
    params: [
      P.text('text', '关键词（**词** 换强调色）', '大杂烩'),
      P.pick('pos', '位置', 'chest', POS),
      P.num('size', '字号', 15, 5, 30, 0.5),
      P.color('fill', '字色', CREAM),
      { ...P.accent('#FF9B9B'), when: [{ key: 'text', has: '**' }] },
      P.pick('enter', '入场', 'pop', [
        ['pop', '弹出'],
        ['grow', '由小变大'],
        ['blur', '模糊显现'],
        ['slam', '砸下'],
        ['shake', '抖入'],
        ['fade', '淡入']
      ])
    ],
    draw(m) {
      const { c } = m
      const str = m.s('text').trim()
      if (!str) return
      const size = sz(m, m.n('size', 15))
      const y = posY(m, m.s('pos', 'chest'))
      const o: GO = { size, color: m.col('fill', CREAM), hi: m.col('accent', '#FF9B9B'), shadow: SHADOW, maxW: m.w * 0.9 }
      const enter = m.s('enter', 'pop')
      let s = 1
      let a = 1
      let blur = 0
      let dx = 0
      let dy = 0
      if (enter === 'pop') {
        s = lerp(0.22, 1, m.k(0, 0.32, E.outBack2))
        a = clamp(m.T / 0.08)
      } else if (enter === 'grow') {
        const k = m.k(0, 0.45, E.out3)
        s = lerp(0.6, 1, k)
        a = lerp(0.25, 1, clamp(k * 1.6))
      } else if (enter === 'blur') {
        const k = m.k(0, 0.42, E.out2)
        blur = (1 - k) * size * 0.3
        a = k
        dy = (1 - k) * -size * 0.2
      } else if (enter === 'slam') {
        const k = m.k(0, 0.16, E.in2)
        s = lerp(2.5, 1, k)
        a = clamp(k * 2.2)
          ;[dx, dy] = shakeAt(m.T, 0.16, m.u * 0.9, 0.28)
      } else if (enter === 'shake') {
        const k = m.k(0, 0.36)
        dx = Math.sin(m.T * 72) * m.u * 1.2 * (1 - k)
        dy = Math.cos(m.T * 57) * m.u * 0.5 * (1 - k)
        a = clamp(m.T / 0.06)
      } else a = m.k(0, 0.3)
      scaled(c, m.w / 2 + dx, y + dy, s, () => {
        c.translate(dx, dy)
        glyphLine(c, str, m.w / 2, y, o, () => ({ a, blur }))
      })
    }
  }),

  // ── 上下两行大字（上奶黄、下白，模糊显现） ──────────────────────────
  motion({
    id: 'sy-two-lines',
    name: '上下两行大字·模糊显现',
    cat: 'talk',
    sec: 3,
    build: 1.1,
    exit: 0.25,
    note: '标题大字从上方模糊落下变清晰（奶黄），过一会儿下面一行小一号的白字也由虚到实出来（「自学剪辑 / 不系统」「想学剪辑的朋友们 / 一定要看这一期」）',
    params: [
      P.text('t1', '第一行（大）', '自学剪辑'),
      P.text('t2', '第二行（小，留空不显示）', '不系统'),
      P.pick('pos', '位置', 'top', [
        ['top', '顶部'],
        ['chest', '胸前']
      ]),
      P.num('size', '第一行字号', 12.5, 5, 26, 0.5),
      P.num('size2', '第二行字号', 7.5, 3, 20, 0.5),
      P.color('fill', '第一行颜色', CREAM),
      P.color('fill2', '第二行颜色', '#FFFFFF'),
      P.num('delay2', '第二行出现时刻', 0.6, 0, 5, 0.05, '秒', 'anim')
    ],
    draw(m) {
      const { c } = m
      const s1 = sz(m, m.n('size', 12.5))
      const s2 = sz(m, m.n('size2', 7.5))
      const top = m.s('pos', 'top') === 'top'
      const y1 = top ? m.h * (m.P ? 0.105 : 0.15) : m.h * (m.P ? 0.6 : 0.64)
      const y2 = y1 + s1 * 0.62 + s2 * 0.8
      const t1 = m.s('t1').trim()
      if (t1) {
        const k = m.k(0, 0.42, E.out2)
        glyphLine(c, t1, m.w / 2, y1 + (1 - k) * -s1 * 0.35, { size: s1, color: m.col('fill', CREAM), shadow: SHADOW, maxW: m.w * 0.9 }, () => ({ a: k, blur: (1 - k) * s1 * 0.3 }))
      }
      const t2 = m.s('t2').trim()
      if (t2) {
        const k = m.k(Math.max(0, m.n('delay2', 0.6)), 0.38, E.out2)
        if (k > 0) {
          scaled(c, m.w / 2, y2, lerp(1.18, 1, k), () => {
            glyphLine(c, t2, m.w / 2, y2, { size: s2, color: m.col('fill2', '#FFFFFF'), shadow: SHADOW, maxW: m.w * 0.86 }, () => ({ a: k, blur: (1 - k) * s2 * 0.45 }))
          })
        }
      }
    }
  }),

  // ── 逐字砸落 ────────────────────────────────────────────────────────
  motion({
    id: 'sy-slam',
    name: '逐字砸落·巨字落位',
    cat: 'talk',
    sec: 2.5,
    build: 0.8,
    exit: 0.22,
    note: '一句话从左到右逐字砸下来：每个字先是三倍大、半透明，砸到原位，落地时整行轻震（「你给我过来」）。语气重、要吼出来的句子用',
    params: [
      P.text('text', '文案（**词** 换强调色）', '你给我过来'),
      P.pick('pos', '位置', 'chest', POS),
      P.num('size', '字号', 10, 4, 22, 0.5),
      P.color('fill', '字色', CREAM),
      { ...P.accent('#FF9B9B'), when: [{ key: 'text', has: '**' }] },
      P.num('stagger', '逐字间隔', 0.055, 0.02, 0.3, 0.005, '秒', 'anim')
    ],
    draw(m) {
      const { c } = m
      const str = m.s('text').trim()
      if (!str) return
      const size = sz(m, m.n('size', 10))
      const y = posY(m, m.s('pos', 'chest'))
      const st = Math.max(0.02, m.n('stagger', 0.055))
      const n = richChars(str).list.length
      let sh: [number, number] = [0, 0]
      for (let i = n - 1; i >= 0; i -= 1) {
        const land = 0.02 + i * st + 0.13
        if (m.T >= land) {
          sh = shakeAt(m.T, land, m.u * 0.55, 0.2)
          break
        }
      }
      c.save()
      c.translate(sh[0], sh[1])
      glyphLine(c, str, m.w / 2, y, { size, color: m.col('fill', CREAM), hi: m.col('accent', '#FF9B9B'), shadow: SHADOW, maxW: m.w * 0.9 }, (i) => {
        const k = m.k(0.02 + i * st, 0.13, E.in2)
        if (k <= 0) return null
        return { s: lerp(3.3, 1, k), a: lerp(0.4, 1, k) }
      })
      c.restore()
    }
  }),

  // ── 白字弹出 + 残影 ────────────────────────────────────────────────
  motion({
    id: 'sy-pop-ghost',
    name: '白字弹出·残影拖尾',
    cat: 'talk',
    sec: 2,
    build: 0.45,
    exit: 0.2,
    note: '一个词从小弹到比原尺寸略大再回落，弹的时候身后拖三层残影（「所有」「独立接」）。短促的强调词用',
    params: [
      P.text('text', '文案', '所有'),
      P.pick('pos', '位置', 'chest', POS),
      P.num('size', '字号', 11, 4, 26, 0.5),
      P.color('fill', '字色', '#FFFFFF'),
      P.pick('from', '残影方向', 'left', [
        ['left', '往左拖'],
        ['right', '往右拖'],
        ['down', '往下拖']
      ])
    ],
    draw(m) {
      const { c } = m
      const str = m.s('text').trim()
      if (!str) return
      const size = sz(m, m.n('size', 11))
      const y = posY(m, m.s('pos', 'chest'))
      const k = m.k(0, 0.32, E.outBack2)
      const s = lerp(0.3, 1, k)
      const kg = m.k(0.04, 0.34, E.out2)
      const dir = m.s('from', 'left')
      const vx = dir === 'left' ? -1 : dir === 'right' ? 1 : 0
      const vy = dir === 'down' ? 1 : 0
      const o: GO = { size, color: m.col('fill', '#FFFFFF'), shadow: SHADOW, maxW: m.w * 0.9 }
      for (let j = 3; j >= 1; j -= 1) {
        const a = 0.32 * (1 - kg) * (1 - (j - 1) * 0.25)
        if (a <= 0.01) continue
        const off = j * size * 0.24 * (1 - kg)
        scaled(c, m.w / 2 + vx * off, y + vy * off, s * (1 - j * 0.04), () => {
          glyphLine(c, str, m.w / 2 + vx * off, y + vy * off, { ...o, shadow: undefined }, () => ({ a }))
        })
      }
      scaled(c, m.w / 2, y, s, () => {
        glyphLine(c, str, m.w / 2, y, o, () => ({ a: clamp(m.T / 0.06) }))
      })
    }
  }),

  // ── 波浪扭曲入场 ───────────────────────────────────────────────────
  motion({
    id: 'sy-wave-in',
    name: '波浪扭曲入场',
    cat: 'talk',
    sec: 2.2,
    build: 0.5,
    exit: 0.22,
    note: '大字先像水波一样扭着出现，0.3 秒内抚平、稍微放大到位（「实力不详」）。带点调侃、不确定语气的词用',
    params: [
      P.text('text', '文案（**词** 换强调色）', '实力不详'),
      P.pick('pos', '位置', 'chest', POS),
      P.num('size', '字号', 12, 4, 26, 0.5),
      P.color('fill', '字色', CREAM),
      { ...P.accent('#FF9B9B'), when: [{ key: 'text', has: '**' }] },
      P.num('wave', '扭曲幅度', 1, 0.2, 2.5, 0.05)
    ],
    draw(m) {
      const { c } = m
      const str = m.s('text').trim()
      if (!str) return
      const size = sz(m, m.n('size', 12))
      const y = posY(m, m.s('pos', 'chest'))
      const k = m.k(0, 0.34, E.out3)
      const o: GO = { size, color: m.col('fill', CREAM), hi: m.col('accent', '#FF9B9B'), shadow: SHADOW, maxW: m.w * 0.9 }
      if (k >= 1) {
        glyphLine(c, str, m.w / 2, y, o)
        return
      }
      const L = layoutGlyphs(c, str, m.w / 2, o)
      const pad = L.size * 0.5
      const cw = Math.ceil(L.total + pad * 2)
      const ch = Math.ceil(L.size * 1.6 + pad)
      const off = waveCanvas(cw, ch)
      if (!off) return
      const g = off.getContext('2d') as C
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, cw, ch)
      g.globalAlpha = 1
      g.translate(pad - L.left, 0)
      drawGlyphs(g, L, ch / 2, o)
      g.setTransform(1, 0, 0, 1, 0, 0)
      const amp = (1 - k) * L.size * 0.24 * m.n('wave', 1)
      const s = lerp(0.82, 1, k)
      const x0 = L.left - pad
      const y0 = y - ch / 2
      c.save()
      c.globalAlpha *= clamp(m.T / 0.08)
      scaled(c, m.w / 2, y, s, () => {
        const step = Math.max(2, Math.round(L.size / 40))
        for (let yy = 0; yy < ch; yy += step) {
          const dx = Math.sin((yy / ch) * TAU * 1.7 + m.T * 22) * amp
          c.drawImage(off, 0, yy, cw, step, x0 + dx, y0 + yy, cw, step)
        }
      })
      c.restore()
    }
  }),

  // ── 侧滑大标题（珊瑚红） ────────────────────────────────────────────
  motion({
    id: 'sy-slide-title',
    name: '侧滑大标题·珊瑚红',
    cat: 'talk',
    sec: 3,
    build: 0.6,
    exit: 0.25,
    note: '顶部一行珊瑚红粗字从画面左边（或右边）快速滑进来、带两层残影，靠边停住（「万能的思路」）。章节小标题、本段主题用',
    params: [
      P.text('text', '标题（**词** 换强调色）', '万能的思路'),
      P.color('fill', '字色', '#F27D83'),
      { ...P.accent(CREAM), when: [{ key: 'text', has: '**' }] },
      P.num('size', '字号', 10, 4, 22, 0.5),
      P.pick('from', '从哪边进来', 'left', [
        ['left', '从左边'],
        ['right', '从右边']
      ]),
      P.pick('pos', '位置', 'top', POS)
    ],
    draw(m) {
      const { c } = m
      const str = m.s('text').trim()
      if (!str) return
      const size = sz(m, m.n('size', 10))
      const pos = m.s('pos', 'top')
      const y = pos === 'top' ? m.h * (m.P ? 0.072 : 0.12) : posY(m, pos)
      const left = m.s('from', 'left') === 'left'
      const margin = m.w * 0.055
      const o: GO = { size, color: m.col('fill', '#F27D83'), hi: m.col('accent', CREAM), shadow: SHADOW, maxW: m.w - margin * 2, align: left ? 'left' : 'right' }
      const x = left ? margin : m.w - margin
      const k = m.k(0, 0.42, E.out4)
      const travel = (1 - k) * m.w * (left ? -1 : 1)
      for (let j = 2; j >= 1; j -= 1) {
        const a = 0.28 * (1 - k)
        if (a > 0.01) glyphLine(c, str, x + travel - (left ? 1 : -1) * j * size * 0.6 * (1 - k), y, { ...o, shadow: undefined }, () => ({ a: a / j }))
      }
      glyphLine(c, str, x + travel, y, o)
    }
  }),

  // ── 金粉闪光显现 ───────────────────────────────────────────────────
  motion({
    id: 'sy-sparkle-title',
    name: '金粉闪光显现标题',
    cat: 'talk',
    sec: 3.5,
    build: 1.6,
    exit: 0.3,
    note: '深色画面中间一行标题先带金光和闪粉从左往右亮出来，金色褪成白字，下面一行奶黄小字（「(实战版)」）由虚到实（「学剪辑的全流程」）。片头、章节开头用',
    params: [
      P.text('t1', '标题', '学剪辑的全流程'),
      P.text('t2', '副标题（留空不显示）', '(实战版)'),
      P.color('fill', '标题定格颜色', '#FFFFFF'),
      P.color('gold', '金光颜色', '#F6C453'),
      P.color('fill2', '副标题颜色', CREAM),
      P.num('size', '标题字号', 8.5, 4, 18, 0.5),
      P.num('size2', '副标题字号', 6, 3, 14, 0.5),
      P.pick('pos', '位置', 'center', POS)
    ],
    draw(m) {
      const { c } = m
      const t1 = m.s('t1').trim()
      if (!t1) return
      const s1 = sz(m, m.n('size', 8.5))
      const s2 = sz(m, m.n('size2', 6))
      const y = posY(m, m.s('pos', 'center')) - s1 * 0.3
      const gold = m.col('gold', '#F6C453')
      const kr = m.k(0, 0.55, E.out2)
      const kc = m.k(0.5, 0.45, E.io2)
      const col = mixColor(gold, m.col('fill', '#FFFFFF'), kc)
      const o: GO = { size: s1, color: col, maxW: m.w * 0.9 }
      const L = layoutGlyphs(c, t1, m.w / 2, o)
      const n = L.list.length
      const reveal = (i: number): GFx => ({ a: clamp(kr * (n + 2) - i - 0.5) })
      // 金色光晕（先画）
      if (kc < 1) drawGlyphs(c, L, y, { ...o, color: rgba(gold, 0.95), shadow: rgba(gold, 0.85 * (1 - kc)), sdx: 0, sdy: 0, sblur: 0.32 }, reveal)
      drawGlyphs(c, L, y, { ...o, shadow: rgba(INK, 0.55 * kc), sdx: 0.03, sdy: 0.05, sblur: 0.05 }, reveal)
      // 闪粉：亮出来的那一段周围
      if (kc < 1) {
        const x0 = L.left
        const ww = L.total * Math.min(1, kr * 1.15)
        for (let i = 0; i < 26; i += 1) {
          const px = x0 + hash(i, 3) * ww
          const py = y + (hash(i, 7) - 0.5) * s1 * 1.6
          const f = fract(m.t / (0.5 + hash(i, 11) * 0.6) + hash(i, 13))
          const a = bell(f) * (1 - kc)
          sparkle(c, px, py, s1 * (0.06 + hash(i, 17) * 0.1) * (0.4 + 0.6 * a), shade(gold, 0.45), a, f)
        }
      }
      const t2 = m.s('t2').trim()
      if (t2) {
        const k2 = m.k(1.2, 0.45, E.out2)
        if (k2 > 0) glyphLine(c, t2, m.w / 2, y + s1 * 0.6 + s2 * 0.85, { size: s2, color: m.col('fill2', CREAM), shadow: SHADOW, sblur: 0.06, maxW: m.w * 0.8 }, () => ({ a: k2, blur: (1 - k2) * s2 * 0.5 }))
      }
    }
  }),

  // ── 头部两侧手写词 ─────────────────────────────────────────────────
  motion({
    id: 'sy-hand-tags',
    name: '头部手写词·依次冒出',
    cat: 'talk',
    sec: 4,
    build: 1.6,
    exit: 0.3,
    note: '白色手写小词带深色描边，歪歪斜斜地挨个冒在头顶两侧 / 头四周（「边分析 / 边做」「美妆 情绪 搞笑 知识」），**词** 换黄色。人脸位置（faceX / faceY）会自动对到片段的脸上',
    params: [
      P.text('words', '手写词（| 分隔，**词** 换黄色）', '边分析|边做'),
      // 字号见下面 size：参考帧里「边分析」一个字约画宽 6.5%
      P.pick('layout', '摆法', 'top', [
        ['top', '头顶两侧'],
        ['around', '头四周'],
        ['stack', '左上一串（斜排）'],
        ['chest', '胸前左右']
      ]),
      P.color('fill', '字色', '#FFFFFF'),
      { ...P.accent('#FFE65C'), when: [{ key: 'words', has: '**' }] },
      P.num('size', '字号', 6.2, 2, 14, 0.1),
      P.num('stagger', '依次出现间隔', 0.45, 0.05, 2, 0.05, '秒', 'anim'),
      ...FACE
    ],
    draw(m) {
      const { c } = m
      const words = items(m.s('words')).slice(0, 6)
      if (!words.length) return
      const size = sz(m, m.n('size', 6.2))
      const fx = m.n('faceX', 0.5) * m.w
      const fy = m.n('faceY', 0.34) * m.h
      const W0 = span(m)
      const H0 = W0 / 0.5625
      const SPOTS: Record<string, Array<[number, number, number]>> = {
        top: [
          [-0.25, -0.17, -9],
          [0.2, -0.15, -6],
          [-0.33, -0.07, 7],
          [0.33, -0.05, -5],
          [0, -0.23, -3],
          [-0.12, -0.25, 6]
        ],
        around: [
          [-0.3, -0.15, -8],
          [0.3, -0.14, 7],
          [-0.36, 0.04, -6],
          [0.36, 0.06, 5],
          [0, -0.24, -2],
          [0, 0.16, 3]
        ],
        stack: [
          [-0.18, -0.215, -15],
          [-0.15, -0.175, -15],
          [-0.12, -0.135, -15],
          [-0.09, -0.095, -15],
          [-0.06, -0.055, -15],
          [-0.03, -0.015, -15]
        ],
        chest: [
          [-0.22, 0.2, -7],
          [0.24, 0.23, 6],
          [-0.2, 0.26, 5],
          [0.22, 0.29, -5],
          [0, 0.32, 0],
          [0, 0.36, 0]
        ]
      }
      const spots = SPOTS[m.s('layout', 'top')] ?? SPOTS.top
      const st = Math.max(0.05, m.n('stagger', 0.45))
      words.forEach((wd, i) => {
        const k = m.k(0.05 + i * st, 0.26, E.outBack2)
        if (k <= 0) return
        const [ox, oy, deg] = spots[i % spots.length]
        const o: GO = { size, fam: 'kai', weight: 800, color: m.col('fill', '#FFFFFF'), hi: m.col('accent', '#FFE65C'), stroke: INK, sw: 0.14, shadow: 'rgba(0,0,0,0.45)', sdx: 0.03, sdy: 0.05, sblur: 0.08 }
        const L = layoutGlyphs(c, wd, 0, o)
        const half = L.total / 2 + size * 0.3
        const x = clamp(fx + ox * W0, half, m.w - half)
        const y = clamp(fy + oy * H0 + Math.sin(m.t * 1.8 + i * 1.7) * m.u * 0.25, size, m.h - size)
        c.save()
        c.translate(x, y)
        c.rotate((deg * Math.PI) / 180)
        c.scale(k, k)
        drawGlyphs(c, L, 0, o, () => ({ a: clamp(k * 2) }))
        c.restore()
      })
    }
  }),

  // ── 逐笔手写 ───────────────────────────────────────────────────────
  motion({
    id: 'sy-write-on',
    name: '手写字·逐笔写出',
    cat: 'talk',
    sec: 3.5,
    build: 1.8,
    exit: 0.3,
    note: '一行白色手写字按真实笔顺一笔一笔写出来（「高级感vlog片头」），带一圈淡淡的深色描边压在画面上也看得清。签名感、vlog 片头、轻松语气用',
    params: [
      P.text('text', '文案', '高级感vlog片头'),
      P.pick('style', '笔触', 'pen', [
        ['pen', '签字笔'],
        ['kai', '描红原笔画'],
        ['marker', '马克笔'],
        ['bubble', '泡泡胖字'],
        ['brush', '毛笔']
      ]),
      P.color('fill', '字色', '#FFFFFF'),
      P.num('size', '字号', 6, 2, 16, 0.1),
      P.pick('pos', '位置', 'chest', POS),
      P.num('writeSec', '写完用时（0 = 按笔画数自动）', 0, 0, 6, 0.1, '秒', 'anim')
    ],
    draw(m) {
      const { c } = m
      const str = m.s('text').trim()
      if (!str) return
      let size = sz(m, m.n('size', 6))
      const y = posY(m, m.s('pos', 'chest'))
      const style = m.s('style', 'pen') as HandStyle
      const mk = (px: number) =>
        handSpec({ text: str, size: px, style, fill: m.col('fill', '#FFFFFF'), edge: 'rgba(24,26,30,0.55)', edgeWidth: 0.07, taper: 0.4, dry: 0, jitter: 0.004, reveal: 'stroke', seed: 3 })
      let spec = mk(size)
      const wide = measureHandText(spec).w
      if (wide > m.w * 0.88) {
        size *= (m.w * 0.88) / wide
        spec = mk(size)
      }
      const sec = m.n('writeSec', 0) || handWriteSeconds(str)
      c.save()
      c.translate(m.w / 2, y)
      paintHandText(c, spec, { write: (m.T - 0.05) / Math.max(0.1, sec), time: m.t })
      c.restore()
    }
  }),

  // ── 错位两行小字（逐字打出） ───────────────────────────────────────
  motion({
    id: 'sy-stagger-lines',
    name: '错位两行小字·逐字打出',
    cat: 'talk',
    sec: 3.5,
    build: 1.8,
    exit: 0.3,
    note: '两行奶黄小字一行接一行逐字打出，第二行往右错开半截（「自己每一步要怎么走 / 哪一步有所欠缺」）。口播长句拆成两段时当字幕的强调版用',
    params: [
      P.text('t1', '第一行', '自己每一步要怎么走'),
      P.text('t2', '第二行（留空不显示）', '哪一步有所欠缺'),
      P.color('fill', '字色', CREAM),
      P.num('size', '字号', 4.4, 2, 10, 0.1),
      P.num('shift', '第二行右移（画宽比例）', 0.12, -0.3, 0.3, 0.01),
      P.pick('pos', '位置', 'center', POS),
      P.num('charSec', '逐字间隔', 0.06, 0.01, 0.3, 0.005, '秒', 'anim')
    ],
    draw(m) {
      const { c } = m
      const size = sz(m, m.n('size', 4.4))
      const pos = m.s('pos', 'center')
      const y1 = pos === 'center' ? m.h * (m.P ? 0.42 : 0.6) : posY(m, pos)
      const cs = Math.max(0.01, m.n('charSec', 0.06))
      const o: GO = { size, fam: 'round', weight: 800, color: m.col('fill', CREAM), stroke: INK, sw: 0.16, shadow: 'rgba(0,0,0,0.5)', sdx: 0.03, sdy: 0.06, sblur: 0.06, maxW: m.w * 0.84 }
      const lines = [m.s('t1').trim(), m.s('t2').trim()]
      let clock = 0.05
      lines.forEach((str, li) => {
        if (!str) return
        const n = richChars(str).list.length
        const x = m.w / 2 + (li === 1 ? m.n('shift', 0.12) * m.w : 0)
        const t0 = clock
        glyphLine(c, str, x, y1 + li * size * 1.45, o, (i) => {
          const k = m.k(t0 + i * cs, 0.1, E.out2)
          if (k <= 0) return null
          return { a: k, s: lerp(1.35, 1, k) }
        })
        clock += n * cs + 0.25
      })
    }
  }),

  // ── 要点小字逐条出现 ───────────────────────────────────────────────
  motion({
    id: 'sy-bullets',
    name: '要点小字·逐条出现',
    cat: 'talk',
    sec: 5,
    build: 2.2,
    exit: 0.3,
    note: '画面左侧一列「· 小字要点」一条一条滑出来（「· 为啥要这么做？」「· 应在哪个地方比较好？」），**词** 换强调色。讲到几个注意点时挂在人旁边用',
    params: [
      P.text('items', '要点（| 分隔，**词** 换强调色）', '为啥要这么做？|应在哪个地方比较好？'),
      P.color('fill', '字色', CREAM),
      { ...P.accent('#FFFFFF'), when: [{ key: 'items', has: '**' }] },
      P.num('size', '字号', 3.8, 2, 9, 0.1),
      P.pick('pos', '位置', 'mid', [
        ['mid', '左侧中部'],
        ['top', '左上角'],
        ['low', '左下（字幕上方）']
      ]),
      P.num('stagger', '逐条间隔', 0.7, 0.1, 3, 0.05, '秒', 'anim')
    ],
    draw(m) {
      const { c } = m
      const list = items(m.s('items')).slice(0, 8)
      if (!list.length) return
      const size = sz(m, m.n('size', 3.8))
      const pos = m.s('pos', 'mid')
      const y0 = m.h * (pos === 'top' ? (m.P ? 0.085 : 0.12) : pos === 'low' ? (m.P ? 0.62 : 0.66) : m.P ? 0.42 : 0.4)
      const x = m.w * (m.P ? 0.07 : 0.06)
      const st = Math.max(0.1, m.n('stagger', 0.7))
      const o: GO = { size, weight: 800, color: m.col('fill', CREAM), hi: m.col('accent', '#FFFFFF'), stroke: INK, sw: 0.14, shadow: 'rgba(0,0,0,0.5)', sdx: 0.03, sdy: 0.06, align: 'left', maxW: m.w * 0.8 }
      list.forEach((it, i) => {
        const k = m.k(0.1 + i * st, 0.3, E.out3)
        if (k <= 0) return
        glyphLine(c, `· ${it}`, x + (1 - k) * -size * 1.4, y0 + i * size * 1.6, o, () => ({ a: k }))
      })
    }
  }),

  // ── 红色喜庆横幅（上下两条） ───────────────────────────────────────
  motion({
    id: 'sy-banner',
    name: '红色横幅·上下两条',
    cat: 'talk',
    sec: 4,
    build: 1.6,
    exit: 0.3,
    note: '画面上下各拉开一条大红横幅（金色点点镶边），奶黄大字按空格分词一个词一个词弹上去（「大胆粗剪 整体精剪 / 遇到重点 效果再剪」）。口诀、总结、喜庆语气用；配黑底抠像人物更像原片',
    params: [
      P.text('t1', '上横幅（空格分词）', '大胆粗剪 整体精剪'),
      P.text('t2', '下横幅（留空只要上面一条）', '遇到重点 效果再剪'),
      P.color('red', '横幅颜色', '#EC1E35'),
      P.color('gold', '镶边颜色', '#FFD24A'),
      P.color('fill', '字色', CREAM),
      P.num('size', '字号', 6.2, 3, 12, 0.1),
      P.num('stagger', '逐词间隔', 0.35, 0.05, 2, 0.05, '秒', 'anim')
    ],
    draw(m) {
      const { c } = m
      const size = sz(m, m.n('size', 6.2))
      const red = m.col('red', '#EC1E35')
      const gold = m.col('gold', '#FFD24A')
      const st = Math.max(0.05, m.n('stagger', 0.35))
      const bw = m.w * (m.P ? 0.94 : 0.8)
      const bh = size * 1.95
      const rows: Array<[string, number, number]> = [
        [m.s('t1').trim(), m.h * (m.P ? 0.115 : 0.13), 0],
        [m.s('t2').trim(), m.h * (m.P ? 0.8 : 0.86), 0.22]
      ]
      rows.forEach(([str, cy, d0]) => {
        if (!str) return
        const ku = m.k(d0, 0.32, E.out3)
        if (ku <= 0) return
        const w = bw * ku
        const x = m.w / 2 - w / 2
        const g = c.createLinearGradient(0, cy - bh / 2, 0, cy + bh / 2)
        g.addColorStop(0, shade(red, 0.12))
        g.addColorStop(0.5, red)
        g.addColorStop(1, shade(red, -0.18))
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.35)'
        c.shadowBlur = m.u * 1.4
        c.shadowOffsetY = m.u * 0.5
        fillRR(c, x, cy - bh / 2, w, bh, bh * 0.08, g)
        c.restore()
        // 金点镶边
        const inset = bh * 0.13
        const step = bh * 0.22
        c.fillStyle = gold
        for (let px = x + inset; px <= x + w - inset; px += step) {
          c.beginPath()
          c.arc(px, cy - bh / 2 + inset, bh * 0.035, 0, TAU)
          c.arc(px, cy + bh / 2 - inset, bh * 0.035, 0, TAU)
          c.fill()
        }
        c.strokeStyle = rgba(gold, 0.9)
        c.lineWidth = Math.max(1, bh * 0.025)
        rr(c, x + inset * 1.9, cy - bh / 2 + inset * 1.9, w - inset * 3.8, bh - inset * 3.8, bh * 0.04)
        c.stroke()
        if (ku < 1) return
        // 词：按空格分组，一组一组弹
        const groups = str.split(/\s+/).filter(Boolean)
        const L = layoutGlyphs(c, groups.join('　'), m.w / 2, { size, color: m.col('fill', CREAM), maxW: bw * 0.86 })
        let gi = 0
        const owner: number[] = []
        for (const ch of L.list) {
          if (ch === '　') gi += 1
          owner.push(gi)
        }
        drawGlyphs(c, L, cy + size * 0.02, { size: L.size, color: m.col('fill', CREAM), shadow: 'rgba(90,0,10,0.85)', sdx: 0.03, sdy: 0.06, sblur: 0.04 }, (i) => {
          const k = m.k(d0 + 0.32 + owner[i] * st, 0.24, E.outBack2)
          if (k <= 0) return null
          return { s: k, a: clamp(k * 2) }
        })
      })
    }
  }),

  // ── 便利贴（胶带 + 卷页飞入 + 逐字） ───────────────────────────────
  motion({
    id: 'sy-sticky-note',
    name: '便利贴·胶带卷页飞入',
    cat: 'talk',
    sec: 5,
    build: 2.4,
    exit: 0.3,
    note: '一张白色便利贴卷着右下角从左边飞进来、压平，顶上一条橙色和纸胶带；黄色描边标题弹出，下面两行灰字逐字打出（「不适合 / 没有大量空闲时间…」）。适合 / 不适合、注意事项用；配米黄纸纹底（视频效果「纸纹底」）最像原片',
    params: [
      P.text('title', '标题', '不适合'),
      P.text('body', '正文（| 或换行分行）', '没有大量空闲时间|没有充足的学习资源的人'),
      P.color('paper', '纸色', '#FFFFFF'),
      P.color('tape', '胶带颜色', '#F9CC9B'),
      P.color('titleColor', '标题颜色', '#FAFD9C'),
      P.color('bodyColor', '正文颜色', '#8E8E8E'),
      P.num('size', '标题字号', 11, 4, 18, 0.1),
      P.num('cy', '便签中心·垂直', 0.47, 0.2, 0.8, 0.005),
      P.num('charSec', '逐字间隔', 0.07, 0.01, 0.3, 0.005, '秒', 'anim')
    ],
    draw(m) {
      const { c } = m
      const cw = Math.min(m.w * 0.72, m.h * 0.42)
      const chh = cw * 0.9
      const cx = m.w / 2
      const cy = m.n('cy', 0.47) * m.h
      const k = m.k(0, 0.5, E.out3)
      const curl = 1 - m.k(0.28, 0.42, E.out2)
      const ox = (1 - k) * -(m.w * 0.85)
      const rot = (1 - k) * -0.32
      c.save()
      c.translate(cx + ox, cy)
      c.rotate(rot)
      const x = -cw / 2
      const y = -chh / 2
      const cut = curl * cw * 0.36
      // 纸（右下角卷起）
      const paperPath = (): void => {
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + cw, y)
        c.lineTo(x + cw, y + chh - cut)
        c.lineTo(x + cw - cut, y + chh)
        c.lineTo(x, y + chh)
        c.closePath()
      }
      c.save()
      c.shadowColor = 'rgba(80,60,20,0.22)'
      c.shadowBlur = m.u * 2
      c.shadowOffsetY = m.u * 0.6
      paperPath()
      c.fillStyle = m.col('paper', '#FFFFFF')
      c.fill()
      c.restore()
      if (cut > 0.5) {
        // 翻起来的角：浅灰渐变三角 + 下面一点投影
        c.save()
        c.shadowColor = 'rgba(60,40,10,0.28)'
        c.shadowBlur = cut * 0.25
        c.shadowOffsetX = -cut * 0.06
        c.shadowOffsetY = -cut * 0.06
        c.beginPath()
        c.moveTo(x + cw, y + chh - cut)
        c.quadraticCurveTo(x + cw - cut * 0.55, y + chh - cut * 0.55, x + cw - cut * 0.95, y + chh - cut * 0.95)
        c.quadraticCurveTo(x + cw - cut * 0.55, y + chh - cut * 0.55, x + cw - cut, y + chh)
        c.closePath()
        const fg = c.createLinearGradient(x + cw - cut, y + chh - cut, x + cw, y + chh)
        fg.addColorStop(0, '#d9d6cf')
        fg.addColorStop(1, '#ffffff')
        c.fillStyle = fg
        c.fill()
        c.restore()
      }
      // 胶带
      const tw = cw * 0.36
      const th = cw * 0.085
      c.save()
      c.translate(0, y + th * 0.08)
      c.rotate(0.02)
      c.beginPath()
      const teeth = 5
      c.moveTo(-tw / 2, -th / 2)
      c.lineTo(tw / 2, -th / 2)
      for (let i = 1; i <= teeth; i += 1) c.lineTo(tw / 2 + (i % 2 ? th * 0.08 : 0), -th / 2 + (th * i) / teeth)
      c.lineTo(-tw / 2, th / 2)
      for (let i = teeth - 1; i >= 0; i -= 1) c.lineTo(-tw / 2 - (i % 2 ? th * 0.08 : 0), -th / 2 + (th * i) / teeth)
      c.closePath()
      c.fillStyle = rgba(m.col('tape', '#F9CC9B'), 0.92)
      c.fill()
      c.restore()
      // 标题（参考帧：「不适合」一个字约画宽 12%，在便签上沿往下 22%）
      const ts = Math.min(sz(m, m.n('size', 11)), cw * 0.17)
      const title = m.s('title').trim()
      if (title) {
        const kt = m.k(0.55, 0.26, E.outBack2)
        if (kt > 0) {
          scaled(c, 0, y + chh * 0.22, kt, () => {
            glyphLine(c, title, 0, y + chh * 0.22, { size: ts, color: m.col('titleColor', '#FAFD9C'), stroke: '#5a4a1a', sw: 0.08, shadow: 'rgba(120,100,40,0.35)', sdx: 0.03, sdy: 0.05, maxW: cw * 0.86 })
          })
        }
      }
      // 正文逐字（参考帧：一个字约画宽 5.8%，第一行在便签 46% 高）
      const lines = items(m.s('body')).slice(0, 4)
      const bs = Math.min(ts * 0.5, (cw * 0.8) / Math.max(1, ...lines.map((s) => Array.from(s).length)))
      const cs = Math.max(0.01, m.n('charSec', 0.07))
      let clock = 0.85
      lines.forEach((str, li) => {
        const n = Array.from(str).length
        const t0 = clock
        glyphLine(c, str, x + cw * 0.1, y + chh * 0.46 + li * bs * 1.55, { size: bs, weight: 700, color: m.col('bodyColor', '#8E8E8E'), align: 'left', maxW: cw * 0.82 }, (i) => (m.T >= t0 + i * cs ? { a: m.k(t0 + i * cs, 0.06) } : null))
        clock += n * cs + 0.2
      })
      c.restore()
    }
  }),

  // ── 左上大号序号 ───────────────────────────────────────────────────
  motion({
    id: 'sy-number',
    name: '左上大号序号',
    cat: 'talk',
    sec: 3,
    build: 0.45,
    exit: 0.25,
    note: '画面左上角一个奶黄大号数字弹出来（「1」「2」），讲第几点时挂在整段上。配视频效果「缩成小窗」把画面缩小、数字压在小窗外的黑边上最像原片',
    params: [
      P.text('text', '序号', '1'),
      P.color('fill', '颜色', CREAM),
      // 参考帧里「1」高约画高 12%
      P.num('size', '字号', 26, 6, 40, 0.5),
      P.pick('corner', '位置', 'tl', [
        ['tl', '左上'],
        ['tc', '上中'],
        ['tr', '右上']
      ])
    ],
    draw(m) {
      const { c } = m
      const str = m.s('text').trim()
      if (!str) return
      const size = sz(m, m.n('size', 26))
      const corner = m.s('corner', 'tl')
      const x = corner === 'tc' ? m.w / 2 : corner === 'tr' ? m.w * 0.86 : m.w * (m.P ? 0.15 : 0.08)
      const y = m.h * (m.P ? 0.035 : 0.06) + size * 0.42
      const k = m.k(0, 0.32, E.outBack2)
      scaled(c, x, y, lerp(0.2, 1, k), () => {
        glyphLine(c, str, x, y, { size, fam: 'num', weight: 900, color: m.col('fill', CREAM), shadow: SHADOW, sdx: 0.05, sdy: 0.07 }, () => ({ a: clamp(m.T / 0.06) }))
      })
    }
  }),

  // ── 软件图标逐个弹出 ───────────────────────────────────────────────
  motion({
    id: 'sy-app-icons',
    name: '软件图标·逐个弹出',
    cat: 'talk',
    sec: 4,
    build: 2,
    exit: 0.3,
    note: '胸前一排软件图标从左到右一个个弹出来（剪映 / Pr / Ae / 达芬奇 / C4D，也认 Ps / Ai / Au / FCPX），没认出来的名字画成彩色圆角方块 + 首字。讲到用什么软件时配合手势用',
    params: [
      P.text('items', '软件（| 分隔）', '剪映|Pr|Ae|达芬奇|C4D'),
      P.num('size', '图标大小', 7.2, 3, 14, 0.1),
      P.num('gapK', '间距（图标宽的倍数）', 0.55, 0, 2, 0.05),
      P.pick('pos', '位置', 'chest', POS),
      P.num('stagger', '逐个间隔', 0.3, 0.05, 2, 0.05, '秒', 'anim')
    ],
    draw(m) {
      const { c } = m
      const list = items(m.s('items')).slice(0, 8)
      if (!list.length) return
      let d = sz(m, m.n('size', 7.2))
      let gap = d * m.n('gapK', 0.55)
      const total = list.length * d + (list.length - 1) * gap
      if (total > m.w * 0.9) {
        const f = (m.w * 0.9) / total
        d *= f
        gap *= f
      }
      const y = posY(m, m.s('pos', 'chest')) + m.h * (m.P ? 0.05 : 0)
      const x0 = m.w / 2 - (list.length * d + (list.length - 1) * gap) / 2 + d / 2
      const st = Math.max(0.05, m.n('stagger', 0.3))
      list.forEach((name, i) => {
        const k = m.k(0.05 + i * st, 0.28, E.outBack2)
        if (k <= 0) return
        const cx = x0 + i * (d + gap)
        scaled(c, cx, y, k, () => appIcon(c, name, cx, y, d, i))
      })
    }
  }),

  // ── 雏菊光斑漂浮 ───────────────────────────────────────────────────
  motion({
    id: 'sy-daisy-float',
    name: '小雏菊 + 星光 + 光斑漂浮',
    cat: 'talk',
    sec: 4,
    build: 0.8,
    exit: 0.4,
    note: '头四周慢慢漂着几朵白瓣小雏菊、一闪一闪的四角星光和柔光泡泡，营造轻松可爱的氛围（原片讲「但是绝对是实打实的」那段）。人脸位置（faceX / faceY）对到脸上，元素绕着头不挡脸',
    params: [
      P.num('amount', '数量', 1, 0.3, 2.5, 0.05),
      P.flag('daisy', '小雏菊', true),
      P.flag('star', '星光', true),
      P.flag('bokeh', '光斑泡泡', true),
      P.color('petal', '花瓣颜色', '#FFFFFF'),
      P.color('core', '花心颜色', '#FFC928'),
      ...FACE
    ],
    draw(m) {
      const { c } = m
      const fx = m.n('faceX', 0.5) * m.w
      const fy = m.n('faceY', 0.34) * m.h
      const W0 = span(m)
      const amt = m.n('amount', 1)
      const kinds: Array<[string, number]> = []
      if (m.b('daisy', true)) kinds.push(['daisy', Math.round(7 * amt)])
      if (m.b('star', true)) kinds.push(['star', Math.round(9 * amt)])
      if (m.b('bokeh', true)) kinds.push(['bokeh', Math.round(5 * amt)])
      let idx = 0
      for (const [kind, n] of kinds) {
        for (let i = 0; i < n; i += 1) {
          idx += 1
          const h1 = hash(idx, 1)
          const h2 = hash(idx, 2)
          const h3 = hash(idx, 3)
          // 绕头一圈（只空出下巴以下那一块），慢慢转、上下浮
          const ang = -Math.PI / 2 + (h1 - 0.5) * Math.PI * 1.6 + m.t * 0.06 * (h2 > 0.5 ? 1 : -1)
          const rad = W0 * (0.26 + 0.18 * h2)
          const x = fx + Math.cos(ang) * rad * 1.05
          const y = fy + Math.sin(ang) * rad * 0.95 + Math.sin(m.t * (0.8 + h3) + idx) * m.u * 0.8
          const born = m.k(h3 * 0.6, 0.35, E.outBack)
          if (born <= 0) continue
          if (kind === 'daisy') {
            const r = m.u * (2.1 + h3 * 1.3) * born
            daisy(c, x, y, r, m.t * (0.4 + h2) * (h1 > 0.5 ? 1 : -1), m.col('petal', '#FFFFFF'), m.col('core', '#FFC928'))
          } else if (kind === 'star') {
            const f = fract(m.t / (0.9 + h1 * 1.3) + h2)
            const a = Math.pow(bell(f), 1.5) * born
            sparkle(c, x, y, m.u * (1 + h3 * 1.4) * (0.5 + 0.5 * a), '#FFFDF0', a, f * 0.8)
          } else {
            const r = m.u * (3 + h1 * 3.5) * born
            const g = c.createRadialGradient(x, y, r * 0.2, x, y, r)
            g.addColorStop(0, 'rgba(255,255,255,0.06)')
            g.addColorStop(0.75, 'rgba(255,255,255,0.16)')
            g.addColorStop(1, 'rgba(255,255,255,0)')
            c.fillStyle = g
            c.beginPath()
            c.arc(x, y, r, 0, TAU)
            c.fill()
            c.strokeStyle = 'rgba(255,255,255,0.22)'
            c.lineWidth = Math.max(1, m.u * 0.12)
            c.beginPath()
            c.arc(x, y, r * 0.86, 0, TAU)
            c.stroke()
          }
        }
      }
    }
  }),

  // ── 胸前小白卡（合集卡片） ─────────────────────────────────────────
  motion({
    id: 'sy-mini-card',
    name: '胸前小白卡·合集卡片',
    cat: 'talk',
    sec: 4,
    build: 0.6,
    exit: 0.3,
    note: '胸前一侧弹出一张小白卡：小图标 + 粗体标题、一行灰色说明、底下一行小字（原片「我给大家整理成了合集」那张）。提到合集 / 链接 / 资料时用',
    params: [
      P.text('title', '标题', '自学剪辑合集'),
      P.text('line', '说明', '我把常用的干货都整理好了'),
      P.text('foot', '底部小字（留空不显示）', '已更新 24 集 · 点击查看'),
      P.color('accent', '图标颜色', '#2F8BFF'),
      P.pick('side', '位置', 'right', [
        ['right', '右侧'],
        ['left', '左侧'],
        ['center', '居中']
      ]),
      P.num('cy', '卡片中心·垂直', 0.6, 0.2, 0.85, 0.005)
    ],
    draw(m) {
      const { c } = m
      const cw = Math.min(m.w * 0.44, m.h * 0.25)
      const chh = cw * 0.44
      const side = m.s('side', 'right')
      const cx = side === 'left' ? m.w * 0.27 : side === 'center' ? m.w / 2 : m.w * 0.73
      const cy = m.n('cy', 0.6) * m.h
      const k = m.k(0, 0.36, E.outBack)
      scaled(c, cx, cy, lerp(0.5, 1, k), () => {
        c.globalAlpha *= clamp(k * 2)
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.22)'
        c.shadowBlur = m.u * 1.6
        c.shadowOffsetY = m.u * 0.4
        fillRR(c, cx - cw / 2, cy - chh / 2, cw, chh, chh * 0.14, '#FFFFFF')
        c.restore()
        const pad = cw * 0.07
        const ir = chh * 0.12
        const ix = cx - cw / 2 + pad + ir
        const iy = cy - chh / 2 + pad + ir
        c.fillStyle = m.col('accent', '#2F8BFF')
        c.beginPath()
        c.arc(ix, iy, ir, 0, TAU)
        c.fill()
        c.fillStyle = '#FFFFFF'
        c.beginPath()
        c.moveTo(ix - ir * 0.3, iy - ir * 0.45)
        c.lineTo(ix + ir * 0.5, iy)
        c.lineTo(ix - ir * 0.3, iy + ir * 0.45)
        c.closePath()
        c.fill()
        const ts = chh * 0.17
        glyphLine(c, m.s('title'), ix + ir * 1.6, iy, { size: ts, weight: 800, color: '#1F2329', align: 'left', maxW: cw - pad * 2 - ir * 3 })
        glyphLine(c, m.s('line'), cx - cw / 2 + pad, cy + chh * 0.06, { size: ts * 0.8, weight: 500, color: '#6B7280', align: 'left', maxW: cw - pad * 2 })
        const foot = m.s('foot').trim()
        if (foot) {
          c.fillStyle = '#E8EAED'
          c.beginPath()
          c.arc(cx - cw / 2 + pad + ts * 0.32, cy + chh * 0.3, ts * 0.32, 0, TAU)
          c.fill()
          glyphLine(c, foot, cx - cw / 2 + pad + ts * 0.9, cy + chh * 0.3, { size: ts * 0.66, weight: 500, color: '#9CA3AF', align: 'left', maxW: cw - pad * 2 - ts })
        }
      })
    }
  }),

  // ── 角落手写水印 ───────────────────────────────────────────────────
  motion({
    id: 'sy-watermark',
    name: '角落手写水印',
    cat: 'talk',
    sec: 6,
    build: 0.5,
    exit: 0.3,
    note: '画面一角一行小小的红色手写字（「11的小技巧」），微微歪着、很轻地呼吸，当栏目名 / 账号水印挂整段',
    params: [
      P.text('text', '水印文字', '11的小技巧'),
      P.color('fill', '颜色', '#E8404A'),
      P.num('size', '字号', 3.6, 1.5, 8, 0.1),
      P.pick('corner', '位置', 'tr', [
        ['tr', '右上'],
        ['tl', '左上'],
        ['br', '右下'],
        ['bl', '左下']
      ]),
      P.num('tilt', '倾斜（度）', -6, -30, 30, 0.5)
    ],
    draw(m) {
      const { c } = m
      const str = m.s('text').trim()
      if (!str) return
      const size = sz(m, m.n('size', 3.6))
      const corner = m.s('corner', 'tr')
      const o: GO = { size, fam: 'kai', weight: 800, color: m.col('fill', '#E8404A'), shadow: 'rgba(255,255,255,0.55)', sdx: 0, sdy: 0, sblur: 0.18, align: corner.endsWith('l') ? 'left' : 'right' }
      const x = corner.endsWith('l') ? m.w * 0.06 : m.w * 0.94
      const y = corner.startsWith('t') ? m.h * (m.P ? 0.075 : 0.1) : m.h * (m.P ? 0.86 : 0.9)
      const breathe = 1 + Math.sin(m.t * 1.6) * 0.015
      c.save()
      c.translate(x, y)
      c.rotate((m.n('tilt', -6) * Math.PI) / 180)
      c.scale(breathe, breathe)
      glyphLine(c, str, 0, 0, o, () => ({ a: m.k(0, 0.4) }))
      c.restore()
    }
  }),

  // ── 小字 + 大关键词 ────────────────────────────────────────────────
  motion({
    id: 'sy-lead-key',
    name: '小字引出大关键词',
    cat: 'talk',
    sec: 3,
    build: 0.7,
    exit: 0.25,
    note: '一行里前半句是白色小字，后面的关键词奶黄色放大、由虚到实冲出来（「像这样的 **高级感口播**」）。一句话里只有后半截是重点时用',
    params: [
      P.text('lead', '前面的小字', '像这样的'),
      P.text('key', '关键词', '高级感口播'),
      P.color('leadColor', '小字颜色', '#FFFFFF'),
      P.color('keyColor', '关键词颜色', CREAM),
      P.num('leadSize', '小字字号', 3.8, 2, 10, 0.1),
      P.num('keySize', '关键词字号', 6.6, 3, 16, 0.1),
      P.pick('pos', '位置', 'chest', POS),
      P.num('delay', '关键词出现时刻', 0.25, 0, 3, 0.05, '秒', 'anim')
    ],
    draw(m) {
      const { c } = m
      const lead = m.s('lead').trim()
      const key = m.s('key').trim()
      if (!lead && !key) return
      let ls = sz(m, m.n('leadSize', 3.8))
      let ks = sz(m, m.n('keySize', 6.6))
      const y = posY(m, m.s('pos', 'chest'))
      const lo: GO = { size: ls, weight: 800, color: m.col('leadColor', '#FFFFFF'), shadow: SHADOW, align: 'left' }
      const ko: GO = { size: ks, weight: 900, color: m.col('keyColor', CREAM), shadow: SHADOW, align: 'left' }
      let LL = layoutGlyphs(c, lead, 0, lo)
      let KL = layoutGlyphs(c, key, 0, ko)
      const gap = ls * 0.3
      const total = LL.total + gap + KL.total
      if (total > m.w * 0.9) {
        const f = (m.w * 0.9) / total
        ls *= f
        ks *= f
        lo.size = ls
        ko.size = ks
      }
      const x0 = m.w / 2 - (layoutGlyphs(c, lead, 0, lo).total + gap + layoutGlyphs(c, key, 0, ko).total) / 2
      LL = layoutGlyphs(c, lead, x0, lo)
      KL = layoutGlyphs(c, key, x0 + LL.total + (lead ? gap : 0), ko)
      const base = y + ks * 0.18
      if (lead) drawGlyphs(c, LL, base - ls * 0.42, lo, () => ({ a: m.k(0, 0.18) }))
      const k = m.k(Math.max(0, m.n('delay', 0.25)), 0.36, E.out2)
      if (key && k > 0) {
        const kx = KL.left + KL.total / 2
        scaled(c, kx, base - ks * 0.42, lerp(1.28, 1, k), () => drawGlyphs(c, KL, base - ks * 0.42, ko, () => ({ a: k, blur: (1 - k) * ks * 0.35 })))
      }
    }
  }),

  // ── 毛玻璃面板标题 ─────────────────────────────────────────────────
  motion({
    id: 'sy-frost-title',
    name: '毛玻璃面板标题·逐字',
    cat: 'talk',
    sec: 4,
    build: 2.2,
    exit: 0.3,
    note: '顶部一块半透明白色圆角面板，里面先打出一行白色小字，再打出一行奶黄大字；最后画面下方弹出一个大词（「剪辑师 / 审美积累之 / 配色篇」）。系列栏目开头用；配视频效果「背景虚化」更像原片',
    params: [
      P.text('t1', '面板小字', '剪辑师'),
      P.text('t2', '面板大字', '审美积累之'),
      P.text('t3', '下方大词（留空不显示）', '配色篇'),
      P.num('panelA', '面板不透明度', 0.38, 0, 0.9, 0.01),
      P.color('fill', '大字颜色', CREAM),
      P.num('size', '面板大字字号', 8.4, 4, 14, 0.1),
      P.num('charSec', '逐字间隔', 0.08, 0.01, 0.3, 0.005, '秒', 'anim')
    ],
    draw(m) {
      const { c } = m
      const px = m.w * (m.P ? 0.06 : 0.2)
      const pw = m.w - px * 2
      const py = m.h * (m.P ? 0.072 : 0.08)
      const ph = m.h * (m.P ? 0.19 : 0.3)
      const ka = m.k(0, 0.25)
      fillRR(c, px, py, pw, ph, Math.min(pw, ph) * 0.12, `rgba(255,255,255,${(m.n('panelA', 0.38) * ka).toFixed(3)})`)
      const cs = Math.max(0.01, m.n('charSec', 0.08))
      const s2 = sz(m, m.n('size', 8.4))
      const s1 = s2 * 0.5
      const tx = px + pw * 0.06
      let clock = 0.2
      const typeLine = (str: string, y: number, o: GO): void => {
        if (!str) return
        const t0 = clock
        glyphLine(c, str, tx, y, o, (i) => (m.T >= t0 + i * cs ? { a: m.k(t0 + i * cs, 0.08) } : null))
        clock += Array.from(str).length * cs + 0.15
      }
      typeLine(m.s('t1').trim(), py + ph * 0.25, { size: s1, weight: 800, color: '#FFFFFF', shadow: 'rgba(0,0,0,0.45)', sdx: 0.03, sdy: 0.06, align: 'left', maxW: pw * 0.88 })
      typeLine(m.s('t2').trim(), py + ph * 0.62, { size: s2, weight: 900, color: m.col('fill', CREAM), shadow: SHADOW, align: 'left', maxW: pw * 0.88 })
      const t3 = m.s('t3').trim()
      if (t3) {
        const k = m.k(clock + 0.25, 0.32, E.outBack2)
        const y = m.h * (m.P ? 0.74 : 0.8)
        if (k > 0) scaled(c, m.w / 2, y, lerp(0.3, 1, k), () => glyphLine(c, t3, m.w / 2, y, { size: s2 * 1.15, color: m.col('fill', CREAM), shadow: SHADOW, maxW: m.w * 0.86 }, () => ({ a: clamp(k * 2) })))
      }
    }
  }),

  // ── 纸团展开转场 ───────────────────────────────────────────────────
  motion({
    id: 'sy-paper-unfold',
    name: '纸团展开转场',
    cat: 'talk',
    sec: 1,
    build: 0.8,
    exit: 0.2,
    exitMode: 'self',
    note: '脸前冒出一团皱巴巴的纸，越变越大、边展开边摊平，最后整张纸铺满画面（原片在这一帧切到下一段）。放在两段画面的交接处当转场；纸团位置（bx / by）对到脸上',
    params: [P.num('bx', '纸团位置·水平', 0.5, 0, 1, 0.005), P.num('by', '纸团位置·垂直', 0.36, 0, 1, 0.005), P.color('paper', '纸色', '#E7E5E0'), P.num('ball', '纸团起始大小', 0.11, 0.04, 0.3, 0.005)],
    draw(m) {
      const { c, w, h } = m
      const D = m.D
      const u = E.io2(seg(m.t, D * 0.06, D * 0.85))
      const pop = m.k(0, 0.12, E.outBack)
      const bx = lerp(m.n('bx', 0.5) * w, w / 2, u)
      const by = lerp(m.n('by', 0.36) * h, h / 2, u)
      const far = Math.hypot(w, h) * 0.62
      const r0 = m.n('ball', 0.11) * m.S * pop
      const R = lerp(r0, far, u)
      const paper = m.col('paper', '#E7E5E0')
      if (R <= 0.5) return
      const jag = lerp(0.2, 0.025, u)
      c.save()
      // 纸面形状：圆滚滚的纸团 → 边缘起伏越来越小的大纸（起伏用低频正弦，不是逐点乱跳，团起来不像星星）
      const n = 36
      const pts: Array<[number, number]> = []
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * TAU
        const wob = 0.55 * Math.sin(a * 3 + 1.3) + 0.35 * Math.sin(a * 5 + 4.1) + 0.3 * (hash(i, 9) - 0.5)
        const rr0 = R * (1 + jag * wob)
        pts.push([bx + Math.cos(a) * rr0, by + Math.sin(a) * rr0 * lerp(1.08, 1, u)])
      }
      c.beginPath()
      pts.forEach(([x, y], i) => {
        const [px, py] = pts[(i + n - 1) % n]
        const mx = (px + x) / 2
        const my = (py + y) / 2
        if (i === 0) c.moveTo(mx, my)
        else c.quadraticCurveTo(px, py, mx, my)
      })
      const [lx, ly] = pts[n - 1]
      c.quadraticCurveTo(lx, ly, (lx + pts[0][0]) / 2, (ly + pts[0][1]) / 2)
      c.closePath()
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = R * 0.12 * (1 - u)
      c.shadowOffsetY = R * 0.05 * (1 - u)
      const g = c.createLinearGradient(bx - R, by - R, bx + R, by + R)
      g.addColorStop(0, shade(paper, 0.18))
      g.addColorStop(0.55, paper)
      g.addColorStop(1, shade(paper, -0.18 * (1 - u * 0.7)))
      c.fillStyle = g
      c.fill()
      c.restore()
      c.clip()
      // 折痕和皱面：一串明暗三角（团着的时候深，摊平后几乎看不见）
      const crease = lerp(1, 0.16, u)
      for (let i = 0; i < 16; i += 1) {
        const a0 = hash(i, 21) * TAU
        const a1 = a0 + 0.5 + hash(i, 23) * 0.9
        const r1 = R * (0.15 + hash(i, 25) * 0.9)
        const r2 = R * (0.4 + hash(i, 27) * 0.8)
        c.beginPath()
        c.moveTo(bx + Math.cos(a0) * r1 * 0.2, by + Math.sin(a0) * r1 * 0.2)
        c.lineTo(bx + Math.cos(a0) * r2, by + Math.sin(a0) * r2)
        c.lineTo(bx + Math.cos(a1) * r1, by + Math.sin(a1) * r1)
        c.closePath()
        c.fillStyle = hash(i, 29) > 0.5 ? `rgba(255,255,255,${(0.22 * crease).toFixed(3)})` : `rgba(60,55,45,${(0.13 * crease).toFixed(3)})`
        c.fill()
      }
      // 折痕线：一道亮线 + 旁边错开一点的暗线（压出来的凹痕）
      c.lineWidth = Math.max(1, m.u * 0.18)
      const off = m.u * 0.16
      for (let i = 0; i < 12; i += 1) {
        const pts: Array<[number, number]> = []
        let x = bx + (hash(i, 31) - 0.5) * R * 0.4
        let y = by + (hash(i, 33) - 0.5) * R * 0.4
        const a = hash(i, 35) * TAU
        pts.push([x, y])
        for (let s = 0; s < 4; s += 1) {
          const step = R * (0.18 + hash(i * 7 + s, 37) * 0.25)
          const aa = a + (hash(i * 5 + s, 39) - 0.5) * 1.4
          x += Math.cos(aa) * step
          y += Math.sin(aa) * step
          pts.push([x, y])
        }
        for (const [d, col] of [
          [off, `rgba(40,35,30,${(0.12 * crease).toFixed(3)})`],
          [0, `rgba(255,255,255,${(0.35 * crease).toFixed(3)})`]
        ] as Array<[number, string]>) {
          c.beginPath()
          pts.forEach(([px, py], j) => (j ? c.lineTo(px + d, py + d) : c.moveTo(px + d, py + d)))
          c.strokeStyle = col
          c.stroke()
        }
      }
      c.restore()
    }
  }),

  // ── 道具四散 ───────────────────────────────────────────────────────
  motion({
    id: 'sy-prop-burst',
    name: '道具四散·转场贴纸',
    cat: 'talk',
    sec: 1.2,
    build: 0.6,
    exit: 0.3,
    note: '画面中间一下子炸开一圈贴纸往四周飞：红箭头、黑胶唱片、白烟团、闪光（原片缩成小窗那一下）。配视频效果「缩成小窗」当节奏点、转场用',
    params: [P.num('cx', '中心·水平', 0.5, 0, 1, 0.005), P.num('cy', '中心·垂直', 0.46, 0, 1, 0.005), P.num('size', '贴纸大小', 12, 3, 22, 0.1), P.num('spread', '飞散距离', 1, 0.4, 2, 0.05)],
    draw(m) {
      const { c } = m
      const cx = m.n('cx', 0.5) * m.w
      const cy = m.n('cy', 0.46) * m.h
      const d = sz(m, m.n('size', 12))
      const R = span(m) * 0.42 * m.n('spread', 1)
      const props = ['arrow', 'vinyl', 'smoke', 'spark', 'smoke', 'arrow', 'spark', 'vinyl']
      props.forEach((kind, i) => {
        const k = m.k(i * 0.025, 0.42, E.out3)
        if (k <= 0) return
        const a = (i / props.length) * TAU + 0.35 + (hash(i, 3) - 0.5) * 0.4
        const dist = R * (0.75 + hash(i, 5) * 0.4) * k
        const x = cx + Math.cos(a) * dist * 1.1
        const y = cy + Math.sin(a) * dist * 0.95
        const s = lerp(0.3, 1, E.outBack(clamp(k * 1.3)))
        c.save()
        c.translate(x, y)
        c.rotate((hash(i, 7) - 0.5) * 0.8 + k * (hash(i, 9) - 0.5) * 1.2)
        c.scale(s, s)
        prop(c, kind, d, a, m.t)
        c.restore()
      })
    }
  })
]

// ── 画法小件 ──────────────────────────────────────────────────────────

let waveOff: HTMLCanvasElement | null = null
function waveCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || w < 1 || h < 1) return null
  waveOff = waveOff ?? document.createElement('canvas')
  if (waveOff.width < w || waveOff.height < h) {
    waveOff.width = Math.max(waveOff.width, w)
    waveOff.height = Math.max(waveOff.height, h)
  }
  return waveOff
}

/** 白瓣小雏菊（r = 花瓣外沿半径） */
function daisy(c: C, x: number, y: number, r: number, rot: number, petal: string, core: string): void {
  if (r <= 0.5) return
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.fillStyle = petal
  c.shadowColor = 'rgba(0,0,0,0.18)'
  c.shadowBlur = r * 0.25
  for (let i = 0; i < 10; i += 1) {
    c.save()
    c.rotate((i / 10) * TAU)
    c.beginPath()
    c.ellipse(0, -r * 0.58, r * 0.2, r * 0.42, 0, 0, TAU)
    c.fill()
    c.restore()
  }
  c.shadowColor = 'rgba(0,0,0,0)'
  const g = c.createRadialGradient(-r * 0.08, -r * 0.08, 0, 0, 0, r * 0.32)
  g.addColorStop(0, shade(core, 0.3))
  g.addColorStop(1, shade(core, -0.12))
  c.fillStyle = g
  c.beginPath()
  c.arc(0, 0, r * 0.3, 0, TAU)
  c.fill()
  c.restore()
}

/** 软件图标：认得出的画品牌样式，认不出的画彩色圆角方块 + 首字 */
function appIcon(c: C, name: string, cx: number, cy: number, d: number, i: number): void {
  const key = name.trim().toLowerCase()
  const r = d / 2
  c.save()
  c.shadowColor = 'rgba(0,0,0,0.35)'
  c.shadowBlur = d * 0.12
  c.shadowOffsetY = d * 0.04
  const square = (fill: string | CanvasGradient, rad = 0.24): void => {
    c.beginPath()
    rr(c, cx - r, cy - r, d, d, d * rad)
    c.fillStyle = fill
    c.fill()
  }
  const disc = (fill: string): void => {
    c.beginPath()
    c.arc(cx, cy, r, 0, TAU)
    c.fillStyle = fill
    c.fill()
  }
  const letters = (str: string, color: string, size = 0.46): void => {
    c.shadowColor = 'rgba(0,0,0,0)'
    setFont(c, d * size, 800, 'en')
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = color
    c.fillText(str, cx, cy + d * 0.03)
  }
  const adobe = (bg: string, fg: string, str: string): void => {
    disc(bg)
    c.shadowColor = 'rgba(0,0,0,0)'
    c.strokeStyle = fg
    c.lineWidth = d * 0.05
    c.beginPath()
    c.arc(cx, cy, r * 0.86, 0, TAU)
    c.stroke()
    letters(str, fg, 0.42)
  }
  if (key === '剪映' || key === 'capcut' || key === 'jy') {
    square('#0E0E10')
    c.shadowColor = 'rgba(0,0,0,0)'
    c.strokeStyle = '#FFFFFF'
    c.lineWidth = d * 0.085
    c.lineJoin = 'round'
    // 剪映的「两个错开的方括号 + 斜线」
    c.beginPath()
    c.moveTo(cx - r * 0.18, cy - r * 0.5)
    c.lineTo(cx - r * 0.55, cy - r * 0.5)
    c.lineTo(cx - r * 0.55, cy + r * 0.1)
    c.moveTo(cx + r * 0.18, cy + r * 0.5)
    c.lineTo(cx + r * 0.55, cy + r * 0.5)
    c.lineTo(cx + r * 0.55, cy - r * 0.1)
    c.moveTo(cx - r * 0.42, cy + r * 0.42)
    c.lineTo(cx + r * 0.42, cy - r * 0.42)
    c.stroke()
  } else if (key === 'pr' || key === 'premiere') adobe('#2A0634', '#EA77FF', 'Pr')
  else if (key === 'ae' || key === 'after effects') adobe('#00005B', '#9999FF', 'Ae')
  else if (key === 'ps' || key === 'photoshop') adobe('#001E36', '#31A8FF', 'Ps')
  else if (key === 'ai' || key === 'illustrator') adobe('#330000', '#FF9A00', 'Ai')
  else if (key === 'au' || key === 'audition') adobe('#00005B', '#00E4BB', 'Au')
  else if (key === '达芬奇' || key === 'davinci' || key === 'dr' || key === 'resolve') {
    square('#2B2D31')
    c.shadowColor = 'rgba(0,0,0,0)'
    const petals: Array<[number, string]> = [
      [-Math.PI / 2, '#F28B30'],
      [Math.PI / 6, '#2F7FD8'],
      [(5 * Math.PI) / 6, '#2BB5A0']
    ]
    for (const [a, col] of petals) {
      c.beginPath()
      c.arc(cx + Math.cos(a) * r * 0.26, cy + Math.sin(a) * r * 0.26, r * 0.3, 0, TAU)
      c.fillStyle = col
      c.fill()
    }
  } else if (key === 'c4d' || key === 'cinema 4d' || key === 'cinema4d') {
    disc('#0B1D5C')
    c.shadowColor = 'rgba(0,0,0,0)'
    const g = c.createRadialGradient(cx - r * 0.2, cy - r * 0.25, 0, cx, cy, r * 0.62)
    g.addColorStop(0, '#9FC1FF')
    g.addColorStop(1, '#2459D6')
    c.fillStyle = g
    c.beginPath()
    c.arc(cx, cy, r * 0.6, 0, TAU)
    c.fill()
    c.strokeStyle = '#FFFFFF'
    c.lineWidth = d * 0.06
    c.beginPath()
    c.ellipse(cx, cy, r * 0.6, r * 0.22, -0.5, 0, TAU)
    c.stroke()
  } else if (key === 'fcpx' || key === 'final cut' || key === 'fcp') {
    square('#1D1D1F')
    letters('FC', '#C59BFF', 0.38)
  } else {
    const PALETTE = ['#FF6B6B', '#4D96FF', '#6BCB77', '#FFB547', '#A66CFF', '#00C2CB']
    square(PALETTE[i % PALETTE.length])
    letters(Array.from(name.trim()).slice(0, 2).join(''), '#FFFFFF', 0.36)
  }
  c.restore()
}

/** 道具四散里的几样贴纸（d = 大小，a = 飞出方向） */
function prop(c: C, kind: string, d: number, a: number, t: number): void {
  if (kind === 'arrow') {
    c.rotate(a)
    c.fillStyle = '#F2353B'
    c.strokeStyle = '#FFFFFF'
    c.lineWidth = d * 0.07
    c.lineJoin = 'round'
    c.beginPath()
    c.moveTo(-d * 0.5, -d * 0.12)
    c.lineTo(d * 0.12, -d * 0.12)
    c.lineTo(d * 0.12, -d * 0.3)
    c.lineTo(d * 0.55, 0)
    c.lineTo(d * 0.12, d * 0.3)
    c.lineTo(d * 0.12, d * 0.12)
    c.lineTo(-d * 0.5, d * 0.12)
    c.closePath()
    c.stroke()
    c.fill()
  } else if (kind === 'vinyl') {
    c.rotate(t * 6)
    c.fillStyle = '#121214'
    c.beginPath()
    c.arc(0, 0, d * 0.48, 0, TAU)
    c.fill()
    c.strokeStyle = 'rgba(255,255,255,0.12)'
    c.lineWidth = Math.max(1, d * 0.012)
    for (let i = 1; i <= 4; i += 1) {
      c.beginPath()
      c.arc(0, 0, d * (0.2 + i * 0.065), 0, TAU)
      c.stroke()
    }
    c.fillStyle = '#E8404A'
    c.beginPath()
    c.arc(0, 0, d * 0.15, 0, TAU)
    c.fill()
    c.fillStyle = '#121214'
    c.beginPath()
    c.arc(0, 0, d * 0.03, 0, TAU)
    c.fill()
  } else if (kind === 'smoke') {
    c.fillStyle = 'rgba(255,255,255,0.92)'
    const puffs: Array<[number, number, number]> = [
      [0, 0, 0.3],
      [-0.26, 0.06, 0.22],
      [0.25, 0.08, 0.24],
      [-0.08, -0.2, 0.2],
      [0.12, -0.16, 0.18]
    ]
    c.beginPath()
    for (const [x, y, r] of puffs) {
      c.moveTo(x * d + r * d, y * d)
      c.arc(x * d, y * d, r * d, 0, TAU)
    }
    c.fill()
  } else {
    sparkle(c, 0, 0, d * 0.42, '#FFF6B0', 1, 0)
    sparkle(c, d * 0.32, -d * 0.28, d * 0.16, '#FFFFFF', 1, 0.3)
  }
}
