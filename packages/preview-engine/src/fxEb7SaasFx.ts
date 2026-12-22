/**
 * 三维动效 风格6「SaaS 网页动效」· 转场与点缀（19 款）。
 *
 * 转场（tr-*，铺满整个画面，片段正中那一刻把画面整个盖住，换段藏在这里；一般 0.8–1.2 秒，压在两段的交界处）：
 * 玻璃擦除、穿越放大、圆形开幕、方格翻转、彩条横扫、百叶、柔光闪白、卡片变形、斜光切、渐变丝带。
 * 点缀（按区域放的小件）：光标点击、新品角标、下三分之一字条、章节进度、画面边框、闪光点缀、指示标注、庆祝彩屑、快捷键。
 */
import { R, Sel, T } from './fxWgKit'
import {
  EZ,
  H,
  TAU,
  al,
  c01,
  chip,
  circ,
  cursor,
  fillR,
  glass,
  glow,
  gradX,
  gradY,
  items,
  keycap,
  lerp,
  line,
  measureT,
  mix,
  ripple,
  rrect,
  strokeR,
  tx,
  type SaasDesign,
  type Sx
} from './fxEb7SaasKit'

/** 转场进度：0 → 0.5 盖上、0.5 → 1 揭开 */
const ph = (sx: Sx): number => c01(sx.t / Math.max(0.2, sx.D))
const TR_SEC = 1
const COLOR = Sel('fill', '盖住时的颜色', 'look', 'bg', [
  ['bg', '背景色'],
  ['accent', '主色'],
  ['white', '白']
])
function coverCol(sx: Sx): string {
  const f = sx.s('fill', 'bg')
  return f === 'accent' ? sx.pal.a1 : f === 'white' ? '#ffffff' : sx.pal.bg
}

