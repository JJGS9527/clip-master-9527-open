/**
 * 口播包装 · 证据感（kc-）：三层证据卡 / 红笔标注 / 黄字日期条 / 中英引语条 / 逐个点亮 / 术语白字注。
 * 手法来自竖屏财经快评的逐格分析（Brand财经社 8 支：截图从不裸放，装进「压暗底片 + 水印条 + 浅灰内容卡」三层框，
 * 先整页、过一拍再红笔划出那一句；编年配黄字日期条；外媒原话配黄色中英引语条；列举时说一个亮一个；术语即出即科普）。
 * 画法与代码自写。尺寸按 m.u，横竖屏都能用；参数名避开外层通用控制；随机一律用 hash（逐帧确定）。
 */
import type { MotionAssetDef } from '../motion'
import { motionPicture } from '../motionImages'
import {
  E,
  HALO,
  P,
  balanceW,
  clamp,
  fillRR,
  glow,
  hash,
  lerp,
  measure,
  motion,
  onColor,
  parseList,
  polyline,
  radial,
  rgba,
  scribbleRing,
  seg,
  setFont,
  shade,
  spring,
  strokeRR,
  text,
  wrap,
  zone,
  type C,
  type M,
  type Pt
} from './kit'

const INK = '#14161C'
const RED = '#E5322D'
const YELLOW = '#FFD23F'

const SZ = (def = 100): ReturnType<typeof P.num> => P.num('sz', '字号', def, 40, 220, 5, '%')
const PY = (def: number): ReturnType<typeof P.num> => P.num('py', '纵向位置', def, 0.1, 0.9, 0.01)
const kSz = (m: M): number => clamp(m.n('sz', 100) / 100, 0.3, 3)
const Y = (m: M, def: number): number => m.h * clamp(m.n('py', def), 0.05, 0.95)

/** 柔和暗底（椭圆渐隐），垫在字后面 */
function scrim(c: C, cx: number, cy: number, w: number, h: number, a: number): void {
  if (a <= 0.002 || w <= 0 || h <= 0) return
  c.save()
  c.translate(cx, cy)
  c.scale(w / h, 1)
  c.fillStyle = radial(c, 0, 0, 0, h * 0.75, [
    [0, `rgba(0,0,0,${0.58 * a})`],
    [0.55, `rgba(0,0,0,${0.38 * a})`],
    [1, 'rgba(0,0,0,0)']
  ])
  c.fillRect(-h, -h, h * 2, h * 2)
  c.restore()
}

// ── 手绘标注 ───────────────────────────────────────────────────────

/** 一条手绘感的线（两端略过头、中间轻微起伏，逐帧确定） */
function wobblePts(x0: number, y0: number, x1: number, y1: number, amp: number, seed: number, n = 18): Pt[] {
  const out: Pt[] = []
  const dx = x1 - x0
  const dy = y1 - y0
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const off = (Math.sin(t * 7.3 + seed) * 0.6 + (hash(i, seed) - 0.5) * 0.8) * amp
    out.push([x0 + dx * t + nx * off, y0 + dy * t + ny * off])
  }
  return out
}

/** 手绘矩形框：从左上起笔顺时针一圈，收笔多画一截压住起笔 */
function roughRectPts(x: number, y: number, w: number, h: number, amp: number, seed: number): Pt[] {
  const j = (i: number): number => (hash(i, seed) - 0.5) * amp
  const corners: Pt[] = [
    [x + j(1), y + j(2)],
    [x + w + j(3), y + j(4)],
    [x + w + j(5), y + h + j(6)],
    [x + j(7), y + h + j(8)],
    [x + j(9), y + j(10)],
    [x + w * 0.18 + j(11), y + j(12)]
  ]
  const out: Pt[] = []
  for (let i = 0; i < corners.length - 1; i++) {
    const [ax, ay] = corners[i]
    const [bx, by] = corners[i + 1]
    for (let s = 0; s < 8; s++) out.push([lerp(ax, bx, s / 8), lerp(ay, by, s / 8)])
  }
  out.push(corners[corners.length - 1])
  return out
}

export type MarkMode = 'underline' | 'box' | 'circle' | 'highlight' | 'strike'
const MARK_MODES: Array<[MarkMode, string]> = [
  ['underline', '红笔划线'],
  ['box', '红框'],
  ['circle', '红笔圈'],
  ['highlight', '黄色荧光标'],
  ['strike', '删除线']
]
function markModeOf(v: string, def: MarkMode): MarkMode {
  return MARK_MODES.some(([k]) => k === v) ? (v as MarkMode) : def
}

