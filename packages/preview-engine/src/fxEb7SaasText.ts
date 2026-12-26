/**
 * 三维动效 风格6「SaaS 网页动效」· 文字标题类（20 款）：发布会主标题、模糊浮现、遮罩上滑、流动渐变、打字机、轮换词、解码、
 * 聚光、关键词框选、逐词点亮、章节眉题、三行堆叠、描边填色、倒计时、标签跑马灯、劈开大字、金属光泽、版本发布、逐字翻转、版块标题。
 */
import { R, T } from './fxWgKit'
import {
  EZ,
  H,
  TAU,
  accentFill,
  al,
  button,
  c01,
  chip,
  circ,
  drawTok,
  fillR,
  glow,
  gradX,
  gradY,
  ico,
  items,
  lerp,
  layoutText,
  line,
  measureT,
  mix,
  para,
  reveal,
  setF,
  strokeR,
  titleFill,
  tx,
  type SaasDesign,
  type Sx
} from './fxEb7SaasKit'

/** 大标题字号 / 最大行宽 */
const TS = (sx: Sx, f = 1): number => sx.u * (sx.P ? 7 : 7.2) * f
const MW = (sx: Sx, f = 1): number => sx.w * (sx.P ? 0.86 : 0.78) * f
const btnW = (sx: Sx, s: string, size: number): number => measureT(sx.c, s, { size, weight: 650 }) + size * 2.6
/** 每 period 秒扫一次光（0..1，其余时间返回 -1） */
const sweep = (t: number, start: number, period: number, dur = 1.1): number => {
  if (t < start) return -1
  const p = ((t - start) % period) / dur
  return p <= 1 ? p : -1
}

/** 两个按钮并排居中（第二个可以空） */
function buttons(sx: Sx, a: string, b: string, y: number, at: number, size: number): void {
  const k1 = sx.k(at, 0.7)
  const k2 = sx.k(at + 0.12, 0.7)
  const gap = size * 1.2
  const w1 = a ? btnW(sx, a, size) : 0
  const w2 = b ? btnW(sx, b, size) : 0
  const total = w1 + w2 + (a && b ? gap : 0)
  let x = sx.w / 2 - total / 2
  const sh = sweep(sx.t, at + 0.8, 3.2)
  if (a) {
    button(sx, a, x + w1 / 2, y + (1 - k1) * size * 1.4, { size, primary: true, a: k1, shine: sh })
    x += w1 + gap
  }
  if (b) button(sx, b, x + w2 / 2, y + (1 - k2) * size * 1.4, { size, primary: false, a: k2, icon: 'player-play' })
}