export const FX_DESIGNS: SaasDesign[] = [
  {
    id: 'tr-glass',
    cn: '玻璃擦除',
    note: '一块带高光边的磨砂玻璃板从右往左扫过整屏（正中盖满），边缘拖着一道主色光',
    cat: 'fx',
    sec: TR_SEC,
    still: 0.5,
    role: 'tr',
    params: [COLOR, Sel('dir', '方向', 'transform', 'left', [['left', '从右往左'], ['right', '从左往右']])],
    sounds: [{ at: 0.45, sfx: 'whoosh-soft', gain: -14 }],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const p = ph(sx)
      const dir = sx.s('dir') === 'right' ? 1 : -1
      const e = EZ.io(p)
      const pw = w * 1.2
      const x = dir < 0 ? lerp(w, -pw, e) : lerp(-pw, w, e)
      c.save()
      fillR(c, x, -u, pw, h + u * 2, u * 3, al(coverCol(sx), 0.97))
      c.fillStyle = gradX(c, x, x + pw, ['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.02)', 'rgba(255,255,255,0.08)'])
      c.fillRect(x, 0, pw, h)
      const ex = dir < 0 ? x : x + pw
      glow(c, ex, h / 2, h * 0.5, pal.a1, 0.6)
      line(c, ex, 0, ex, h, al(mix(pal.a1, '#fff', 0.5), 0.9), Math.max(1.5, u * 0.3))
      c.restore()
    }
  },
  {
    id: 'tr-zoom',
    cn: '穿越放大',
    note: '画面中心冲出一圈放射速度线，越来越密，中间一团光放大到整屏（正中最亮），再迅速散开',
    cat: 'fx',
    sec: TR_SEC,
    still: 0.5,
    role: 'tr',
    params: [COLOR],
    sounds: [{ at: 0.42, sfx: 'zoom', gain: -14 }],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const p = ph(sx)
      const k = Math.sin(p * Math.PI)
      const cx = w / 2
      const cy = h / 2
      const R0 = Math.hypot(w, h)
      for (let i = 0; i < 90; i++) {
        const a = H(i, 1) * TAU
        const r0 = R0 * (0.1 + H(i, 2) * 0.3) * (1 - k * 0.6)
        const len = R0 * (0.15 + H(i, 3) * 0.4) * k
        c.beginPath()
        c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0)
        c.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len))
        c.strokeStyle = al(i % 3 ? '#ffffff' : pal.a1, 0.5 * k)
        c.lineWidth = Math.max(1, u * 0.2)
        c.stroke()
      }
      const cover = c01((k - 0.55) / 0.3)
      glow(c, cx, cy, R0 * 0.8 * k, pal.a1, 0.8 * k)
      c.fillStyle = al(coverCol(sx), cover)
      c.fillRect(0, 0, w, h)
    }
  },
  {
    id: 'tr-iris',
    cn: '圆形开幕',
    note: '一个带光边的圆从画面中间长大盖满整屏，然后圆心处开一个洞越开越大把下一段露出来',
    cat: 'fx',
    sec: TR_SEC,
    still: 0.5,
    role: 'tr',
    params: [COLOR, R('ox', '圆心左右（0–1）', 'transform', 0, 1, 0.01, 0.5), R('oy', '圆心上下（0–1）', 'transform', 0, 1, 0.01, 0.5)],
    sounds: [{ at: 0.4, sfx: 'whoosh-soft', gain: -14 }],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const p = ph(sx)
      const cx = w * sx.n('ox', 0.5)
      const cy = h * sx.n('oy', 0.5)
      const R0 = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) * 1.02
      const outer = p < 0.5 ? R0 * EZ.in(p * 2) : R0 * 1.1
      const inner = p < 0.5 ? 0 : R0 * EZ.out((p - 0.5) * 2)
      c.save()
      c.beginPath()
      c.arc(cx, cy, Math.max(0.1, outer), 0, TAU)
      if (inner > 0.5) c.arc(cx, cy, inner, 0, TAU, true)
      c.fillStyle = coverCol(sx)
      c.fill()
      const edge = p < 0.5 ? outer : inner
      if (edge > 1) {
        c.beginPath()
        c.arc(cx, cy, edge, 0, TAU)
        c.shadowColor = pal.a1
        c.shadowBlur = u * 3
        c.strokeStyle = al(mix(pal.a1, '#fff', 0.4), 0.9)
        c.lineWidth = Math.max(1.5, u * 0.3)
        c.stroke()
      }
      c.restore()
    }
  },
  {
    id: 'tr-tiles',
    cn: '方格翻转',
    note: '整屏分成一格格小方块，从左上往右下依次翻转出现盖满，再按同样的顺序翻走',
    cat: 'fx',
    sec: 1.1,
    still: 0.55,
    role: 'tr',
    params: [COLOR, R('cols', '列数', 'look', 4, 24, 1, 12)],
    sounds: [{ at: 0.2, sfx: 'swipe', gain: -16 }, { at: 0.65, sfx: 'swipe', gain: -16 }],
    draw: (sx) => {
      const { c, w, h, pal } = sx
      const p = ph(sx)
      const cols = Math.round(sx.n('cols', 12))
      const cs = w / cols
      const rows = Math.ceil(h / cs)
      const col = coverCol(sx)
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) {
          const d = (i / cols + j / rows) / 2
          const kin = EZ.out(c01((p - d * 0.35) / 0.15))
          const kout = EZ.in(c01((p - 0.5 - d * 0.35) / 0.15))
          const s = kin * (1 - kout)
          if (s <= 0.01) continue
          const x = i * cs + cs / 2
          const y = j * cs + cs / 2
          c.fillStyle = s < 0.95 ? mix(col, pal.a1, 0.4 * (1 - s)) : col
          c.fillRect(x - (cs * s) / 2 - 0.5, y - cs / 2 - 0.5, cs * s + 1, cs + 1)
        }
    }
  },
  {
    id: 'tr-bars',
    cn: '彩条横扫',
    note: '主色、第三色、辅色、背景色四条宽色带依次从一边扫到另一边（最后一条盖满），再同方向扫出',
    cat: 'fx',
    sec: 1.1,
    still: 0.55,
    role: 'tr',
    params: [Sel('dir', '方向', 'transform', 'left', [['left', '往左'], ['right', '往右'], ['up', '往上']])],
    sounds: [{ at: 0.4, sfx: 'whoosh-soft', gain: -14 }],
    draw: (sx) => {
      const { c, w, h, pal } = sx
      const p = ph(sx)
      const dir = sx.s('dir', 'left')
      const cols = [pal.a1, pal.a3, pal.a2, pal.bg]
      cols.forEach((col, i) => {
        const d = i * 0.07
        const a = EZ.io(c01((p - d) / 0.45))
        const b = EZ.io(c01((p - 0.5 - (0.21 - d)) / 0.45))
        const s = a - b
        if (s <= 0.002) return
        c.fillStyle = col
        if (dir === 'up') c.fillRect(0, h * (1 - a), w, h * s)
        else if (dir === 'right') c.fillRect(w * b, 0, w * s, h)
        else c.fillRect(w * (1 - a), 0, w * s, h)
      })
    }
  },
  {
    id: 'tr-blinds',
    cn: '百叶',
    note: '一条条横向百叶从细线展开成整屏，再收成细线消失（每条之间错开一点）',
    cat: 'fx',
    sec: TR_SEC,
    still: 0.5,
    role: 'tr',
    params: [COLOR, R('n', '条数', 'look', 3, 20, 1, 9)],
    sounds: [{ at: 0.4, sfx: 'swipe', gain: -16 }],
    draw: (sx) => {
      const { c, w, h, pal } = sx
      const p = ph(sx)
      const n = Math.round(sx.n('n', 9))
      const bh = h / n
      for (let i = 0; i < n; i++) {
        const d = (i / n) * 0.18
        const s = EZ.io(c01((p - d) / 0.32)) * (1 - EZ.io(c01((p - 0.5 - d) / 0.32)))
        if (s <= 0.002) continue
        c.fillStyle = coverCol(sx)
        c.fillRect(0, i * bh + (bh * (1 - s)) / 2 - 0.5, w, bh * s + 1)
        c.fillStyle = al(pal.a1, 0.6 * (1 - s))
        c.fillRect(0, i * bh + bh / 2 - 1, w, 2)
      }
    }
  },
  {
    id: 'tr-flash',
    cn: '柔光闪白',
    note: '一团柔和的光从画面中心亮起铺满整屏（白 / 主色），再慢慢退去，比硬切更柔和',
    cat: 'fx',
    sec: 0.8,
    still: 0.4,
    role: 'tr',
    params: [Sel('fill', '光的颜色', 'look', 'white', [['white', '白'], ['accent', '主色'], ['bg', '背景色']])],
    sounds: [{ at: 0.3, sfx: 'reveal', gain: -16 }],
    draw: (sx) => {
      const { c, w, h, pal } = sx
      const p = ph(sx)
      const k = Math.pow(Math.sin(p * Math.PI), 1.4)
      const col = sx.s('fill', 'white') === 'accent' ? pal.a1 : sx.s('fill') === 'bg' ? pal.bg : '#ffffff'
      glow(c, w / 2, h / 2, Math.hypot(w, h) * 0.8, col, k)
      c.fillStyle = al(col, c01((k - 0.6) / 0.35))
      c.fillRect(0, 0, w, h)
    }
  },
  {
    id: 'tr-morph',
    cn: '卡片变形',
    note: '画面中间一张小圆角玻璃卡迅速放大、圆角变小，变成整屏（像点开一张卡片进入详情页），再从中间缩没',
    cat: 'fx',
    sec: TR_SEC,
    still: 0.5,
    role: 'tr',
    params: [COLOR],
    sounds: [{ at: 0.4, sfx: 'whoosh-up', gain: -14 }],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const p = ph(sx)
      const g = p < 0.5 ? EZ.in(p * 2) : 1 - EZ.out((p - 0.5) * 2) * 1
      const s0 = Math.min(w, h) * 0.18
      const cw = lerp(s0 * 1.4, w * 1.04, g)
      const ch = lerp(s0, h * 1.04, g)
      const r = lerp(u * 3, 0, g)
      const a = p < 0.5 ? c01(p * 6) : c01((1 - p) * 4)
      c.save()
      c.globalAlpha *= a
      if (p >= 0.5) {
        c.fillStyle = al(coverCol(sx), c01(1 - (p - 0.5) * 3))
        c.fillRect(0, 0, w, h)
      }
      c.shadowColor = pal.shadow
      c.shadowBlur = u * 6
      fillR(c, w / 2 - cw / 2, h / 2 - ch / 2, cw, ch, r, gradY(c, h / 2 - ch / 2, h / 2 + ch / 2, [mix(coverCol(sx), pal.a1, 0.18), coverCol(sx)]))
      glow(c, w / 2, h / 2 - ch / 2, cw * 0.5, pal.a1, 0.25 * (1 - g))
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      strokeR(c, w / 2 - cw / 2, h / 2 - ch / 2, cw, ch, r, gradY(c, h / 2 - ch / 2, h / 2 + ch / 2, [al(mix(pal.a1, '#ffffff', 0.4), 0.9 * (1 - g) + 0.1), al(pal.a1, 0.15)]), Math.max(1, u * 0.2))
      c.restore()
    }
  },
  {
    id: 'tr-beam',
    cn: '斜光切',
    note: '一道很亮的斜向光束从左上切到右下，光束扫过的一侧被背景色盖住，整屏盖满后光束从另一边退出',
    cat: 'fx',
    sec: TR_SEC,
    still: 0.5,
    role: 'tr',
    params: [COLOR],
    sounds: [{ at: 0.35, sfx: 'light-sweep', gain: -14 }],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const p = ph(sx)
      const D0 = w + h
      const a = EZ.io(c01(p / 0.5))
      const b = EZ.io(c01((p - 0.5) / 0.5))
      const front = lerp(-h * 0.6, D0, a)
      const back = lerp(-h * 0.6, D0, b)
      c.save()
      c.beginPath()
      c.moveTo(back, 0)
      c.lineTo(front, 0)
      c.lineTo(front - h * 0.6, h)
      c.lineTo(back - h * 0.6, h)
      c.closePath()
      c.fillStyle = coverCol(sx)
      c.fill()
      for (const [x, s] of [
        [front, 1],
        [back, 0.7]
      ] as Array<[number, number]>) {
        if (x <= -h * 0.6 || x >= D0) continue
        c.beginPath()
        c.moveTo(x, 0)
        c.lineTo(x - h * 0.6, h)
        c.shadowColor = pal.a1
        c.shadowBlur = u * 4
        c.strokeStyle = al(mix(pal.a1, '#fff', 0.6), s)
        c.lineWidth = Math.max(2, u * 0.4)
        c.stroke()
      }
      c.restore()
    }
  },
  {
    id: 'tr-ribbon',
    cn: '渐变丝带',
    note: '一条宽大的主色 → 辅色渐变丝带像波浪一样卷过整个画面（正中盖满），尾巴带一层颗粒光',
    cat: 'fx',
    sec: 1.1,
    still: 0.55,
    role: 'tr',
    params: [],
    sounds: [{ at: 0.4, sfx: 'whoosh', gain: -14 }],
    draw: (sx) => {
      const { c, w, h, pal, t } = sx
      const p = ph(sx)
      const a = EZ.io(c01(p / 0.55))
      const b = EZ.io(c01((p - 0.45) / 0.55))
      const xf = lerp(-w * 0.3, w * 1.3, a)
      const xb = lerp(-w * 0.3, w * 1.3, b) - w * 0.3
      c.save()
      c.beginPath()
      const wave = (y: number): number => Math.sin(y / h * Math.PI * 2 + t * 6) * w * 0.06
      c.moveTo(xb + wave(0), 0)
      for (let y = 0; y <= h; y += h / 20) c.lineTo(xf + wave(y), y)
      for (let y = h; y >= 0; y -= h / 20) c.lineTo(xb + wave(y + h * 0.3), y)
      c.closePath()
      c.fillStyle = gradX(c, xb, xf, [pal.bg, pal.a2, pal.a3, pal.a1])
      c.fill()
      c.restore()
    }
  },
  {
    id: 'ov-cursor',
    cn: '光标点击',
    note: '一个 macOS 光标从画面外滑到指定位置、点一下（涟漪扩散），可带一个协作者名牌；叠在截图 / 实拍上指出要点的那个按钮',
    cat: 'fx',
    sec: 3,
    still: 1.4,
    role: 'ov',
    params: [R('px', '点击位置·左右（0–1）', 'transform', 0, 1, 0.01, 0.6), R('py', '点击位置·上下（0–1）', 'transform', 0, 1, 0.01, 0.55), R('at', '第几秒点下', 'anim', 0.3, 3, 0.05, 1), T('label', '名牌（空 = 不要）', '')],
    sounds: [{ at: 1, sfx: 'mouse-click', gain: -12 }],
    draw: (sx) => {
      const { u, pal } = sx
      const at = sx.n('at', 1)
      const tx0 = sx.w * sx.n('px', 0.6)
      const ty0 = sx.h * sx.n('py', 0.55)
      const f = EZ.io(c01(sx.T / Math.max(0.2, at)))
      const x = lerp(tx0 + sx.w * 0.25, tx0, f)
      const y = lerp(ty0 + sx.h * 0.3, ty0, f)
      const d = sx.T - at
      const press = Math.abs(d) < 0.14 ? 1 - Math.abs(d) / 0.14 : 0
      if (d >= 0 && d < 0.7) ripple(sx, tx0, ty0, d / 0.7)
      const label = sx.s('label')
      cursor(sx, x, y, { press, size: u * 4, label: label || undefined, color: label ? pal.a1 : undefined })
    }
  },
  {
    id: 'ov-badge',
    cn: '新品角标',
    note: '一枚带光泽的小徽章（NEW / BETA / 限时免费…）弹出来、轻轻旋转一下，表面有一道光扫过，可以放在任意角上',
    cat: 'fx',
    sec: 3,
    still: 1,
    role: 'ov',
    params: [T('text', '徽章上的字', 'NEW'), Sel('pos', '放在哪', 'transform', 'tr', [['tr', '右上'], ['tl', '左上'], ['br', '右下'], ['bl', '左下'], ['c', '正中']]), Sel('shape', '形状', 'look', 'pill', [['pill', '胶囊'], ['burst', '星形贴纸']])],
    sounds: [{ at: 0.1, sfx: 'pop', gain: -16 }, { at: 0.6, sfx: 'sparkle', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const pos = sx.s('pos', 'tr')
      const m = u * 8
      const x = pos === 'c' ? sx.w / 2 : pos.includes('l') ? m : sx.w - m
      const y = pos === 'c' ? sx.h / 2 : pos.includes('t') ? m * 0.8 : sx.h - m * 0.8
      const k = EZ.back(c01(sx.T / 0.5))
      if (k <= 0.01) return
      c.save()
      c.translate(x, y)
      c.scale(c01(k), c01(k))
      c.rotate((1 - c01(k)) * 0.6 - 0.08 + Math.sin(t * 2) * 0.02)
      const s = sx.s('text')
      if (sx.s('shape') === 'burst') {
        const R0 = u * 5
        c.beginPath()
        for (let i = 0; i < 28; i++) {
          const r = i % 2 ? R0 * 0.82 : R0
          const a = (i / 28) * TAU
          if (i) c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
          else c.moveTo(Math.cos(a) * r, Math.sin(a) * r)
        }
        c.closePath()
        c.fillStyle = gradY(c, -R0, R0, [mix(pal.a1, '#fff', 0.2), pal.a1])
        c.shadowColor = al(pal.a1, 0.6)
        c.shadowBlur = u * 2
        c.fill()
        c.shadowBlur = 0
        tx(c, s, 0, u * 0.1, { size: u * 2, weight: 850, color: '#fff', align: 'center', maxW: R0 * 1.5 })
      } else {
        const w = chip(sx, s, 0, 0, { size: u * 1.8, align: 'center', bg: pal.a1, color: '#fff', border: 'rgba(255,255,255,0.4)', weight: 800, shine: ((t * 0.5) % 1.5) / 1, padX: u * 1.6 })
        glow(c, 0, 0, w * 0.6, pal.a1, 0.3)
      }
      c.restore()
    }
  },
  {
    id: 'ov-lower',
    cn: '下三分之一字条',
    note: '左下角一张玻璃字条：左边一条主色竖线画出来，名字 + 身份 / 功能名 + 说明依次滑进来（介绍功能或嘉宾）',
    cat: 'fx',
    sec: 4,
    still: 1.2,
    role: 'ov',
    params: [T('title', '第一行', 'AI 智能字幕'), T('sub', '第二行', '识别准确率 98%，支持 30 种语言'), Sel('side', '在哪边', 'transform', 'left', [['left', '左下'], ['right', '右下'], ['center', '底部居中']]), R('lift', '离底边多高（0–0.5）', 'transform', 0, 0.5, 0.01, 0.12)],
    sounds: [{ at: 0.05, sfx: 'swipe', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const t1 = sx.s('title')
      const t2 = sx.s('sub')
      const w = Math.min(sx.w * 0.8, Math.max(measureT(c, t1, { size: u * 2.4, weight: 750 }), measureT(c, t2, { size: u * 1.6, weight: 500 })) + u * 6)
      const h = u * 9
      const side = sx.s('side', 'left')
      const x = side === 'right' ? sx.w - w - u * 5 : side === 'center' ? sx.w / 2 - w / 2 : u * 5
      const y = sx.h * (1 - sx.n('lift', 0.12)) - h
      const k = EZ.out(c01(sx.T / 0.6))
      c.save()
      c.globalAlpha *= k
      c.translate((1 - k) * (side === 'right' ? u * 6 : -u * 6), 0)
      glass(sx, x, y, w, h, u * 1.6, { strong: true })
      const lk = EZ.out(c01((sx.T - 0.1) / 0.5))
      fillR(c, x + u * 1.6, y + h / 2 - (h * 0.6 * lk) / 2, u * 0.45, h * 0.6 * lk, u * 0.2, gradY(c, y, y + h, [pal.a1, pal.a2]))
      c.save()
      rrect(c, x, y, w, h, u * 1.6)
      c.clip()
      const a1 = EZ.out(c01((sx.T - 0.2) / 0.5))
      const a2 = EZ.out(c01((sx.T - 0.35) / 0.5))
      tx(c, t1, x + u * 3.4, y + h * 0.36 + (1 - a1) * u * 2, { size: u * 2.4, weight: 750, color: pal.fg, a: a1, maxW: w - u * 5 })
      tx(c, t2, x + u * 3.4, y + h * 0.7 + (1 - a2) * u * 2, { size: u * 1.6, weight: 500, color: pal.fg2, a: a2, maxW: w - u * 5 })
      c.restore()
      c.restore()
    }
  },
  {
    id: 'ov-chapters',
    cn: '章节进度',
    note: '画面顶部一排细进度条（像 Stories 那样分段），当前段在走、走过的填满，上面一行小字写当前章节名，换章时名字滑一下',
    cat: 'fx',
    sec: 30,
    still: 6,
    role: 'ov',
    params: [T('marks', '每章从第几秒开始（/ 分开）', '0/6/12/18/24'), T('titles', '每章名字（/ 分开）', '开场/痛点/功能/数据/行动'), T('brand', '左上角品牌名（空 = 不要）', 'Acme')],
    sounds: [],
    draw: (sx) => {
      const { c, u, pal } = sx
      const marks = items(sx.s('marks')).map(Number).filter((n) => Number.isFinite(n))
      const titles = items(sx.s('titles'))
      if (!marks.length) return
      const n = marks.length
      const y = u * 3
      const x0 = u * 4
      const W0 = sx.w - u * 8
      const gap = u * 0.8
      const sw = (W0 - gap * (n - 1)) / n
      const k = EZ.out(c01(sx.T / 0.6))
      c.save()
      c.globalAlpha *= k
      let cur = 0
      marks.forEach((m, i) => {
        if (sx.t >= m) cur = i
      })
      marks.forEach((m, i) => {
        const end = marks[i + 1] ?? sx.D
        const p = c01((sx.t - m) / Math.max(0.1, end - m))
        const x = x0 + i * (sw + gap)
        fillR(c, x, y, sw, u * 0.5, u * 0.25, al(pal.fg, 0.18))
        if (p > 0) fillR(c, x, y, sw * p, u * 0.5, u * 0.25, i === cur ? gradX(c, x, x + sw, [pal.a1, pal.a2]) : al(pal.fg, 0.75))
      })
      const brand = sx.s('brand')
      let bx = x0
      if (brand) {
        fillR(c, x0, y + u * 2, u * 2.6, u * 2.6, u * 0.7, gradX(c, x0, x0 + u * 2.6, [pal.a1, pal.a2]))
        bx += u * 3.4 + tx(c, brand, x0 + u * 3.4, y + u * 3.3, { size: u * 1.6, weight: 750, color: pal.fg }) + u * 1.6
      }
      const since = sx.t - (marks[cur] ?? 0)
      const tk = EZ.out(c01(since / 0.5))
      tx(c, `${String(cur + 1).padStart(2, '0')} · ${titles[cur] ?? ''}`, bx + (1 - tk) * u * 2, y + u * 3.3, { size: u * 1.5, weight: 600, color: pal.fg2, a: tk })
      c.restore()
    }
  },
  {
    id: 'ov-frame',
    cn: '画面边框',
    note: '整个画面一圈细细的圆角描边 + 四角小十字刻度，左上角品牌名、右下角网址，很轻的暗角（让整片像一个统一的产品官网）',
    cat: 'fx',
    sec: 30,
    still: 2,
    role: 'ov',
    params: [T('brand', '左上角品牌名', 'Acme'), T('url', '右下角网址', 'acme.com')],
    sounds: [],
    draw: (sx) => {
      const { c, u, pal } = sx
      const k = EZ.out(c01(sx.T / 0.8))
      const m = u * 2.4
      c.save()
      c.globalAlpha *= k
      strokeR(c, m, m, sx.w - m * 2, sx.h - m * 2, u * 2, al(pal.fg, 0.12), 1)
      for (const [x, y] of [
        [m, m],
        [sx.w - m, m],
        [m, sx.h - m],
        [sx.w - m, sx.h - m]
      ]) {
        line(c, x - u, y, x + u, y, al(pal.fg, 0.5), 1)
        line(c, x, y - u, x, y + u, al(pal.fg, 0.5), 1)
      }
      const brand = sx.s('brand')
      if (brand) {
        fillR(c, m + u * 2, m + u * 2, u * 2.4, u * 2.4, u * 0.6, gradX(c, m, m + u * 4, [pal.a1, pal.a2]))
        tx(c, brand, m + u * 5.2, m + u * 3.2, { size: u * 1.5, weight: 750, color: pal.fg })
      }
      tx(c, sx.s('url'), sx.w - m - u * 2, sx.h - m - u * 2, { size: u * 1.35, weight: 550, color: pal.mute, align: 'right' })
      c.restore()
    }
  },
  {
    id: 'ov-sparkle',
    cn: '闪光点缀',
    note: '在指定位置周围几颗四角星闪光依次亮起、旋转、淡去，加一点点颗粒，强调「新」「好」「完成」',
    cat: 'fx',
    sec: 2.5,
    still: 0.8,
    role: 'ov',
    params: [R('px', '位置·左右（0–1）', 'transform', 0, 1, 0.01, 0.5), R('py', '位置·上下（0–1）', 'transform', 0, 1, 0.01, 0.4), R('spread', '散开范围（占短边）', 'look', 0.02, 0.5, 0.01, 0.16)],
    sounds: [{ at: 0.1, sfx: 'sparkle', gain: -16 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const cx = sx.w * sx.n('px', 0.5)
      const cy = sx.h * sx.n('py', 0.4)
      const R0 = sx.S * sx.n('spread', 0.16)
      for (let i = 0; i < 7; i++) {
        const at = i * 0.12
        const life = c01((sx.T - at) / 1.2)
        if (life <= 0 || life >= 1) continue
        const a = Math.sin(life * Math.PI)
        const ang = H(i, 1) * TAU
        const r = R0 * (0.3 + H(i, 2) * 0.7)
        const x = cx + Math.cos(ang) * r
        const y = cy + Math.sin(ang) * r
        const s = u * (1.2 + H(i, 3) * 2.2) * a
        glow(c, x, y, s * 3, i % 2 ? pal.a2 : pal.a1, 0.6 * a)
        c.save()
        c.translate(x, y)
        c.rotate(t * 2 + i)
        c.beginPath()
        for (let j = 0; j < 8; j++) {
          const rr = j % 2 ? s * 0.22 : s
          const aa = (j / 8) * TAU
          if (j) c.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr)
          else c.moveTo(Math.cos(aa) * rr, Math.sin(aa) * rr)
        }
        c.closePath()
        c.fillStyle = '#ffffff'
        c.fill()
        c.restore()
      }
      for (let i = 0; i < 20; i++) {
        const life = c01((sx.T - 0.1 - H(i, 5) * 0.6) / 1)
        if (life <= 0 || life >= 1) continue
        const ang = H(i, 6) * TAU
        const r = R0 * (0.2 + life * 1.1)
        circ(c, cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, u * 0.25 * (1 - life), al('#ffffff', 1 - life))
      }
    }
  },
  {
    id: 'ov-callout',
    cn: '指示标注',
    note: '一根细线从指定点（带脉冲圆点）弯着拉出去，末端一张小玻璃标签写着说明（叠在截图 / 实拍上点出某个按钮或功能）',
    cat: 'fx',
    sec: 3.5,
    still: 1.2,
    role: 'ov',
    params: [R('px', '指向的点·左右（0–1）', 'transform', 0, 1, 0.01, 0.4), R('py', '指向的点·上下（0–1）', 'transform', 0, 1, 0.01, 0.45), Sel('dir', '标签在哪边', 'transform', 'tr', [['tr', '右上'], ['tl', '左上'], ['br', '右下'], ['bl', '左下']]), T('text', '标签', '一键导出 4K'), T('icon', '标签图标（Tabler 图标名）', 'sparkles')],
    sounds: [{ at: 0.1, sfx: 'pop', gain: -18 }, { at: 0.5, sfx: 'swipe-text', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const px = sx.w * sx.n('px', 0.4)
      const py = sx.h * sx.n('py', 0.45)
      const dir = sx.s('dir', 'tr')
      const dx = dir.includes('r') ? 1 : -1
      const dy = dir.includes('t') ? -1 : 1
      const ex = px + dx * u * 14
      const ey = py + dy * u * 9
      const k0 = EZ.back(c01(sx.T / 0.4))
      const wave = (t * 0.9) % 1
      c.beginPath()
      c.arc(px, py, u * (1 + wave * 2.6), 0, TAU)
      c.strokeStyle = al(pal.a1, 0.7 * (1 - wave))
      c.lineWidth = Math.max(1, u * 0.2)
      c.stroke()
      circ(c, px, py, u * 0.9 * c01(k0), pal.a1)
      circ(c, px, py, u * 0.35 * c01(k0), '#fff')
      const lk = EZ.io(c01((sx.T - 0.2) / 0.4))
      if (lk > 0) {
        c.beginPath()
        c.moveTo(px, py)
        const mx = lerp(px, px + dx * u * 6, lk)
        const my = lerp(py, ey, lk)
        c.lineTo(mx, my)
        if (lk >= 1) c.lineTo(ex, ey)
        c.strokeStyle = al(pal.a1, 0.85)
        c.lineWidth = Math.max(1.2, u * 0.2)
        c.stroke()
      }
      const tk = EZ.back(c01((sx.T - 0.5) / 0.45))
      if (tk > 0.01) {
        c.save()
        c.translate(ex, ey)
        c.scale(c01(tk), c01(tk))
        chip(sx, sx.s('text'), 0, 0, { size: u * 1.8, align: dx > 0 ? 'left' : 'right', icon: sx.s('icon', 'sparkles'), color: pal.fg, bg: pal.dark ? 'rgba(18,20,30,0.95)' : '#fff' })
        c.restore()
      }
    }
  },
  {
    id: 'ov-confetti',
    cn: '庆祝彩屑',
    note: '一阵细碎的彩色纸屑（主色 / 辅色 / 第三色 / 金）从画面中间偏下炸开往上飞、再飘落（成功、上线、达成目标）',
    cat: 'fx',
    sec: 3,
    still: 0.7,
    role: 'ov',
    params: [R('px', '炸开位置·左右（0–1）', 'transform', 0, 1, 0.01, 0.5), R('py', '炸开位置·上下（0–1）', 'transform', 0, 1, 0.01, 0.6), R('count', '数量', 'look', 20, 200, 5, 90)],
    sounds: [{ at: 0.05, sfx: 'ta-da', gain: -16 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const n = Math.round(sx.n('count', 90))
      const cx = sx.w * sx.n('px', 0.5)
      const cy = sx.h * sx.n('py', 0.6)
      const cols = [pal.a1, pal.a2, pal.a3, '#fbbf24', '#ffffff']
      const T0 = sx.T
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (H(i, 1) - 0.5) * 2.4
        const v = sx.S * (0.6 + H(i, 2) * 0.9)
        const x = cx + Math.cos(a) * v * T0 * 0.9 + Math.sin(T0 * 4 + i) * u
        const y = cy + Math.sin(a) * v * T0 * 0.9 + 0.5 * sx.S * 1.6 * T0 * T0
        const life = c01(1 - T0 / 2.8)
        if (life <= 0) continue
        c.save()
        c.translate(x, y)
        c.rotate(T0 * (4 + H(i, 3) * 6) + i)
        c.scale(1, Math.cos(T0 * 8 + i))
        c.globalAlpha *= life
        c.fillStyle = cols[i % cols.length]
        c.fillRect(-u * 0.5, -u * 0.25, u * (0.8 + H(i, 4) * 0.6), u * 0.5)
        c.restore()
      }
    }
  },
  {
    id: 'ov-keys',
    cn: '快捷键',
    note: '画面下方（或指定位置）几个键帽一个个弹出、依次按下去（⌘ + K、Ctrl + Enter…），适合讲快捷操作',
    cat: 'fx',
    sec: 3,
    still: 1.4,
    role: 'ov',
    params: [T('keys', '键（/ 分开）', '⌘/Shift/E'), T('label', '键帽旁边的说明（空 = 不要）', '一键导出'), R('py', '高度（0–1）', 'transform', 0, 1, 0.01, 0.8)],
    sounds: [{ at: 0.6, sfx: 'click', gain: -14 }, { at: 0.75, sfx: 'click', gain: -14 }, { at: 0.9, sfx: 'click', gain: -14 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const keys = items(sx.s('keys')).slice(0, 4)
      const label = sx.s('label')
      const ks = u * 3
      const y = sx.h * sx.n('py', 0.8)
      const ws = keys.map((k) => Math.max(ks * 1.8, measureT(c, k, { size: ks, weight: 600 }) + ks))
      const plus = u * 3
      const lw = label ? measureT(c, label, { size: u * 2.2, weight: 650 }) + u * 3 : 0
      const total = ws.reduce((a, b) => a + b, 0) + plus * (keys.length - 1) + lw
      let x = sx.w / 2 - total / 2
      keys.forEach((k, i) => {
        const a = EZ.back(c01((sx.T - i * 0.12) / 0.4))
        const press = c01((sx.T - 0.6 - i * 0.15) / 0.06) * (1 - c01((sx.T - 0.75 - i * 0.15) / 0.15))
        c.save()
        c.translate(x + ws[i] / 2, y)
        c.scale(c01(a), c01(a))
        keycap(sx, k, -ws[i] / 2, 0, ks, 1, press)
        c.restore()
        x += ws[i]
        if (i < keys.length - 1) {
          tx(c, '+', x + plus / 2, y, { size: u * 2.2, weight: 600, color: pal.mute, align: 'center', a: c01(a) })
          x += plus
        }
      })
      if (label) tx(c, label, x + u * 3, y, { size: u * 2.2, weight: 650, color: pal.fg, a: sx.k(0.5, 0.5) })
    }
  }
]