/** 在一块区域上画手绘标注（k 0..1 画出来的进度） */
function markRegion(c: C, mode: MarkMode, x: number, y: number, w: number, h: number, k: number, color: string, lw: number, seed: number): void {
  if (k <= 0 || w <= 0 || h <= 0) return
  const pad = Math.min(h * 0.35, lw * 2.5)
  if (mode === 'highlight') {
    // 荧光笔：半透明色块从左往右涂过，边缘略毛
    const x1 = x - pad * 0.6 + (w + pad * 1.2) * k
    c.save()
    c.beginPath()
    c.moveTo(x - pad * 0.6, y - h * 0.08)
    c.lineTo(x1, y - h * 0.12 + (hash(3, seed) - 0.5) * h * 0.1)
    c.lineTo(x1 + h * 0.08, y + h * 1.06)
    c.lineTo(x - pad * 0.6 - h * 0.05, y + h * 1.1)
    c.closePath()
    c.fillStyle = rgba(color, 0.42)
    c.fill()
    c.restore()
    return
  }
  if (mode === 'circle') {
    scribbleRing(c, x + w / 2, y + h / 2, w / 2 + pad * 1.6, h / 2 + pad * 2.2, k, color, lw, seed)
    return
  }
  // 先描一道浅色衬底，压在深色截图 / 浅色网页上都看得清
  const draw = (pts: Pt[]): void => {
    polyline(c, pts, k, 'rgba(255,255,255,0.35)', lw * 1.9, true)
    polyline(c, pts, k, color, lw, true)
  }
  if (mode === 'box') draw(roughRectPts(x - pad, y - pad, w + pad * 2, h + pad * 2, lw * 0.9, seed))
  else if (mode === 'strike') draw(wobblePts(x - pad * 0.5, y + h * 0.55, x + w + pad * 0.5, y + h * 0.45, lw * 0.35, seed))
  else draw(wobblePts(x - pad * 0.6, y + h + lw * 0.9, x + w + pad * 0.6, y + h + lw * 0.6, lw * 0.4, seed))
}

/** "x,y,w,h"（0..1）→ 区域；写错就返回 null */
function parseRect(s: string): [number, number, number, number] | null {
  const v = s
    .split(/[,，\s]+/)
    .map((x) => Number(x))
    .filter((x) => Number.isFinite(x))
  if (v.length < 4) return null
  const [x, y, w, h] = v
  if (w <= 0 || h <= 0) return null
  return [clamp(x), clamp(y), clamp(w, 0.005, 1), clamp(h, 0.005, 1)]
}

/** 注释小卡（白底 + 左边一道强调色竖条），放在 (x, y) 处，align 左对齐；返回高度 */
function noteCard(c: C, s: string, x: number, y: number, maxW: number, size: number, color: string, a: number): number {
  if (!s || a <= 0) return 0
  setFont(c, size, 700, 'sans')
  const lines = wrap(c, s, maxW - size * 1.6).slice(0, 3)
  const tw = Math.max(...lines.map((l) => measure(c, l, { size, weight: 700 })))
  const lh = size * 1.32
  const bw = tw + size * 1.6
  const bh = lines.length * lh + size * 0.8
  c.save()
  c.globalAlpha *= clamp(a)
  c.translate(0, (1 - clamp(a)) * size * 0.6)
  fillRR(c, x, y, bw, bh, size * 0.25, 'rgba(255,255,255,0.97)')
  fillRR(c, x, y, size * 0.28, bh, [size * 0.25, 0, 0, size * 0.25], color)
  lines.forEach((l, i) => text(c, l, x + size * 0.9, y + size * 0.4 + lh * (i + 0.5), { size, weight: 700, color: INK, align: 'left' }))
  c.restore()
  return bh
}

/**
 * 一条重复字样的水印条（整条宽）：上深下浅的紫灰渐变，浅色常规字重的字样一个接一个、缓慢平移。
 * top = 条的上沿；dir 决定字往哪边走、从哪边滑进来。
 */
function watermarkBand(c: C, m: M, top: number, bh: number, word: string, color: string, dir: number, k: number): void {
  if (k <= 0) return
  const { w } = m
  c.save()
  c.translate((1 - E.out3(k)) * w * 0.7 * -dir, 0)
  const g = c.createLinearGradient(0, top, 0, top + bh)
  g.addColorStop(0, shade(color, -0.35))
  g.addColorStop(1, shade(color, 0.32))
  c.fillStyle = g
  c.fillRect(-w, top, w * 3, bh)
  c.beginPath()
  c.rect(-w, top, w * 3, bh)
  c.clip()
  const size = bh * 0.5
  const unit = `${word.toUpperCase()}`
  const uw = Math.max(1, measure(c, unit, { size, weight: 500, fam: 'sans', ls: size * 0.05 }) + size * 1.3)
  const shift = (((m.t * size * 1.2 * dir) % uw) + uw) % uw
  for (let x = -uw * 2 + shift; x < w + uw; x += uw) {
    text(c, unit, x, top + bh / 2 + size * 0.04, { size, weight: 500, fam: 'sans', ls: size * 0.05, color: 'rgba(222,220,238,0.78)', align: 'left' })
  }
  c.restore()
}

