/**
 * 三维动效 风格8「发布会大字」· 大字文字类（11 款）：产品名登场、一句大字、短句接力、滚轮词、胶囊词、大数字、划掉改写、
 * 逐字点亮、前后对比、穿过大字、落版。全部留白正中、一种字色，入场逐字从模糊里浮出，结尾逐字往上散去（exit: 'self'）。
 */
import { B, R, Sel, T } from './fxWgKit'
import { EZ, c01, items, layoutText, drawTok, lerp, measureT, mix, setF, fillR } from './fxEb7SaasKit'
import {
  BIG,
  ICON_OPTIONS,
  MAXW,
  aiGrad,
  backOut,
  fitLines,
  inText,
  kIcon,
  kicker,
  odoWidth,
  odometer,
  p2in,
  p3io,
  softText,
  spaced,
  words,
  type KeyDesign
} from './fxEb7KeyKit'

/** 几段横排的东西（前半句 / 胶囊 / 后半句）放不下时一起缩 */
function fitRow(widths: number[], gap: number, limit: number): number {
  const total = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, widths.filter((x) => x > 0).length - 1)
  return total > limit ? limit / total : 1
}

export const KEY_TEXT: KeyDesign[] = [
  {
    id: 'name',
    cn: '产品名登场',
    note: '发布会开场：小字眉题字距收拢着浮现 → 产品名一个字一个字从模糊里浮出来、轻轻上移落定；可加一行小字',
    cat: 'text',
    sec: 4,
    still: 1.9,
    exit: 'self',
    params: [T('kicker', '眉题（小字，空 = 不要）', '全新发布'), T('name', '产品名 / 大标题（/ 换行，**词** 渐变色）', '剪辑高手9527'), T('sub', '下面一行小字（空 = 不要）', '')],
    sounds: [
      { at: 0.3, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.42, sfx: 'reveal', gain: -18 }
    ],
    draw: (sx) => {
      const { w, h, u, pal } = sx
      const cx = w / 2
      const L = words(sx, sx.s('name'), cx, h * 0.5, { size: BIG(sx, 1.18), at: 0.35, st: 0.08, dur: 1.0, blur: 0.17, dy: 0.12, maxW: MAXW(sx, 1.06), lines: 2 })
      kicker(sx, sx.s('kicker'), cx, L.box.y - u * 2.5, { size: u * 1.8, at: 0.3 })
      softText(sx, sx.s('sub'), cx, L.box.y + L.box.h + u * 2.8, { size: u * 2, at: 1.15, color: pal.mute, maxW: w * 0.84 })
    }
  },
  {
    id: 'line',
    cn: '一句大字',
    note: '留白正中一句大字：逐字从模糊里浮出（**词** 走蓝紫橙渐变），太长自动缩字号或均分成两三行；下面可加一行灰色小字',
    cat: 'text',
    sec: 3.5,
    still: 1.5,
    exit: 'self',
    params: [
      T('text', '这句话（/ 换行，**词** 渐变色）', '一句话，剪好一条片。'),
      T('caption', '下面一行小字（空 = 不要）', ''),
      R('size', '字号', 'look', 0.6, 1.5, 0.05, 1),
      Sel('align', '对齐', 'look', 'center', [
        ['center', '居中'],
        ['left', '左对齐（竖屏仍居中）']
      ])
    ],
    sounds: [{ at: 0.12, sfx: 'swipe-text', gain: -16 }],
    draw: (sx) => {
      const { w, h, u, pal } = sx
      const left = sx.s('align') === 'left' && !sx.P
      const x = left ? w * 0.1 : w / 2
      const L = words(sx, sx.s('text'), x, h * 0.48, { size: BIG(sx, sx.n('size', 1)), at: 0.15, st: 0.07, dur: 0.85, maxW: MAXW(sx, left ? 0.95 : 1), lines: 3, align: left ? 'left' : 'center' })
      softText(sx, sx.s('caption'), x, L.box.y + L.box.h + u * 2.8, { size: u * 2, at: 0.9, color: pal.mute, align: left ? 'left' : 'center', maxW: w * 0.8 })
    }
  },
  {
    id: 'relay',
    cn: '短句接力',
    note: '同一个位置几句短话轮流出现：上一句逐字往上散去、下一句从模糊里浮出（「粗剪。字幕。配乐。」这种排比）；每句停 every 秒（自带音效按 1.2 秒一句对的）',
    cat: 'text',
    sec: 4.6,
    still: 1.2,
    build: 1.2,
    exit: 'self',
    params: [T('items', '几句话（/ 分开，**词** 渐变色）', '粗剪。/字幕。/配乐。'), R('every', '每句停几秒', 'anim', 0.6, 3, 0.05, 1.2), R('size', '字号', 'look', 0.6, 1.6, 0.05, 1.1)],
    sounds: [
      { at: 0.08, sfx: 'swipe-text', gain: -16 },
      { at: 1.28, sfx: 'swipe-text', gain: -17 },
      { at: 2.48, sfx: 'swipe-text', gain: -17 }
    ],
    draw: (sx) => {
      const list = items(sx.s('items'))
      const every = Math.max(0.4, sx.n('every', 1.2))
      list.forEach((s, i) => {
        const at = 0.1 + i * every
        const last = i === list.length - 1
        if (sx.T < at || (!last && sx.T > at + every + 0.2)) return
        words(sx, s, sx.w / 2, sx.h * 0.48, { size: BIG(sx, sx.n('size', 1.1)), at, st: 0.06, dur: 0.8, maxW: MAXW(sx), lines: 2, outAt: last ? 'auto' : at + every - 0.45 })
      })
    }
  },
  {
    id: 'roller',
    cn: '滚轮词',
    note: '前半句固定，后半句像老虎机一样一格一格往上滚（当前那个词清楚，上下两个词虚着、淡着）：「剪得 更快 / 更准 / 更好看」；竖屏上下排',
    cat: 'text',
    sec: 4.6,
    still: 2.4,
    build: 2.4,
    exit: 'self',
    params: [T('lead', '前半句（固定不动）', '剪得'), T('words', '滚动的词（/ 分开，2–6 个）', '更快/更准/更好看'), R('every', '每格停几秒', 'anim', 0.4, 2, 0.02, 0.62), B('hi', '最后一个词用渐变色', 'look', false)],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
      { at: 0.6, sfx: 'tick', gain: -16 },
      { at: 1.22, sfx: 'tick', gain: -16 },
      { at: 1.84, sfx: 'tick', gain: -16 }
    ],
    draw: (sx) => {
      const { c, w, h, pal } = sx
      const list = items(sx.s('words')).slice(0, 6)
      if (!list.length) return
      const lead = sx.s('lead')
      let size = BIG(sx, 0.94)
      setF(c, size, 700, 'ui', -0.01)
      let wmax = Math.max(1, ...list.map((s) => c.measureText(s).width))
      let wl = lead ? c.measureText(lead).width : 0
      const sc = sx.P ? Math.min(1, (w * 0.86) / Math.max(wl, wmax)) : fitRow([wl, wmax], size * 0.28, MAXW(sx, 1.05))
      size *= sc
      wmax *= sc
      wl *= sc
      const gap = lead ? size * 0.28 : 0
      const y = h * 0.48
      let slotX: number
      let slotY: number
      if (sx.P) {
        // 竖屏：前半句在上，滚轮在下；中间空出一格给上面那个虚着的词
        if (lead) words(sx, lead, w / 2, y - size * 1.9, { size, at: 0, st: 0.06, dur: 0.8, blur: 0.17, maxW: w, lines: 1, balance: false })
        slotX = w / 2
        slotY = lead ? y + size * 0.45 : y
      } else {
        const x0 = w / 2 - (wl + gap + wmax) / 2
        if (lead) words(sx, lead, x0, y, { size, at: 0, st: 0.06, dur: 0.8, blur: 0.17, maxW: w, lines: 1, align: 'left', balance: false })
        slotX = x0 + wl + gap
        slotY = y
      }
      const every = sx.n('every', 0.62)
      const k0 = 0.35
      // 当前格（连续值）：一开始在 -1（全在下面），第 k 格在 k0 + k × every 起 0.5 秒滚上来
      let kp = -1
      for (let k = 0; k < list.length; k++) kp += p3io((sx.T - (k0 + k * every)) / 0.5)
      const lh = size * 1.2
      const appear = EZ.out(c01(sx.T / 0.5))
      const ko = sx.out(1, 2)
      list.forEach((s, i) => {
        const d = i - kp
        const ad = Math.abs(d)
        const op = (ad <= 1 ? lerp(1, 0.18, ad) : lerp(0.18, 0, Math.min(1, ad - 1))) * (sx.P && d < -0.05 ? 0.6 : 1)
        const a = op * appear * (1 - ko)
        if (a <= 0.003) return
        const blur = Math.min(1, ad) * size * 0.06 + ko * size * 0.09
        const scale = lerp(1, 0.86, Math.min(1, ad))
        c.save()
        c.globalAlpha *= a
        if (blur > 0.35) c.filter = `blur(${blur.toFixed(1)}px)`
        c.translate(slotX, slotY + d * lh - ko * size * 0.16)
        c.scale(scale, scale)
        setF(c, size, 700, 'ui', -0.01)
        const ws = c.measureText(s).width
        c.textAlign = sx.P ? 'center' : 'left'
        c.textBaseline = 'middle'
        const x0 = sx.P ? -ws / 2 : 0
        c.fillStyle = sx.b('hi') && i === list.length - 1 ? aiGrad(c, pal, x0, x0 + ws) : pal.fg
        c.fillText(s, 0, 0)
        c.restore()
      })
    }
  },
  {
    id: 'chip',
    cn: '胶囊词',
    note: '一句话里的一个词换成带图标的黑色胶囊（反色）：前半句浮出 → 胶囊从一条缝撑开、图标转正 → 后半句浮出；竖屏上下排',
    cat: 'text',
    sec: 4,
    still: 1.7,
    exit: 'self',
    params: [T('before', '前面的字', '一键'), Sel('icon', '胶囊里的图标', 'look', 'scissors', ICON_OPTIONS), T('label', '胶囊里的字（空 = 只有图标）', '去口癖'), T('after', '后面的字', '干净利落')],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -18 },
      { at: 0.35, sfx: 'pop', gain: -10 }
    ],
    draw: (sx) => {
      const { c, w, h, pal } = sx
      const before = sx.s('before')
      const after = sx.s('after')
      const label = sx.s('label')
      let size = BIG(sx, 0.94)
      const mw = (s: string, sz: number, wt: number): number => (s ? measureT(c, s, { size: sz, weight: wt, ls: -0.01 }) : 0)
      const capW = (sz: number): number => sz * 0.36 * 2 + sz * 0.62 + (label ? mw(label, sz * 0.56, 600) + sz * 0.18 : 0)
      const wb0 = mw(before, size, 700)
      const wa0 = mw(after, size, 700)
      const wc0 = capW(size)
      const sc = sx.P ? Math.min(1, (w * 0.86) / Math.max(wb0, wa0, wc0)) : fitRow([wb0, wc0, wa0], size * 0.26, MAXW(sx, 1.05))
      size *= sc
      const wb = wb0 * sc
      const wa = wa0 * sc
      const wc = wc0 * sc
      const gap = size * 0.26
      const y = h * 0.48
      let bx = 0
      let cx0 = 0
      let ax = 0
      let by = y
      let cy = y
      let ay = y
      if (sx.P) {
        const rows = [before, 'chip', after].filter(Boolean).length
        const top = y - ((rows - 1) * size * 1.25) / 2
        let r = 0
        if (before) by = top + r++ * size * 1.25
        cy = top + r++ * size * 1.25
        ay = top + r * size * 1.25
        bx = w / 2 - wb / 2
        cx0 = w / 2 - wc / 2
        ax = w / 2 - wa / 2
      } else {
        const total = wb + wc + wa + (before ? gap : 0) + (after ? gap : 0)
        let x = w / 2 - total / 2
        bx = x
        x += wb + (before ? gap : 0)
        cx0 = x
        x += wc + (after ? gap : 0)
        ax = x
      }
      const kB = EZ.out(c01(sx.T / 0.8))
      inText(sx, before, bx, by, { size, k: kB, ko: sx.out(0, 3) })
      const kA = EZ.out(c01((sx.T - 0.55) / 0.8))
      inText(sx, after, ax, ay, { size, k: kA, ko: sx.out(2, 3) })
      // 胶囊：宽度从 0 撑开（back.out 1.8，略微撑过头再回来），内容居中、被胶囊裁着
      const kc = backOut(1.8)((sx.T - 0.3) / 0.7)
      const aa = c01((sx.T - 0.3) / 0.25)
      const ko = sx.out(1, 3)
      if (aa > 0.003 && ko < 0.998) {
        const ch = size * 1.08
        const cw = Math.max(ch * 0.2, wc * kc)
        const s = lerp(0.4, 1, Math.min(1, kc))
        c.save()
        c.globalAlpha *= aa * (1 - ko)
        if (ko > 0.02) c.filter = `blur(${(ko * size * 0.09).toFixed(1)}px)`
        c.translate(cx0 + wc / 2, cy - ko * size * 0.16)
        c.scale(s, s)
        fillR(c, -cw / 2, -ch / 2, cw, ch, size * 0.3, pal.chip)
        c.beginPath()
        c.rect(-cw / 2, -ch / 2, cw, ch)
        c.clip()
        const iw = size * 0.62
        const lw = label ? mw(label, size * 0.56, 600) : 0
        const inner = iw + (label ? size * 0.18 + lw : 0)
        const ix = -inner / 2 + iw / 2
        const ki = backOut(2.4)((sx.T - 0.45) / 0.6)
        kIcon(c, sx.s('icon', 'scissors'), ix, 0, iw * lerp(0.4, 1, Math.min(1.2, ki)), pal.chipFg, { lw: 2.2, rot: lerp(-Math.PI / 2, 0, ki) })
        if (label) {
          setF(c, size * 0.56, 600, 'ui', 0.02)
          c.textAlign = 'left'
          c.textBaseline = 'middle'
          c.fillStyle = pal.chipFg
          c.fillText(label, ix + iw / 2 + size * 0.18, size * 0.02)
        }
        c.restore()
      }
    }
  },
  {
    id: 'count',
    cn: '大数字',
    note: '一个很大的数字像里程表一样一位位滚上来（默认走渐变色），单位跟在后面，上面一行小字、下面一行说明：「从一整夜，到 3 分钟」',
    cat: 'text',
    sec: 4,
    still: 2.2,
    exit: 'self',
    params: [T('kicker', '上面一行小字（空 = 不要）', '从一整夜，到'), T('value', '数字（会滚上去）', '3'), T('unit', '单位（跟在数字后面）', '分钟'), T('caption', '下面一行小字（空 = 不要）', ''), B('hi', '数字用渐变色', 'look', true)],
    sounds: [
      { at: 0.3, sfx: 'number-roll', gain: -14 },
      { at: 1.5, sfx: 'title-hit', gain: -16 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const value = sx.s('value')
      const unit = sx.s('unit')
      let vs = BIG(sx, sx.P ? 2.1 : 2.3)
      let us = BIG(sx, 0.9)
      let wv = odoWidth(c, value, vs)
      let wu = unit ? measureT(c, unit, { size: us, weight: 700 }) : 0
      const sc = fitRow([wv, wu], vs * 0.12, w * (sx.P ? 0.88 : 0.82))
      vs *= sc
      us *= sc
      wv *= sc
      wu *= sc
      const gap = unit ? vs * 0.12 : 0
      const x0 = w / 2 - (wv + gap + wu) / 2
      const y = h * 0.5
      odometer(sx, value, x0, y, { size: vs, at: 0.3, dur: 1.3, st: 0.1, fill: sx.b('hi', true) ? aiGrad(c, pal, x0, x0 + wv) : pal.fg, ko: sx.out(0, 3) })
      // 单位和数字底边对齐
      inText(sx, unit, x0 + wv + gap, y + (vs - us) * 0.36, { size: us, k: EZ.out(c01((sx.T - 1.0) / 0.8)), ko: sx.out(1, 3) })
      softText(sx, sx.s('kicker'), w / 2, y - vs * 0.82, { size: u * 2.7, weight: 600, at: 0, dur: 0.8, color: pal.mute, ls: 0.04, maxW: w * 0.84 })
      softText(sx, sx.s('caption'), w / 2, y + vs * 0.78, { size: u * 2.1, at: 1.4, color: pal.mute, maxW: w * 0.84 })
    }
  },
  {
    id: 'strike',
    cn: '划掉改写',
    note: '原来的说法先出来，一条线从左到右把它划掉、它变灰往上散去，新的词在原位从模糊里浮出（默认渐变色）：「熬一整夜 → 三分钟」',
    cat: 'text',
    sec: 4.5,
    still: 2.6,
    exit: 'self',
    params: [T('lead', '上面一行小字（空 = 不要）', '剪一条片'), T('old', '原来的说法（会被划掉）', '熬一整夜'), T('now', '换成', '三分钟'), B('hi', '新词用渐变色', 'look', true)],
    sounds: [
      { at: 0.1, sfx: 'swipe-text', gain: -18 },
      { at: 0.95, sfx: 'swipe', gain: -16 },
      { at: 1.7, sfx: 'reveal', gain: -14 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const y = h * 0.5
      let size = BIG(sx, 1.05)
      const old = sx.s('old')
      let wo = measureT(c, old, { size, weight: 700, ls: -0.01 })
      if (wo > MAXW(sx)) {
        size *= MAXW(sx) / wo
        wo = MAXW(sx)
      }
      const dimK = c01((sx.T - 0.9) / 0.5)
      const goK = p2in((sx.T - 1.45) / 0.45)
      inText(sx, old, w / 2, y, { size, k: EZ.out(c01((sx.T - 0.1) / 0.8)), ko: goK, fill: mix(pal.fg, pal.mute, dimK), align: 'center' })
      const ks = p3io((sx.T - 0.9) / 0.45)
      if (ks > 0.002 && goK < 0.998) {
        const x0 = w / 2 - wo / 2 - size * 0.06
        c.save()
        c.globalAlpha *= 1 - goK
        fillR(c, x0, y + size * 0.02 - size * 0.035 - goK * size * 0.16, (wo + size * 0.12) * ks, size * 0.07, size * 0.035, mix(pal.fg, pal.mute, dimK))
        c.restore()
      }
      const now = sx.s('now')
      words(sx, sx.b('hi', true) && !now.includes('**') ? `**${now}**` : now, w / 2, y, { size: size * 1.06, at: 1.65, st: 0.08, dur: 0.9, maxW: MAXW(sx), lines: 2 })
      softText(sx, sx.s('lead'), w / 2, y - size * 1.25, { size: u * 2.7, weight: 600, at: 0, dur: 0.8, color: pal.mute, ls: 0.04, maxW: w * 0.84 })
    }
  },
  {
    id: 'focus',
    cn: '逐字点亮',
    note: '一段话先整段淡淡地出来，再跟着旁白的速度一个字一个字点亮（官网滚动读字那种效果，点亮的速度按片段长度自动算），**词** 点亮后走渐变',
    cat: 'text',
    sec: 5,
    still: 4.2,
    build: 0.8,
    exit: 'self',
    params: [T('text', '一段话（/ 换行，**词** 点亮后渐变）', '不用再熬夜，不用再一帧一帧地找。**AI 会替你剪好**。'), R('size', '字号', 'look', 0.5, 1.3, 0.05, 0.78)],
    sounds: [{ at: 0.1, sfx: 'reveal', gain: -18 }],
    draw: (sx) => {
      const { c, w, h, pal } = sx
      const fit = fitLines(sx, sx.s('text'), { size: BIG(sx, sx.n('size', 0.78)), weight: 700, maxW: MAXW(sx, 0.95), lines: 4 })
      const size = fit.size
      const L = layoutText(sx, fit.text, w / 2, h * 0.48, { size, weight: 700, maxW: fit.maxW, lines: fit.lines, lh: 1.3, align: 'center', ls: -0.01 })
      const n = L.toks.length
      const appear = EZ.out(c01(sx.T / 0.7))
      const span = Math.max(1.2, sx.D - 1.6)
      const p = c01((sx.t - 0.45) / span) * (n + 1.5)
      const dim = pal.dark ? 0.24 : 0.17
      const grads = new Map<number, CanvasGradient>()
      for (const t of L.toks) {
        const ko = sx.out(t.i, n)
        if (ko >= 0.998) continue
        const lit = c01(p - t.i)
        const base = { weight: 700, ls: -0.01, dy: (1 - appear) * L.size * 0.1 - ko * L.size * 0.16, blur: (1 - appear) * L.size * 0.14 + ko * L.size * 0.09 }
        drawTok(sx, t, L.size, { ...base, fill: pal.fg, a: dim * appear * (1 - ko) * (1 - lit) })
        if (lit > 0.002) {
          let fill: string | CanvasGradient = pal.fg
          if (t.hi) {
            let g = grads.get(t.line)
            if (!g) {
              const row = L.rows[t.line]
              g = aiGrad(c, pal, row.x, row.x + Math.max(row.w, size * 2))
              grads.set(t.line, g)
            }
            fill = g
          }
          drawTok(sx, t, L.size, { ...base, fill, a: lit * appear * (1 - ko) })
        }
      }
    }
  },
  {
    id: 'versus',
    cn: '前后对比',
    note: '一条细线把画面分成两半（竖屏上下）：先出「过去」那一边，再出「现在」那一边（默认渐变色），过去那边跟着变灰退后',
    cat: 'text',
    sec: 5,
    still: 2.6,
    exit: 'self',
    params: [T('leftLabel', '左边（上面）小字', '过去'), T('left', '左边（上面）', '熬一整夜'), T('rightLabel', '右边（下面）小字', '现在'), T('right', '右边（下面）（**词** 渐变色）', '**三分钟**')],
    sounds: [
      { at: 0.12, sfx: 'whoosh-soft', gain: -16 },
      { at: 1.3, sfx: 'reveal', gain: -14 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const size = BIG(sx, 0.95)
      const P = sx.P
      const A = P ? { x: w / 2, y: h * 0.32 } : { x: w * 0.29, y: h * 0.5 }
      const Bp = P ? { x: w / 2, y: h * 0.66 } : { x: w * 0.71, y: h * 0.5 }
      const maxW = P ? w * 0.84 : w * 0.36
      const kd = EZ.out(c01((sx.T - 0.1) / 0.9))
      const kdo = sx.out(0, 1)
      c.save()
      c.globalAlpha *= 1 - kdo
      if (P) fillR(c, w / 2 - w * 0.25 * kd, h * 0.49, w * 0.5 * kd, Math.max(1, u * 0.1), 0, pal.hair)
      else fillR(c, w / 2, h * 0.5 - h * 0.17 * kd, Math.max(1, u * 0.1), h * 0.34 * kd, 0, pal.hair)
      c.restore()
      const dimK = EZ.out(c01((sx.T - 1.3) / 0.6))
      const lA = words(sx, sx.s('left'), A.x, A.y, { size, at: 0.15, st: 0.06, dur: 0.8, maxW, lines: 2, color: mix(pal.fg, pal.mute, dimK), a: 1 - 0.3 * dimK })
      const lB = words(sx, sx.s('right'), Bp.x, Bp.y, { size, at: 1.35, st: 0.07, dur: 0.9, maxW, lines: 2 })
      spaced(sx, sx.s('leftLabel'), A.x, lA.box.y - u * 2.8, { size: u * 2.3, weight: 600, ls: 0.25, color: pal.mute, a: EZ.out(c01((sx.T - 0.05) / 0.7)) * (1 - sx.out(0, 2)) })
      spaced(sx, sx.s('rightLabel'), Bp.x, lB.box.y - u * 2.8, { size: u * 2.3, weight: 600, ls: 0.25, color: pal.mute, a: EZ.out(c01((sx.T - 1.25) / 0.7)) * (1 - sx.out(1, 2)) })
    }
  },
  {
    id: 'zoom',
    cn: '穿过大字',
    note: '一个词（AI / 3 分钟…）大到占满画面中间，最后一秒镜头穿过去（字一路放大、变糊、淡掉），接下一段',
    cat: 'text',
    sec: 3,
    still: 1.3,
    exit: 'self',
    params: [T('text', '那个词', 'AI'), B('hi', '用渐变色', 'look', true), T('caption', '下面一行小字（空 = 不要）', '')],
    sounds: [
      { at: 0.1, sfx: 'whoosh-soft', gain: -14 },
      { at: -0.9, sfx: 'whoosh', gain: -12 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const text = sx.s('text').replace(/\*\*/g, '')
      if (!text) return
      let size = u * (sx.P ? 14 : 17)
      const tw = measureT(c, text, { size, weight: 800, ls: -0.02 })
      if (tw > w * 0.84) size *= (w * 0.84) / tw
      const kin = EZ.out(c01((sx.T - 0.1) / 1.1))
      const zk = c01((sx.t - (sx.D - 0.9)) / 0.9)
      const scale = lerp(0.86, 1, kin) * (1 + 0.04 * c01(sx.t / Math.max(1, sx.D))) * (1 + 7 * Math.pow(zk, 2.2))
      const blur = (1 - kin) * size * 0.12 + Math.pow(zk, 1.5) * size * 0.22
      const a = kin * (1 - Math.pow(zk, 1.6))
      const y = h * 0.48
      if (a > 0.003) {
        const ww = measureT(c, text, { size, weight: 800, ls: -0.02 })
        c.save()
        c.globalAlpha *= a
        if (blur > 0.35) c.filter = `blur(${blur.toFixed(1)}px)`
        c.translate(w / 2, y)
        c.scale(scale, scale)
        setF(c, size, 800, 'ui', -0.02)
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillStyle = sx.b('hi', true) ? aiGrad(c, pal, -ww / 2, ww / 2) : pal.fg
        c.fillText(text, 0, 0)
        c.restore()
      }
      const cap = sx.s('caption')
      if (cap) inText(sx, cap, w / 2, y + size * 0.78, { size: u * 2.2, weight: 500, k: EZ.out(c01((sx.T - 0.8) / 0.8)), ko: c01(zk * 2.5), fill: pal.mute, align: 'center', maxW: w * 0.8 })
    }
  },
  {
    id: 'end',
    cn: '落版',
    note: '收尾：标题逐字浮出（可在上面放一个图标），下面一行灰色小字，可加一颗反色胶囊按钮；发布会「现已上线。」那一下',
    cat: 'text',
    sec: 4.5,
    still: 2.0,
    exit: 'self',
    params: [
      Sel('icon', '标题上面的图标', 'look', 'none', [['none', '不要'], ...ICON_OPTIONS]),
      T('title', '大标题（/ 换行，**词** 渐变色）', '现已上线。'),
      T('sub', '下面一行小字（空 = 不要）', '剪辑高手9527 · Windows 版'),
      T('cta', '胶囊按钮（空 = 不要）', '')
    ],
    sounds: [{ at: 0.15, sfx: 'cinematic-hit', gain: -10 }],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const icon = sx.s('icon', 'none')
      const hasIcon = icon && icon !== 'none'
      const size = BIG(sx, 1.12)
      const L = words(sx, sx.s('title'), w / 2, h * (hasIcon ? 0.5 : 0.47), { size, at: 0.2, st: 0.08, dur: 1.0, blur: 0.2, maxW: MAXW(sx, 1.02), lines: 2 })
      if (hasIcon) {
        const ki = EZ.out(c01(sx.T / 0.9))
        const ko = sx.out(0, 3)
        c.save()
        c.globalAlpha *= ki * (1 - ko)
        const b = (1 - ki) * u * 1.2 + ko * u
        if (b > 0.35) c.filter = `blur(${b.toFixed(1)}px)`
        kIcon(c, icon, w / 2, L.box.y - size * 0.62 - ko * u, size * 0.66 * lerp(0.7, 1, ki), pal.fg, { lw: 1.8 })
        c.restore()
      }
      const subY = L.box.y + L.box.h + u * 2.8
      softText(sx, sx.s('sub'), w / 2, subY, { size: u * 2, at: 1.0, color: pal.mute, maxW: w * 0.84 })
      const cta = sx.s('cta')
      if (cta) {
        const kb = backOut(1.6)((sx.T - 1.3) / 0.6)
        const aa = c01((sx.T - 1.3) / 0.3) * (1 - sx.out(1, 2))
        if (aa > 0.003) {
          const fs = u * 2
          const bw = measureT(c, cta, { size: fs, weight: 600 }) + fs * 2.6
          const bh = fs * 2.5
          const by = subY + (sx.s('sub') ? u * 6 : u * 2)
          c.save()
          c.globalAlpha *= aa
          c.translate(w / 2, by)
          c.scale(lerp(0.6, 1, kb), lerp(0.6, 1, kb))
          fillR(c, -bw / 2, -bh / 2, bw, bh, bh / 2, pal.chip)
          setF(c, fs, 600, 'ui', 0.02)
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          c.fillStyle = pal.chipFg
          c.fillText(cta, 0, fs * 0.04)
          c.restore()
        }
      }
    }
  }
]