export const TEXT_DESIGNS: SaasDesign[] = [
  {
    id: 'hero',
    cn: '发布会主标题',
    note: '眉题胶囊（带扫光）+ 大标题逐词由模糊变清晰（**重点**词走主辅渐变）+ 副标题 + 主次两个按钮，背后一团主色光',
    cat: 'text',
    sec: 5,
    still: 2.2,
    params: [T('kicker', '眉题', '全新 2.0 · 现已发布'), T('title', '大标题（/ 换行，**词** 渐变色）', '让剪辑这件事/**快十倍**'), T('sub', '副标题', 'AI 自动粗剪、配字幕、出成片，你只管讲好故事'), T('cta', '主按钮（空 = 不要）', '免费开始'), T('cta2', '次按钮（空 = 不要）', '观看演示')],
    sounds: [{ at: 0.1, sfx: 'whoosh-soft', gain: -18 }, { at: 0.35, sfx: 'reveal', gain: -16 }, { at: 1.05, sfx: 'pop', gain: -20 }],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const cx = w / 2
      const ty = h * (sx.P ? 0.42 : 0.43)
      glow(c, cx, ty, Math.max(w, h) * 0.42, pal.a1, 0.2 * sx.k(0, 1.4))
      glow(c, cx + w * 0.12, ty + h * 0.05, Math.max(w, h) * 0.3, pal.a2, 0.1 * sx.k(0.2, 1.4))
      const box = reveal(sx, sx.s('title'), cx, ty, { size: TS(sx), weight: 760, maxW: MW(sx), at: 0.2, stagger: 0.05, dur: 0.85, ls: -0.02, lines: 3 })
      const kk = sx.k(0, 0.7)
      chip(sx, sx.s('kicker'), cx, box.y - u * 4.4 + (1 - kk) * u * 1.5, { size: u * 1.72, align: 'center', dot: pal.a2, a: kk, shine: c01((sx.T - 0.9) / 1.2) })
      const subY = box.y + box.h + u * 3.4
      const subH = para(sx, sx.s('sub'), cx, subY, { size: u * (sx.P ? 2.2 : 1.95), weight: 450, color: pal.fg2, maxW: MW(sx, 0.82), align: 'center', at: 0.8, lh: 1.45, lines: 2 })
      buttons(sx, sx.s('cta'), sx.s('cta2'), subY + subH + u * 3.6, 1.05, u * 1.6)
    }
  },
  {
    id: 'blurtitle',
    cn: '模糊浮现大字',
    note: '一句大字逐字从模糊里浮出来、轻轻上移，停住后背后的光慢慢呼吸；下面一行小字淡入',
    cat: 'text',
    sec: 4,
    still: 1.9,
    params: [T('title', '大字（/ 换行，**词** 渐变色）', '专注创作/**其余交给 AI**'), T('caption', '下面一行小字（空 = 不要）', 'Focus on the story.')],
    sounds: [{ at: 0.15, sfx: 'reveal', gain: -15 }],
    draw: (sx) => {
      const { c, w, h, u, pal, t } = sx
      glow(c, w / 2, h * 0.46, Math.max(w, h) * (0.38 + 0.03 * Math.sin(t * 1.4)), pal.a1, 0.16 * sx.k(0.3, 1.5))
      const box = reveal(sx, sx.s('title'), w / 2, h * 0.46, { size: TS(sx, 1.1), weight: 780, maxW: MW(sx, 1.05), at: 0.1, stagger: 0.07, dur: 1.1, ls: -0.025, lines: 3 })
      const kk = sx.k(1.2, 0.8)
      tx(c, sx.s('caption'), w / 2, box.y + box.h + u * 3.2 + (1 - kk) * u, { size: u * 2.07, weight: 500, color: pal.mute, align: 'center', a: kk, ls: 0.12, maxW: w * 0.8 })
    }
  },
  {
    id: 'masktitle',
    cn: '遮罩上滑标题',
    note: '编号 + 细线画出来，大标题一行行从遮罩下面升起（左对齐的杂志排法，竖屏居中），下面一段说明',
    cat: 'text',
    sec: 4.5,
    still: 2,
    params: [T('num', '编号', '01'), T('label', '编号旁的小字', '智能粗剪'), T('title', '标题（/ 换行，**词** 渐变色）', '一句话/**剪出初稿**'), T('sub', '说明', '上传素材，说出想要的感觉，AI 在一分钟内给你第一版。')],
    sounds: [{ at: 0.05, sfx: 'swipe', gain: -18 }, { at: 0.3, sfx: 'whoosh-up', gain: -18 }],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const left = !sx.P
      const x = left ? w * 0.1 : w / 2
      const align = left ? 'left' : 'center'
      const ty = h * 0.47
      const box = reveal(sx, sx.s('title'), x, ty, { size: TS(sx, 1.05), weight: 780, maxW: MW(sx, left ? 0.95 : 1), at: 0.25, stagger: 0.06, dur: 0.9, mode: 'mask', align, ls: -0.02 })
      const k0 = sx.k(0, 0.6)
      const ly = box.y - u * 3.8
      const nw = tx(c, sx.s('num'), left ? x : x - u * 6, ly, { size: u * 1.95, weight: 700, font: 'mono', color: pal.a1, a: k0 })
      const lx0 = (left ? x : x - u * 6) + nw + u * 1.2
      line(c, lx0, ly, lx0 + u * 5 * sx.k(0.1, 0.8), ly, al(pal.fg, 0.4), Math.max(1, u * 0.12))
      tx(c, sx.s('label'), lx0 + u * 6.2, ly, { size: u * 1.84, weight: 600, color: pal.fg2, a: sx.k(0.2, 0.6) })
      para(sx, sx.s('sub'), x, box.y + box.h + u * 3, { size: u * (sx.P ? 2.1 : 1.85), weight: 450, color: pal.fg2, maxW: left ? w * 0.5 : w * 0.82, align, at: 0.85, lh: 1.5, lines: 3 })
    }
  },
  {
    id: 'gradflow',
    cn: '流动渐变大字',
    note: '大字里的主色 / 第三色 / 辅色渐变一直缓缓流动，入场从模糊放大到清晰，下面一行灰字',
    cat: 'text',
    sec: 4,
    still: 1.6,
    params: [T('title', '大字', 'Create without limits'), T('caption', '下面一行字', '没有上限的创作')],
    sounds: [{ at: 0.1, sfx: 'magic-shimmer', gain: -18 }],
    draw: (sx) => {
      const { c, w, h, u, pal, t } = sx
      const kk = sx.k(0, 1.1)
      const size = TS(sx, 1.15)
      const L = layoutText(sx, sx.s('title'), w / 2, h * 0.46, { size, weight: 800, maxW: MW(sx, 1.05), ls: -0.03, lines: 2 })
      const span = Math.max(L.box.w, u * 20)
      const off = (t * 0.18) % 1
      const g = c.createLinearGradient(L.box.x - span * off * 2, 0, L.box.x + span * (2 - off * 2), 0)
      const cols = [pal.a1, pal.a3, pal.a2, pal.a1, pal.a3, pal.a2, pal.a1]
      cols.forEach((col, i) => g.addColorStop(i / (cols.length - 1), col))
      c.save()
      c.translate(w / 2, h * 0.46)
      c.scale(lerp(0.92, 1, kk), lerp(0.92, 1, kk))
      c.translate(-w / 2, -h * 0.46)
      glow(c, w / 2, h * 0.46, L.box.w * 0.7, pal.a3, 0.12 * kk)
      for (const tk of L.toks) drawTok(sx, tk, L.size, { weight: 800, ls: -0.03, fill: g, a: kk, blur: (1 - kk) * size * 0.3 })
      c.restore()
      const k2 = sx.k(0.7, 0.8)
      tx(c, sx.s('caption'), w / 2, L.box.y + L.box.h + u * 3 + (1 - k2) * u, { size: u * 2.18, weight: 500, color: pal.fg2, align: 'center', a: k2, maxW: w * 0.8 })
    }
  },
  {
    id: 'typer',
    cn: '打字机标题',
    note: '一行字一个个打出来、光标闪；打完后 **重点** 那几个字背后的主色高亮框从左往右铺开',
    cat: 'text',
    sec: 4.5,
    still: 2.6,
    params: [T('title', '一行字（**词** 高亮）', '你说想法，**AI 来剪**'), R('cps', '每秒打几个字', 'anim', 4, 30, 1, 11), T('caption', '上面的小字（空 = 不要）', '> 新建项目')],
    sounds: [{ at: 0.2, sfx: 'keyboard', gain: -16 }, { at: 1.4, sfx: 'keyboard', gain: -18 }],
    draw: (sx) => {
      const { c, w, h, u, pal, t } = sx
      const raw = sx.s('title')
      const parts = raw.split('**')
      const chars: Array<{ ch: string; hi: boolean }> = []
      parts.forEach((p, i) => Array.from(p).forEach((ch) => chars.push({ ch, hi: i % 2 === 1 })))
      const size = TS(sx, 0.95)
      setF(c, size, 760, 'ui', -0.01)
      const ws = chars.map((x) => c.measureText(x.ch).width)
      let total = ws.reduce((a, b) => a + b, 0)
      const maxW = MW(sx, 1.05)
      const sc = total > maxW ? maxW / total : 1
      total *= sc
      const n = Math.floor(Math.max(0, sx.T - 0.25) * sx.n('cps', 11))
      const x0 = w / 2 - total / 2
      const y = h * 0.48
      const done = n >= chars.length
      const doneT = 0.25 + chars.length / sx.n('cps', 11)
      // 高亮框
      let hx0 = -1
      let hx1 = -1
      let px = x0
      chars.forEach((x, i) => {
        if (x.hi) {
          if (hx0 < 0) hx0 = px
          hx1 = px + ws[i] * sc
        }
        px += ws[i] * sc
      })
      const hk = EZ.out(c01((sx.T - doneT - 0.15) / 0.6))
      if (hx0 >= 0 && hk > 0) {
        fillR(c, hx0 - u * 0.6, y - size * 0.62, (hx1 - hx0 + u * 1.2) * hk, size * 1.24, u * 0.8, al(pal.a1, pal.dark ? 0.28 : 0.16))
        line(c, hx0 - u * 0.6, y + size * 0.62, hx0 - u * 0.6 + (hx1 - hx0 + u * 1.2) * hk, y + size * 0.62, pal.a1, Math.max(1.5, u * 0.3))
      }
      c.save()
      c.translate(x0, y)
      c.scale(sc, sc)
      px = 0
      const fill = titleFill(sx, 0, size)
      const hiFill = accentFill(sx, hx0 - x0, hx1 - x0)
      chars.forEach((x, i) => {
        if (i < n) {
          setF(c, size, 760, 'ui', -0.01)
          c.textAlign = 'left'
          c.textBaseline = 'middle'
          c.fillStyle = x.hi && hk > 0 ? hiFill : fill
          c.fillText(x.ch, px, 0)
        }
        px += ws[i]
      })
      c.restore()
      const cxp = x0 + ws.slice(0, Math.min(n, chars.length)).reduce((a, b) => a + b, 0) * sc
      if (!done || Math.floor(t * 2.2) % 2 === 0) fillR(c, cxp + u * 0.3, y - size * 0.5, Math.max(2, u * 0.35), size, 1, pal.a1)
      const k0 = sx.k(0, 0.5)
      tx(c, sx.s('caption'), x0, y - size * 1.2, { size: u * 1.72, weight: 500, font: 'mono', color: pal.mute, a: k0 })
    }
  },
  {
    id: 'rotword',
    cn: '轮换关键词',
    note: '「让 [剪辑] 更简单」：中间那个词在一块渐变胶囊里一个个轮着换（旧的往上滑走、新的从下面升起，胶囊宽度跟着变）',
    cat: 'text',
    sec: 5,
    still: 1.2,
    params: [T('before', '前面的字', '让'), T('words', '轮换的词（/ 分开）', '剪辑/配音/字幕/包装'), T('after', '后面的字', '更简单'), R('every', '每个词停几秒', 'anim', 0.5, 3, 0.05, 1.1)],
    sounds: [{ at: 0.1, sfx: 'whoosh-soft', gain: -18 }, { at: 1.3, sfx: 'tick', gain: -20 }, { at: 2.4, sfx: 'tick', gain: -20 }, { at: 3.5, sfx: 'tick', gain: -20 }],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const ws = items(sx.s('words'))
      if (!ws.length) return
      const every = sx.n('every', 1.1)
      const size = TS(sx, 0.95)
      const y = h * 0.48
      const T0 = Math.max(0, sx.T - 0.3)
      const idx = Math.floor(T0 / every)
      const f = EZ.io(c01((T0 - idx * every - (every - 0.42)) / 0.42))
      const cur = ws[idx % ws.length]
      const nxt = ws[(idx + 1) % ws.length]
      const wc = measureT(c, cur, { size, weight: 780 })
      const wn = measureT(c, nxt, { size, weight: 780 })
      const pad = size * 0.35
      const pw = lerp(wc, wn, f) + pad * 2
      const before = sx.s('before')
      const after = sx.s('after')
      const wb = measureT(c, before, { size, weight: 760 })
      const wa = measureT(c, after, { size, weight: 760 })
      const gap = size * 0.2
      let total = wb + pw + wa + (before ? gap : 0) + (after ? gap : 0)
      const sc = Math.min(1, MW(sx, 1.05) / total)
      total *= sc
      const k0 = sx.k(0, 0.8)
      c.save()
      c.translate(w / 2, y)
      c.scale(sc, sc)
      c.translate(-total / sc / 2, 0)
      c.globalAlpha *= k0
      let x = 0
      if (before) {
        tx(c, before, x, (1 - k0) * size * 0.3, { size, weight: 760, color: titleFill(sx, 0, size) })
        x += wb + gap
      }
      const ph = size * 1.3
      glow(c, x + pw / 2, 0, pw * 0.9, pal.a1, 0.25)
      fillR(c, x, -ph / 2, pw, ph, ph * 0.28, gradX(c, x, x + pw, [al(pal.a1, 0.95), al(pal.a2, 0.9)]))
      strokeR(c, x, -ph / 2, pw, ph, ph * 0.28, 'rgba(255,255,255,0.35)', Math.max(1, u * 0.12))
      c.save()
      c.beginPath()
      c.rect(x, -ph / 2, pw, ph)
      c.clip()
      tx(c, cur, x + pw / 2, -f * ph, { size, weight: 780, color: '#fff', align: 'center', a: 1 - f })
      tx(c, nxt, x + pw / 2, (1 - f) * ph, { size, weight: 780, color: '#fff', align: 'center', a: f })
      c.restore()
      x += pw + gap
      if (after) tx(c, after, x, (1 - k0) * size * 0.3, { size, weight: 760, color: titleFill(sx, 0, size) })
      c.restore()
    }
  },
  {
    id: 'decode',
    cn: '解码文字',
    note: '一行字先是乱跳的字符，从左到右一个个「解码」成正确的字（解出来的那一下闪一下主色），适合 AI / 数据 / 安全类',
    cat: 'text',
    sec: 4,
    still: 2,
    params: [T('title', '要解出来的字', 'AI 正在理解你的素材'), T('caption', '下面的小字', 'analyzing 1,284 frames…')],
    sounds: [{ at: 0.15, sfx: 'data', gain: -16 }, { at: 1.3, sfx: 'glitch', gain: -22 }],
    draw: (sx) => {
      const { c, w, h, u, pal, t } = sx
      const s = Array.from(sx.s('title'))
      const size = TS(sx, 0.85)
      const y = h * 0.47
      const pool = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#$%&@<>/=+*'
      const cjk = '数据模型智能流程云端自动识别生成剪辑画面字幕'
      setF(c, size, 720, 'ui')
      const ws = s.map((ch) => (/[\u4e00-\u9fff]/.test(ch) ? Math.max(c.measureText(ch).width, size) : c.measureText(ch).width))
      let total = ws.reduce((a, b) => a + b, 0)
      const sc = Math.min(1, MW(sx, 1.05) / total)
      total *= sc
      const inset = sx.s('region')==='box' && c.canvas.height>c.canvas.width
      const per = (inset ? .39 : 1.2) / Math.max(1, s.length)
      c.save()
      c.translate(w / 2 - total / 2, y)
      c.scale(sc, sc)
      let x = 0
      const fill = titleFill(sx, 0, size)
      s.forEach((ch, i) => {
        const at = (inset ? .02 : 0.2) + i * per
        const appear = c01((sx.T - i * 0.02) / 0.15)
        const solved = sx.T >= at + 0.25
        if (appear > 0 && ch.trim()) {
          let glyph = ch
          let col: string | CanvasGradient = fill
          if (!solved) {
            const set = inset ? '01/·' : /[\u4e00-\u9fff]/.test(ch) ? cjk : pool
            glyph = set[Math.floor(H(i, Math.floor(t * 20)) * set.length)]
            col = al(pal.a2, 0.75)
          }
          const flash = solved ? 1 - c01((sx.T - at - 0.25) / 0.35) : 0
          setF(c, size, 720, solved ? 'ui' : 'mono')
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          c.globalAlpha = appear * (solved ? 1 : 0.85)
          if (flash > 0) {
            c.shadowColor = al(pal.a1, flash)
            c.shadowBlur = size * 0.5 * flash
          }
          c.fillStyle = flash > 0.3 ? mix(pal.a1, '#ffffff', 1 - flash) : col
          c.fillText(glyph, x + ws[i] / 2, 0)
          c.shadowBlur = 0
          c.shadowColor = 'rgba(0,0,0,0)'
        }
        x += ws[i]
      })
      c.restore()
      const k2 = sx.k(0.6, 0.6)
      tx(c, sx.s('caption'), w / 2, y + size * 1.1, { size: u * 1.84, weight: 500, font: 'mono', color: pal.mute, align: 'center', a: k2, maxW: w * 0.8 })
    }
  },
  {
    id: 'spotlight',
    cn: '聚光扫字',
    note: '一行暗暗的大字，一束圆形聚光从左扫到右，照到的地方亮成渐变色，最后整行亮起',
    cat: 'text',
    sec: 4,
    still: 2.3,
    params: [T('title', '大字（/ 换行）', '看见每一帧的价值')],
    sounds: [{ at: 0.2, sfx: 'light-sweep', gain: -14 }],
    draw: (sx) => {
      const { c, w, h, pal } = sx
      const size = TS(sx, 1.05)
      const L = layoutText(sx, sx.s('title'), w / 2, h * 0.48, { size, weight: 800, maxW: MW(sx, 1.05), ls: -0.02, lines: 2 })
      const k0 = sx.k(0, 0.6)
      const dim = pal.dark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.12)'
      for (const tk of L.toks) drawTok(sx, tk, L.size, { weight: 800, ls: -0.02, fill: dim, a: k0 })
      const p = EZ.io(c01((sx.T - 0.25) / 1.6))
      const lx = lerp(L.box.x - size, L.box.x + L.box.w + size, p)
      const ly = L.box.y + L.box.h / 2
      const R0 = Math.max(L.box.h, size * 1.6)
      const full = EZ.out(c01((sx.T - 1.85) / 0.7))
      glow(c, lx, ly, R0 * 1.4, pal.a1, 0.35 * (1 - full))
      c.save()
      c.beginPath()
      c.arc(lx, ly, R0 * (1 + full * 20), 0, TAU)
      c.clip()
      const g = accentFill(sx, L.box.x, L.box.x + L.box.w)
      for (const tk of L.toks) drawTok(sx, tk, L.size, { weight: 800, ls: -0.02, fill: full > 0.6 ? titleFill(sx, tk.y, L.size) : g })
      c.restore()
    }
  },
  {
    id: 'boxword',
    cn: '关键词框选',
    note: '第一行普通字先出来，第二行的关键词被一个主色选框框住（四角小方块，像设计软件里选中一个图层），框旁边弹出尺寸标签',
    cat: 'text',
    sec: 4.5,
    still: 2.2,
    params: [T('line1', '第一行', '不用再一帧帧'), T('word', '被框住的关键词', '手动对齐字幕'), T('tag', '框旁边的小标签', 'AI · 自动')],
    sounds: [{ at: 0.1, sfx: 'swipe-text', gain: -18 }, { at: 0.75, sfx: 'click', gain: -14 }, { at: 1.1, sfx: 'pop', gain: -20 }],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const size = TS(sx, 0.95)
      const y1 = h * 0.4
      const y2 = y1 + size * 1.35
      reveal(sx, sx.s('line1'), w / 2, y1, { size, weight: 740, maxW: MW(sx), at: 0, stagger: 0.04, mode: 'blur', lines: 1 })
      const word = sx.s('word')
      const ww = Math.min(measureT(c, word, { size, weight: 800 }), MW(sx))
      const k2 = sx.k(0.35, 0.6)
      tx(c, word, w / 2, y2 + (1 - k2) * size * 0.3, { size, weight: 800, color: accentFill(sx, w / 2 - ww / 2, w / 2 + ww / 2), align: 'center', a: k2, maxW: MW(sx) })
      const kb = EZ.out(c01((sx.T - 0.75) / 0.5))
      if (kb > 0) {
        const pad = u * 1.2
        const bx = w / 2 - ww / 2 - pad
        const by = y2 - size * 0.66
        const bw = ww + pad * 2
        const bh = size * 1.32
        const ex = lerp(bw * 0.5, 0, kb)
        const ey = lerp(bh * 0.5, 0, kb)
        c.save()
        c.globalAlpha *= kb
        fillR(c, bx + ex, by + ey, bw - ex * 2, bh - ey * 2, 2, al(pal.a1, 0.1))
        c.strokeStyle = pal.a1
        c.lineWidth = Math.max(1.5, u * 0.18)
        c.strokeRect(bx + ex, by + ey, bw - ex * 2, bh - ey * 2)
        const hs = u * 0.9
        for (const [qx, qy] of [
          [bx + ex, by + ey],
          [bx + bw - ex, by + ey],
          [bx + ex, by + bh - ey],
          [bx + bw - ex, by + bh - ey]
        ]) {
          c.fillStyle = '#ffffff'
          c.fillRect(qx - hs / 2, qy - hs / 2, hs, hs)
          c.strokeRect(qx - hs / 2, qy - hs / 2, hs, hs)
        }
        c.restore()
        const kt = EZ.back(c01((sx.T - 1.05) / 0.45))
        if (kt > 0) {
          const tag = sx.s('tag')
          const fs = u * 1.3
          const tw = measureT(c, tag, { size: fs, weight: 650 }) + fs * 1.4
          c.save()
          c.translate(bx + bw - tw, by + bh + fs * 1.6)
          c.scale(kt, kt)
          fillR(c, 0, -fs * 0.9, tw, fs * 1.8, fs * 0.45, pal.a1)
          tx(c, tag, tw / 2, 0, { size: fs, weight: 650, color: '#fff', align: 'center' })
          c.restore()
        }
      }
    }
  },
  {
    id: 'litwords',
    cn: '逐词点亮',
    note: '一段两三行的话先全部暗着，像官网往下滚一样一个词一个词亮起来（**重点**词亮成渐变色）',
    cat: 'text',
    sec: 5,
    still: 3.4,
    params: [T('text', '一段话（**词** 渐变色）', '我们相信，好的工具应该**隐身**。你只需要想清楚要讲什么，剩下的交给**它**。'), R('rate', '点亮速度（每秒几个字）', 'anim', 3, 30, 1, 9)],
    sounds: [{ at: 0.2, sfx: 'whoosh-soft', gain: -20 }],
    draw: (sx) => {
      const { w, h, pal } = sx
      const size = sx.u * (sx.P ? 5 : 5.2)
      const L = layoutText(sx, sx.s('text'), w / 2, h * 0.48, { size, weight: 700, maxW: MW(sx, sx.P ? 1 : 0.95), lh: 1.3, lines: 5, ls: -0.01 })
      const rate = sx.n('rate', 9)
      const dim = pal.dark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.14)'
      const k0 = sx.k(0, 0.5)
      for (const tk of L.toks) {
        const on = EZ.out(c01((sx.T - 0.3 - tk.i / rate) / 0.45))
        const row = L.rows[tk.line]
        const fill = tk.hi ? accentFill(sx, row.x, row.x + row.w) : titleFill(sx, tk.y, L.size)
        drawTok(sx, tk, L.size, { weight: 700, ls: -0.01, fill: dim, a: k0 * (1 - on) })
        drawTok(sx, tk, L.size, { weight: 700, ls: -0.01, fill, a: on })
      }
    }
  },
  {
    id: 'chapter',
    cn: '章节眉题',
    note: '大号描边编号「02」淡入、一条主色细线从左画到右，章节名逐词浮出，下面一行灰色说明',
    cat: 'text',
    sec: 3.5,
    still: 1.6,
    params: [T('num', '编号', '02'), T('title', '章节名', '智能字幕'), T('sub', '说明', '识别、断句、对时间轴，一步到位')],
    sounds: [{ at: 0.05, sfx: 'whoosh-soft', gain: -16 }, { at: 0.4, sfx: 'swipe-text', gain: -18 }],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const cy = h * 0.47
      const k0 = sx.k(0, 0.9)
      const ns = TS(sx, 2.1)
      setF(c, ns, 800, 'ui', -0.03)
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.lineWidth = Math.max(1, u * 0.14)
      c.strokeStyle = gradY(c, cy - ns * 0.9, cy - ns * 0.1, [al(pal.fg, 0.5 * k0), al(pal.fg, 0)])
      c.globalAlpha = 1
      c.strokeText(sx.s('num'), w / 2, cy - ns * 0.42 + (1 - k0) * u * 2)
      const lw = Math.min(w * 0.4, u * 30)
      const kl = sx.k(0.15, 0.9)
      line(c, w / 2 - lw / 2, cy - u * 0.5, w / 2 - lw / 2 + lw * kl, cy - u * 0.5, gradX(c, w / 2 - lw / 2, w / 2 + lw / 2, [al(pal.a1, 0), pal.a1, al(pal.a2, 0)]), Math.max(1.5, u * 0.22))
      const box = reveal(sx, sx.s('title'), w / 2, cy + u * 5.2, { size: TS(sx, 0.8), weight: 760, maxW: MW(sx), at: 0.3, stagger: 0.05, lines: 1 })
      para(sx, sx.s('sub'), w / 2, box.y + box.h + u * 2.6, { size: u * 2.07, weight: 450, color: pal.fg2, maxW: MW(sx, 0.8), align: 'center', at: 0.7, lines: 2 })
    }
  },
  {
    id: 'stack3',
    cn: '三行堆叠大字',
    note: '三行大字交替从左右滑进来：第一、三行是空心描边字，中间一行是实心渐变字，停住后描边慢慢流光',
    cat: 'text',
    sec: 4,
    still: 1.7,
    params: [T('lines', '三行（/ 分开）', '更快/更准/更好看')],
    sounds: [{ at: 0.05, sfx: 'swipe', gain: -16 }, { at: 0.25, sfx: 'swipe', gain: -18 }, { at: 0.45, sfx: 'swipe', gain: -16 }],
    draw: (sx) => {
      const { c, w, h, u, pal, t } = sx
      const ls = items(sx.s('lines')).slice(0, 3)
      const size = TS(sx, 1.25)
      const lh = size * 1.06
      const y0 = h * 0.47 - ((ls.length - 1) * lh) / 2
      ls.forEach((s, i) => {
        const kk = sx.k(i * 0.2, 0.9)
        const dir = i % 2 ? 1 : -1
        const y = y0 + i * lh
        const dx = (1 - kk) * w * 0.3 * dir
        const ww = Math.min(measureT(c, s, { size, weight: 850 }), MW(sx, 1.1))
        if (i === 1) tx(c, s, w / 2 + dx, y, { size, weight: 850, color: accentFill(sx, w / 2 - ww / 2, w / 2 + ww / 2), align: 'center', a: kk, ls: -0.03, maxW: MW(sx, 1.1) })
        else {
          setF(c, size, 850, 'ui', -0.03)
          c.save()
          c.globalAlpha *= kk
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          c.lineWidth = Math.max(1, u * 0.16)
          const g = c.createLinearGradient(w / 2 - ww / 2, 0, w / 2 + ww / 2, 0)
          const p = (t * 0.25 + i * 0.3) % 1
          g.addColorStop(0, al(pal.fg, 0.35))
          g.addColorStop(c01(p - 0.1), al(pal.fg, 0.35))
          g.addColorStop(p, pal.a2)
          g.addColorStop(c01(p + 0.1), al(pal.fg, 0.35))
          g.addColorStop(1, al(pal.fg, 0.35))
          c.strokeStyle = g
          c.strokeText(s, w / 2 + dx, y)
          c.restore()
        }
      })
    }
  },
  {
    id: 'inkfill',
    cn: '描边字填色',
    note: '大字先是一圈细描边，然后从左往右被渐变色填满，填色的边缘是一道发光的竖线',
    cat: 'text',
    sec: 4,
    still: 2,
    params: [T('title', '大字', '一键成片')],
    sounds: [{ at: 0.4, sfx: 'riser', gain: -18 }, { at: 1.5, sfx: 'ding', gain: -18 }],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const size = TS(sx, 1.6)
      const s = sx.s('title')
      const ww = Math.min(measureT(c, s, { size, weight: 850, ls: -0.03 }), MW(sx, 1.1))
      const sc = Math.min(1, MW(sx, 1.1) / Math.max(1, measureT(c, s, { size, weight: 850, ls: -0.03 })))
      const y = h * 0.48
      const k0 = sx.k(0, 0.6)
      c.save()
      c.translate(w / 2, y)
      c.scale(sc, sc)
      setF(c, size, 850, 'ui', -0.03)
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.lineWidth = Math.max(1, u * 0.14) / sc
      c.strokeStyle = al(pal.fg, 0.5 * k0)
      c.strokeText(s, 0, 0)
      c.restore()
      const p = EZ.io(c01((sx.T - 0.4) / 1.2))
      if (p > 0) {
        const fx = w / 2 - ww / 2 + ww * p
        c.save()
        c.beginPath()
        c.rect(0, 0, fx, h)
        c.clip()
        tx(c, s, w / 2, y, { size, weight: 850, color: accentFill(sx, w / 2 - ww / 2, w / 2 + ww / 2), align: 'center', ls: -0.03, maxW: MW(sx, 1.1) })
        c.restore()
        if (p < 1) {
          glow(c, fx, y, size * 0.8, pal.a2, 0.5)
          line(c, fx, y - size * 0.6, fx, y + size * 0.6, '#ffffff', Math.max(1.5, u * 0.25))
        }
      }
    }
  },
  {
    id: 'countdown',
    cn: '发布倒计时',
    note: '3、2、1 一个个从模糊放大再缩走，最后「现已上线」砸下来，后面一圈光环扩散、眉题胶囊弹出',
    cat: 'text',
    sec: 4.5,
    still: 3.4,
    params: [T('from', '从几开始数（1–5）', '3'), T('title', '最后的大字', '现已上线'), T('kicker', '眉题', 'Available now')],
    sounds: [{ at: 0.05, sfx: 'tick', gain: -14 }, { at: 0.75, sfx: 'tick', gain: -14 }, { at: 1.45, sfx: 'tick', gain: -14 }, { at: 2.15, sfx: 'title-hit', gain: -14 }],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const n = Math.max(1, Math.min(5, Math.round(Number(sx.s('from')) || 3)))
      const step = 0.7
      const y = h * 0.47
      const i = Math.floor(sx.T / step)
      if (i < n) {
        const f = (sx.T - i * step) / step
        const kk = EZ.out(c01(f / 0.45))
        const out = c01((f - 0.7) / 0.3)
        const size = TS(sx, 2.6) * lerp(1.3, 1, kk) * lerp(1, 0.7, out)
        c.save()
        const bl = (1 - kk) * size * 0.1 + out * size * 0.08
        if (bl > 0.4) c.filter = `blur(${bl.toFixed(1)}px)`
        tx(c, String(n - i), w / 2, y, { size, weight: 800, font: 'num', color: titleFill(sx, y, size), align: 'center', a: kk * (1 - out) })
        c.restore()
        c.beginPath()
        c.arc(w / 2, y, TS(sx, 1.9), -Math.PI / 2, -Math.PI / 2 + TAU * f)
        c.strokeStyle = al(pal.a1, 0.7)
        c.lineWidth = Math.max(1.5, u * 0.3)
        c.stroke()
        return
      }
      const T1 = sx.T - n * step
      const kk = EZ.out(c01(T1 / 0.5))
      const ring = EZ.out(c01(T1 / 1.2))
      c.beginPath()
      c.arc(w / 2, y, TS(sx, 1.2) + ring * Math.max(w, h) * 0.5, 0, TAU)
      c.strokeStyle = al(pal.a1, 0.5 * (1 - ring))
      c.lineWidth = Math.max(2, u * 0.5 * (1 - ring))
      c.stroke()
      glow(c, w / 2, y, Math.max(w, h) * 0.45, pal.a1, 0.3 * kk)
      const size = TS(sx, 1.2) * lerp(1.25, 1, kk)
      const ww = measureT(c, sx.s('title'), { size, weight: 820 })
      tx(c, sx.s('title'), w / 2, y, { size, weight: 820, color: accentFill(sx, w / 2 - ww / 2, w / 2 + ww / 2), align: 'center', a: kk, maxW: MW(sx, 1.05), ls: -0.02 })
      const kc = EZ.back(c01((T1 - 0.3) / 0.5))
      chip(sx, sx.s('kicker'), w / 2, y - size * 1.05, { size: u * 1.72, align: 'center', dot: pal.ok, a: c01(kc) })
    }
  },
  {
    id: 'marquee',
    cn: '标签跑马灯',
    note: '中间一行标题，上下三排能力标签胶囊（带小图标）左右交替无限滚动，两头渐隐',
    cat: 'text',
    sec: 6,
    still: 1.5,
    params: [T('title', '中间的标题（空 = 不要）', '你需要的，都在这里'), T('tags', '标签（/ 分开，越多越好）', '自动粗剪/智能字幕/一键配乐/AI 配音/抠像/调色/多机位/去口癖/封面生成/批量导出/模板/协作')],
    sounds: [{ at: 0.1, sfx: 'whoosh-soft', gain: -18 }],
    draw: (sx) => {
      const { c, w, h, u, pal, t } = sx
      const tags = items(sx.s('tags'))
      if (!tags.length) return
      const icons = ['sparkles', 'cursor-text', 'music', 'microphone', 'scan', 'palette', 'video', 'message-circle', 'photo', 'cloud-upload', 'layout-grid', 'users']
      const fs = u * (sx.P ? 2 : 1.7)
      const rowH = fs * 3.2
      const title = sx.s('title')
      const ty = h * 0.47
      const rows = title ? [ty - rowH * 1.7, ty + rowH * 1.25, ty + rowH * 2.35] : [ty - rowH, ty, ty + rowH]
      const k0 = sx.k(0, 0.8)
      rows.forEach((ry, ri) => {
        const dir = ri % 2 ? 1 : -1
        const list = tags.map((_, i) => tags[(i + ri * 3) % tags.length])
        const widths = list.map((s) => measureT(c, s, { size: fs, weight: 600 }) + fs * 3.2)
        const total = widths.reduce((a, b) => a + b + fs, 0)
        const off = ((t * u * (6 + ri * 1.5) * dir) % total + total) % total
        let x = -off
        let i = 0
        while (x < w + total && i < list.length * 4) {
          const j = i % list.length
          const cx = x + widths[j] / 2
          const edge = Math.min(c01(cx / (w * 0.18)), c01((w - cx) / (w * 0.18)))
          if (cx > -widths[j] && cx < w + widths[j]) chip(sx, list[j], x, ry, { size: fs, icon: icons[(j + ri) % icons.length], a: edge * k0, color: pal.fg2 })
          x += widths[j] + fs
          i += 1
        }
      })
      if (title) reveal(sx, title, w / 2, ty - rowH * 0.25, { size: TS(sx, 0.85), weight: 760, maxW: MW(sx), at: 0.15, lines: 2 })
    }
  },
  {
    id: 'splitword',
    cn: '劈开大字',
    note: '第一个词撑满画面，从中间上下劈开往两边退，缝里由模糊放大出第二个词（「复杂 → 简单」这种对照）',
    cat: 'text',
    sec: 4,
    still: 2.2,
    params: [T('first', '先出现的词', '复杂'), T('second', '劈开后露出的词', '简单'), T('caption', '下面的小字', '把复杂留给我们')],
    sounds: [{ at: 0.05, sfx: 'whoosh-soft', gain: -16 }, { at: 1.0, sfx: 'impact', gain: -16 }],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const y = h * 0.47
      const size = TS(sx, 1.8)
      const k0 = sx.k(0, 0.7)
      const sp = EZ.io(c01((sx.T - 0.9) / 0.7))
      const gap = sp * size * 1.1
      const first = sx.s('first')
      for (const [sgn, y0, y1] of [
        [-1, y - size, y],
        [1, y, y + size]
      ] as Array<[number, number, number]>) {
        c.save()
        c.beginPath()
        c.rect(0, y0 + sgn * gap, w, y1 - y0)
        c.clip()
        tx(c, first, w / 2, y + sgn * gap, { size, weight: 850, color: titleFill(sx, y + sgn * gap, size), align: 'center', a: k0 * (1 - sp * 0.85), maxW: MW(sx, 1.1), ls: -0.03 })
        c.restore()
      }
      if (sp > 0) {
        line(c, w / 2 - w * 0.4 * sp, y, w / 2 + w * 0.4 * sp, y, gradX(c, w * 0.1, w * 0.9, [al(pal.a1, 0), pal.a1, al(pal.a2, 0)]), Math.max(1, u * 0.2 * (1 - sp)))
        const kk = EZ.out(c01((sx.T - 1.05) / 0.7))
        const s2 = sx.s('second')
        const s2s = size * 0.78 * lerp(0.75, 1, kk)
        const ww = measureT(c, s2, { size: s2s, weight: 850 })
        c.save()
        const bl = (1 - kk) * s2s * 0.15
        if (bl > 0.4) c.filter = `blur(${bl.toFixed(1)}px)`
        tx(c, s2, w / 2, y, { size: s2s, weight: 850, color: accentFill(sx, w / 2 - ww / 2, w / 2 + ww / 2), align: 'center', a: kk, maxW: MW(sx), ls: -0.03 })
        c.restore()
        tx(c, sx.s('caption'), w / 2, y + size * 0.95, { size: u * 2.07, weight: 500, color: pal.fg2, align: 'center', a: sx.k(1.5, 0.6), maxW: w * 0.8 })
      }
    }
  },
  {
    id: 'chrome',
    cn: '金属光泽字',
    note: '银色金属渐变的大字（上亮下暗、中间一道反光），一道白光斜着扫过去，适合「Pro」「旗舰」这类',
    cat: 'text',
    sec: 4,
    still: 1.4,
    params: [T('title', '大字', 'Studio Pro'), T('caption', '下面的小字', '专业版，为团队而生')],
    sounds: [{ at: 0.1, sfx: 'whoosh-soft', gain: -18 }, { at: 0.9, sfx: 'light-sweep', gain: -14 }],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const size = TS(sx, 1.35)
      const y = h * 0.46
      const s = sx.s('title')
      const kk = sx.k(0, 1)
      const metal = gradY(c, y - size * 0.55, y + size * 0.5, pal.dark ? ['#ffffff', '#d9dde8', '#8a90a3', '#eef1f7', '#9aa1b5'] : ['#5a6070', '#2a2f3a', '#8a90a0', '#20242d', '#4a5060'])
      c.save()
      const bl = (1 - kk) * size * 0.12
      if (bl > 0.4) c.filter = `blur(${bl.toFixed(1)}px)`
      const ww = tx(c, s, w / 2, y + (1 - kk) * u * 2, { size, weight: 800, color: metal, align: 'center', a: kk, maxW: MW(sx, 1.05), ls: -0.03 })
      c.restore()
      const p = EZ.io(c01((sx.T - 0.85) / 0.9))
      if (p > 0 && p < 1) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        const bx = w / 2 - ww / 2 + (ww + size * 2) * p - size
        const g = c.createLinearGradient(bx - size * 0.5, y - size, bx + size * 0.5, y + size)
        g.addColorStop(0, 'rgba(255,255,255,0)')
        g.addColorStop(0.5, 'rgba(255,255,255,0.75)')
        g.addColorStop(1, 'rgba(255,255,255,0)')
        tx(c, s, w / 2, y, { size, weight: 800, color: g, align: 'center', maxW: MW(sx, 1.05), ls: -0.03 })
        c.restore()
      }
      tx(c, sx.s('caption'), w / 2, y + size * 0.95, { size: u * 2.18, weight: 500, color: pal.fg2, align: 'center', a: sx.k(0.6, 0.7), maxW: w * 0.8 })
    }
  },
  {
    id: 'release',
    cn: '版本发布',
    note: '大号渐变版本号「v2.0」+「更新日志」胶囊，下面几条更新一条条滑进来（左边绿色加号 / 主色闪电图标）',
    cat: 'text',
    sec: 5,
    still: 2.4,
    params: [T('version', '版本号', 'v2.0'), T('kicker', '胶囊', '更新日志 · 11 月'), T('items', '更新内容（/ 分开，最多 4 条）', '全新 AI 粗剪引擎/字幕识别准确率 98%/支持 4K 60 帧导出/团队空间与协作')],
    sounds: [{ at: 0.1, sfx: 'title-hit', gain: -18 }, { at: 0.7, sfx: 'pop', gain: -20 }, { at: 0.9, sfx: 'pop', gain: -20 }, { at: 1.1, sfx: 'pop', gain: -20 }],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const list = items(sx.s('items')).slice(0, 4)
      const vs = TS(sx, 1.7)
      const total = vs + u * 4 + list.length * u * 5.2
      const y0 = h * 0.48 - total / 2 + vs / 2
      const kv = sx.k(0, 0.8)
      const ww = measureT(c, sx.s('version'), { size: vs, weight: 820 })
      glow(c, w / 2, y0, ww, pal.a1, 0.25 * kv)
      c.save()
      const bl = (1 - kv) * vs * 0.1
      if (bl > 0.4) c.filter = `blur(${bl.toFixed(1)}px)`
      tx(c, sx.s('version'), w / 2, y0 + (1 - kv) * u * 2, { size: vs, weight: 820, font: 'num', color: accentFill(sx, w / 2 - ww / 2, w / 2 + ww / 2), align: 'center', a: kv, ls: -0.03 })
      c.restore()
      chip(sx, sx.s('kicker'), w / 2, y0 - vs * 0.75, { size: u * 1.61, align: 'center', icon: 'sparkles', a: sx.k(0.2, 0.6) })
      const lw = Math.min(w * 0.82, u * 58)
      list.forEach((s, i) => {
        const kk = sx.k(0.6 + i * 0.18, 0.7)
        const y = y0 + vs * 0.7 + u * 4 + i * u * 5.2
        const x = w / 2 - lw / 2 + (1 - kk) * u * 4
        c.save()
        c.globalAlpha *= kk
        fillR(c, x, y - u * 2, lw, u * 4, u * 1.1, pal.dark ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.9)')
        strokeR(c, x, y - u * 2, lw, u * 4, u * 1.1, pal.line2, 1)
        circ(c, x + u * 2.2, y, u * 1.05, al(i === 0 ? pal.a1 : pal.ok, 0.18))
        ico(c, i === 0 ? 'bolt' : 'plus', x + u * 2.2, y, u * 1.4, i === 0 ? pal.a1 : pal.ok, { lw: 2.4 })
        tx(c, s, x + u * 4.2, y, { size: u * 2.01, weight: 550, color: pal.fg, maxW: lw - u * 6 })
        c.restore()
      })
    }
  },
  {
    id: 'flipchars',
    cn: '逐字翻转',
    note: '大字一个个像翻牌一样绕横轴翻上来（翻的时候背面是主色），停住后整行轻轻闪一道光',
    cat: 'text',
    sec: 4,
    still: 1.8,
    params: [T('title', '大字', '剪辑的未来已来')],
    sounds: [{ at: 0.1, sfx: 'swipe-text', gain: -16 }],
    draw: (sx) => {
      const { c, w, h, pal } = sx
      const size = TS(sx, 1.1)
      const raw = sx.s('title')
      const L = layoutText(sx, raw.replace(/\s/g, ' '), w / 2, h * 0.47, { size, weight: 800, maxW: MW(sx, 1.05), ls: -0.02, lines: 2 })
      for (const tk of L.toks) {
        const f = EZ.out(c01((sx.T - 0.1 - tk.i * 0.06) / 0.75))
        if (f <= 0) continue
        const ang = (1 - f) * Math.PI * 0.95
        const sy = Math.cos(ang)
        c.save()
        c.translate(tk.x + tk.w / 2, tk.y)
        c.scale(1, Math.max(0.02, Math.abs(sy)))
        c.translate(-(tk.x + tk.w / 2), -tk.y)
        const back = sy < 0.25
        drawTok(sx, tk, L.size, { weight: 800, ls: -0.02, fill: back ? mix(pal.a1, pal.a2, 0.4) : titleFill(sx, tk.y, L.size), a: c01(f * 2) })
        c.restore()
      }
    }
  },
  {
    id: 'section',
    cn: '版块标题',
    note: '官网每一节开头那种：左边眉题 + 两行大标题，右边一段说明 + 文字按钮（竖屏上下排），中间一条细分隔线画出来',
    cat: 'text',
    sec: 5,
    still: 2,
    params: [T('kicker', '眉题', '为创作者打造'), T('title', '大标题（/ 换行，**词** 渐变色）', '一个工作台/**装下整条流程**'), T('sub', '说明', '从素材整理、粗剪、字幕到导出发布，所有步骤都在同一个地方完成，不用再在五个软件之间来回切。'), T('link', '文字按钮', '了解全部功能')],
    sounds: [{ at: 0.1, sfx: 'swipe-text', gain: -18 }, { at: 0.6, sfx: 'whoosh-soft', gain: -20 }],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      if (sx.P) {
        const box = reveal(sx, sx.s('title'), w / 2, h * 0.4, { size: TS(sx, 0.95), weight: 770, maxW: w * 0.86, at: 0.15, lines: 3 })
        tx(c, sx.s('kicker'), w / 2, box.y - u * 3, { size: u * 2.07, weight: 650, color: pal.a1, align: 'center', a: sx.k(0, 0.6) })
        const ph = para(sx, sx.s('sub'), w / 2, box.y + box.h + u * 3.6, { size: u * 2.1, weight: 450, color: pal.fg2, maxW: w * 0.84, align: 'center', at: 0.6, lines: 4 })
        const lk = sx.k(1, 0.6)
        const lw2 = tx(c, sx.s('link'), w / 2 - u * 1.4, box.y + box.h + u * 6 + ph, { size: u * 2, weight: 650, color: pal.fg, align: 'center', a: lk })
        ico(c, 'arrow-right', w / 2 + lw2 / 2 + u * 0.4 + Math.sin(sx.t * 3) * u * 0.3, box.y + box.h + u * 6 + ph, u * 2.2, pal.a1, { a: lk })
        return
      }
      const lx = w * 0.08
      const box = reveal(sx, sx.s('title'), lx, h * 0.5, { size: TS(sx, 0.92), weight: 770, maxW: w * 0.44, at: 0.15, lines: 3, align: 'left' })
      tx(c, sx.s('kicker'), lx, box.y - u * 3, { size: u * 1.95, weight: 650, color: pal.a1, a: sx.k(0, 0.6) })
      const kl = sx.k(0.4, 0.9)
      const vx = w * 0.56
      line(c, vx, h * 0.5 - box.h * 0.6 * kl, vx, h * 0.5 + box.h * 0.6 * kl, pal.line, 1)
      const rx = w * 0.6
      const ph = para(sx, sx.s('sub'), rx, box.y + u * 1.2, { size: u * 2.18, weight: 450, color: pal.fg2, maxW: w * 0.32, at: 0.6, lines: 5 })
      const lk = sx.k(1, 0.6)
      const ly = box.y + u * 1.2 + ph + u * 2.4
      const lw2 = tx(c, sx.s('link'), rx, ly, { size: u * 2.07, weight: 650, color: pal.fg, a: lk })
      ico(c, 'arrow-right', rx + lw2 + u * 1.6 + Math.sin(sx.t * 3) * u * 0.3, ly, u * 2, pal.a1, { a: lk })
    }
  }
]