/** 没有截图时画一张假的文章页（标题块 + 灰色字行），预览不空着 */
function fakeDoc(c: C, x: number, y: number, w: number, h: number, u: number): void {
  c.fillStyle = '#FFFFFF'
  c.fillRect(x, y, w, h)
  fillRR(c, x + w * 0.06, y + h * 0.06, w * 0.62, h * 0.06, u * 0.3, '#2B2F38')
  fillRR(c, x + w * 0.06, y + h * 0.15, w * 0.3, h * 0.03, u * 0.2, '#B9BEC8')
  for (let i = 0; i < 9; i++) {
    const ly = y + h * (0.25 + i * 0.075)
    if (ly > y + h * 0.95) break
    fillRR(c, x + w * 0.06, ly, w * (i % 3 === 2 ? 0.58 : 0.86), h * 0.028, u * 0.2, '#D5D9E0')
  }
}

export const EVIDENCE: MotionAssetDef[] = [
  motion({
    id: 'kc-evidence-card',
    name: '三层包装框 证据卡',
    cat: 'pic',
    sec: 6,
    build: 2.6,
    note:
      '竖屏快评的招牌包装框：整幅画面压暗当底（下层轨放一条相关空镜并加模糊 add_effect fx-blur 更像），上下两条紫灰渐变、重复字样缓缓平移的水印条夹着一块通栏内容区，' +
      '同一时间放在下层轨上的截图 / 图片 / 视频会自动收进内容区（截图按宽铺满、从顶部开始；照片和视频铺满）；先给整页，过一拍红笔把那一句划出来 / 框住 / 圈住，' +
      '可以再加第二处黄色荧光标和一张中文注释小卡，可选一行来源。mark 写那一句在素材里的位置「左,上,宽,高」（0–1，按素材本身的比例），capture_preview 看一眼再估。' +
      '竖屏内容区在画面上半（下面留给字幕和主播小窗），横屏占中间。「据路透社报道」「报告显示」、研报 / 财报 / 公告原文、新闻网页，也能装普通空镜',
    params: [
      P.image('img', '内容（下层轨同一时间的截图 / 图片 / 视频）'),
      P.text('mark', '第一处标注位置（左,上,宽,高 0–1）', '0.08,0.34,0.84,0.06'),
      P.pick('mode', '第一处标法', 'underline', MARK_MODES),
      P.num('markAt', '第一处出现时间', 1.2, 0.3, 6, 0.1, '秒', 'anim'),
      P.text('mark2', '第二处标注位置（可留空）', ''),
      // 第二处没填位置就不画，标法 / 时间收起来
      { ...P.pick('mode2', '第二处标法', 'highlight', MARK_MODES), when: [{ key: 'mark2', not: [''] }] },
      { ...P.num('mark2At', '第二处出现时间', 2.4, 0.5, 8, 0.1, '秒', 'anim'), when: [{ key: 'mark2', not: [''] }] },
      P.text('note', '中文注释（可留空）', ''),
      P.text('src', '来源（可留空）', ''),
      P.text('band', '水印条字样（频道名）', 'SOURCE'),
      P.color('bandColor', '水印条颜色', '#5B5880'),
      P.num('dim', '底片压暗', 0.5, 0, 0.9, 0.01),
      P.accent(RED)
    ],
    draw(m) {
      const { c, w, h, u, T } = m
      const red = m.col('accent', RED)
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      // ① 底片压暗
      c.save()
      c.globalAlpha *= clamp(m.n('dim', 0.5), 0, 0.92) * clamp(kIn * 1.4)
      c.fillStyle = '#0B0B12'
      c.fillRect(0, 0, w, h)
      c.restore()
      // ② 版式：通栏内容区；竖屏在上半（实测约占 16%–58% 的高度），横屏居中
      const bh = m.P ? h * 0.037 : h * 0.06
      const y0 = m.P ? h * 0.165 : h * 0.14
      const ch = m.P ? h * 0.415 : h * 0.72
      const word = m.s('band') || 'SOURCE'
      const bandCol = m.col('bandColor', '#5B5880')
      // ③ 内容区：往上下两边展开，停留期慢慢推近一点（不死）
      const kOpen = m.k(0.08, 0.5, E.out3)
      const push = 1 + 0.03 * seg(T, 0.5, Math.max(1, m.D - 0.4))
      const cy = y0 + ch / 2
      const ix = 0
      const iw = w
      const iy = y0
      const ih = ch
      let dx = ix
      let dy = iy
      let dw = iw
      let dh = ih
      c.save()
      c.beginPath()
      c.rect(0, cy - (ch / 2) * kOpen, w, ch * kOpen)
      c.clip()
      c.fillStyle = '#ECECEF'
      c.fillRect(0, y0, w, ch)
      const pic = motionPicture(m.s('img').trim())
      c.translate(w / 2, cy)
      c.scale(push, push)
      c.translate(-w / 2, -cy)
      if (pic) {
        // 铺满内容区：比内容区高的（网页截图）按宽铺、从顶部开始；比内容区宽的（照片 / 视频）按高铺、居中
        const ar = pic.width / Math.max(1, pic.height)
        if (ar < iw / ih) {
          dw = iw
          dh = iw / ar
          dy = iy
        } else {
          dh = ih
          dw = ih * ar
          dx = ix + (iw - dw) / 2
        }
        c.drawImage(pic.image, dx, dy, dw, dh)
      } else fakeDoc(c, ix + w * 0.06, iy, iw - w * 0.12, ih, u)
      if (!pic) {
        dx = ix + w * 0.06
        dw = iw - w * 0.12
      }
      // ④ 红笔：先整页、过一拍再划
      const lw = Math.max(2, u * 0.55)
      const r1 = parseRect(m.s('mark'))
      const t1 = clamp(m.n('markAt', 1.2), 0.2, 20)
      let noteAnchor: [number, number, number] | null = null
      if (r1) {
        const mode = markModeOf(m.s('mode', 'underline'), 'underline')
        const col = mode === 'highlight' ? YELLOW : red
        const rx = dx + r1[0] * dw
        const ry = dy + r1[1] * dh
        const rw = r1[2] * dw
        const rh = r1[3] * dh
        markRegion(c, mode, rx, ry, rw, rh, m.k(t1, 0.55, E.io2), col, lw, 7)
        noteAnchor = [rx, ry, rh]
      }
      const r2 = parseRect(m.s('mark2'))
      if (r2) {
        const mode = markModeOf(m.s('mode2', 'highlight'), 'highlight')
        const col = mode === 'highlight' ? YELLOW : red
        markRegion(c, mode, dx + r2[0] * dw, dy + r2[1] * dh, r2[2] * dw, r2[3] * dh, m.k(clamp(m.n('mark2At', 2.4), 0.3, 20), 0.55, E.io2), col, lw, 13)
      }
      c.restore()
      // ⑤ 上下水印条贴着内容区的上下沿，从两边滑进来
      watermarkBand(c, m, cy - (ch / 2) * kOpen - bh, bh, word, bandCol, 1, m.k(0.05, 0.5))
      watermarkBand(c, m, cy + (ch / 2) * kOpen, bh, word, bandCol, -1, m.k(0.12, 0.5))
      // 注释小卡：贴在第一处标注下面（放不下就放上面）；锚点跟着内容区的推近一起换算
      const note = m.s('note').trim()
      if (note && noteAnchor) {
        const fs = u * (m.P ? 3 : 2.7)
        const ax = w / 2 + (noteAnchor[0] - w / 2) * push
        const ay = cy + (noteAnchor[1] - cy) * push
        const ah = noteAnchor[2] * push
        const below = ay + ah + u * 2
        const ny = below + fs * 3.4 < y0 + ch ? below : Math.max(y0 + u, ay - fs * 3.2)
        const z = zone(m)
        noteCard(c, note, clamp(ax, z.L, z.L + z.W * 0.4), ny, z.W * 0.9, fs, red, m.k(t1 + 0.6, 0.4, E.out3))
      }
      // 来源：内容区左下角一枚深色小签
      const src = m.s('src').trim()
      if (src) {
        const fs = u * (m.P ? 2.4 : 2.2)
        const z = zone(m)
        const tw = Math.min(z.W * 0.7, measure(c, src, { size: fs, weight: 700 }))
        const ka = m.k(0.4, 0.4, E.out3)
        c.save()
        c.globalAlpha *= ka
        fillRR(c, z.L, y0 + ch - fs * 2.6, tw + fs * 1.6, fs * 1.8, fs * 0.3, 'rgba(12,12,18,0.78)')
        fillRR(c, z.L, y0 + ch - fs * 2.6, fs * 0.3, fs * 1.8, [fs * 0.3, 0, 0, fs * 0.3], red)
        text(c, src, z.L + fs * 0.9, y0 + ch - fs * 1.7, { size: fs, weight: 700, color: '#FFFFFF', align: 'left', maxW: z.W * 0.7 })
        c.restore()
      }
    }
  }),
  motion({
    id: 'kc-evidence-mark',
    name: '红笔划重点 截图标注',
    cat: 'callout',
    sec: 4,
    build: 1.2,
    note:
      '在画面里任意一块区域上手绘标注：红笔划线 / 红框 / 红笔圈 / 黄色荧光标 / 删除线，一笔画出来；可选在旁边弹一张中文注释小卡（外文原文配译注）。' +
      '区域用 rx / ry / rw / rh（占画面的比例 0–1）框住那一句或那个数，capture_preview 看一眼再填。' +
      '截图卡、网页、研报、法条、表格上「就是这一句」；同一页先整页、下一拍再划；同一张图第二处用黄标再加一次',
    params: [
      P.num('rx', '区域 · 左', 0.12, 0, 1, 0.005),
      P.num('ry', '区域 · 上', 0.42, 0, 1, 0.005),
      P.num('rw', '区域 · 宽', 0.76, 0.01, 1, 0.005),
      P.num('rh', '区域 · 高', 0.045, 0.005, 1, 0.005),
      P.pick('mode', '标法', 'underline', MARK_MODES),
      P.text('note', '中文注释（可留空）', ''),
      P.num('lw', '笔画粗细', 1, 0.4, 3, 0.05),
      // 荧光标用荧光色，其余标法和注释小卡用强调色
      { ...P.color('hlColor', '荧光标颜色', YELLOW), when: [{ key: 'mode', is: ['highlight'] }] },
      { ...P.accent(RED), whenAny: [{ key: 'mode', not: ['highlight'] }, { key: 'note', not: [''] }] }
    ],
    draw(m) {
      const { c, w, h, u } = m
      const mode = markModeOf(m.s('mode', 'underline'), 'underline')
      const col = mode === 'highlight' ? m.col('hlColor', YELLOW) : m.col('accent', RED)
      const x = w * clamp(m.n('rx', 0.12))
      const y = h * clamp(m.n('ry', 0.42))
      const rw = w * clamp(m.n('rw', 0.76), 0.005, 1)
      const rh = h * clamp(m.n('rh', 0.045), 0.003, 1)
      const lw = Math.max(2, u * 0.55 * clamp(m.n('lw', 1), 0.3, 4))
      markRegion(c, mode, x, y, rw, rh, m.k(0.05, 0.55, E.io2), col, lw, 5)
      const note = m.s('note').trim()
      if (note) {
        const fs = u * (m.P ? 3.2 : 2.8)
        const z = zone(m)
        const below = y + rh + u * 2.2
        const ny = below + fs * 3.5 < h * 0.92 ? below : Math.max(h * 0.07, y - fs * 3.4)
        const nx = clamp(x, z.L, z.R - Math.min(rw, z.W * 0.6))
        noteCard(c, note, nx, ny, Math.min(z.W * 0.8, Math.max(rw, z.W * 0.5)), fs, m.col('accent', RED), m.k(0.6, 0.4, E.out3))
      }
    }
  }),
  motion({
    id: 'kc-date-bar',
    name: '黄字日期条 编年',
    cat: 'lower',
    sec: 5,
    build: 1,
    note:
      '编年 / 里程碑用的日期条：深色条里一行黄色粗体日期 + 竖线 + 白色事件，左边一道强调色竖条，从左边擦入。写多条「日期:事件」会按停留时间一条条翻过去' +
      '（日期往上翻、事件淡入，条宽跟着变），适合「2015 年中芯 28nm → 2017 年麒麟 970 → …」这种说一个出一个的编年蒙太奇；一镜一条时每个镜头放一个。默认在上方，避开字幕',
    params: [
      P.text('items', '日期:事件（; 分隔，多条会依次翻过）', '2015 年:中芯国际 28nm 量产;2017 年:麒麟 970 发布;2019 年:实体清单'),
      P.num('gap', '每条停留', 1.6, 0.5, 6, 0.1, '秒', 'anim'),
      SZ(),
      PY(0.17),
      P.accent(YELLOW)
    ],
    draw(m) {
      const { c, T, u } = m
      const acc = m.col('accent', YELLOW)
      const z = zone(m)
      const list = parseList(m.s('items'))
        .map((s) => {
          const i = s.search(/[:：]/)
          return i > 0 ? { d: s.slice(0, i).trim(), e: s.slice(i + 1).trim() } : { d: s.trim(), e: '' }
        })
        .filter((x) => x.d)
      if (!list.length) return
      const N = list.length
      const gap = N > 1 ? Math.min(clamp(m.n('gap', 1.6), 0.4, 10), Math.max(0.5, (m.D - 1.2) / N)) : 99
      const idx = N > 1 ? clamp(Math.floor((T - 0.25) / gap), 0, N - 1) : 0
      const f = idx === 0 ? 1 : E.out3(clamp((T - 0.25 - idx * gap) / 0.32))
      const prev = Math.max(0, idx - 1)
      const ds = u * (m.P ? 4.6 : 4.2) * kSz(m)
      const es = ds * 0.78
      const padX = ds * 0.7
      const bh = ds * 2
      const wOf = (k: number): number =>
        measure(c, list[k].d, { size: ds, weight: 900, fam: 'num' }) + (list[k].e ? padX * 1.6 + measure(c, list[k].e, { size: es, weight: 700 }) : 0) + padX * 2 + u * 0.9
      const bw = Math.min(z.W, idx === 0 ? wOf(0) : lerp(wOf(prev), wOf(idx), E.io2(f)))
      const y = Y(m, 0.17)
      const kIn = m.k(0, 0.42, E.out3)
      if (kIn <= 0) return
      const x0 = z.L
      c.save()
      c.beginPath()
      c.rect(x0 - u, y - bh, bw * kIn + u * 2, bh * 2)
      c.clip()
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 1.5
      fillRR(c, x0, y - bh / 2, bw, bh, u * 0.5, 'rgba(12,14,20,0.86)')
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      fillRR(c, x0, y - bh / 2, u * 0.9, bh, [u * 0.5, 0, 0, u * 0.5], acc)
      // 日期往上翻：裁在条里
      c.save()
      c.beginPath()
      c.rect(x0, y - bh / 2, bw, bh)
      c.clip()
      const tx = x0 + u * 0.9 + padX
      const drawItem = (k: number, dy: number, a: number): void => {
        const wd = measure(c, list[k].d, { size: ds, weight: 900, fam: 'num' })
        text(c, list[k].d, tx, y + dy + ds * 0.04, { size: ds, weight: 900, fam: 'num', color: acc, align: 'left', a })
        if (list[k].e) {
          fillRR(c, tx + wd + padX * 0.7, y + dy - ds * 0.45, Math.max(1, u * 0.18), ds * 0.9, 0, `rgba(255,255,255,${0.35 * a})`)
          text(c, list[k].e, tx + wd + padX * 1.6, y + dy + es * 0.04, { size: es, weight: 700, color: '#FFFFFF', align: 'left', a, maxW: z.W - wd - padX * 4 })
        }
      }
      if (idx > 0 && f < 1) drawItem(prev, -f * bh, 1 - f)
      drawItem(idx, (1 - f) * bh, idx === 0 ? clamp(kIn * 1.5) : f)
      c.restore()
      c.restore()
      // 进度点：一共几条、走到第几条
      if (N > 1) {
        const py = y + bh / 2 + u * 1.4
        for (let i = 0; i < N; i++) {
          const on = i <= idx
          fillRR(c, x0 + u * 0.9 + i * u * 2.6, py, u * 1.9, u * 0.5, u * 0.25, on ? acc : 'rgba(255,255,255,0.35)')
        }
      }
    }
  }),
  motion({
    id: 'kc-quote-bar',
    name: '黄色中英引语条',
    cat: 'text',
    sec: 5.5,
    build: 1.6,
    note:
      '外媒 / 官方原话的引语条：一条亮黄色宽条从左擦开，左上一枚大引号，先出英文原话（粗体），再出中文译文，右下角小字写出处。' +
      '「路透社援引官员的话说」「他在推特上写道」「白宫声明」这类引用原话时用，比只念译文更有证据感',
    params: [
      P.text('en', '原话（外文）', 'We will not be the first to blink.'),
      P.text('zh', '中文译文', '我们不会先眨眼。'),
      P.text('src', '出处', '—— 路透社 · 2026 年 3 月'),
      SZ(),
      PY(0.7),
      P.accent(YELLOW)
    ],
    draw(m) {
      const { c, u } = m
      const acc = m.col('accent', YELLOW)
      const ink = onColor(acc)
      const z = zone(m)
      const en = m.s('en').trim()
      const zh = m.s('zh').trim()
      const src = m.s('src').trim()
      if (!en && !zh) return
      const k0 = kSz(m)
      const bw = m.P ? z.W : Math.min(z.W * 0.72, u * 120)
      const es = u * (m.P ? 4 : 3.6) * k0
      const zs = es * 0.92
      const ss = es * 0.62
      const qs = es * 2.4
      const padX = es * 1.1
      const textW = bw - padX * 2 - qs * 0.55
      const zhW = zh ? balanceW(c, zh, { size: zs, weight: 700, fam: 'sans', maxW: textW }) : textW
      setFont(c, es, 800, 'en', true)
      const enLines = en ? wrap(c, en, textW).slice(0, 3) : []
      setFont(c, zs, 700, 'sans')
      const zhLines = zh ? wrap(c, zh, zhW).slice(0, 2) : []
      const lhE = es * 1.28
      const lhZ = zs * 1.36
      const bh = padX * 0.9 + enLines.length * lhE + (zhLines.length ? es * 0.4 + zhLines.length * lhZ : 0) + (src ? ss * 2 : padX * 0.4)
      const cy = Y(m, 0.7)
      const x0 = m.P ? z.L : (m.w - bw) / 2
      const y0 = cy - bh / 2
      const kW = m.k(0, 0.42, E.out3)
      if (kW <= 0) return
      c.save()
      c.beginPath()
      c.rect(x0 - u, y0 - u * 2, (bw + u * 2) * kW, bh + u * 4)
      c.clip()
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u * 2
      c.shadowOffsetY = u * 0.5
      fillRR(c, x0, y0, bw, bh, u * 0.6, acc)
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      fillRR(c, x0, y0 + bh - u * 0.5, bw, u * 0.5, [0, 0, u * 0.6, u * 0.6], shade(acc, -0.25))
      c.restore()
      const kQ = spring(m.T - 0.25, 15, 0.45)
      if (m.T > 0.25) text(c, '“', x0 + padX * 0.55 + qs * 0.2, y0 + qs * 0.42, { size: qs * clamp(kQ, 0, 1.3), weight: 900, fam: 'en', color: rgba(ink, 0.85) })
      const tx = x0 + padX + qs * 0.4
      let yy = y0 + padX * 0.55
      enLines.forEach((l, i) => {
        const k = m.k(0.35 + i * 0.12, 0.4, E.out3)
        text(c, l, tx, yy + lhE * 0.5 + (1 - k) * es * 0.5, { size: es, weight: 800, fam: 'en', italic: true, color: ink, align: 'left', a: k })
        yy += lhE
      })
      if (zhLines.length) {
        yy += es * 0.4
        const k = m.k(0.85, 0.45, E.out3)
        zhLines.forEach((l) => {
          text(c, l, tx, yy + lhZ * 0.5 + (1 - k) * zs * 0.4, { size: zs, weight: 700, color: ink, align: 'left', a: k })
          yy += lhZ
        })
      }
      if (src) {
        const k = m.k(1.2, 0.4, E.out3)
        text(c, src, x0 + bw - padX * 0.7, y0 + bh - ss * 1.1, { size: ss, weight: 700, color: rgba(ink, 0.7), align: 'right', a: k, maxW: bw * 0.7 })
      }
    }
  }),
  motion({
    id: 'kc-logo-light',
    name: '逐个点亮 名单墙',
    cat: 'info',
    sec: 6,
    build: 3,
    note:
      '列举竞品 / 品牌 / 清单时「说一个亮一个」：先铺一面虚线空格子墙，按间隔一格一格点亮（白卡 + 名字弹出），全部亮完后高亮其中一个（默认最后一个：强调色底 + 光晕 + 放大）。' +
      '「瑞幸、库迪、幸运咖都在打价格战」「七姐妹石油公司」「这几家都在做」；间隔对准台词里念到每个名字的节奏',
    params: [
      P.text('items', '名单（| 分隔）', '瑞幸|库迪|幸运咖|蜜雪冰城|星巴克|Manner'),
      P.num('gap', '每个间隔', 0.55, 0.15, 2, 0.05, '秒', 'anim'),
      P.num('hl', '高亮第几个（0 = 最后一个）', 0, 0, 12, 1),
      P.text('text', '标题（可留空）', '平价咖啡都有谁'),
      SZ(),
      PY(0.46),
      P.accent(YELLOW)
    ],
    draw(m) {
      const { c, T, u } = m
      const acc = m.col('accent', YELLOW)
      const z = zone(m)
      const items = parseList(m.s('items')).slice(0, 12)
      const N = items.length
      if (!N) return
      const k0 = kSz(m)
      const cols = m.P ? (N <= 4 ? 2 : 3) : N <= 3 ? N : N <= 8 ? 4 : 5
      const rows = Math.ceil(N / cols)
      const gx = u * 1.6
      const cw = Math.min(u * 34 * k0, (z.W * 0.92 - gx * (cols - 1)) / cols)
      const chh = cw * (m.P ? 0.46 : 0.4)
      const title = m.s('text').trim()
      const ts = u * (m.P ? 5 : 4.6) * k0
      const gh = rows * chh + (rows - 1) * gx + (title ? ts * 2 : 0)
      const top = Y(m, 0.46) - gh / 2 + (title ? ts * 2 : 0)
      const gw = cols * cw + (cols - 1) * gx
      const left = z.cx - gw / 2
      const t0 = 0.45
      // 片段短、名单长时自动加快，保证最后的高亮在出场前出现
      const gap = Math.min(clamp(m.n('gap', 0.55), 0.1, 4), Math.max(0.15, (m.D - 1.4 - t0) / N))
      const hlIdx = clamp(Math.round(m.n('hl', 0)) - 1, -1, N - 1)
      const hl = hlIdx < 0 ? N - 1 : hlIdx
      const tHl = t0 + N * gap + 0.25
      if (title) {
        const k = m.k(0, 0.4, E.out3)
        if (k > 0) text(c, title, z.cx, top - ts * 1.2 + (1 - k) * u * 2, { size: ts, weight: 900, color: '#FFFFFF', shadow: HALO, blur: ts * 0.25, a: k, maxW: z.W * 0.92 })
      }
      const fs = Math.min(chh * 0.36, u * 4.4 * k0)
      items.forEach((name, i) => {
        const col = i % cols
        const row = Math.floor(i / cols)
        const inRow = row === rows - 1 ? N - row * cols : cols
        const rowLeft = left + ((cols - inRow) * (cw + gx)) / 2
        const x = rowLeft + col * (cw + gx)
        const y = top + row * (chh + gx)
        const kGrid = m.k(0.05 + i * 0.03, 0.3, E.out3)
        if (kGrid <= 0) return
        // 空格子
        c.save()
        c.globalAlpha *= kGrid * 0.85
        c.setLineDash([u * 1.1, u * 0.8])
        strokeRR(c, x, y, cw, chh, u * 1.2, 'rgba(255,255,255,0.55)', Math.max(1.5, u * 0.22))
        c.setLineDash([])
        c.restore()
        const tOn = t0 + i * gap
        if (T < tOn) return
        const pop = spring(T - tOn, 16, 0.45)
        const isHl = i === hl && T >= tHl
        const kH = isHl ? m.k(tHl, 0.35, E.out3) : 0
        const s = (0.6 + 0.4 * pop) * (1 + 0.07 * kH)
        c.save()
        c.translate(x + cw / 2, y + chh / 2)
        c.scale(s, s)
        if (kH > 0) glow(c, 0, 0, cw * 0.9, acc, 0.45 * kH)
        c.shadowColor = 'rgba(0,0,0,0.35)'
        c.shadowBlur = u * 1.6
        c.shadowOffsetY = u * 0.4
        fillRR(c, -cw / 2, -chh / 2, cw, chh, u * 1.2, kH > 0 ? acc : '#FFFFFF')
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        c.shadowOffsetY = 0
        text(c, name, 0, fs * 0.05, { size: fs, weight: 900, color: kH > 0 ? onColor(acc) : INK, maxW: cw * 0.86 })
        c.restore()
      })
    }
  }),
  motion({
    id: 'kc-term-note',
    name: '术语即出即科普 白字注',
    cat: 'text',
    sec: 4.5,
    build: 1.3,
    note:
      '术语第一次出现时直接在画面上科普：一枚「名词解释」小标签，下面白色特粗术语、一道强调色竖条、一两行白字定义，压在实拍画面上（带柔和暗底保证看得清）。' +
      '「乏燃料」「TSV 硅通孔」「荷兰病」这类观众可能不懂的词，说到就出、说完就撤，不用另做一张整屏卡',
    params: [
      P.text('text', '术语', '乏燃料'),
      P.text('sub', '一句话解释', '核反应堆里烧过一轮、仍有强放射性的燃料'),
      P.text('tag', '小标签', '名词解释'),
      P.pick('side', '靠哪边', 'left', [
        ['left', '靠左'],
        ['center', '居中']
      ]),
      SZ(),
      PY(0.3),
      P.accent(YELLOW)
    ],
    draw(m) {
      const { c, u } = m
      const acc = m.col('accent', YELLOW)
      const z = zone(m)
      const term = m.s('text').trim()
      if (!term) return
      const sub = m.s('sub').trim()
      const tag = m.s('tag').trim()
      const k0 = kSz(m)
      const center = m.s('side', 'left') === 'center'
      const ts = u * (m.P ? 8 : 7) * k0
      const ss = u * (m.P ? 3.6 : 3.2) * k0
      const gs = u * (m.P ? 2.6 : 2.3) * k0
      const maxW = z.W * (center ? 0.9 : 0.78)
      // 两行时按等长折（不让最后一行只剩两个字）
      const subW = sub ? balanceW(c, sub, { size: ss, weight: 600, fam: 'sans', maxW: maxW - u * 3 }) : 0
      setFont(c, ss, 600, 'sans')
      const lines = sub ? wrap(c, sub, subW).slice(0, 3) : []
      const tw = Math.min(maxW, measure(c, term, { size: ts, weight: 900 }))
      const lw = lines.length ? Math.max(...lines.map((l) => measure(c, l, { size: ss, weight: 600 }))) : 0
      const blockW = Math.max(tw, lw) + u * 3
      const lhS = ss * 1.4
      const blockH = (tag ? gs * 2.2 : 0) + ts * 1.2 + (lines.length ? u * 1.2 + lines.length * lhS : 0)
      const cy = Y(m, 0.3)
      const top = cy - blockH / 2
      const x0 = center ? z.cx - blockW / 2 : z.L
      const kIn = m.k(0, 0.4, E.out3)
      if (kIn <= 0) return
      scrim(c, x0 + blockW / 2, cy, blockW + u * 10, blockH + u * 6, kIn)
      let yy = top
      if (tag) {
        const k = m.k(0, 0.35, E.out3)
        const pw = measure(c, tag, { size: gs, weight: 800 }) + gs * 1.4
        c.save()
        c.globalAlpha *= k
        fillRR(c, x0 + u * 3, yy + (1 - k) * gs * 0.5, pw, gs * 1.6, gs * 0.3, acc)
        text(c, tag, x0 + u * 3 + pw / 2, yy + gs * 0.82, { size: gs, weight: 800, color: onColor(acc) })
        c.restore()
        yy += gs * 2.2
      }
      // 强调色竖条：从术语顶端长到定义末行
      const barH = blockH - (tag ? gs * 2.2 : 0)
      const kBar = m.k(0.1, 0.5, E.out3)
      fillRR(c, x0, yy, Math.max(3, u * 0.7), barH * kBar, u * 0.35, acc)
      const kT = m.k(0.12, 0.45, E.out4)
      c.save()
      c.beginPath()
      c.rect(x0 + u * 2, yy - ts * 0.2, maxW, ts * 1.5)
      c.clip()
      text(c, term, x0 + u * 3, yy + ts * 0.62 + (1 - kT) * ts * 1.1, { size: ts, weight: 900, color: '#FFFFFF', align: 'left', shadow: HALO, blur: ts * 0.22, maxW: maxW - u * 3 })
      c.restore()
      yy += ts * 1.2 + u * 1.2
      lines.forEach((l, i) => {
        const k = m.k(0.45 + i * 0.12, 0.4, E.out3)
        text(c, l, x0 + u * 3, yy + lhS * 0.5 + (1 - k) * ss * 0.5, { size: ss, weight: 600, color: 'rgba(255,255,255,0.92)', align: 'left', shadow: HALO, blur: ss * 0.3, a: k })
        yy += lhS
      })
    }
  })
]
