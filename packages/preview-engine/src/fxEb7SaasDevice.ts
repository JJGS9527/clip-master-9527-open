/**
 * 三维动效 风格6「SaaS 网页动效」· 设备展示类（10 款）：放自己的产品截图（图片参数 img1…），不放就画通用界面。
 * 笔记本开盖、手机悬浮、浏览器侧转、局部聚焦放大、长图滚动、多设备组合、编号标注、前后滑杆对比、斜视截图墙、光标操作演示。
 */
import { I, R, Sel, T } from './fxWgKit'
import {
  EZ,
  TAU,
  al,
  c01,
  chip,
  circ,
  coverImg,
  cursor,
  cursorAt,
  fillR,
  glass,
  glow,
  gradX,
  gradY,
  ico,
  items,
  lerp,
  line,
  numsOf,
  ripple,
  rrect,
  strokeR,
  tilted,
  tx,
  windowFrame,
  type Box,
  type Ctx,
  type SaasDesign,
  type Sx
} from './fxEb7SaasKit'
import { SCREEN_KINDS, mockScreen, screen, spotlight } from './fxEb7SaasScreens'
import { onCtx } from './fxEb7SaasUiKit'

const IMG = (n = 1, label = '产品截图'): ReturnType<typeof I> => I(`img${n}`, `${label}（不放 = 画通用界面）`)
const SCREEN = (def: string): ReturnType<typeof Sel> => Sel('screen', '没放截图时画哪种界面', 'look', def, SCREEN_KINDS)

/** 笔记本：屏幕框 + 底座，返回屏幕内容区（在当前坐标里） */
function laptop(sx: Sx, c: Ctx, x: number, y: number, w: number, open: number, imgKey: string, kind: string, T: number): Box {
  const s = onCtx(sx, c)
  const sh = w * 0.62
  const bez = w * 0.022
  const hingeY = y + sh
  const lid = Math.max(0.02, open)
  c.save()
  c.translate(0, hingeY)
  c.scale(1, lid)
  c.translate(0, -hingeY)
  fillR(c, x, y, w, sh, w * 0.025, '#0b0c10')
  strokeR(c, x, y, w, sh, w * 0.025, 'rgba(255,255,255,0.18)', Math.max(1, w * 0.0025))
  const scr: Box = { x: x + bez, y: y + bez, w: w - bez * 2, h: sh - bez * 1.6 }
  screen(s, imgKey, scr, kind, T, 0)
  c.fillStyle = gradX(c, scr.x, scr.x + scr.w, ['rgba(255,255,255,0.06)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0.03)'])
  c.fillRect(scr.x, scr.y, scr.w, scr.h)
  circ(c, x + w / 2, y + bez * 0.5, bez * 0.18, '#22252e')
  c.restore()
  const bw = w * 1.14
  const bh = w * 0.035
  c.beginPath()
  c.moveTo(x - (bw - w) / 2, hingeY)
  c.lineTo(x + w + (bw - w) / 2, hingeY)
  c.lineTo(x + w + (bw - w) / 2 - bh * 0.6, hingeY + bh)
  c.lineTo(x - (bw - w) / 2 + bh * 0.6, hingeY + bh)
  c.closePath()
  c.fillStyle = gradY(c, hingeY, hingeY + bh, ['#c9ccd6', '#6d717d'])
  c.fill()
  fillR(c, x + w * 0.42, hingeY, w * 0.16, bh * 0.35, bh * 0.2, '#9aa0ad')
  return { x: scr.x, y: hingeY - (hingeY - scr.y) * lid, w: scr.w, h: scr.h * lid }
}

/** 手机：机身 + 灵动岛，返回屏幕区 */
function phone(sx: Sx, c: Ctx, x: number, y: number, w: number, imgKey: string, kind: string, T: number): Box {
  const s = onCtx(sx, c)
  const h = w * 2.05
  const r = w * 0.16
  c.save()
  c.shadowColor = 'rgba(0,0,0,0.5)'
  c.shadowBlur = w * 0.12
  c.shadowOffsetY = w * 0.05
  fillR(c, x, y, w, h, r, '#111216')
  c.restore()
  strokeR(c, x, y, w, h, r, gradY(c, y, y + h, ['rgba(255,255,255,0.4)', 'rgba(255,255,255,0.08)']), Math.max(1, w * 0.012))
  const bez = w * 0.04
  const scr: Box = { x: x + bez, y: y + bez, w: w - bez * 2, h: h - bez * 2 }
  c.save()
  rrect(c, scr.x, scr.y, scr.w, scr.h, r - bez)
  c.clip()
  screen(s, imgKey, scr, kind, T, 0)
  c.restore()
  fillR(c, x + w / 2 - w * 0.16, y + bez + w * 0.03, w * 0.32, w * 0.09, w * 0.045, '#000')
  return scr
}

