/**
 * 三维动效 风格8「发布会大字」· MG 演示类（12 款）：熬夜时钟、工序清单、AI 自动完成、一句话指令、AI 剪时间线、去口癖波形、
 * 自动字幕、时间对比条、照片长成满屏、缩略图墙、导出完成、功能三连。
 * 画法同一套发布会语言：白底大圆角卡片 + 很淡的长投影，黑字、灰字、反色胶囊，AI 的地方才用蓝紫橙渐变；
 * 结尾整体「模糊 + 缩一点 + 淡出」（注册层统一做）。
 */
import { B, I, R, T } from './fxWgKit'
import { EZ, H, TAU, al, c01, checkDot, count, fillR, glow, items, lerp, line, measureT, mix, numTx, rrect, setF, shadowOff, shadowOn, strokeR, tx } from './fxEb7SaasKit'
import {
  BIG,
  aiGrad,
  aiRing,
  arcRing,
  backOut,
  card,
  checkMark,
  expoIo,
  inText,
  kIcon,
  photoAt,
  photoCard,
  sineIo,
  sineOut,
  softText,
  words,
  type KeyDesign,
  type KSx
} from './fxEb7KeyKit'

/** 「名字：说明」拆两半 */
const pair = (s: string): [string, string] => {
  const i = s.search(/[：:]/)
  return i < 0 ? [s.trim(), ''] : [s.slice(0, i).trim(), s.slice(i + 1).trim()]
}
/** 「HH:MM」→ 分钟 */
const hm = (s: string): number => {
  const m = /(\d{1,2})\s*[:：]\s*(\d{1,2})/.exec(s)
  return m ? (Number(m[1]) % 24) * 60 + (Number(m[2]) % 60) : 0
}
const pad2 = (n: number): string => String(Math.floor(n)).padStart(2, '0')

/** 卡片入场：上移 + 淡入（k 0..1） */
function rise(sx: KSx, at: number, dur = 0.7): number {
  return EZ.out(c01((sx.T - at) / dur))
}

/** 一行字里哪些字要高亮（hi 里列的词） */
function marks(s: string, his: string[]): boolean[] {
  const out = Array.from(s).map(() => false)
  const chars = Array.from(s)
  for (const word of his) {
    const wc = Array.from(word)
    if (!wc.length) continue
    for (let i = 0; i + wc.length <= chars.length; i++) if (wc.every((ch, k) => chars[i + k] === ch)) for (let k = 0; k < wc.length; k++) out[i + k] = true
  }
  return out
}

/** 一行字逐字画（n 个字已经出来，hiColor 高亮色），居中 / 左对齐，返回总宽 */
function richLine(sx: KSx, s: string, x: number, y: number, o: { size: number; weight?: number; color: string; hi: boolean[]; hiColor: string | CanvasGradient; n?: number; align?: 'left' | 'center'; shadow?: string; a?: number }): number {
  const { c } = sx
  const chars = Array.from(s)
  setF(c, o.size, o.weight ?? 700, 'ui', 0)
  const ws = chars.map((ch) => c.measureText(ch).width)
  const total = ws.reduce((a, b) => a + b, 0)
  let px = o.align === 'left' ? x : x - total / 2
  const shown = o.n ?? chars.length
  c.save()
  c.globalAlpha *= c01(o.a ?? 1)
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  if (o.shadow) shadowOn(c, o.shadow, o.size * 0.5, o.size * 0.06)
  chars.forEach((ch, i) => {
    const k = c01(shown - i)
    if (k > 0.01) {
      const prev = c.globalAlpha
      c.globalAlpha = prev * k
      c.fillStyle = o.hi[i] ? o.hiColor : o.color
      c.fillText(ch, px, y + (1 - k) * o.size * 0.25)
      c.globalAlpha = prev
    }
    px += ws[i]
  })
  c.restore()
  return total
}

export const KEY_DEMO: KeyDesign[] = [
  {
    id: 'clock',
    cn: '熬夜时钟',
    note: '极简白色表盘，指针从晚上一路转到凌晨（分针转好几圈），灯一点点暗下去、表盘旁边出来月亮和星星，下面数字时间跟着走、再下面一句话',
    cat: 'demo',
    sec: 5,
    still: 3.4,
    params: [T('from', '从几点（HH:MM）', '23:00'), T('to', '转到几点（HH:MM）', '03:00'), T('label', '下面一句话（空 = 不要）', '凌晨三点，还在剪'), B('night', '灯暗下去（夜里）', 'look', true)],
    sounds: [
      { at: 0.1, sfx: 'whoosh-soft', gain: -18 },
      { at: 0.5, sfx: 'clock', gain: -12 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal, T, t } = sx
      const m0 = hm(sx.s('from', '23:00'))
      let m1 = hm(sx.s('to', '03:00'))
      if (m1 <= m0) m1 += 24 * 60
      const spin = EZ.io(c01((T - 0.5) / 2.6))
      const mt = lerp(m0, m1, spin)
      const nk = sx.b('night', true) ? EZ.io(c01((T - 0.6) / 1.8)) : 0
      const cx = w / 2
      const r = sx.S * (sx.P ? 0.25 : 0.2)
      const cy = h * 0.4
      // 夜里：整个画面暗下去（盖住下面的背景），表盘后面一团冷光
      if (nk > 0.002) {
        c.save()
        c.globalAlpha *= nk * (pal.dark ? 0.6 : 0.93)
        c.fillStyle = pal.night
        c.fillRect(-sx.bx, -sx.by, sx.fw, sx.fh)
        c.restore()
        glow(c, cx, cy, r * 2.6, '#3b4f9a', 0.22 * nk)
      }
      const fg = mix(pal.fg, '#f5f5f7', nk)
      const ke = EZ.out(c01(T / 0.9))
      c.save()
      c.globalAlpha *= ke
      c.translate(cx, cy + (1 - ke) * u * 2.5)
      c.scale(lerp(0.92, 1, ke), lerp(0.92, 1, ke))
      shadowOn(c, nk > 0.5 ? 'rgba(0,0,0,0.65)' : pal.shadow, u * 5, u * 1.8)
      c.beginPath()
      c.arc(0, 0, r, 0, TAU)
      c.fillStyle = mix(pal.card, '#1c1c1e', nk)
      c.fill()
      shadowOff(c)
      c.strokeStyle = mix(pal.line, 'rgba(255,255,255,0.12)', nk)
      c.lineWidth = Math.max(1, u * 0.06)
      c.stroke()
      // 刻度：60 个小刻度、12 个整点粗刻度
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * TAU
        const hour = i % 5 === 0
        const r1 = r * 0.9
        const r0 = r1 - (hour ? r * 0.11 : r * 0.04)
        line(c, Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a) * r1, Math.sin(a) * r1, hour ? fg : al(mix(pal.mute, '#8e8e93', nk), 0.7), hour ? Math.max(1.5, u * 0.34) : Math.max(1, u * 0.12))
      }
      // 分针转得快的时候拖一道淡影
      const speed = c01((EZ.io(c01((T + 0.05 - 0.5) / 2.6)) - spin) * 30)
      const minA = ((mt % 60) / 60) * TAU - Math.PI / 2
      const hourA = (((mt / 60) % 12) / 12) * TAU - Math.PI / 2
      if (speed > 0.02) {
        c.beginPath()
        c.moveTo(0, 0)
        c.arc(0, 0, r * 0.76, minA - 1.1 * speed, minA)
        c.closePath()
        c.fillStyle = al(fg, 0.07 * speed)
        c.fill()
      }
      const hand = (a: number, len: number, lw: number, col: string, tail = 0): void => line(c, -Math.cos(a) * tail, -Math.sin(a) * tail, Math.cos(a) * len, Math.sin(a) * len, col, lw)
      hand(hourA, r * 0.5, Math.max(2, u * 0.78), fg, r * 0.06)
      hand(minA, r * 0.78, Math.max(2, u * 0.5), fg, r * 0.08)
      const secA = ((t % 4) / 4) * TAU - Math.PI / 2
      hand(secA, r * 0.84, Math.max(1, u * 0.16), pal.a2, r * 0.14)
      c.beginPath()
      c.arc(0, 0, u * 0.7, 0, TAU)
      c.fillStyle = fg
      c.fill()
      c.beginPath()
      c.arc(0, 0, u * 0.3, 0, TAU)
      c.fillStyle = pal.a2
      c.fill()
      c.restore()
      // 月亮 + 星星
      if (nk > 0.05) {
        const mx = cx + r * 1.22
        const my = cy - r * 0.95
        const mr = r * 0.15
        c.save()
        c.globalAlpha *= nk
        glow(c, mx, my, mr * 4, '#fff3c4', 0.18)
        c.beginPath()
        c.arc(mx, my, mr, 0, TAU)
        c.clip()
        c.beginPath()
        c.arc(mx, my, mr, 0, TAU)
        c.arc(mx + mr * 0.55, my - mr * 0.35, mr * 0.88, 0, TAU)
        c.fillStyle = '#f7f0d6'
        c.fill('evenodd')
        c.restore()
        for (let i = 0; i < 7; i++) {
          const sxp = cx + (H(i, 3) - 0.5) * r * 3.6
          const syp = cy - r * (0.4 + 0.9 * H(i, 4))
          if (Math.hypot(sxp - cx, syp - cy) < r * 1.15) continue
          const tw = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.7)
          const s = u * (0.25 + 0.3 * H(i, 5))
          c.save()
          c.globalAlpha *= nk * (0.35 + 0.65 * tw)
          c.fillStyle = '#ffffff'
          c.beginPath()
          c.moveTo(sxp, syp - s * 2)
          c.quadraticCurveTo(sxp, syp, sxp + s * 2, syp)
          c.quadraticCurveTo(sxp, syp, sxp, syp + s * 2)
          c.quadraticCurveTo(sxp, syp, sxp - s * 2, syp)
          c.quadraticCurveTo(sxp, syp, sxp, syp - s * 2)
          c.fill()
          c.restore()
        }
      }
      const mm = Math.floor(mt) % (24 * 60)
      numTx(c, `${pad2(mm / 60)}:${pad2(mm % 60)}`, cx, cy + r + u * 4.4, { size: u * 3.6, weight: 600, color: fg, align: 'center', a: ke })
      const label = sx.s('label')
      if (label) inText(sx, label, cx, cy + r + u * 9.4, { size: u * 3.1, weight: 700, k: EZ.out(c01((T - 0.9) / 0.9)), fill: fg, align: 'center', maxW: w * 0.86 })
    }
  },
  {
    id: 'chores',
    cn: '工序清单',
    note: '一张白卡片列出剪一条片要做的事和各要多久（一行行浮出来），最下面「一共」那一行的时间滚上去、标红：讲以前有多熬人',
    cat: 'demo',
    sec: 5.5,
    still: 3.2,
    params: [
      T('title', '卡片标题', '剪一条十分钟的口播'),
      T('items', '每一步（/ 分开，「名字：要多久」）', '粗剪：2 小时/去口癖：1 小时/配字幕：1.5 小时/配乐音效：1 小时/包装转场：2.5 小时'),
      T('totalLabel', '合计那一行的字', '一共'),
      T('total', '合计（数字会滚上去）', '8 小时')
    ],
    sounds: [
      { at: 0.45, sfx: 'pop', gain: -20 },
      { at: 0.67, sfx: 'pop', gain: -20 },
      { at: 0.89, sfx: 'pop', gain: -20 },
      { at: 1.11, sfx: 'pop', gain: -20 },
      { at: 1.33, sfx: 'pop', gain: -20 },
      { at: 1.75, sfx: 'number-roll', gain: -16 }
    ],
    draw: (sx) => {
      const { c, w, h, pal, T } = sx
      // 竖屏地方大：卡片和字整体放大 1.2 倍（宽度仍按画面宽算）
      const u = sx.u * (sx.P ? 1.2 : 1)
      const list = items(sx.s('items')).slice(0, 7).map(pair)
      const cw = sx.P ? w * 0.88 : Math.min(w * 0.5, u * 66)
      const rowH = u * 5.2
      const padX = u * 3.4
      const headH = u * 7.2
      const footH = u * 7.8
      const ch = headH + list.length * rowH + footH
      const x0 = w / 2 - cw / 2
      const kc = rise(sx, 0, 0.7)
      const y0 = h * 0.48 - ch / 2 + (1 - kc) * u * 3
      card(sx, x0, y0, cw, ch, u * 2.4, { a: kc })
      inText(sx, sx.s('title'), x0 + padX, y0 + headH / 2, { size: u * 2.6, weight: 700, k: kc, maxW: cw - padX * 2 - u * 4 })
      kIcon(c, 'clock', x0 + cw - padX - u * 1.3, y0 + headH / 2, u * 2.7, pal.mute, { a: kc, lw: 1.8 })
      c.save()
      c.globalAlpha *= kc
      fillR(c, x0 + padX, y0 + headH, cw - padX * 2, Math.max(1, u * 0.08), 0, pal.line)
      c.restore()
      list.forEach(([a, b], i) => {
        const k = rise(sx, 0.45 + i * 0.22, 0.6)
        const yy = y0 + headH + rowH * (i + 0.5) + (1 - k) * u * 1.2
        inText(sx, a, x0 + padX, yy, { size: u * 2.35, weight: 500, k, fill: pal.fg2, blur: 0.2 })
        inText(sx, b, x0 + cw - padX, yy, { size: u * 2.35, weight: 600, k, fill: pal.mute, align: 'right', blur: 0.2 })
        if (i < list.length - 1) {
          c.save()
          c.globalAlpha *= k
          fillR(c, x0 + padX, y0 + headH + rowH * (i + 1), cw - padX * 2, Math.max(1, u * 0.06), 0, pal.line2)
          c.restore()
        }
      })
      const fy = y0 + headH + list.length * rowH
      const kf = rise(sx, 1.6, 0.6)
      c.save()
      c.globalAlpha *= kf
      fillR(c, x0 + padX, fy, cw - padX * 2, Math.max(1.2, u * 0.12), 0, pal.hair)
      c.restore()
      inText(sx, sx.s('totalLabel'), x0 + padX, fy + footH / 2, { size: u * 2.7, weight: 700, k: kf })
      const total = sx.s('total')
      inText(sx, count(total, EZ.out(c01((T - 1.75) / 1.0))), x0 + cw - padX, fy + footH / 2, { size: u * 4, weight: 800, k: kf, fill: pal.bad, align: 'right', font: 'num' })
    }
  },
  {
    id: 'autolist',
    cn: 'AI 自动完成',
    note: 'AI 一项项替你做完：卡片顶上一条渐变进度条往前走，每一项的圆圈依次转成对勾，最后弹出「全部完成」的黑胶囊',
    cat: 'demo',
    sec: 5,
    still: 3.4,
    params: [T('title', '卡片标题', 'AI 正在剪辑'), T('items', '要做的事（/ 分开）', '粗剪/去口癖/配字幕/配乐音效/包装转场'), T('done', '做完以后的字', '全部完成 · 用时 3 分钟')],
    sounds: [
      { at: 0.62, sfx: 'correct', gain: -20 },
      { at: 1.04, sfx: 'correct', gain: -20 },
      { at: 1.46, sfx: 'correct', gain: -20 },
      { at: 1.88, sfx: 'correct', gain: -20 },
      { at: 2.3, sfx: 'correct', gain: -20 },
      { at: 2.95, sfx: 'success', gain: -14 }
    ],
    draw: (sx) => {
      const { c, w, h, pal, T, t } = sx
      // 竖屏地方大：卡片和字整体放大 1.2 倍（宽度仍按画面宽算）
      const u = sx.u * (sx.P ? 1.2 : 1)
      const list = items(sx.s('items')).slice(0, 7)
      const n = Math.max(1, list.length)
      const step = 0.42
      const cw = sx.P ? w * 0.88 : Math.min(w * 0.5, u * 66)
      const rowH = u * 5.2
      const padX = u * 3.4
      const headH = u * 8
      const footH = u * 8
      const ch = headH + n * rowH + footH
      const x0 = w / 2 - cw / 2
      const kc = rise(sx, 0, 0.7)
      const y0 = h * 0.48 - ch / 2 + (1 - kc) * u * 3
      const tDone = 0.55 + n * step + 0.1
      const allDone = EZ.out(c01((T - tDone) / 0.5))
      card(sx, x0, y0, cw, ch, u * 2.2, { a: kc })
      if (kc > 0.5) aiRing(sx, x0, y0, cw, ch, u * 2.2, t * 0.25, 0.35 * (1 - allDone) * c01((T - 0.3) / 0.5), Math.max(1, u * 0.14))
      // 头：渐变圆点 + 星光、标题
      const bx = x0 + padX + u * 1.8
      const byy = y0 + u * 3.7
      c.save()
      c.globalAlpha *= kc
      c.beginPath()
      c.arc(bx, byy, u * 1.8, 0, TAU)
      c.fillStyle = aiGrad(c, pal, bx - u * 1.8, bx + u * 1.8)
      c.fill()
      c.restore()
      kIcon(c, 'sparkles', bx, byy, u * 2.1, '#ffffff', { a: kc, lw: 1.8, rot: Math.sin(t * 2) * 0.15 * (1 - allDone) })
      inText(sx, sx.s('title'), bx + u * 2.9, byy, { size: u * 2.6, weight: 700, k: kc, maxW: cw - padX * 2 - u * 11 })
      const pk = EZ.io(c01((T - 0.45) / (n * step + 0.2)))
      numTx(c, `${Math.round(pk * 100)}%`, x0 + cw - padX, byy, { size: u * 2.4, weight: 600, color: pal.mute, align: 'right', a: kc })
      // 进度条
      const barY = y0 + headH - u * 1.6
      fillR(c, x0 + padX, barY, cw - padX * 2, u * 0.55, u * 0.3, al(pal.fg, kc * 0.07))
      if (pk > 0.002) fillR(c, x0 + padX, barY, (cw - padX * 2) * pk, u * 0.55, u * 0.3, aiGrad(c, pal, x0 + padX, x0 + cw - padX))
      list.forEach((s, i) => {
        const k = rise(sx, 0.25 + i * 0.08, 0.6)
        const yy = y0 + headH + rowH * (i + 0.5) + (1 - k) * u * 1.2
        const ti = 0.55 + i * step
        const done = c01((T - ti) / 0.38)
        const ox = x0 + padX + u * 1.4
        const rr = u * 1.3
        if (done > 0.002) checkDot(sx, ox, yy, rr, done, pal.ok)
        else {
          c.save()
          c.globalAlpha *= k
          c.beginPath()
          c.arc(ox, yy, rr, 0, TAU)
          c.strokeStyle = pal.line
          c.lineWidth = Math.max(1, u * 0.14)
          c.stroke()
          // 正在做的那一项：一小段弧在转
          if (T > ti - step && T < ti) {
            c.beginPath()
            c.arc(ox, yy, rr, t * 7, t * 7 + 1.6)
            c.strokeStyle = pal.a1
            c.stroke()
          }
          c.restore()
        }
        inText(sx, s, ox + u * 2.9, yy, { size: u * 2.35, weight: done > 0.5 ? 600 : 500, k, fill: mix(pal.mute, pal.fg, done), blur: 0.2 })
      })
      // 做完：黑胶囊
      const kb = backOut(1.6)((T - tDone) / 0.55)
      const ka = c01((T - tDone) / 0.25)
      if (ka > 0.003) {
        const fs = u * 2.1
        const text = sx.s('done')
        const bw = measureT(c, text, { size: fs, weight: 600 }) + fs * 4
        const bh = fs * 2.4
        const fy = y0 + headH + n * rowH + footH / 2
        c.save()
        c.globalAlpha *= ka
        c.translate(w / 2, fy)
        c.scale(lerp(0.6, 1, kb), lerp(0.6, 1, kb))
        fillR(c, -bw / 2, -bh / 2, bw, bh, bh / 2, pal.chip)
        checkMark(c, -bw / 2 + fs * 1.5, 0, fs * 1.1, c01((T - tDone - 0.1) / 0.35), pal.chipFg, Math.max(1.5, fs * 0.16))
        tx(c, text, -bw / 2 + fs * 2.5, fs * 0.04, { size: fs, weight: 600, color: pal.chipFg })
        c.restore()
      }
    }
  },
  {
    id: 'prompt',
    cn: '一句话指令',
    note: '一条大圆角输入框，一个字一个字打出要求 → 回车，输入框外面亮起一圈转动的蓝紫橙光（AI 在想）→ 下面弹出做好的成片卡片（封面 + 标题 + 小字）',
    cat: 'demo',
    sec: 6,
    still: 3.8,
    params: [
      T('text', '输入框里打的字', '帮我把这条口播剪成 60 秒的竖屏短视频'),
      T('hint', '打字前的灰字', '说说你想要什么样的视频…'),
      T('result', '成片卡片标题', '成片已生成'),
      T('meta', '成片卡片小字', '00:58 · 竖屏 1080p · 字幕和配乐已加好'),
      I('img', '成片封面（空 = 用示意画面）')
    ],
    sounds: [
      { at: 0.45, sfx: 'keyboard', gain: -16 },
      { at: 1.3, sfx: 'keyboard', gain: -18 },
      { at: 2.2, sfx: 'send', gain: -14 },
      { at: 2.35, sfx: 'magic-shimmer', gain: -18 },
      { at: 3.15, sfx: 'pop', gain: -14 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal, T, t } = sx
      const fw = sx.P ? w * 0.88 : Math.min(w * 0.64, u * 74)
      const fh = u * 7.4
      const fx = w / 2 - fw / 2
      const fy = h * (sx.P ? 0.3 : 0.32) - fh / 2
      const ke = rise(sx, 0, 0.8)
      const press = Math.sin(Math.PI * c01((T - 2.2) / 0.22))
      const think = EZ.out(c01((T - 2.2) / 0.4)) * (1 - 0.65 * EZ.io(c01((T - 3.1) / 0.8)))
      c.save()
      c.translate(w / 2, fy + fh / 2 + (1 - ke) * u * 3)
      c.scale(1 - 0.015 * press, 1 - 0.015 * press)
      c.translate(-w / 2, -(fy + fh / 2))
      card(sx, fx, fy, fw, fh, fh / 2, { a: ke, shadow: 1.2 })
      aiRing(sx, fx, fy, fw, fh, fh / 2, t * 0.4, think * ke, Math.max(1.5, u * 0.26))
      kIcon(c, 'sparkles', fx + fh * 0.55, fy + fh / 2, u * 2.6, pal.a1, { a: ke, lw: 1.9 })
      const text = sx.s('text')
      const chars = Array.from(text)
      const typed = Math.floor(chars.length * c01((T - 0.45) / 1.6))
      const tx0 = fx + fh * 1.05
      const maxTW = fw - fh * 1.05 - fh * 1.2
      c.save()
      c.beginPath()
      c.rect(tx0 - u, fy, maxTW + u * 2, fh)
      c.clip()
      let caret = tx0
      // 整句放得下就不滚：先按整句的宽度缩字号（最小 1.7u），还放不下才像真输入框一样往左滚
      setF(c, u * 2.3, 500, 'ui')
      const fullW = c.measureText(text).width
      const fs = fullW > maxTW ? Math.max(u * 1.7, (u * 2.3 * maxTW) / fullW) : u * 2.3
      if (typed <= 0 && T < 0.7) tx(c, sx.s('hint'), tx0, fy + fh / 2, { size: u * 2.3, weight: 500, color: pal.mute, a: ke })
      else {
        const shown = chars.slice(0, typed).join('')
        setF(c, fs, 500, 'ui')
        const tw = c.measureText(shown).width
        const shift = Math.max(0, tw - maxTW)
        const fill = T > 2.2 && T < 3.6 ? (() => {
          const span = Math.max(tw, u * 10)
          const off = ((T - 2.2) / 1.2) * span * 2 - span
          const g = c.createLinearGradient(tx0 + off - span * 0.5, 0, tx0 + off + span * 0.5, 0)
          g.addColorStop(0, pal.fg)
          g.addColorStop(0.35, pal.a1)
          g.addColorStop(0.55, pal.a3)
          g.addColorStop(0.75, pal.a2)
          g.addColorStop(1, pal.fg)
          return g
        })() : pal.fg
        tx(c, shown, tx0 - shift, fy + fh / 2, { size: fs, weight: 500, color: fill, a: ke })
        caret = tx0 - shift + tw
      }
      c.restore()
      const typing = T > 0.45 && T < 2.1
      if (ke > 0.5 && T < 2.25 && (typing || Math.floor(t * 2.2) % 2 === 0)) fillR(c, caret + u * 0.3, fy + fh / 2 - u * 1.4, Math.max(2, u * 0.18), u * 2.8, 1, pal.a1)
      // 右边的发送键：回车时按下去、变成渐变
      const sk = c01((T - 2.1) / 0.2)
      const sxk = fx + fw - fh / 2
      c.save()
      c.globalAlpha *= ke
      c.beginPath()
      c.arc(sxk, fy + fh / 2, fh * 0.32, 0, TAU)
      c.fillStyle = sk > 0 ? aiGrad(c, pal, sxk - fh * 0.32, sxk + fh * 0.32) : pal.chip
      c.fill()
      c.restore()
      kIcon(c, 'arrow-up', sxk, fy + fh / 2, fh * 0.36, sk > 0 ? '#ffffff' : pal.chipFg, { a: ke, lw: 2.4 })
      c.restore()
      // 「AI 正在理解」那一行小字
      const ka = c01((T - 2.3) / 0.3) * (1 - c01((T - 3.05) / 0.25))
      if (ka > 0.003) {
        const dots = '.'.repeat(1 + (Math.floor(t * 4) % 3))
        tx(c, `AI 正在理解你的要求${dots}`, fx + fh * 0.5, fy + fh + u * 2.6, { size: u * 1.7, weight: 500, color: pal.mute, a: ka })
      }
      // 成片卡片
      const rk = EZ.out(c01((T - 3.15) / 0.7))
      if (rk > 0.003) {
        const rw = sx.P ? fw : fw * 0.76
        const rh = sx.P ? u * 15 : u * 13
        const rx = w / 2 - rw / 2
        const ry = fy + fh + u * 3.4 + (1 - rk) * u * 3
        card(sx, rx, ry, rw, rh, u * 2, { a: rk })
        const pd = u * 1.6
        const th = rh - pd * 2
        const tw = th * 0.75
        c.save()
        c.globalAlpha *= rk
        photoCard(sx, 'img', rx + pd, ry + pd, tw, th, u * 1.2, 21, { zoom: lerp(1.12, 1, rk), shadow: 0 })
        c.beginPath()
        c.arc(rx + pd + tw / 2, ry + pd + th / 2, u * 1.7, 0, TAU)
        c.fillStyle = 'rgba(255,255,255,0.9)'
        c.fill()
        c.beginPath()
        const px = rx + pd + tw / 2
        const py = ry + pd + th / 2
        c.moveTo(px - u * 0.5, py - u * 0.8)
        c.lineTo(px + u * 0.85, py)
        c.lineTo(px - u * 0.5, py + u * 0.8)
        c.closePath()
        c.fillStyle = '#1d1d1f'
        c.fill()
        c.restore()
        const lx = rx + pd + tw + u * 2.4
        checkDot(sx, lx + u * 1.2, ry + rh * 0.38, u * 1.2, c01((T - 3.4) / 0.45), pal.ok)
        inText(sx, sx.s('result'), lx + u * 3.2, ry + rh * 0.38, { size: u * 2.4, weight: 700, k: rk, maxW: rw - (lx - rx) - u * 5 })
        inText(sx, sx.s('meta'), lx, ry + rh * 0.66, { size: u * 1.7, weight: 500, k: rk, fill: pal.mute, maxW: rw - (lx - rx) - u * 2 })
      }
    }
  },
  {
    id: 'timeline',
    cn: 'AI 剪时间线',
    note: '一块剪辑软件的时间线面板：一排素材片段 → 一道渐变光扫过、把废镜头和停顿标成橙色 → 它们收起来、后面的片段往前合拢 → 字幕条一段段弹出来、配乐铺满一整条',
    cat: 'demo',
    sec: 6,
    still: 4.6,
    params: [T('label1', '开始时的标签', '原始素材 · 42 分钟'), T('label2', '识别时的标签', 'AI 正在找废镜头和停顿'), T('label3', '剪完的标签', 'AI 粗剪完成 · 10 分 24 秒')],
    sounds: [
      { at: 0.1, sfx: 'whoosh-soft', gain: -18 },
      { at: 1.2, sfx: 'light-sweep', gain: -16 },
      { at: 2.45, sfx: 'snap', gain: -14 },
      { at: 3.35, sfx: 'pop', gain: -20 },
      { at: 3.75, sfx: 'pop', gain: -20 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal, T, t } = sx
      const pw = sx.P ? w * 0.94 : Math.min(w * 0.82, u * 100)
      const rowH = u * 4.2
      const rowGap = u * 1
      const headH = u * 6
      const rulerH = u * 3
      const ph = headH + rulerH + rowH * 4 + rowGap * 3 + u * 3
      const px = w / 2 - pw / 2
      const ke = rise(sx, 0, 0.7)
      const py = h * 0.48 - ph / 2 + (1 - ke) * u * 3
      card(sx, px, py, pw, ph, u * 2, { a: ke })
      if (ke < 0.01) return
      const lx = px + u * 7.5
      const tw = px + pw - u * 2.2 - lx
      // 标签：三段轮着换（模糊交叉）
      const labs = [sx.s('label1'), sx.s('label2'), sx.s('label3')]
      const la = [1 - c01((T - 1.05) / 0.3), c01((T - 1.05) / 0.3) * (1 - c01((T - 3.15) / 0.3)), c01((T - 3.15) / 0.3)]
      labs.forEach((s, i) => {
        if (!s || la[i] <= 0.003) return
        const ix = px + u * 2.8
        const iy = py + headH / 2
        if (i > 0) kIcon(c, 'sparkles', ix, iy, u * 2.1, pal.a1, { a: la[i] * ke, lw: 1.9 })
        else kIcon(c, 'film', ix, iy, u * 2.1, pal.mute, { a: la[i] * ke, lw: 1.7 })
        inText(sx, s, ix + u * 2.2, iy, { size: u * 2.05, weight: 650, k: la[i] * ke, fill: i === 2 ? pal.fg : pal.fg2, blur: 0.3, maxW: pw * 0.62 })
      })
      numTx(c, T < 3.2 ? '42:16' : '10:24', px + pw - u * 2.2, py + headH / 2, { size: u * 1.8, weight: 600, color: pal.mute, align: 'right', a: ke })
      // 刻度尺
      const ry = py + headH
      c.save()
      c.globalAlpha *= ke
      for (let i = 0; i <= 40; i++) {
        const x = lx + (tw * i) / 40
        const big = i % 10 === 0
        line(c, x, ry + rulerH * (big ? 0.35 : 0.62), x, ry + rulerH * 0.95, pal.line, Math.max(1, u * 0.08))
        if (big && i < 40) tx(c, `00:${pad2(i)}`, x + u * 0.5, ry + rulerH * 0.42, { size: u * 1.15, weight: 500, color: pal.mute, font: 'mono' })
      }
      c.restore()
      const SEG = [0.15, -0.05, 0.17, -0.04, 0.19, -0.06, 0.16, -0.05, 0.13]
      const scan = c01((T - 1.2) / 1.1)
      const cut = EZ.io(c01((T - 2.45) / 0.75))
      const yV = ry + rulerH + u * 1
      const yA = yV + rowH + rowGap
      const yS = yA + rowH + rowGap
      const yM = yS + rowH + rowGap
        ;['V1', 'A1', '字幕', '音乐'].forEach((s, i) => tx(c, s, px + u * 2.4, yV + i * (rowH + rowGap) + rowH / 2, { size: u * 1.45, weight: 600, color: pal.mute, a: ke }))
      let x = lx
      let orig = lx
      let goodW = 0
      SEG.forEach((v, i) => {
        const bad = v < 0
        const sw = Math.abs(v) * tw * (bad ? 1 - cut : 1)
        const ka = EZ.out(c01((T - 0.55 - i * 0.05) / 0.45))
        const mid = orig + (Math.abs(v) * tw) / 2
        const flagged = bad && scan * tw + lx > mid
        orig += Math.abs(v) * tw
        if (!bad) goodW += sw
        if (sw < 0.6 || ka <= 0.003) {
          x += sw
          return
        }
        const gx = x + u * 0.12
        const gw = Math.max(0, sw - u * 0.24)
        c.save()
        c.globalAlpha *= ka * ke
        // 视频片段：蓝灰底 + 一格格画面线
        const base = flagged ? pal.a2 : mix('#5e7ce2', '#7aa5d6', H(i, 1))
        fillR(c, gx, yV + (1 - ka) * rowH * 0.3, gw, rowH, u * 0.6, al(base, flagged ? 0.92 : 0.85))
        c.beginPath()
        rrect(c, gx, yV, gw, rowH, u * 0.6)
        c.clip()
        c.fillStyle = 'rgba(255,255,255,0.18)'
        for (let fxp = gx + u * 2.4; fxp < gx + gw; fxp += u * 2.4) c.fillRect(fxp, yV, Math.max(1, u * 0.08), rowH)
        if (flagged) {
          c.fillStyle = 'rgba(255,255,255,0.22)'
          for (let k = -6; k < gw / u; k += 1.6) {
            c.beginPath()
            c.moveTo(gx + k * u, yV + rowH)
            c.lineTo(gx + (k + 0.6) * u, yV + rowH)
            c.lineTo(gx + (k + 0.6 + rowH / u) * u, yV)
            c.lineTo(gx + (k + rowH / u) * u, yV)
            c.closePath()
            c.fill()
          }
        }
        c.restore()
        // 音频：波形
        c.save()
        c.globalAlpha *= ka * ke
        fillR(c, gx, yA, gw, rowH, u * 0.6, al(flagged ? pal.a2 : pal.fg, flagged ? 0.16 : 0.05))
        c.fillStyle = flagged ? pal.a2 : al(pal.fg, 0.45)
        const nb = Math.max(1, Math.floor(gw / (u * 0.55)))
        for (let k = 0; k < nb; k++) {
          const amp = bad ? 0.12 + 0.12 * H(i * 31 + k, 2) : 0.2 + 0.7 * Math.abs(Math.sin(k * 0.45 + i) * 0.7 + (H(i * 31 + k, 3) - 0.5) * 0.6)
          const bh = rowH * 0.8 * c01(amp)
          c.fillRect(gx + k * u * 0.55 + u * 0.1, yA + rowH / 2 - bh / 2, Math.max(1, u * 0.28), bh)
        }
        c.restore()
        x += sw
      })
      // 扫描光
      if (T > 1.2 && T < 2.45) {
        const bxp = lx + scan * tw
        const ga = Math.sin(Math.PI * scan)
        c.save()
        c.globalAlpha *= ga * ke
        const g = c.createLinearGradient(bxp - u * 8, 0, bxp, 0)
        g.addColorStop(0, al(pal.a1, 0))
        g.addColorStop(1, al(pal.a3, 0.28))
        c.fillStyle = g
        c.fillRect(bxp - u * 8, yV - u * 0.6, u * 8, yA + rowH - yV + u * 1.2)
        fillR(c, bxp - u * 0.15, yV - u * 1, u * 0.3, yA + rowH - yV + u * 2, u * 0.15, aiGrad(c, pal, bxp - u, bxp + u))
        c.restore()
      }
      // 字幕条
      const nS = 6
      for (let i = 0; i < nS; i++) {
        const k = backOut(1.5)((T - 3.3 - i * 0.08) / 0.4)
        const ka = c01((T - 3.3 - i * 0.08) / 0.2)
        if (ka <= 0.003) continue
        const sw = goodW / nS - u * 0.5
        const sxp = lx + (goodW * i) / nS + u * 0.25
        c.save()
        c.globalAlpha *= ka * ke
        c.translate(sxp + sw / 2, yS + rowH / 2)
        c.scale(lerp(0.7, 1, Math.min(1, k)), lerp(0.7, 1, Math.min(1, k)))
        fillR(c, -sw / 2, -rowH * 0.36, sw, rowH * 0.72, rowH * 0.36, pal.chip)
        fillR(c, -sw / 2 + u, -u * 0.2, sw * (0.45 + 0.35 * H(i, 7)), u * 0.4, u * 0.2, al(pal.chipFg, 0.7))
        c.restore()
      }
      // 配乐：从左往右铺满
      const mk = EZ.io(c01((T - 3.7) / 0.7))
      if (mk > 0.002) {
        const mw = goodW * mk
        c.save()
        c.globalAlpha *= ke
        fillR(c, lx, yM, mw, rowH, u * 0.6, al(pal.a1, 0.12))
        c.beginPath()
        for (let k = 0; k <= 80; k++) {
          const xx = lx + (mw * k) / 80
          const yy = yM + rowH / 2 + Math.sin(k * 0.55 + t * 3) * rowH * 0.22 * (0.5 + 0.5 * Math.sin(k * 0.13))
          if (k === 0) c.moveTo(xx, yy)
          else c.lineTo(xx, yy)
        }
        c.strokeStyle = aiGrad(c, pal, lx, lx + goodW)
        c.lineWidth = Math.max(1.2, u * 0.2)
        c.stroke()
        c.restore()
        kIcon(c, 'music', lx + u * 1.4, yM + rowH / 2, u * 1.7, pal.a1, { a: mk * ke, lw: 1.8 })
      }
      // 剪完以后：播放头从头走
      if (T > 3.3) {
        const hx = lx + goodW * c01((T - 3.3) / Math.max(1.5, sx.D - 3.6))
        c.save()
        c.globalAlpha *= ke * c01((T - 3.3) / 0.3)
        fillR(c, hx - u * 0.1, yV - u * 1.2, u * 0.2, yM + rowH - yV + u * 1.6, u * 0.1, pal.a2)
        c.beginPath()
        c.arc(hx, yV - u * 1.2, u * 0.55, 0, TAU)
        c.fillStyle = pal.a2
        c.fill()
        c.restore()
      }
    }
  },
  {
    id: 'wave',
    cn: '去口癖波形',
    note: '一整条口播波形：「嗯」「那个」、长停顿、说错的地方依次标成橙色、头上弹出标签 → 一刀剪掉、两边合拢 → 下面黑胶囊里的数字滚上去「已剪掉 23 处」',
    cat: 'demo',
    sec: 5.5,
    still: 3.6,
    params: [T('tags', '剪掉那几处的标签（/ 分开，最多 5 个）', '嗯…/停顿 2.4 秒/那个/口误/停顿 1.8 秒'), T('count', '剪完的字（数字会滚上去）', '已剪掉 23 处口癖和停顿')],
    sounds: [
      { at: 0.1, sfx: 'whoosh-soft', gain: -20 },
      { at: 0.95, sfx: 'tick', gain: -20 },
      { at: 1.15, sfx: 'tick', gain: -20 },
      { at: 1.35, sfx: 'tick', gain: -20 },
      { at: 1.55, sfx: 'tick', gain: -20 },
      { at: 1.75, sfx: 'tick', gain: -20 },
      { at: 2.1, sfx: 'snap', gain: -14 },
      { at: 2.45, sfx: 'number-roll', gain: -18 }
    ],
    draw: (sx) => {
      const { c, w, h, pal, T, t } = sx
      // 竖屏地方大：卡片和字整体放大 1.2 倍（宽度仍按画面宽算）
      const u = sx.u * (sx.P ? 1.2 : 1)
      const tags = items(sx.s('tags')).slice(0, 5)
      const N = 84
      const RANGES: Array<[number, number]> = [
        [9, 14],
        [24, 28],
        [38, 45],
        [55, 59],
        [68, 74]
      ].slice(0, Math.max(1, tags.length)) as Array<[number, number]>
      const badOf = (i: number): number => RANGES.findIndex(([a, b]) => i >= a && i <= b)
      const ww = sx.P ? w * 0.9 : Math.min(w * 0.8, u * 100)
      const y = h * 0.44
      const amp = u * (sx.P ? 7 : 8)
      const slot = ww / N
      const cut = EZ.io(c01((T - 2.1) / 0.7))
      const widths = Array.from({ length: N }, (_, i) => (badOf(i) >= 0 ? slot * (1 - cut) : slot))
      const total = widths.reduce((a, b) => a + b, 0)
      const xs: number[] = []
      let acc = w / 2 - total / 2
      for (let i = 0; i < N; i++) {
        xs.push(acc)
        acc += widths[i]
      }
      // 标出来的那几段：底下一块淡橙
      RANGES.forEach(([a, b], j) => {
        const fk = EZ.out(c01((T - 0.9 - j * 0.2) / 0.45))
        if (fk <= 0.003) return
        const x0 = xs[a] - slot * 0.3
        const x1 = xs[b] + widths[b] + slot * 0.3
        const ka = fk * (1 - cut)
        if (ka > 0.003) fillR(c, x0, y - amp * 1.15, Math.max(0, x1 - x0), amp * 2.3, u * 0.8, al(pal.a2, 0.12 * ka))
      })
      for (let i = 0; i < N; i++) {
        const j = badOf(i)
        const k = EZ.out(c01((T - 0.05 - i * 0.008) / 0.5))
        if (k <= 0.003 || widths[i] < 0.4) continue
        const silent = j >= 0 && /停顿|沉默|空白/.test(tags[j] ?? '')
        const a0 = silent ? 0.08 + 0.06 * H(i, 2) : 0.25 + 0.75 * Math.abs(Math.sin(i * 0.37) * 0.6 + Math.sin(i * 1.13 + 1) * 0.3 + (H(i, 1) - 0.5) * 0.5)
        const wob = 1 + Math.sin(t * 6 + i * 0.7) * 0.04
        const bh = Math.max(u * 0.4, amp * 2 * c01(a0) * k * wob)
        const fk = j >= 0 ? EZ.out(c01((T - 0.9 - j * 0.2) / 0.45)) : 0
        const bw = Math.min(widths[i] * 0.6, slot * 0.6)
        fillR(c, xs[i] + (widths[i] - bw) / 2, y - bh / 2, bw, bh, bw / 2, mix(pal.fg, pal.a2, fk))
      }
      // 标签 + 剪刀
      RANGES.forEach(([a, b], j) => {
        const fk = backOut(1.6)((T - 0.9 - j * 0.2) / 0.45)
        const fa = c01((T - 0.9 - j * 0.2) / 0.2) * (1 - cut)
        const mid = (xs[a] + xs[b] + widths[b]) / 2
        const tag = tags[j]
        if (tag && fa > 0.003) {
          const fs = u * 1.6
          const tw = measureT(c, tag, { size: fs, weight: 600 }) + fs * 1.6
          const ty = y - amp * 1.15 - fs * 1.6 - cut * u * 2
          c.save()
          c.globalAlpha *= fa
          c.translate(mid, ty)
          c.scale(lerp(0.6, 1, Math.min(1, fk)), lerp(0.6, 1, Math.min(1, fk)))
          fillR(c, -tw / 2, -fs * 1.05, tw, fs * 2.1, fs * 1.05, pal.card)
          strokeR(c, -tw / 2, -fs * 1.05, tw, fs * 2.1, fs * 1.05, al(pal.a2, 0.5), Math.max(1, u * 0.08))
          tx(c, tag, 0, fs * 0.04, { size: fs, weight: 600, color: pal.a2, align: 'center' })
          c.restore()
        }
        const sk = Math.sin(Math.PI * c01((T - 2.1) / 0.7))
        if (sk > 0.01) kIcon(c, 'scissors', mid, y + amp * 1.3, u * 2.2, pal.a2, { a: sk, lw: 2, rot: -Math.PI / 2 })
      })
      // 计数胶囊
      const kb = rise(sx, 2.4, 0.6)
      if (kb > 0.003) {
        const fs = u * 2
        const s = count(sx.s('count'), EZ.out(c01((T - 2.45) / 0.9)))
        const full = sx.s('count')
        const bw = measureT(c, full, { size: fs, weight: 600 }) + fs * 4.2
        const bh = fs * 2.5
        const by = y + amp * 1.3 + u * 6 + (1 - kb) * u * 2
        c.save()
        c.globalAlpha *= kb
        fillR(c, w / 2 - bw / 2, by - bh / 2, bw, bh, bh / 2, pal.chip)
        kIcon(c, 'scissors', w / 2 - bw / 2 + fs * 1.6, by, fs * 1.2, pal.chipFg, { lw: 2 })
        tx(c, s, w / 2 - bw / 2 + fs * 2.8, by + fs * 0.04, { size: fs, weight: 600, color: pal.chipFg })
        c.restore()
      }
    }
  },
  {
    id: 'subs',
    cn: '自动字幕',
    note: '左边一帧视频画面，底下的字幕一个字一个字跟着出来（关键词变色）；右边（竖屏在下面）字幕列表一行行生成、带时间码和对勾',
    cat: 'demo',
    sec: 5.5,
    still: 4.2,
    params: [
      T('lines', '字幕（/ 分开，每句一行）', '大家好，今天聊聊 AI 剪辑/一句话，就能出成片/字幕会自动对齐每个字'),
      T('hi', '要变色的词（/ 分开）', 'AI 剪辑/成片/每个字'),
      T('title', '列表标题', '自动字幕'),
      I('img', '画面（空 = 用示意画面）')
    ],
    sounds: [
      { at: 0.1, sfx: 'whoosh-soft', gain: -20 },
      { at: 0.6, sfx: 'type', gain: -18 },
      { at: 1.85, sfx: 'type', gain: -18 },
      { at: 3.1, sfx: 'type', gain: -18 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal, T } = sx
      const list = items(sx.s('lines')).slice(0, 4)
      const his = items(sx.s('hi'))
      const per = 1.25
      const P = sx.P
      const lwid = P ? w * 0.88 : w * 0.3
      const fw = P ? w * 0.88 : w * 0.5
      const fh = (fw * 9) / 16
      const gap = u * 3
      const fx = P ? w / 2 - fw / 2 : w / 2 - (fw + gap + lwid) / 2
      const fy = P ? h * 0.27 - fh / 2 : h * 0.48 - fh / 2
      const lx = P ? fx : fx + fw + gap
      const ly = P ? fy + fh + gap : fy
      const lh = P ? u * 5.2 * list.length + u * 6 : fh
      const ke = rise(sx, 0, 0.7)
      const kl = rise(sx, 0.2, 0.7)
      photoCard(sx, 'img', fx, fy + (1 - ke) * u * 3, fw, fh, u * 1.6, 3, { a: ke, zoom: lerp(1.08, 1, sineOut(c01(T / 5))) })
      // 字幕压在画面底部
      const ci = list.reduce((acc, _, i) => (T >= 0.6 + i * per ? i : acc), -1)
      if (ci >= 0 && ke > 0.5) {
        const s = list[ci]
        const nC = (T - (0.6 + ci * per)) * 16
        c.save()
        c.beginPath()
        rrect(c, fx, fy, fw, fh, u * 1.6)
        c.clip()
        const g = c.createLinearGradient(0, fy + fh * 0.6, 0, fy + fh)
        g.addColorStop(0, 'rgba(0,0,0,0)')
        g.addColorStop(1, 'rgba(0,0,0,0.45)')
        c.fillStyle = g
        c.fillRect(fx, fy + fh * 0.6, fw, fh * 0.4)
        c.restore()
        let fs = P ? u * 2.6 : u * 2.4
        setF(c, fs, 700, 'ui')
        const sw = c.measureText(s).width
        if (sw > fw * 0.9) fs *= (fw * 0.9) / sw
        richLine(sx, s, fx + fw / 2, fy + fh - fs * 1.4, { size: fs, color: '#ffffff', hi: marks(s, his), hiColor: '#ffd60a', n: nC, shadow: 'rgba(0,0,0,0.5)' })
      }
      // 列表
      card(sx, lx, ly + (1 - kl) * u * 3, lwid, lh, u * 2, { a: kl })
      const pd = u * 2.4
      kIcon(c, 'captions', lx + pd + u * 1, ly + pd + u * 1, u * 2.2, pal.a1, { a: kl, lw: 1.8 })
      inText(sx, sx.s('title'), lx + pd + u * 2.8, ly + pd + u * 1, { size: u * 2.1, weight: 700, k: kl })
      const rowH = P ? u * 5.2 : Math.min(u * 6, (lh - pd * 2 - u * 4) / Math.max(1, list.length))
      list.forEach((s, i) => {
        const at = 0.6 + i * per
        const k = rise(sx, at, 0.5)
        if (k <= 0.003) return
        const yy = ly + pd + u * 4.6 + rowH * (i + 0.5)
        tx(c, `00:${pad2(2 + i * 3)}`, lx + pd, yy, { size: u * 1.4, weight: 600, color: pal.mute, font: 'mono', a: k })
        const n = (T - at) * 16
        const avail = lwid - pd * 2 - u * 9.5
        let fs = u * 1.75
        setF(c, fs, 500, 'ui')
        const sw = c.measureText(s).width
        if (sw > avail) fs *= avail / sw
        richLine(sx, s, lx + pd + u * 5.6, yy, { size: fs, weight: 500, color: pal.fg2, hi: marks(s, his), hiColor: pal.a1, n, align: 'left', a: k })
        const dk = c01((T - at - per * 0.75) / 0.35)
        if (dk > 0) checkMark(c, lx + lwid - pd - u * 0.8, yy, u * 1.6, dk, pal.ok, Math.max(1.5, u * 0.22))
      })
    }
  },
  {
    id: 'compare',
    cn: '时间对比条',
    note: '两根横条比时间：第一根（人工）灰色慢慢长满、数字跟着滚；第二根（AI）一下就到、走渐变色，最后弹出结论胶囊「快了 160 倍」',
    cat: 'demo',
    sec: 5.5,
    still: 3.6,
    params: [
      T('title', '上面的标题（空 = 不要）', '剪一条十分钟的口播'),
      T('a', '第一根的名字', '人工剪辑'),
      T('av', '第一根的数（会滚）', '8 小时'),
      T('b', '第二根的名字', 'AI 剪辑'),
      T('bv', '第二根的数', '3 分钟'),
      R('ratio', '第二根的长度（占第一根的比例）', 'look', 0.01, 1, 0.01, 0.04),
      T('badge', '最后弹出的结论（空 = 不要）', '快了 160 倍')
    ],
    sounds: [
      { at: 0.15, sfx: 'whoosh-soft', gain: -18 },
      { at: 0.45, sfx: 'number-roll', gain: -20 },
      { at: 2.5, sfx: 'ding', gain: -14 },
      { at: 3.05, sfx: 'pop', gain: -18 }
    ],
    draw: (sx) => {
      const { c, w, h, pal, T } = sx
      // 竖屏地方大：卡片和字整体放大 1.2 倍（宽度仍按画面宽算）
      const u = sx.u * (sx.P ? 1.2 : 1)
      const bw = sx.P ? w * 0.84 : Math.min(w * 0.64, u * 78)
      const x0 = w / 2 - bw / 2
      const bh = u * 2.6
      const yA = h * 0.42
      const yB = yA + u * 10
      const ke = rise(sx, 0, 0.7)
      const title = sx.s('title')
      if (title) inText(sx, title, w / 2, yA - u * 9.5, { size: u * 2.6, weight: 700, k: ke, align: 'center', maxW: bw })
      // 第一根
      inText(sx, sx.s('a'), x0, yA - bh * 1.2, { size: u * 2.1, weight: 600, k: ke, fill: pal.fg2 })
      fillR(c, x0, yA - bh / 2, bw, bh, bh / 2, al(pal.fg, 0.06 * ke))
      const ka = EZ.io(c01((T - 0.4) / 2.0))
      if (ka > 0.002) fillR(c, x0, yA - bh / 2, Math.max(bh, bw * ka), bh, bh / 2, mix(pal.fg, pal.bg, pal.dark ? 0.62 : 0.72))
      inText(sx, count(sx.s('av'), ka), x0 + bw, yA - bh * 1.2, { size: u * 2.6, weight: 700, k: ke, fill: pal.fg, align: 'right', font: 'num' })
      // 第二根
      const kb = EZ.out(c01((T - 2.45) / 0.35))
      const kt = c01((T - 2.2) / 0.4)
      inText(sx, sx.s('b'), x0, yB - bh * 1.2, { size: u * 2.1, weight: 600, k: kt, fill: pal.fg2 })
      fillR(c, x0, yB - bh / 2, bw, bh, bh / 2, al(pal.fg, 0.06 * kt))
      const bLen = Math.max(bh, bw * sx.n('ratio', 0.04))
      if (kb > 0.002) fillR(c, x0, yB - bh / 2, bLen * kb, bh, bh / 2, aiGrad(c, pal, x0, x0 + Math.max(bLen, bh * 3)))
      const kv = backOut(1.8)((T - 2.55) / 0.5)
      const va = c01((T - 2.55) / 0.2)
      if (va > 0.003) {
        const fs = u * 3.2
        const bv = sx.s('bv')
        const vx = x0 + bLen + u * 1.6
        const vw = measureT(c, bv, { size: fs, weight: 800 })
        c.save()
        c.globalAlpha *= va
        c.translate(vx, yB)
        c.scale(lerp(0.5, 1, Math.min(1.1, kv)), lerp(0.5, 1, Math.min(1.1, kv)))
        setF(c, fs, 800, 'ui', -0.01)
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        c.fillStyle = aiGrad(c, pal, 0, vw)
        c.fillText(bv, 0, 0)
        c.restore()
      }
      const badge = sx.s('badge')
      const kg = backOut(1.6)((T - 3.05) / 0.55)
      const ga = c01((T - 3.05) / 0.25)
      if (badge && ga > 0.003) {
        const fs = u * 2
        const gw = measureT(c, badge, { size: fs, weight: 600 }) + fs * 4
        const gh = fs * 2.5
        c.save()
        c.globalAlpha *= ga
        c.translate(w / 2, yB + u * 8)
        c.scale(lerp(0.6, 1, kg), lerp(0.6, 1, kg))
        fillR(c, -gw / 2, -gh / 2, gw, gh, gh / 2, pal.chip)
        kIcon(c, 'bolt', -gw / 2 + fs * 1.5, 0, fs * 1.2, pal.chipFg, { lw: 2 })
        tx(c, badge, -gw / 2 + fs * 2.6, fs * 0.04, { size: fs, weight: 600, color: pal.chipFg })
        c.restore()
      }
    }
  },
  {
    id: 'photo',
    cn: '照片长成满屏',
    note: '一张照片从画面中间的小圆角卡片长成满屏（圆角收成直角、里面的画面慢慢推近），白色大字逐字压在照片上；照片位空着时用下面轨道上的画面 / 示意画面',
    cat: 'demo',
    sec: 4.5,
    still: 2.4,
    full: true,
    params: [I('img', '照片'), T('text', '压在照片上的字（/ 换行，**词** 渐变色）', 'AI 成片'), T('sub', '下面一行小字（空 = 不要）', ''), R('dim', '照片压暗（让字看得清）', 'look', 0, 0.8, 0.05, 0.22)],
    sounds: [
      { at: 0.4, sfx: 'whoosh', gain: -12 },
      { at: 1.1, sfx: 'reveal', gain: -12 }
    ],
    draw: (sx) => {
      const { c, w, h, u, T } = sx
      const s0 = sx.P ? 0.34 : 0.3
      const kA = EZ.out(c01(T / 0.5))
      const kS = expoIo((T - 0.35) / 1.1)
      const sc = lerp(s0, 1, kS)
      const rVis = lerp(u * 3.3, 0, kS)
      c.save()
      c.globalAlpha *= kA
      if ((1 - kA) * 14 > 0.35) c.filter = `blur(${((1 - kA) * 14).toFixed(1)}px)`
      c.translate(w / 2, h / 2)
      c.scale(sc, sc)
      if (kS < 0.98) {
        shadowOn(c, 'rgba(0,0,0,0.2)', (u * 4) / sc, (u * 1.6) / sc)
        fillR(c, -w / 2, -h / 2, w, h, rVis / sc, '#777')
        shadowOff(c)
      }
      c.beginPath()
      rrect(c, -w / 2, -h / 2, w, h, rVis / sc)
      c.clip()
      photoAt(sx, 'img', -w / 2, -h / 2, w, h, 21, lerp(1.18, 1, sineOut(T / 3.2)))
      const dim = sx.n('dim', 0.22)
      if (dim > 0) {
        c.fillStyle = `rgba(0,0,0,${(dim * kS).toFixed(3)})`
        c.fillRect(-w / 2, -h / 2, w, h)
      }
      c.restore()
      c.save()
      shadowOn(c, 'rgba(0,0,0,0.35)', u * 3, u * 0.4)
      const L = words(sx, sx.s('text'), w / 2, h * 0.48, { size: BIG(sx, 1.18), at: 1.1, st: 0.08, dur: 0.9, color: '#ffffff', hi: '#ffffff', maxW: MAXWfull(sx), lines: 2, outAt: 'none' })
      c.restore()
      softText(sx, sx.s('sub'), w / 2, L.box.y + L.box.h + u * 2.8, { size: u * 2.1, at: 1.5, color: 'rgba(255,255,255,0.86)', noOut: true, maxW: w * 0.84 })
    }
  },
  {
    id: 'grid',
    cn: '缩略图墙',
    note: '一圈缩略图带着纵深从四周飞进来（远的小、糊，落定后还在慢慢往前漂），围住中间一行字：「1000+ 动效与模板」；图位空着用示意画面',
    cat: 'demo',
    sec: 5,
    still: 2.2,
    params: [T('text', '中间那行字（空 = 不要）', '1000+ 动效与模板'), I('img1', '图 1'), I('img2', '图 2'), I('img3', '图 3'), I('img4', '图 4'), I('img5', '图 5'), I('img6', '图 6')],
    sounds: [
      { at: 0, sfx: 'whoosh-soft', gain: -12 },
      { at: 0.55, sfx: 'pop', gain: -14 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal, T } = sx
      const P = sx.P
      const cols = P ? 4 : 6
      const rows = P ? 7 : 4
      let cw = u * (P ? 12.8 : 15.6)
      // 竖屏 7 行要放得下（1080×1920 下整面墙约 1840 高），格子比例 1.05
      let ch = cw * (P ? 1.05 : 0.64)
      let gap = u * (P ? 1.45 : 1.67)
      const gw0 = cols * cw + (cols - 1) * gap
      if (gw0 > w * 0.98) {
        const f = (w * 0.98) / gw0
        cw *= f
        ch *= f
        gap *= f
      }
      const gw = cols * cw + (cols - 1) * gap
      const gh = rows * ch + (rows - 1) * gap
      const x0 = (w - gw) / 2
      const y0 = (h - gh) / 2
      const px = u / 18
      const cells: Array<{ cx: number; cy: number; d: number; slot: number }> = []
      const keys = ['img1', 'img2', 'img3', 'img4', 'img5', 'img6'].filter((k) => sx.s(k).trim())
      const nk = Math.max(1, keys.length)
      for (let r = 0; r < rows; r++)
        for (let k = 0; k < cols; k++) {
          const cx = x0 + k * (cw + gap) + cw / 2
          const cy = y0 + r * (ch + gap) + ch / 2
          const midR = P ? r === 3 : r === 1 || r === 2
          const midC = P ? true : k >= 1 && k <= 4
          if (midR && midC) continue
          // 按格子位置分图：左右相邻差 1、上下相邻差 2（3 张以上时相邻的两格不会是同一张）
          cells.push({ cx, cy, d: Math.hypot((cx - w / 2) / w, (cy - h / 2) / h), slot: (k + r * 2) % nk })
        }
      cells.sort((a, b) => a.d - b.d)
      const f = 1600 * px
      const tiles = cells.map((p, i) => {
        const k = EZ.out(c01((T - i * 0.035) / 1.0))
        const zi = (((i * 37) % 7) * 26 - 78) * px
        const drift = 100 * px * sineIo(c01((T - 1.0 - i * 0.035) / 2.6))
        const z = lerp(-900 * px, zi, k) + drift
        const dx = (p.cx - w / 2) * 0.5
        const dy = (p.cy - h / 2) * 0.5
        return { i, slot: p.slot, k, z, x: p.cx + dx * (1 - k), y: p.cy + dy * (1 - k), rot: ((dx / w) * -40 * (1 - k) * Math.PI) / 180 }
      })
      tiles.sort((a, b) => a.z - b.z)
      for (const tl of tiles) {
        if (tl.k <= 0.003) continue
        const s = f / (f - tl.z)
        const sxp = w / 2 + (tl.x - w / 2) * s
        const syp = h / 2 + (tl.y - h / 2) * s
        const tw = cw * s * Math.cos(tl.rot)
        const th = ch * s
        c.save()
        c.globalAlpha *= tl.k
        const b = (1 - tl.k) * 10 * px
        if (b > 0.35) c.filter = `blur(${b.toFixed(1)}px)`
        const key = keys.length ? keys[tl.slot] : ''
        photoCard(sx, key, sxp - tw / 2, syp - th / 2, tw, th, u * 1.2 * s, tl.slot * 7 + tl.i * 3 + 1, { shadow: 0.8 * s })
        c.restore()
      }
      const text = sx.s('text')
      if (text) {
        const kt = EZ.out(c01((T - 0.5) / 0.9))
        let fs = u * (P ? 4.7 : 5.3)
        const tw = measureT(c, text, { size: fs, weight: 700 })
        const lim = P ? w * 0.86 : cw * 4 + gap * 3
        if (tw + fs > lim) fs *= lim / (tw + fs)
        const ww = measureT(c, text, { size: fs, weight: 700 })
        c.save()
        c.globalAlpha *= kt
        if ((1 - kt) * 14 * px > 0.35) c.filter = `blur(${((1 - kt) * 14 * px).toFixed(1)}px)`
        c.translate(w / 2, h / 2)
        c.scale(lerp(0.9, 1, kt), lerp(0.9, 1, kt))
        fillR(c, -ww / 2 - fs * 0.5, -fs * 0.72, ww + fs, fs * 1.44, fs * 0.4, pal.bg)
        tx(c, text, 0, fs * 0.03, { size: fs, weight: 700, color: pal.fg, align: 'center' })
        c.restore()
      }
    }
  },
  {
    id: 'export',
    cn: '导出完成',
    note: '一圈细细的渐变进度环转满、中间百分比跟着走 → 变成实心圆 + 对勾弹一下 → 下面出来文件名小卡片：「成片已导出」',
    cat: 'demo',
    sec: 4.5,
    still: 3.2,
    params: [T('name', '文件名', 'AI剪辑的时代.mp4'), T('meta', '文件小字', '1080p · 00:58 · 36 MB'), T('done', '完成后的字', '导出完成'), T('doing', '进行中的字', '正在导出')],
    sounds: [
      { at: 0.1, sfx: 'whoosh-soft', gain: -20 },
      { at: 0.45, sfx: 'data', gain: -22 },
      { at: 2.3, sfx: 'success', gain: -12 }
    ],
    draw: (sx) => {
      const { c, w, h, pal, T } = sx
      // 竖屏地方大：卡片和字整体放大 1.2 倍（宽度仍按画面宽算）
      const u = sx.u * (sx.P ? 1.2 : 1)
      const r = sx.S * (sx.P ? 0.16 : 0.15)
      const cx = w / 2
      const cy = h * 0.4
      const ke = rise(sx, 0, 0.7)
      const pk = EZ.io(c01((T - 0.35) / 1.9))
      const db = backOut(1.7)((T - 2.3) / 0.55)
      const da = c01((T - 2.3) / 0.2)
      const lw = Math.max(2, u * 0.85)
      c.save()
      c.globalAlpha *= ke
      c.translate(0, (1 - ke) * u * 2)
      c.beginPath()
      c.arc(cx, cy, r, 0, TAU)
      c.strokeStyle = al(pal.fg, 0.08)
      c.lineWidth = lw
      c.stroke()
      arcRing(c, cx, cy, r, pk, lw, aiGrad(c, pal, cx - r, cx + r))
      if (da < 1) numTx(c, `${Math.round(pk * 100)}%`, cx, cy, { size: u * 5, weight: 700, color: pal.fg, align: 'center', a: 1 - da })
      if (da > 0.003) {
        c.save()
        c.globalAlpha *= da
        c.beginPath()
        c.arc(cx, cy, r * Math.max(0, db), 0, TAU)
        c.fillStyle = aiGrad(c, pal, cx - r, cx + r)
        c.fill()
        c.restore()
        checkMark(c, cx, cy, r * 1.0, c01((T - 2.4) / 0.4), '#ffffff', Math.max(3, r * 0.12))
      }
      c.restore()
      const ly = cy + r + u * 4.4
      const doing = sx.s('doing')
      if (doing && T < 2.6) inText(sx, doing, cx, ly, { size: u * 2.4, weight: 600, k: ke * (1 - c01((T - 2.25) / 0.3)), fill: pal.mute, align: 'center' })
      inText(sx, sx.s('done'), cx, ly, { size: u * 2.8, weight: 700, k: EZ.out(c01((T - 2.4) / 0.6)), align: 'center' })
      const kf = rise(sx, 2.6, 0.6)
      if (kf > 0.003) {
        const name = sx.s('name')
        const meta = sx.s('meta')
        const fs = u * 1.9
        const cwid = Math.max(measureT(c, name, { size: fs, weight: 600 }), measureT(c, meta, { size: fs * 0.82, weight: 500 })) + u * 9
        const chh = u * 7
        const fx = cx - cwid / 2
        const fy = ly + u * 3.4 + (1 - kf) * u * 2
        card(sx, fx, fy, cwid, chh, u * 1.6, { a: kf })
        kIcon(c, 'film', fx + u * 3, fy + chh / 2, u * 2.6, pal.a1, { a: kf, lw: 1.7 })
        tx(c, name, fx + u * 5.6, fy + chh * 0.36, { size: fs, weight: 600, color: pal.fg, a: kf })
        tx(c, meta, fx + u * 5.6, fy + chh * 0.68, { size: fs * 0.82, weight: 500, color: pal.mute, a: kf })
      }
    }
  },
  {
    id: 'cards',
    cn: '功能三连',
    note: '三张（最多四张）白卡片依次浮上来（竖屏上下排）：每张一个渐变图标 + 标题 + 一句说明，中间那张最后亮起一圈转动的渐变光',
    cat: 'demo',
    sec: 5,
    still: 2.6,
    params: [
      T('items', '卡片（/ 分开；每张「图标：标题：说明」，图标 scissors / captions / music / sparkles / wand / bolt / clock / moon / microphone / player-play / check / film / rocket / heart）', 'scissors：智能粗剪：一句话出初稿/captions：自动字幕：每个字都对齐/music：一键配乐：自动踩点转场'),
      B('ring', '中间那张亮起发光描边', 'look', true)
    ],
    sounds: [
      { at: 0.1, sfx: 'whoosh-soft', gain: -18 },
      { at: 0.32, sfx: 'pop', gain: -20 },
      { at: 0.5, sfx: 'pop', gain: -20 },
      { at: 0.68, sfx: 'pop', gain: -20 },
      { at: 1.5, sfx: 'magic-shimmer', gain: -20 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal, T, t } = sx
      const list = items(sx.s('items'))
        .slice(0, 4)
        .map((s) => {
          const parts = s.split(/[：:]/).map((x) => x.trim())
          return parts.length >= 3 ? { icon: parts[0], title: parts[1], desc: parts.slice(2).join('：') } : { icon: 'sparkles', title: parts[0] ?? '', desc: parts[1] ?? '' }
        })
      const n = list.length
      if (!n) return
      const P = sx.P
      const gap = u * 2.2
      const cw = P ? w * 0.86 : Math.min((w * 0.86 - gap * (n - 1)) / n, u * 32)
      const chh = P ? u * 13.5 : u * 21.5
      const totalW = P ? cw : n * cw + (n - 1) * gap
      const totalH = P ? n * chh + (n - 1) * gap : chh
      const mid = Math.floor((n - 1) / 2)
      list.forEach((it, i) => {
        const k = rise(sx, 0.2 + i * 0.18, 0.8)
        if (k <= 0.003) return
        const lift = sx.b('ring', true) && i === mid ? EZ.out(c01((T - 1.5) / 0.6)) : 0
        const x = P ? w / 2 - cw / 2 : w / 2 - totalW / 2 + i * (cw + gap)
        const y = (P ? h * 0.48 - totalH / 2 + i * (chh + gap) : h * 0.48 - chh / 2) + (1 - k) * u * 4 - lift * u * 0.8
        c.save()
        const b = (1 - k) * u * 0.8
        if (b > 0.35) c.filter = `blur(${b.toFixed(1)}px)`
        card(sx, x, y, cw, chh, u * 2.4, { a: k, shadow: 1 + lift * 0.4 })
        if (lift > 0.003) aiRing(sx, x, y, cw, chh, u * 2.4, t * 0.3, lift * k, Math.max(1.2, u * 0.18))
        const pd = u * 3
        const isz = u * 5.4
        const ix = x + pd
        const iy = P ? y + chh / 2 - isz / 2 : y + pd
        c.globalAlpha *= k
        fillR(c, ix, iy, isz, isz, isz * 0.3, aiGrad(c, pal, ix, ix + isz))
        kIcon(c, it.icon, ix + isz / 2, iy + isz / 2, isz * 0.5, '#ffffff', { lw: 2 })
        c.restore()
        const tX = P ? ix + isz + u * 2.4 : x + pd
        const tY = P ? y + chh * 0.37 : y + pd + isz + u * 4.4
        const maxT = P ? cw - (tX - x) - pd : cw - pd * 2
        inText(sx, it.title, tX, tY, { size: u * 3, weight: 700, k, maxW: maxT })
        inText(sx, it.desc, tX, tY + u * (P ? 3.9 : 4.1), { size: u * 2, weight: 500, k, fill: pal.mute, maxW: maxT })
      })
    }
  }
]

/** 满屏照片上的字宽 */
function MAXWfull(sx: KSx): number {
  return sx.w * (sx.P ? 0.86 : 0.8)
}