export const DEVICE_DESIGNS: SaasDesign[] = [
  {
    id: 'laptop',
    cn: '笔记本开盖',
    note: '一台笔记本从下面升起，屏幕盖子从合上慢慢打开、亮起来（屏幕里是截图或通用界面），落在一团主色光上，之后轻轻浮着',
    cat: 'device',
    sec: 5.5,
    still: 2.2,
    params: [IMG(), SCREEN('dashboard'), T('caption', '下面一行字（空 = 不要）', '')],
    sounds: [{ at: 0.1, sfx: 'whoosh-up', gain: -16 }, { at: 0.9, sfx: 'reveal', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const w = Math.min(sx.w * (sx.P ? 0.86 : 0.62), sx.h * 0.95)
      const x = sx.w / 2 - w / 2
      const k = EZ.out(c01(sx.T / 1))
      const open = EZ.out(c01((sx.T - 0.3) / 1.2))
      const y = sx.h * (sx.s('caption') ? 0.44 : 0.5) - w * 0.32 + (1 - k) * u * 10 + Math.sin(t * 0.9) * u * 0.3
      glow(c, sx.w / 2, y + w * 0.62, w * 0.8, pal.a1, 0.35 * k)
      c.save()
      c.globalAlpha *= c01(k * 1.5)
      const scr = laptop(sx, c, x, y, w, open, 'img1', sx.s('screen', 'dashboard'), sx.T - 1)
      if (open > 0.1 && open < 1) {
        c.save()
        c.globalAlpha *= (1 - open) * 0.6
        c.fillStyle = '#fff'
        c.fillRect(scr.x, scr.y, scr.w, scr.h)
        c.restore()
      }
      c.restore()
      tx(c, sx.s('caption'), sx.w / 2, y + w * 0.62 + u * 6, { size: u * 2.4, weight: 650, color: pal.fg, align: 'center', a: sx.k(1.2, 0.6), maxW: sx.w * 0.86 })
    }
  },
  {
    id: 'phone',
    cn: '手机悬浮',
    note: '一部手机斜着从下方旋转升起、转正，然后一直轻轻上下浮动、微微摆动，背后一团光、两侧漂着两张小卡片（可关）',
    cat: 'device',
    sec: 5.5,
    still: 1.8,
    params: [IMG(1, '手机截图'), SCREEN('mobile'), T('cards', '两侧小卡片（/ 分开，空 = 不要）', '已导出 · 4K/AI 字幕 · 完成')],
    sounds: [{ at: 0.1, sfx: 'whoosh-up', gain: -16 }, { at: 1.1, sfx: 'pop', gain: -20 }, { at: 1.3, sfx: 'pop', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const w = Math.min(sx.w * (sx.P ? 0.44 : 0.2), sx.h * 0.36)
      const h = w * 2.05
      const k = EZ.out(c01(sx.T / 1.1))
      const cx = sx.w / 2
      const cy = sx.h / 2 + (1 - k) * u * 14 + Math.sin(t * 1.1) * u * 0.6
      glow(c, cx, cy, h * 0.8, pal.a1, 0.35 * k)
      glow(c, cx + w * 0.6, cy + h * 0.2, h * 0.5, pal.a2, 0.2 * k)
      c.save()
      c.globalAlpha *= c01(k * 1.5)
      c.translate(cx, cy)
      c.rotate((1 - k) * 0.35 + Math.sin(t * 0.7) * 0.015)
      phone(sx, c, -w / 2, -h / 2, w, 'img1', sx.s('screen', 'mobile'), sx.T - 0.8)
      c.restore()
      items(sx.s('cards')).slice(0, 2).forEach((s, i) => {
        const kk = EZ.back(c01((sx.T - 1.1 - i * 0.2) / 0.5))
        if (kk <= 0.01) return
        const side = i ? 1 : -1
        const bx = cx + side * (w * 0.5 + u * 4) + Math.sin(t * 1.3 + i) * u * 0.5
        const by = cy + (i ? h * 0.18 : -h * 0.22)
        const bw = u * 22
        c.save()
        c.translate(bx, by)
        c.scale(c01(kk), c01(kk))
        glass(sx, side < 0 ? -bw : 0, -u * 3, bw, u * 6, u * 1.6, { strong: true })
        circ(c, (side < 0 ? -bw : 0) + u * 3, 0, u * 1.4, al(i ? pal.ok : pal.a1, 0.2))
        ico(c, i ? 'circle-check' : 'download', (side < 0 ? -bw : 0) + u * 3, 0, u * 1.8, i ? pal.ok : pal.a1, { lw: 2 })
        tx(c, s, (side < 0 ? -bw : 0) + u * 5.4, 0, { size: u * 1.6, weight: 650, color: pal.fg, maxW: bw - u * 7 })
        c.restore()
      })
    }
  },
  {
    id: 'browsertilt',
    cn: '浏览器侧转',
    note: '浏览器窗口从侧面（绕竖轴转 30°）转到正面，像 3D 展台；窗口里的长截图顺势往下滚一段',
    cat: 'device',
    sec: 5.5,
    still: 2.4,
    params: [IMG(), SCREEN('landing'), T('url', '网址', 'acme.com'), Sel('from', '从哪边转进来', 'transform', 'right', [['right', '右侧'], ['left', '左侧']])],
    sounds: [{ at: 0.1, sfx: 'whoosh-soft', gain: -16 }, { at: 1.4, sfx: 'scroll', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const ar = sx.P ? 0.72 : 1.6
      let w = sx.w * (sx.P ? 0.86 : 0.74)
      let h = w / ar
      if (h > sx.h * 0.8) {
        h = sx.h * 0.8
        w = h * ar
      }
      const k = EZ.out(c01(sx.T / 1.4))
      const dir = sx.s('from') === 'left' ? -1 : 1
      const rot = dir * 0.55 * (1 - k)
      glow(c, sx.w / 2, sx.h / 2 + h * 0.3, w * 0.7, pal.a1, 0.3 * k)
      c.save()
      c.globalAlpha *= c01(k * 1.6)
      tilted(sx, 'browsertilt', w, h, sx.w / 2 + dir * (1 - k) * u * 10, sx.h / 2, lerp(0.88, 1, k), 0, rot, (g) => {
        const s = onCtx(sx, g)
        const inner = windowFrame(s, 0, 0, w, h, { kind: 'browser', url: sx.s('url') })
        const pic = sx.pic('img1')
        g.save()
        g.beginPath()
        g.rect(inner.x, inner.y, inner.w, inner.h)
        g.clip()
        const scroll = EZ.io(c01((sx.T - 1.4) / 1.6))
        if (pic) {
          const sc = inner.w / pic.width
          const ph = pic.height * sc
          const off = Math.max(0, ph - inner.h) * scroll * 0.6
          g.drawImage(pic.image, inner.x, inner.y - off, inner.w, ph)
        } else mockScreen(s, sx.s('screen', 'landing'), { x: inner.x, y: inner.y - inner.h * 0.35 * scroll, w: inner.w, h: inner.h * 1.35 }, sx.T - 0.6)
        g.restore()
      })
      c.restore()
    }
  },
  {
    id: 'zoomfocus',
    cn: '局部聚焦放大',
    note: '先完整展示一张截图，然后镜头推近到指定区域（其余压暗、那块描边发光），旁边弹出一个说明标签；推近位置用 fx / fy / fw / fh 设',
    cat: 'device',
    sec: 6,
    still: 3,
    params: [IMG(), SCREEN('dashboard'), R('fx', '聚焦区左边（0–1）', 'transform', 0, 1, 0.01, 0.22), R('fy', '聚焦区上边（0–1）', 'transform', 0, 1, 0.01, 0.12), R('fw', '聚焦区宽（0–1）', 'transform', 0.05, 1, 0.01, 0.45), R('fh', '聚焦区高（0–1）', 'transform', 0.05, 1, 0.01, 0.3), T('label', '说明标签', '实时收入：一眼看清每天的变化'), R('zoom', '推近倍数', 'transform', 1, 3, 0.05, 1.7)],
    sounds: [{ at: 0.1, sfx: 'whoosh-soft', gain: -18 }, { at: 1.2, sfx: 'zoom', gain: -16 }, { at: 2.1, sfx: 'pop', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const ar = 16 / 10
      let w = sx.w * (sx.P ? 0.92 : 0.76)
      let h = w / ar
      if (h > sx.h * 0.8) {
        h = sx.h * 0.8
        w = h * ar
      }
      const b: Box = { x: sx.w / 2 - w / 2, y: sx.h / 2 - h / 2, w, h }
      const k0 = EZ.out(c01(sx.T / 0.7))
      const z = EZ.io(c01((sx.T - 1.1) / 1))
      const zoom = lerp(1, sx.n('zoom', 1.7), z)
      const inner0 = { x: b.x, y: b.y + h * 0.065, w, h: h * 0.935 }
      const fb: Box = { x: inner0.x + inner0.w * sx.n('fx', 0.22), y: inner0.y + inner0.h * sx.n('fy', 0.12), w: inner0.w * sx.n('fw', 0.45), h: inner0.h * sx.n('fh', 0.3) }
      const fcx = fb.x + fb.w / 2
      const fcy = fb.y + fb.h / 2
      c.save()
      c.globalAlpha *= k0
      c.translate(sx.w / 2, sx.h / 2)
      c.scale(zoom, zoom)
      c.translate(-lerp(sx.w / 2, fcx, z), -lerp(sx.h / 2, fcy, z))
      const inner = windowFrame(sx, b.x, b.y, b.w, b.h, { kind: 'mac', title: '' })
      screen(sx, 'img1', inner, sx.s('screen', 'dashboard'), sx.T - 0.3)
      spotlight(sx, { x: fb.x - u * 0.5, y: fb.y - u * 0.5, w: fb.w + u, h: fb.h + u }, u * 0.8, EZ.out(c01((sx.T - 1.6) / 0.5)))
      c.restore()
      const lk = EZ.back(c01((sx.T - 2.1) / 0.45))
      if (lk > 0.01) {
        const lab = sx.s('label')
        const lx = sx.w / 2 + (fb.w * zoom) / 2 * 0.2
        const ly = sx.h / 2 + (fb.h * zoom) / 2 + u * 4
        c.save()
        c.translate(Math.min(sx.w - u * 30, lx), Math.min(sx.h - u * 4, ly))
        c.scale(c01(lk), c01(lk))
        chip(sx, lab, 0, 0, { size: u * 1.9, icon: 'sparkles', color: pal.fg, bg: pal.dark ? 'rgba(20,22,34,0.95)' : '#fff' })
        c.restore()
      }
    }
  },
  {
    id: 'longscroll',
    cn: '长图滚动',
    note: '手机（或浏览器）里放一张长截图，自动平滑地往下滚到底（滚动条跟着走），适合展示整页官网 / 长文案 / 电商详情页',
    cat: 'device',
    sec: 6,
    still: 2.5,
    // 手机框没放截图时固定画手机界面，「画哪种界面」只管浏览器框（参数体检 12-01）
    params: [IMG(1, '长截图'), { ...SCREEN('landing'), when: [{ key: 'frame', is: ['browser'] }] }, Sel('frame', '用什么框', 'look', 'phone', [['phone', '手机'], ['browser', '浏览器']])],
    sounds: [{ at: 0.1, sfx: 'whoosh-up', gain: -18 }, { at: 0.9, sfx: 'scroll', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const k = EZ.out(c01(sx.T / 0.9))
      const scroll = EZ.io(c01((sx.T - 0.8) / Math.max(1.5, sx.D - 1.6)))
      const pic = sx.pic('img1')
      const isPhone = sx.s('frame', 'phone') === 'phone'
      c.save()
      c.globalAlpha *= k
      c.translate(0, (1 - k) * u * 8)
      let scr: Box
      if (isPhone) {
        const w = Math.min(sx.w * (sx.P ? 0.5 : 0.24), sx.h * 0.4)
        const h = w * 2.05
        glow(c, sx.w / 2, sx.h / 2, h * 0.7, pal.a1, 0.3)
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.5)'
        c.shadowBlur = w * 0.12
        fillR(c, sx.w / 2 - w / 2, sx.h / 2 - h / 2, w, h, w * 0.16, '#111216')
        c.restore()
        strokeR(c, sx.w / 2 - w / 2, sx.h / 2 - h / 2, w, h, w * 0.16, 'rgba(255,255,255,0.3)', Math.max(1, w * 0.012))
        const bez = w * 0.04
        scr = { x: sx.w / 2 - w / 2 + bez, y: sx.h / 2 - h / 2 + bez, w: w - bez * 2, h: h - bez * 2 }
      } else {
        const w = Math.min(sx.w * 0.7, sx.h * 0.8 * 1.5)
        const h = w / 1.5
        glow(c, sx.w / 2, sx.h / 2, w * 0.6, pal.a1, 0.25)
        scr = windowFrame(sx, sx.w / 2 - w / 2, sx.h / 2 - h / 2, w, h, { kind: 'browser', url: 'acme.com' })
      }
      c.save()
      rrect(c, scr.x, scr.y, scr.w, scr.h, isPhone ? scr.w * 0.12 : 0)
      c.clip()
      let frac = 0.25
      if (pic) {
        const ph = pic.height * (scr.w / pic.width)
        const off = Math.max(0, ph - scr.h) * scroll
        frac = Math.min(1, scr.h / Math.max(1, ph))
        c.drawImage(pic.image, scr.x, scr.y - off, scr.w, ph)
      } else {
        const long = scr.h * 3
        mockScreen(sx, isPhone ? 'mobile' : sx.s('screen', 'landing'), { x: scr.x, y: scr.y - (long - scr.h) * scroll, w: scr.w, h: scr.h }, sx.T)
        mockScreen(sx, isPhone ? 'mobile' : 'dashboard', { x: scr.x, y: scr.y + scr.h - (long - scr.h) * scroll, w: scr.w, h: scr.h }, sx.T - 1)
        mockScreen(sx, isPhone ? 'mobile' : 'analytics', { x: scr.x, y: scr.y + scr.h * 2 - (long - scr.h) * scroll, w: scr.w, h: scr.h }, sx.T)
        frac = 1 / 3
      }
      const th = scr.h * frac
      fillR(c, scr.x + scr.w - u * 0.9, scr.y + (scr.h - th) * scroll, u * 0.5, th, u * 0.25, al(pal.fg, 0.35 * (0.5 + 0.5 * Math.sin(t * 3))))
      c.restore()
      c.restore()
    }
  },
  {
    id: 'multidevice',
    cn: '多设备组合',
    note: '笔记本在中间、平板在左后、手机在右前，依次从下面升起落位（各自显示截图或不同的通用界面），一起轻轻浮动——「全平台可用」',
    cat: 'device',
    sec: 6,
    still: 2.6,
    params: [IMG(1, '笔记本截图'), IMG(2, '平板截图'), IMG(3, '手机截图'), T('caption', '下面的字（空 = 不要）', '电脑、平板、手机，随时随地接着剪')],
    sounds: [{ at: 0.1, sfx: 'whoosh-up', gain: -18 }, { at: 0.5, sfx: 'whoosh-up', gain: -20 }, { at: 0.9, sfx: 'whoosh-up', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const P = sx.P
      const lw = Math.min(sx.w * (P ? 0.8 : 0.5), sx.h * 0.85)
      const cy = sx.h * (sx.s('caption') ? 0.44 : 0.5)
      glow(c, sx.w / 2, cy + lw * 0.2, lw, pal.a1, 0.3 * sx.k(0, 1))
      const kT = EZ.out(c01((sx.T - 0.4) / 1))
      if (kT > 0.01) {
        const tw = lw * 0.5
        const th = tw * 0.75
        const tx0 = sx.w / 2 - lw * 0.62 - tw * (P ? 0 : 0.2)
        const ty0 = cy - th * 0.6 + (1 - kT) * u * 10 + Math.sin(t * 0.8 + 1) * u * 0.4
        c.save()
        c.globalAlpha *= kT * 0.95
        fillR(c, tx0, ty0, tw, th, tw * 0.05, '#0f1014')
        strokeR(c, tx0, ty0, tw, th, tw * 0.05, 'rgba(255,255,255,0.22)', 1)
        const ts: Box = { x: tx0 + tw * 0.035, y: ty0 + tw * 0.035, w: tw * 0.93, h: th - tw * 0.07 }
        c.save()
        rrect(c, ts.x, ts.y, ts.w, ts.h, tw * 0.025)
        c.clip()
        screen(sx, 'img2', ts, 'docs', sx.T - 0.6)
        c.restore()
        c.restore()
      }
      const kL = EZ.out(c01(sx.T / 1))
      c.save()
      c.globalAlpha *= kL
      laptop(sx, c, sx.w / 2 - lw / 2, cy - lw * 0.38 + (1 - kL) * u * 10 + Math.sin(t * 0.9) * u * 0.3, lw, 1, 'img1', 'editor', sx.T - 0.3)
      c.restore()
      const kP = EZ.out(c01((sx.T - 0.8) / 1))
      if (kP > 0.01) {
        const pw = lw * 0.2
        c.save()
        c.globalAlpha *= kP
        phone(sx, c, sx.w / 2 + lw * 0.42, cy - pw * 0.6 + (1 - kP) * u * 10 + Math.sin(t * 1.1 + 2) * u * 0.5, pw, 'img3', 'mobile', sx.T - 1)
        c.restore()
      }
      tx(c, sx.s('caption'), sx.w / 2, cy + lw * 0.36 + u * 4, { size: u * 2.3, weight: 650, color: pal.fg, align: 'center', a: sx.k(1.3, 0.6), maxW: sx.w * 0.86 })
    }
  },
  {
    id: 'hotspots',
    cn: '编号标注',
    note: '一张截图上依次冒出几个带编号的脉冲圆点，每个圆点拉出一根引线连到旁边的说明卡（横屏在左右两侧、竖屏在下面）',
    cat: 'device',
    sec: 6.5,
    still: 3.6,
    params: [IMG(), SCREEN('editor'), T('points', '标注点位置（/ 分开，每个「x,y」，0–1）', '0.2,0.25/0.62,0.42/0.4,0.8'), T('labels', '说明（/ 分开，和点一一对应）', '素材库：所有素材一处管理/实时预览：改了马上看到/智能时间轴：AI 自动排好片段')],
    sounds: [{ at: 0.1, sfx: 'whoosh-soft', gain: -18 }, { at: 0.9, sfx: 'pop', gain: -18 }, { at: 1.6, sfx: 'pop', gain: -18 }, { at: 2.3, sfx: 'pop', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const P = sx.P
      const ar = 16 / 10
      let w = P ? sx.w * 0.9 : sx.w * 0.56
      let h = w / ar
      if (h > sx.h * (P ? 0.4 : 0.76)) {
        h = sx.h * (P ? 0.4 : 0.76)
        w = h * ar
      }
      const b: Box = { x: sx.w / 2 - w / 2, y: P ? sx.h * 0.08 : sx.h / 2 - h / 2, w, h }
      const k0 = EZ.out(c01(sx.T / 0.7))
      c.save()
      c.globalAlpha *= k0
      const inner = windowFrame(sx, b.x, b.y, b.w, b.h, { kind: 'mac', title: '' })
      screen(sx, 'img1', inner, sx.s('screen', 'editor'), sx.T - 0.3)
      c.restore()
      const pts = items(sx.s('points')).map((p) => numsOf(p.replace(/[,，]/g, '/')))
      const labels = items(sx.s('labels'))
      pts.slice(0, 5).forEach((p, i) => {
        const at = 0.8 + i * 0.7
        const kk = EZ.back(c01((sx.T - at) / 0.45))
        if (kk <= 0.01) return
        const px = inner.x + inner.w * (p[0] ?? 0.5)
        const py = inner.y + inner.h * (p[1] ?? 0.5)
        const [title, desc] = (labels[i] ?? '').split(/[:：]/)
        const left = !P && (p[0] ?? 0.5) < 0.5
        const cw = P ? sx.w * 0.86 : (sx.w - w) / 2 - u * 5
        const ch = u * 8
        const cx = P ? sx.w / 2 - cw / 2 : left ? u * 2 : sx.w - u * 2 - cw
        const cyy = P ? b.y + h + u * 4 + i * (ch + u * 2) : Math.min(sx.h - ch - u * 2, Math.max(u * 2, py - ch / 2))
        const lk = EZ.io(c01((sx.T - at - 0.2) / 0.4))
        const ex = P ? cx + u * 3 : left ? cx + cw : cx
        const ey = cyy + (P ? 0 : ch / 2)
        if (lk > 0) {
          c.setLineDash([u * 0.5, u * 0.5])
          line(c, px, py, lerp(px, ex, lk), lerp(py, ey, lk), al(pal.a1, 0.8), Math.max(1, u * 0.18))
          c.setLineDash([])
        }
        const wave = (t * 0.8 + i * 0.3) % 1
        c.beginPath()
        c.arc(px, py, u * (1.6 + wave * 2.4), 0, TAU)
        c.strokeStyle = al(pal.a1, 0.7 * (1 - wave))
        c.lineWidth = Math.max(1, u * 0.2)
        c.stroke()
        c.save()
        c.translate(px, py)
        c.scale(c01(kk), c01(kk))
        circ(c, 0, 0, u * 1.6, pal.a1)
        tx(c, String(i + 1), 0, u * 0.08, { size: u * 1.6, weight: 800, font: 'num', color: '#fff', align: 'center' })
        c.restore()
        const ck = EZ.out(c01((sx.T - at - 0.45) / 0.45))
        if (ck > 0.01) {
          c.save()
          c.globalAlpha *= ck
          c.translate((1 - ck) * (left ? -u * 3 : u * 3), 0)
          glass(sx, cx, cyy, cw, ch, u * 1.4, { strong: true })
          circ(c, cx + u * 2.6, cyy + ch / 2, u * 1.3, al(pal.a1, 0.2))
          tx(c, String(i + 1), cx + u * 2.6, cyy + ch / 2 + u * 0.08, { size: u * 1.4, weight: 800, font: 'num', color: pal.a1, align: 'center' })
          tx(c, title ?? '', cx + u * 5, cyy + ch * 0.36, { size: u * 1.8, weight: 700, color: pal.fg, maxW: cw - u * 6 })
          tx(c, desc ?? '', cx + u * 5, cyy + ch * 0.68, { size: u * 1.45, weight: 450, color: pal.fg2, maxW: cw - u * 6 })
          c.restore()
        }
      })
    }
  },
  {
    id: 'slider',
    cn: '前后滑杆对比',
    note: '同一个窗口里左右两张图（之前 / 之后），中间一根带圆形把手的竖线左右滑动，划过的地方露出「之后」，两边角上各一个标签',
    cat: 'device',
    sec: 6,
    still: 2.6,
    params: [IMG(1, '之前的图'), IMG(2, '之后的图'), T('before', '左边标签', '之前'), T('after', '右边标签', '之后 · AI 调色')],
    sounds: [{ at: 0.1, sfx: 'whoosh-soft', gain: -18 }, { at: 0.9, sfx: 'swipe', gain: -18 }, { at: 2.4, sfx: 'swipe', gain: -18 }],
    draw: (sx) => {
      const { c, u } = sx
      const ar = sx.P ? 0.8 : 16 / 9
      let w = sx.w * (sx.P ? 0.9 : 0.74)
      let h = w / ar
      if (h > sx.h * 0.8) {
        h = sx.h * 0.8
        w = h * ar
      }
      const b: Box = { x: sx.w / 2 - w / 2, y: sx.h / 2 - h / 2, w, h }
      const k0 = EZ.out(c01(sx.T / 0.7))
      c.save()
      c.globalAlpha *= k0
      glass(sx, b.x - u * 0.8, b.y - u * 0.8, w + u * 1.6, h + u * 1.6, u * 2, { strong: true })
      const pa = sx.pic('img1')
      const pb = sx.pic('img2')
      const paint = (pic: ReturnType<Sx['pic']>, after: boolean): void => {
        if (pic) coverImg(c, pic, b.x, b.y, w, h, 0.5)
        else {
          c.fillStyle = after ? gradY(c, b.y, b.y + h, ['#5a7bd8', '#ffb37a']) : gradY(c, b.y, b.y + h, ['#55575e', '#2a2b30'])
          c.fillRect(b.x, b.y, w, h)
          glow(c, b.x + w * 0.66, b.y + h * 0.35, h * 0.5, after ? '#ffe0b0' : '#9a9a9a', after ? 0.7 : 0.25)
          c.fillStyle = after ? 'rgba(30,40,80,0.7)' : 'rgba(20,20,22,0.8)'
          c.beginPath()
          c.moveTo(b.x, b.y + h)
          c.lineTo(b.x + w * 0.3, b.y + h * 0.58)
          c.lineTo(b.x + w * 0.5, b.y + h * 0.74)
          c.lineTo(b.x + w * 0.75, b.y + h * 0.5)
          c.lineTo(b.x + w, b.y + h * 0.8)
          c.lineTo(b.x + w, b.y + h)
          c.closePath()
          c.fill()
        }
      }
      c.save()
      rrect(c, b.x, b.y, w, h, u * 1.4)
      c.clip()
      paint(pa, false)
      const pos = 0.5 + 0.38 * Math.sin(Math.max(0, sx.T - 0.8) * 1.3) * c01((sx.T - 0.8) / 0.6)
      const sxp = b.x + w * pos
      c.save()
      c.beginPath()
      c.rect(sxp, b.y, w, h)
      c.clip()
      paint(pb, true)
      c.restore()
      c.restore()
      line(c, sxp, b.y, sxp, b.y + h, '#fff', Math.max(2, u * 0.3))
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 1.5
      circ(c, sxp, b.y + h / 2, u * 2.6, '#fff')
      c.restore()
      ico(c, 'arrows-right-left', sxp, b.y + h / 2, u * 2.4, '#0b0d14', { lw: 2.4 })
      chip(sx, sx.s('before'), b.x + u * 2, b.y + u * 3, { size: u * 1.5, bg: 'rgba(0,0,0,0.55)', color: '#fff', border: 'rgba(255,255,255,0.2)' })
      chip(sx, sx.s('after'), b.x + w - u * 2, b.y + u * 3, { size: u * 1.5, align: 'right', icon: 'sparkles', bg: 'rgba(0,0,0,0.55)', color: '#fff', border: 'rgba(255,255,255,0.2)' })
      c.restore()
    }
  },
  {
    id: 'wall',
    cn: '斜视截图墙',
    note: '一大片产品截图排成网格，整面墙向后倾斜、斜着放（官网首屏那种 3D 截图墙），各列一上一下缓缓滚动，上下渐隐',
    cat: 'device',
    sec: 7,
    still: 2,
    params: [IMG(1, '截图 1'), IMG(2, '截图 2'), IMG(3, '截图 3'), IMG(4, '截图 4'), R('tilt', '后仰角度', 'transform', 0, 1, 0.01, 0.55), T('title', '压在上面的标题（空 = 不要）', '')],
    sounds: [{ at: 0.1, sfx: 'whoosh-soft', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const k = EZ.out(c01(sx.T / 1.2))
      const W0 = Math.max(sx.w, sx.h) * 1.3
      const H0 = W0 * 0.75
      const kinds = ['dashboard', 'editor', 'analytics', 'kanban', 'docs', 'chat', 'landing']
      c.save()
      c.globalAlpha *= k
      c.translate(sx.w / 2, sx.h / 2)
      c.rotate(-0.28)
      c.translate(-sx.w / 2, -sx.h / 2)
      tilted(sx, 'wall', W0, H0, sx.w / 2, sx.h / 2 + (1 - k) * u * 10, lerp(0.85, 1, k), sx.n('tilt', 0.55), 0, (g) => {
        const s = onCtx(sx, g)
        const cols = 5
        const gap = W0 * 0.02
        const tw = (W0 - gap * (cols + 1)) / cols
        const th = tw * 0.66
        for (let ci = 0; ci < cols; ci++) {
          const dir = ci % 2 ? 1 : -1
          const total = (th + gap) * 6
          const off = (((t * W0 * 0.015 * dir) % total) + total) % total
          for (let r = -1; r < 6; r++) {
            const x = gap + ci * (tw + gap)
            const y = ((r * (th + gap) - off + total) % total) - th + gap
            if (y > H0 || y + th < 0) continue
            const idx = (ci * 3 + r + 12) % 7
            fillR(g, x, y, tw, th, tw * 0.03, pal.dark ? '#0c0e16' : '#fff')
            g.save()
            rrect(g, x, y, tw, th, tw * 0.03)
            g.clip()
            const key = `img${(idx % 4) + 1}`
            screen(s, sx.pic(key) ? key : '', { x, y, w: tw, h: th }, kinds[idx], 3)
            g.restore()
            strokeR(g, x, y, tw, th, tw * 0.03, pal.line, 1)
          }
        }
      })
      c.restore()
      c.fillStyle = gradY(c, 0, sx.h * 0.3, [pal.bg, al(pal.bg, 0)])
      c.fillRect(0, 0, sx.w, sx.h * 0.3)
      c.fillStyle = gradY(c, sx.h * 0.7, sx.h, [al(pal.bg, 0), pal.bg])
      c.fillRect(0, sx.h * 0.7, sx.w, sx.h * 0.3)
      const title = sx.s('title')
      if (title) tx(c, title, sx.w / 2, sx.h / 2, { size: u * 6, weight: 800, color: pal.fg, align: 'center', a: sx.k(0.6, 0.7), maxW: sx.w * 0.86, shadow: 'rgba(0,0,0,0.6)', blur: u * 3 })
    }
  },
  {
    id: 'clickdemo',
    cn: '光标操作演示',
    note: '一张截图（或通用界面）上，光标依次移到几个点、点下去（涟漪 + 小提示气泡写着这一步在干什么），像录屏教程',
    cat: 'device',
    sec: 7,
    still: 4,
    params: [IMG(), SCREEN('editor'), T('points', '点击位置（/ 分开，每个「x,y」，0–1）', '0.12,0.12/0.55,0.45/0.86,0.08'), T('tips', '每一步的提示（/ 分开）', '打开素材/拖到时间轴/一键导出'), R('every', '每一步几秒', 'anim', 0.6, 3, 0.05, 1.3)],
    sounds: [{ at: 1.0, sfx: 'mouse-click', gain: -14 }, { at: 2.3, sfx: 'mouse-click', gain: -14 }, { at: 3.6, sfx: 'mouse-click', gain: -14 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const ar = 16 / 10
      let w = sx.w * (sx.P ? 0.92 : 0.76)
      let h = w / ar
      if (h > sx.h * 0.8) {
        h = sx.h * 0.8
        w = h * ar
      }
      const b: Box = { x: sx.w / 2 - w / 2, y: sx.h / 2 - h / 2, w, h }
      const k0 = EZ.out(c01(sx.T / 0.7))
      c.save()
      c.globalAlpha *= k0
      const inner = windowFrame(sx, b.x, b.y, b.w, b.h, { kind: 'mac', title: '' })
      screen(sx, 'img1', inner, sx.s('screen', 'editor'), sx.T - 0.3)
      c.restore()
      const pts = items(sx.s('points')).map((p) => numsOf(p.replace(/[,，]/g, '/')))
      const tips = items(sx.s('tips'))
      const every = sx.n('every', 1.3)
      const keys = [{ t: 0.3, x: inner.x + inner.w * 0.5, y: inner.y + inner.h * 0.9 }, ...pts.slice(0, 6).map((p, i) => ({ t: 1 + i * every, x: inner.x + inner.w * (p[0] ?? 0.5), y: inner.y + inner.h * (p[1] ?? 0.5), click: true }))]
      keys.forEach((kk, i) => {
        if (!i) return
        const since = sx.T - kk.t
        if (since < 0) return
        const fade = 1 - c01((since - every + 0.2) / 0.3)
        if (fade <= 0) return
        const a = EZ.back(c01(since / 0.35))
        const tip = tips[i - 1] ?? ''
        if (!tip) return
        c.save()
        c.translate(kk.x + u * 3, kk.y - u * 4.6)
        c.scale(c01(a), c01(a))
        c.globalAlpha *= fade
        chip(sx, `${i}. ${tip}`, 0, 0, { size: u * 1.6, bg: pal.a1, color: '#fff', border: 'rgba(255,255,255,0.3)', weight: 650 })
        c.restore()
        fillR(c, kk.x - u * 2.4, kk.y - u * 1.6, u * 4.8, u * 3.2, u * 0.8, al(pal.a1, 0.15 * fade))
      })
      const cur = cursorAt(keys, sx.T)
      if (cur.since < 0.6) ripple(sx, cur.cx, cur.cy, cur.since / 0.6)
      if (sx.T > 0.3) cursor(sx, cur.x, cur.y, { press: cur.press, a: c01((sx.T - 0.3) / 0.3) })
    }
  }
]
