/**
 * 三维动效 风格6「SaaS 网页动效」· 界面组件类（上半 13 款，下半在 fxEb7SaasUi2.ts）：
 * 浏览器打开、App 窗口立正、命令面板、搜索联想、通知堆叠、确认弹窗、表单填写、设置开关、下拉选择、分段切换、看板拖拽、数据表格、深浅色切换。
 */
import { I, R, Sel, T } from './fxWgKit'
import {
  EZ,
  TAU,
  al,
  avatar,
  badge,
  button,
  c01,
  checkDot,
  circ,
  cursor,
  cursorAt,
  fillR,
  glass,
  glow,
  gradX,
  ico,
  items,
  keycap,
  lerp,
  line,
  mix,
  palOf,
  ripple,
  skel,
  strokeR,
  tilted,
  toggle,
  tx,
  windowFrame,
  type Box,
  type Sx
} from './fxEb7SaasKit'
import { SCREEN_KINDS, screen } from './fxEb7SaasScreens'
import { input, onCtx, panelBox, standUp } from './fxEb7SaasUiKit'
import { UI2_DESIGNS } from './fxEb7SaasUi2'
import type { SaasDesign } from './fxEb7SaasKit'

const SCREEN = (def: string): ReturnType<typeof Sel> => Sel('screen', '没放截图时画哪种界面', 'look', def, SCREEN_KINDS)
const IMG = I('img1', '产品截图（不放 = 画通用界面）')

/** 光标从画面外飞进来按关键帧走、点击处出涟漪 */
function drawCursor(sx: Sx, keys: Array<{ t: number; x: number; y: number; click?: boolean }>, a = 1): void {
  if (!keys.length || sx.T < keys[0].t) return
  const cur = cursorAt(keys, sx.T)
  if (cur.since < 0.6) ripple(sx, cur.cx, cur.cy, cur.since / 0.6)
  cursor(sx, cur.x, cur.y, { press: cur.press, a: a * c01((sx.T - keys[0].t) / 0.25) })
}

const UI1: SaasDesign[] = [
  {
    id: 'browser',
    cn: '浏览器打开',
    note: '浏览器窗口从后仰 3D 立正、地址栏一个个打出网址，页面内容一块块加载出来（放了截图就是截图，自上而下揭开）',
    cat: 'ui',
    sec: 5,
    still: 2.4,
    params: [T('url', '网址', 'app.acme.com'), IMG, SCREEN('landing')],
    sounds: [{ at: 0.1, sfx: 'whoosh-soft', gain: -16 }, { at: 0.8, sfx: 'keyboard', gain: -20 }, { at: 1.6, sfx: 'pop', gain: -22 }],
    draw: (sx) => {
      const b = panelBox(sx, 16 / 10, 0.76, 0.8)
      glow(sx.c, sx.w / 2, b.y + b.h * 0.3, b.w * 0.7, sx.pal.a1, 0.22 * sx.k(0.2, 1.2))
      standUp(sx, 'browser', b, 0, (c) => {
        const s = onCtx(sx, c)
        const inner = windowFrame(s, 0, 0, b.w, b.h, { kind: 'browser', url: sx.s('url'), typed: c01((sx.T - 0.7) / 0.7) })
        const rv = EZ.out(c01((sx.T - 1.3) / 0.9))
        c.save()
        c.beginPath()
        c.rect(inner.x, inner.y, inner.w, inner.h * rv)
        c.clip()
        screen(s, 'img1', inner, sx.s('screen', 'landing'), sx.T - 1.3)
        c.restore()
        if (rv < 1) {
          for (let i = 0; i < 4; i++) skel(s, inner.x + inner.w * 0.1, inner.y + inner.h * (0.18 + i * 0.16), inner.w * (0.8 - i * 0.12), inner.h * 0.07, inner.h * 0.02, sx.t + i * 0.2)
          line(c, inner.x, inner.y + inner.h * rv, inner.x + inner.w, inner.y + inner.h * rv, al(sx.pal.a1, 0.8), Math.max(1.5, sx.u * 0.2))
        }
      })
    }
  },
  {
    id: 'appwin',
    cn: 'App 窗口立正',
    note: '一个 mac 应用窗口从后仰 35° 缓缓立正、落在一团主色光上，然后一直轻轻浮着；窗口里是截图或通用界面',
    cat: 'ui',
    sec: 5,
    still: 1.8,
    params: [T('title', '窗口标题', 'Acme Studio'), IMG, SCREEN('dashboard'), R('tilt', '最后留的倾斜（0 = 完全立正）', 'transform', 0, 0.5, 0.01, 0.06)],
    sounds: [{ at: 0.05, sfx: 'whoosh-up', gain: -16 }, { at: 1.0, sfx: 'reveal', gain: -20 }],
    draw: (sx) => {
      const { c, pal } = sx
      const b = panelBox(sx, 16 / 10, 0.78, 0.82, 0.52)
      glow(c, sx.w / 2, b.y + b.h, b.w * 0.75, pal.a1, 0.35 * sx.k(0.3, 1.4))
      glow(c, sx.w * 0.68, b.y + b.h * 0.9, b.w * 0.4, pal.a2, 0.18 * sx.k(0.3, 1.4))
      const k = EZ.out(c01(sx.T / 1.6))
      const rot = lerp(0.62, sx.n('tilt', 0.06), k)
      const cy = b.y + b.h / 2 + (1 - k) * sx.u * 8 + Math.sin(sx.t * 0.9) * sx.u * 0.35
      c.save()
      c.globalAlpha *= c01(k * 1.8)
      sxTilt(sx, 'appwin', b, cy, lerp(0.86, 1, k), rot, (s) => {
        const inner = windowFrame(s, 0, 0, b.w, b.h, { kind: 'mac', title: sx.s('title') })
        screen(s, 'img1', inner, sx.s('screen', 'dashboard'), sx.T - 0.6)
      })
      c.restore()
    }
  },
  {
    id: 'cmdk',
    cn: '命令面板',
    note: '⌘K 两个键帽按下，命令面板从中间弹出（背景压暗），搜索框里打字、下面的结果一条条过滤出来，高亮移到目标那一条后回车闪一下',
    cat: 'ui',
    sec: 5.5,
    still: 3.2,
    params: [T('query', '输入的字', '生成字幕'), T('results', '结果（/ 分开，第一条是选中的）', '为当前视频生成字幕/翻译字幕为英文/字幕样式：干净白字/导出 SRT 字幕'), T('hint', '面板底部的提示', '↵ 执行   ↑↓ 选择   esc 关闭')],
    sounds: [{ at: 0.15, sfx: 'click', gain: -14 }, { at: 0.35, sfx: 'popup', gain: -18 }, { at: 0.9, sfx: 'keyboard', gain: -18 }, { at: 2.6, sfx: 'tap', gain: -16 }, { at: 2.9, sfx: 'success', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const keysK = EZ.out(c01(sx.T / 0.3)) * (1 - c01((sx.T - 0.55) / 0.3))
      if (keysK > 0.01) {
        const press = c01((sx.T - 0.12) / 0.08) * (1 - c01((sx.T - 0.3) / 0.1))
        const ks = u * 3.2
        keycap(sx, '⌘', sx.w / 2 - ks * 1.25, sx.h / 2, ks, keysK, press)
        keycap(sx, 'K', sx.w / 2 + ks * 0.25, sx.h / 2, ks, keysK, press)
      }
      const k = EZ.out(c01((sx.T - 0.35) / 0.7))
      if (k <= 0.002) return
      const b = panelBox(sx, 1.55, 0.56, 0.7, 0.48)
      c.save()
      c.globalAlpha *= k
      const sc = lerp(0.94, 1, k)
      c.translate(sx.w / 2, b.y + b.h / 2)
      c.scale(sc, sc)
      c.translate(-sx.w / 2, -(b.y + b.h / 2))
      glow(c, sx.w / 2, b.y, b.w * 0.7, pal.a1, 0.2)
      glass(sx, b.x, b.y, b.w, b.h, u * 1.6, { strong: true, fill: pal.dark ? 'rgba(18,20,30,0.96)' : '#ffffff' })
      const sh = Math.min(b.h * 0.17, u * 6)
      const q = sx.s('query')
      const typed = c01((sx.T - 0.9) / (Array.from(q).length / 9))
      input(sx, { x: b.x + u, y: b.y + u, w: b.w - u * 2, h: sh }, { value: q, typed, focus: 0, placeholder: '搜索命令、文件、设置…', icon: 'search' })
      line(c, b.x, b.y + sh + u * 2, b.x + b.w, b.y + sh + u * 2, pal.line2, 1)
      const res = items(sx.s('results')).slice(0, 5)
      const rh = (b.h - sh - u * 7.5) / Math.max(4, res.length)
      const shownN = typed >= 1 ? res.length : Math.max(1, Math.round(res.length * (1 - typed * 0.5)) + 1)
      const sel = sx.T > 2.0 ? 0 : -1
      const icons = ['sparkles', 'language', 'typography', 'file-text', 'settings']
      res.slice(0, Math.min(res.length, shownN)).forEach((s, i) => {
        const y = b.y + sh + u * 3 + i * rh
        const kk = EZ.out(c01((sx.T - 0.5 - i * 0.06) / 0.5))
        if (i === sel) {
          const flash = c01((sx.T - 2.8) / 0.15) * (1 - c01((sx.T - 3.0) / 0.4))
          const hk = EZ.out(c01((sx.T - 2.0) / 0.35))
          fillR(c, b.x + u, y + rh * 0.08, (b.w - u * 2) * hk, rh * 0.84, u * 0.9, mix(al(pal.a1, 0.16), al(pal.a1, 0.4), flash))
          fillR(c, b.x + u, y + rh * 0.2, u * 0.3, rh * 0.6, u * 0.15, pal.a1)
        }
        ico(c, icons[i % icons.length], b.x + u * 3.4, y + rh / 2, u * 2, i === sel ? pal.a1 : pal.fg2, { lw: 2, a: kk })
        tx(c, s, b.x + u * 5.6, y + rh / 2, { size: u * 1.85, weight: i === sel ? 650 : 500, color: pal.fg, a: kk, maxW: b.w - u * 12 })
        if (i === sel) tx(c, '↵', b.x + b.w - u * 2.5, y + rh / 2, { size: u * 1.9, weight: 600, color: pal.fg2, align: 'center' })
      })
      line(c, b.x, b.y + b.h - u * 3.6, b.x + b.w, b.y + b.h - u * 3.6, pal.line2, 1)
      tx(c, sx.s('hint'), b.x + u * 1.6, b.y + b.h - u * 1.8, { size: u * 1.45, weight: 500, color: pal.mute, maxW: b.w - u * 3 })
      c.restore()
    }
  },
  {
    id: 'search',
    cn: '搜索联想',
    note: '一颗圆形搜索按钮展开成长条搜索框，打字的同时下面的联想列表一条条弹出（关键字加粗），光标移过去点中一条',
    cat: 'ui',
    sec: 5,
    still: 3,
    params: [T('query', '输入的字', '如何剪'), T('items', '联想（/ 分开）', '如何剪出电影感/如何剪口播更快/如何剪卡点视频/如何剪 vlog 开头')],
    sounds: [{ at: 0.1, sfx: 'pop', gain: -18 }, { at: 0.6, sfx: 'type', gain: -18 }, { at: 2.5, sfx: 'mouse-click', gain: -14 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const W0 = Math.min(sx.w * (sx.P ? 0.86 : 0.56), u * 70)
      const H0 = u * 6
      const ex = EZ.out(c01((sx.T - 0.1) / 0.6))
      const w = lerp(H0, W0, ex)
      const x = sx.w / 2 - w / 2
      const y = sx.h * 0.3
      const k0 = EZ.back(c01(sx.T / 0.35))
      c.save()
      c.globalAlpha *= c01(k0)
      glow(c, sx.w / 2, y + H0 / 2, w * 0.6, pal.a1, 0.2)
      glass(sx, x, y, w, H0, H0 / 2, { strong: true })
      ico(c, 'search', x + H0 / 2, y + H0 / 2, u * 2.4, pal.fg, { lw: 2.2 })
      const q = sx.s('query')
      const typed = c01((sx.T - 0.6) / 0.6)
      if (ex > 0.6) {
        const shown = Array.from(q).slice(0, Math.round(Array.from(q).length * typed)).join('')
        const tw = tx(c, shown, x + H0, y + H0 / 2, { size: u * 2.3, weight: 550, color: pal.fg, maxW: w - H0 * 1.5 })
        if (Math.floor(sx.t * 2.2) % 2 === 0) fillR(c, x + H0 + tw + u * 0.2, y + H0 * 0.28, Math.max(1.5, u * 0.15), H0 * 0.44, 1, pal.a1)
      }
      c.restore()
      const list = items(sx.s('items')).slice(0, 5)
      const rh = u * 5.4
      const dk = EZ.out(c01((sx.T - 0.9) / 0.5))
      if (dk > 0.01) {
        const by = y + H0 + u * 1.2
        const bh = list.length * rh + u * 1.6
        c.save()
        c.globalAlpha *= dk
        glass(sx, x, by + (1 - dk) * -u * 2, W0, bh, u * 1.8, { strong: true })
        const sel = sx.T > 2.1 ? 1 : -1
        list.forEach((s, i) => {
          const kk = EZ.out(c01((sx.T - 1.0 - i * 0.09) / 0.45))
          const ry = by + u * 0.8 + i * rh
          if (i === sel) fillR(c, x + u * 0.8, ry + u * 0.3, W0 - u * 1.6, rh - u * 0.6, u * 1, al(pal.a1, 0.16))
          ico(c, 'search', x + u * 3, ry + rh / 2, u * 1.9, pal.mute, { lw: 2, a: kk })
          const head = s.startsWith(q) ? q : ''
          const hw = tx(c, head, x + u * 5.4, ry + rh / 2, { size: u * 2, weight: 500, color: pal.fg2, a: kk })
          tx(c, s.slice(head.length), x + u * 5.4 + hw, ry + rh / 2, { size: u * 2, weight: 700, color: pal.fg, a: kk, maxW: W0 - u * 8 - hw })
        })
        c.restore()
        drawCursor(sx, [
          { t: 1.5, x: x + W0 * 0.9, y: by + bh + u * 8 },
          { t: 2.4, x: x + W0 * 0.42, y: by + u * 0.8 + rh * 1.5, click: true },
          { t: 4, x: x + W0 * 0.44, y: by + u * 0.8 + rh * 1.6 }
        ])
      }
    }
  },
  {
    id: 'toasts',
    cn: '通知堆叠',
    note: '一条条通知从上面滑进来排成一列（新的在最上面、旧的往下让），每条带彩色图标、标题、说明和「刚刚」，最多留四条',
    cat: 'ui',
    sec: 5,
    still: 2.8,
    params: [T('items', '通知（/ 分开，每条「标题：说明」）', '导出完成：「产品发布会」已导出 4K/字幕已生成：识别 1,284 句，准确率 98%/新评论：小林 回复了你的剪辑/AI 粗剪就绪：已为你挑出 12 个精彩片段'), Sel('side', '在哪', 'transform', 'center', [['center', '居中'], ['right', '右上（压在别的画面上）']])],
    sounds: [{ at: 0.2, sfx: 'notify-soft', gain: -16 }, { at: 0.8, sfx: 'notify-soft', gain: -16 }, { at: 1.4, sfx: 'notify-soft', gain: -16 }, { at: 2.0, sfx: 'notify-soft', gain: -16 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const list = items(sx.s('items')).slice(0, 5)
      const n = list.length
      if (!n) return
      const tw = Math.min(sx.w * (sx.P ? 0.88 : 0.5), u * 62)
      const th = u * 7.6
      const gap = u * 1.4
      const right = sx.s('side') === 'right' && !sx.P
      const x0 = right ? sx.w - tw - u * 3 : sx.w / 2 - tw / 2
      const shownN = Math.min(4, n)
      const y0 = right ? u * 3 : sx.h * 0.5 - (shownN * th + (shownN - 1) * gap) / 2
      const icons: Array<[string, string]> = [
        ['circle-check', pal.ok],
        ['cursor-text', pal.a2],
        ['message-circle', pal.a3],
        ['sparkles', pal.a1],
        ['bell', pal.warn]
      ]
      const arrive = (i: number): number => EZ.out(c01((sx.T - (0.2 + i * 0.6)) / 0.6))
      for (let i = 0; i < n; i++) {
        const kk = arrive(i)
        if (kk <= 0.002) continue
        // 比它新的已经到了几条（带小数，平滑往下让）
        const newer = list.slice(i + 1).reduce((a, _, j) => a + arrive(i + 1 + j), 0)
        if (newer >= 4) continue
        const fade = 1 - c01(newer - 3)
        const y = y0 + newer * (th + gap) - (1 - kk) * th * 0.8
        c.save()
        c.globalAlpha *= kk * fade
        c.translate(x0 + tw / 2, y + th / 2)
        const sc = lerp(0.94, 1, kk)
        c.scale(sc, sc)
        c.translate(-(x0 + tw / 2), -(y + th / 2))
        glass(sx, x0, y, tw, th, u * 1.6, { strong: true, fill: pal.dark ? 'rgba(24,26,38,0.97)' : '#ffffff' })
        const [ic, col] = icons[i % icons.length]
        fillR(c, x0 + u * 1.4, y + th / 2 - u * 2.3, u * 4.6, u * 4.6, u * 1.2, al(col, 0.16))
        ico(c, ic, x0 + u * 3.7, y + th / 2, u * 2.5, col, { lw: 2 })
        const [title, desc] = list[i].split(/[:：]/)
        tx(c, title ?? '', x0 + u * 7.2, y + th * 0.35, { size: u * 1.85, weight: 650, color: pal.fg, maxW: tw - u * 15 })
        tx(c, desc ?? '', x0 + u * 7.2, y + th * 0.68, { size: u * 1.5, weight: 450, color: pal.fg2, maxW: tw - u * 9 })
        tx(c, newer < 0.5 ? '刚刚' : `${Math.round(newer)} 分钟前`, x0 + tw - u * 1.6, y + th * 0.35, { size: u * 1.35, weight: 500, color: pal.mute, align: 'right' })
        c.restore()
      }
    }
  },
  {
    id: 'modal',
    cn: '确认弹窗',
    note: '背景压暗，对话框缩放弹出（顶部彩色图标、标题、说明、取消 / 确认两个按钮），光标移到确认按下，弹窗内容换成绿色对勾「已完成」',
    cat: 'ui',
    sec: 5,
    still: 3.4,
    params: [T('title', '标题', '一键发布到 5 个平台？'), T('desc', '说明', '抖音、B 站、小红书、视频号、YouTube 将同时上传，并自动适配各平台尺寸。'), T('ok', '确认按钮', '立即发布'), T('cancel', '取消按钮', '取消'), T('done', '完成后的字', '已提交发布')],
    sounds: [{ at: 0.1, sfx: 'popup', gain: -16 }, { at: 2.1, sfx: 'mouse-click', gain: -12 }, { at: 2.35, sfx: 'success', gain: -16 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const k = EZ.back(c01((sx.T - 0.1) / 0.5))
      c.fillStyle = `rgba(0,0,0,${0.35 * c01(sx.T / 0.4)})`
      c.fillRect(0, 0, sx.w, sx.h)
      if (k <= 0.002) return
      const b = panelBox(sx, 1.35, 0.42, 0.62, 0.48)
      c.save()
      c.globalAlpha *= c01(k)
      c.translate(sx.w / 2, b.y + b.h / 2)
      c.scale(lerp(0.85, 1, k), lerp(0.85, 1, k))
      c.translate(-sx.w / 2, -(b.y + b.h / 2))
      glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true, fill: pal.dark ? 'rgba(20,22,32,0.98)' : '#ffffff' })
      const done = EZ.out(c01((sx.T - 2.3) / 0.5))
      const pad = u * 3
      const fs = Math.min(u * 2.6, b.w * 0.055)
      if (done < 1) {
        c.save()
        c.globalAlpha *= 1 - done
        fillR(c, b.x + pad, b.y + pad, u * 5.4, u * 5.4, u * 1.4, al(pal.a1, 0.16))
        ico(c, 'rocket', b.x + pad + u * 2.7, b.y + pad + u * 2.7, u * 3, pal.a1, { lw: 2 })
        tx(c, sx.s('title'), b.x + pad, b.y + pad + u * 8.6, { size: fs, weight: 720, color: pal.fg, maxW: b.w - pad * 2 })
        const descY = b.y + pad + u * 12.2
        let yy = descY
        const lines = sx.s('desc').match(/.{1,22}/gu) ?? []
        lines.slice(0, 3).forEach((ln) => {
          tx(c, ln, b.x + pad, yy, { size: u * 1.75, weight: 450, color: pal.fg2, maxW: b.w - pad * 2 })
          yy += u * 2.7
        })
        const press = c01((sx.T - 2.05) / 0.08) * (1 - c01((sx.T - 2.2) / 0.1))
        const bs = u * 1.8
        const okW = Math.min(b.w * 0.36, u * 18)
        const by = b.y + b.h - pad - bs * 1.35
        button(sx, sx.s('ok'), b.x + b.w - pad - okW / 2, by, { size: bs, primary: true, press, w: okW })
        button(sx, sx.s('cancel'), b.x + b.w - pad - okW - u * 1.4 - okW * 0.35, by, { size: bs, primary: false, w: okW * 0.7 })
        c.restore()
        drawCursor(sx, [
          { t: 1.0, x: b.x + b.w * 0.3, y: b.y + b.h + u * 10 },
          { t: 2.0, x: b.x + b.w - pad - okW * 0.45, y: by + u * 0.4, click: true },
          { t: 4, x: b.x + b.w - pad - okW * 0.4, y: by + u * 1 }
        ], 1 - done)
      }
      if (done > 0) {
        c.save()
        c.globalAlpha *= done
        checkDot(sx, sx.w / 2, b.y + b.h * 0.42, u * 5, c01((sx.T - 2.3) / 0.7))
        tx(c, sx.s('done'), sx.w / 2, b.y + b.h * 0.72, { size: fs, weight: 700, color: pal.fg, align: 'center', maxW: b.w * 0.9 })
        c.restore()
      }
      c.restore()
    }
  },
  {
    id: 'form',
    cn: '表单填写',
    note: '一张注册卡片：三个输入框依次获得焦点、自动打字填好，勾上「同意条款」，提交按钮转圈后变成绿色对勾',
    cat: 'ui',
    sec: 5.5,
    still: 3.8,
    params: [T('title', '卡片标题', '创建你的工作区'), T('fields', '字段（/ 分开，每个「名称：内容」）', '团队名称：剪辑工作室/邮箱：team@acme.com/成员人数：12 人'), T('submit', '提交按钮', '创建工作区'), T('agree', '勾选项', '我已阅读并同意服务条款')],
    sounds: [{ at: 0.5, sfx: 'type', gain: -20 }, { at: 1.3, sfx: 'type', gain: -20 }, { at: 2.1, sfx: 'type', gain: -20 }, { at: 2.8, sfx: 'toggle', gain: -16 }, { at: 3.1, sfx: 'mouse-click', gain: -14 }, { at: 3.8, sfx: 'success', gain: -16 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const fields = items(sx.s('fields')).slice(0, 4).map((f) => f.split(/[:：]/))
      const b = panelBox(sx, 0.78, 0.4, 0.9)
      const k = EZ.out(c01(sx.T / 0.7))
      c.save()
      c.globalAlpha *= k
      c.translate(0, (1 - k) * u * 4)
      glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true })
      const pad = Math.min(u * 3.2, b.w * 0.08)
      tx(c, sx.s('title'), b.x + pad, b.y + pad + u * 1.2, { size: Math.min(u * 2.7, b.w * 0.06), weight: 720, color: pal.fg, maxW: b.w - pad * 2 })
      const fh = Math.min(u * 5.2, b.h * 0.1)
      const gap = (b.h - pad * 2 - u * 6 - fh * 1.4 - u * 5) / Math.max(1, fields.length)
      fields.forEach(([label, value], i) => {
        const y = b.y + pad + u * 7 + i * gap
        const t0 = 0.45 + i * 0.8
        const typed = c01((sx.T - t0) / 0.6)
        const focus = c01((sx.T - t0 + 0.1) / 0.15) * (1 - c01((sx.T - t0 - 0.7) / 0.15))
        input(sx, { x: b.x + pad, y, w: b.w - pad * 2, h: fh }, { label, value: value ?? '', typed, focus, placeholder: '' })
      })
      const ay = b.y + b.h - pad - fh * 1.25 - u * 3.6
      const ck = EZ.back(c01((sx.T - 2.8) / 0.35))
      fillR(c, b.x + pad, ay - u * 1.1, u * 2.2, u * 2.2, u * 0.5, ck > 0.05 ? pal.a1 : 'rgba(0,0,0,0)')
      strokeR(c, b.x + pad, ay - u * 1.1, u * 2.2, u * 2.2, u * 0.5, ck > 0.05 ? pal.a1 : pal.line, Math.max(1, u * 0.15))
      if (ck > 0.05) ico(c, 'check', b.x + pad + u * 1.1, ay, u * 1.8 * ck, '#fff', { lw: 3 })
      tx(c, sx.s('agree'), b.x + pad + u * 3.4, ay, { size: u * 1.55, weight: 500, color: pal.fg2, maxW: b.w - pad * 2 - u * 4 })
      const press = c01((sx.T - 3.05) / 0.08) * (1 - c01((sx.T - 3.2) / 0.1))
      const by = b.y + b.h - pad - fh * 0.62
      const loading = sx.T > 3.15 && sx.T < 3.8
      const done = EZ.out(c01((sx.T - 3.8) / 0.4))
      if (!loading && done <= 0) button(sx, sx.s('submit'), b.x + b.w / 2, by, { size: Math.min(u * 1.9, fh * 0.36), primary: true, press, w: b.w - pad * 2 })
      else {
        const bw2 = lerp(b.w - pad * 2, fh * 1.24, Math.min(1, (sx.T - 3.15) / 0.3))
        fillR(c, b.x + b.w / 2 - bw2 / 2, by - fh * 0.62, bw2, fh * 1.24, fh * 0.4, done > 0 ? pal.ok : gradX(c, b.x, b.x + b.w, [pal.a1, pal.a2]))
        if (done > 0) ico(c, 'check', b.x + b.w / 2, by, fh * 0.7 * done, '#fff', { lw: 3 })
        else {
          c.beginPath()
          c.arc(b.x + b.w / 2, by, fh * 0.3, sx.t * 8, sx.t * 8 + TAU * 0.7)
          c.strokeStyle = '#fff'
          c.lineWidth = Math.max(1.5, u * 0.3)
          c.lineCap = 'round'
          c.stroke()
        }
      }
      c.restore()
    }
  },
  {
    id: 'toggles',
    cn: '设置开关',
    note: '一张设置卡：四行（图标 + 名称 + 说明 + 开关），开关一个接一个「啪」地打开、底色亮成主色，打开的那一行微微发光',
    cat: 'ui',
    sec: 5,
    still: 2.8,
    params: [T('title', '卡片标题', '智能剪辑'), T('items', '设置项（/ 分开，每项「名称：说明」）', '自动去口癖：删掉「嗯」「啊」和重复/智能字幕：识别后自动断句对齐/背景降噪：一键去掉空调和风声/节拍对齐：剪辑点自动卡在拍子上')],
    sounds: [{ at: 0.7, sfx: 'toggle', gain: -14 }, { at: 1.2, sfx: 'toggle', gain: -14 }, { at: 1.7, sfx: 'toggle', gain: -14 }, { at: 2.2, sfx: 'toggle', gain: -14 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const list = items(sx.s('items')).slice(0, 5)
      const b = panelBox(sx, 1.25, 0.5, 0.8)
      const k = EZ.out(c01(sx.T / 0.7))
      c.save()
      c.globalAlpha *= k
      c.translate(0, (1 - k) * u * 4)
      glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true })
      const pad = u * 3
      tx(c, sx.s('title'), b.x + pad, b.y + pad + u, { size: u * 2.5, weight: 720, color: pal.fg })
      const rh = (b.h - pad * 2 - u * 5) / Math.max(1, list.length)
      const icons = ['eraser', 'cursor-text', 'microphone', 'music', 'sparkles']
      list.forEach((s, i) => {
        const [name, desc] = s.split(/[:：]/)
        const y = b.y + pad + u * 5 + i * rh
        if (i) line(c, b.x + pad, y, b.x + b.w - pad, y, pal.line2, 1)
        const on = EZ.back(c01((sx.T - 0.7 - i * 0.5) / 0.35))
        if (on > 0.05) fillR(c, b.x + u, y + u * 0.4, b.w - u * 2, rh - u * 0.8, u * 1.2, al(pal.a1, 0.07 * c01(on)))
        fillR(c, b.x + pad, y + rh / 2 - u * 2.2, u * 4.4, u * 4.4, u * 1.1, al(on > 0.5 ? pal.a1 : pal.fg, on > 0.5 ? 0.18 : 0.06))
        ico(c, icons[i % icons.length], b.x + pad + u * 2.2, y + rh / 2, u * 2.3, on > 0.5 ? pal.a1 : pal.fg2, { lw: 2 })
        tx(c, name ?? '', b.x + pad + u * 6.2, y + rh * 0.36, { size: u * 1.95, weight: 650, color: pal.fg, maxW: b.w - pad * 2 - u * 14 })
        tx(c, desc ?? '', b.x + pad + u * 6.2, y + rh * 0.68, { size: u * 1.5, weight: 450, color: pal.fg2, maxW: b.w - pad * 2 - u * 14 })
        toggle(sx, b.x + b.w - pad - u * 5.6, y + rh / 2, u * 5.6, c01(on))
      })
      c.restore()
    }
  },
  {
    id: 'dropdown',
    cn: '下拉选择',
    note: '一个选择框被光标点开，下拉菜单展开（选项带图标），高亮一路往下移，点中后菜单收起、框里换成选中的值并打勾',
    cat: 'ui',
    sec: 5,
    still: 3.2,
    params: [T('label', '字段名', '导出格式'), T('options', '选项（/ 分开）', 'MP4 · 1080p/MP4 · 4K/竖屏 9:16/GIF 动图/仅音频'), R('pick', '选中第几个（从 1 数）', 'text', 1, 8, 1, 2)],
    sounds: [{ at: 0.6, sfx: 'mouse-click', gain: -14 }, { at: 0.75, sfx: 'popup', gain: -20 }, { at: 2.3, sfx: 'mouse-click', gain: -14 }, { at: 2.5, sfx: 'correct', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const opts = items(sx.s('options')).slice(0, 6)
      const pick = Math.max(0, Math.min(opts.length - 1, Math.round(sx.n('pick', 2)) - 1))
      const fw = Math.min(sx.w * (sx.P ? 0.8 : 0.4), u * 50)
      const fh = u * 6
      const x = sx.w / 2 - fw / 2
      const y = sx.h * 0.26
      const k = EZ.out(c01(sx.T / 0.6))
      c.save()
      c.globalAlpha *= k
      const chosen = sx.T > 2.4
      tx(c, sx.s('label'), x, y - u * 2.2, { size: u * 1.7, weight: 600, color: pal.fg2 })
      glass(sx, x, y, fw, fh, u * 1.4, { strong: true })
      tx(c, chosen ? opts[pick] : '请选择…', x + u * 2, y + fh / 2, { size: u * 2, weight: chosen ? 600 : 450, color: chosen ? pal.fg : pal.mute, maxW: fw - u * 6 })
      const open = EZ.out(c01((sx.T - 0.7) / 0.4)) * (1 - EZ.out(c01((sx.T - 2.4) / 0.3)))
      c.save()
      c.translate(x + fw - u * 2.6, y + fh / 2)
      c.rotate(open * Math.PI)
      ico(c, 'chevron-right', 0, 0, u * 2, pal.fg2, { lw: 2 })
      c.restore()
      if (chosen) checkDot(sx, x + fw + u * 3, y + fh / 2, u * 1.6, c01((sx.T - 2.45) / 0.5))
      if (open > 0.01) {
        const rh = u * 5
        const mh = opts.length * rh + u * 1.6
        const my = y + fh + u * 1
        c.save()
        c.beginPath()
        c.rect(x - u * 4, my - u, fw + u * 8, mh * open + u * 6)
        c.clip()
        c.globalAlpha *= open
        glass(sx, x, my, fw, mh, u * 1.4, { strong: true, fill: pal.dark ? 'rgba(22,24,36,0.98)' : '#fff' })
        const hov = Math.min(pick, Math.max(0, Math.floor((sx.T - 1.2) / 0.35)))
        const icons = ['video', 'video', 'device-mobile', 'photo', 'music']
        opts.forEach((s, i) => {
          const ry = my + u * 0.8 + i * rh
          if (i === hov) fillR(c, x + u * 0.8, ry + u * 0.3, fw - u * 1.6, rh - u * 0.6, u * 0.9, al(pal.a1, 0.18))
          ico(c, icons[i % icons.length], x + u * 3, ry + rh / 2, u * 1.9, i === hov ? pal.a1 : pal.fg2, { lw: 2 })
          tx(c, s, x + u * 5.4, ry + rh / 2, { size: u * 1.85, weight: i === hov ? 650 : 500, color: pal.fg, maxW: fw - u * 7 })
        })
        c.restore()
        drawCursor(sx, [
          { t: 0.1, x: x + fw * 0.7, y: y + fh * 2.4 },
          { t: 0.55, x: x + fw * 0.62, y: y + fh * 0.55, click: true },
          { t: 1.2, x: x + fw * 0.6, y: my + rh * 0.9 },
          { t: 2.25, x: x + fw * 0.58, y: my + u * 0.8 + rh * (pick + 0.55), click: true },
          { t: 4, x: x + fw * 0.6, y: my + rh * (pick + 0.9) }
        ])
      } else
        drawCursor(sx, [
          { t: 0.1, x: x + fw * 0.7, y: y + fh * 2.4 },
          { t: 0.55, x: x + fw * 0.62, y: y + fh * 0.55, click: true },
          { t: 2.6, x: x + fw * 0.6, y: y + fh * 2.4 }
        ])
      c.restore()
    }
  },
  {
    id: 'tabs',
    cn: '分段切换',
    note: '顶部一排分段按钮，高亮块在几个选项之间滑来滑去，下面的内容卡跟着换（折线 / 柱状 / 列表三种内容轮流交叉淡入）',
    cat: 'ui',
    sec: 6,
    still: 1.6,
    params: [T('tabs', '选项（/ 分开，2–4 个）', '剪辑/字幕/配乐/导出'), R('every', '每个停几秒', 'anim', 0.6, 3, 0.05, 1.3)],
    sounds: [{ at: 1.5, sfx: 'tap', gain: -16 }, { at: 2.8, sfx: 'tap', gain: -16 }, { at: 4.1, sfx: 'tap', gain: -16 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const tabs = items(sx.s('tabs')).slice(0, 4)
      if (!tabs.length) return
      const every = sx.n('every', 1.3)
      const b = panelBox(sx, 1.45, 0.58, 0.78)
      const k = EZ.out(c01(sx.T / 0.7))
      c.save()
      c.globalAlpha *= k
      c.translate(0, (1 - k) * u * 4)
      const sw = Math.min(b.w * 0.86, tabs.length * u * 13)
      const sh = u * 5.2
      const sx0 = sx.w / 2 - sw / 2
      fillR(c, sx0, b.y, sw, sh, sh / 2, pal.dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)')
      strokeR(c, sx0, b.y, sw, sh, sh / 2, pal.line, 1)
      const T0 = Math.max(0, sx.T - 0.4)
      const idx = Math.floor(T0 / every)
      const f = EZ.io(c01((T0 - idx * every - (every - 0.4)) / 0.4))
      const cur = idx % tabs.length
      const nxt = (idx + 1) % tabs.length
      const pos = cur + (nxt === 0 && cur !== 0 ? -cur : nxt - cur) * f
      const tw = sw / tabs.length
      fillR(c, sx0 + u * 0.5 + pos * tw, b.y + u * 0.5, tw - u, sh - u, (sh - u) / 2, pal.dark ? '#ffffff' : pal.fg)
      tabs.forEach((s, i) => {
        const on = 1 - c01(Math.abs(i - pos))
        tx(c, s, sx0 + tw * (i + 0.5), b.y + sh / 2, { size: u * 1.85, weight: 650, color: mix(pal.fg2, pal.dark ? '#0b0d14' : '#ffffff', on), align: 'center', maxW: tw - u })
      })
      const cb: Box = { x: b.x, y: b.y + sh + u * 2.4, w: b.w, h: b.h - sh - u * 2.4 }
      glass(sx, cb.x, cb.y, cb.w, cb.h, u * 2, { strong: true })
      const content = (which: number, a: number, dy: number): void => {
        if (a <= 0.01) return
        c.save()
        c.globalAlpha *= a
        c.translate(0, dy)
        const pad = u * 3
        const ib: Box = { x: cb.x + pad, y: cb.y + pad + u * 3, w: cb.w - pad * 2, h: cb.h - pad * 2 - u * 3 }
        tx(c, tabs[which], cb.x + pad, cb.y + pad + u, { size: u * 2.2, weight: 700, color: pal.fg })
        const kind = which % 3
        if (kind === 0) {
          const vals = [3, 4, 3.5, 5.2, 4.8, 6.4, 7.2, 8.6]
          const pts = vals.map((v, i) => [ib.x + (ib.w * i) / (vals.length - 1), ib.y + ib.h - (v / 9) * ib.h] as [number, number])
          c.beginPath()
          pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
          c.strokeStyle = pal.a1
          c.lineWidth = Math.max(2, u * 0.35)
          c.lineJoin = 'round'
          c.stroke()
          c.lineTo(ib.x + ib.w, ib.y + ib.h)
          c.lineTo(ib.x, ib.y + ib.h)
          c.closePath()
          const g = c.createLinearGradient(0, ib.y, 0, ib.y + ib.h)
          g.addColorStop(0, al(pal.a1, 0.3))
          g.addColorStop(1, al(pal.a1, 0))
          c.fillStyle = g
          c.fill()
        } else if (kind === 1) {
          const vals = [0.5, 0.8, 0.62, 0.95, 0.7, 0.85]
          const gw = ib.w / vals.length
          vals.forEach((v, i) => fillR(c, ib.x + i * gw + gw * 0.2, ib.y + ib.h * (1 - v), gw * 0.6, ib.h * v, u * 0.6, i === 3 ? pal.a2 : al(pal.a2, 0.4)))
        } else {
          for (let i = 0; i < 4; i++) {
            const yy = ib.y + i * (ib.h / 4) + ib.h / 8
            avatar(sx, ib.x + u * 2, yy, u * 1.6, i + which, '剪字配导'[i])
            skel(sx, ib.x + u * 5, yy - u * 0.5, ib.w * 0.5, u * 1, u * 0.5, sx.t + i)
            badge(sx, ['完成', '进行中', '待处理', '完成'][i], ib.x + ib.w, yy, [pal.ok, pal.a2, pal.warn, pal.ok][i], u * 1.4, 'right')
          }
        }
        c.restore()
      }
      content(cur, 1 - f, -f * u * 2)
      content(nxt, f, (1 - f) * u * 2)
      c.restore()
    }
  },
  {
    id: 'kanban',
    cn: '看板拖拽',
    note: '三列看板（待办 / 进行中 / 已完成），光标抓起一张卡（卡片抬起、带阴影、微微歪着）拖到最后一列放下，那一列的计数 +1',
    cat: 'ui',
    sec: 5.5,
    still: 3.6,
    params: [T('columns', '三列名字（/ 分开）', '待办/进行中/已完成'), T('card', '被拖的那张卡', '剪辑「产品发布会」'), T('cards', '其他卡（/ 分开）', '写分镜脚本/挑选 BGM/客户审片/配字幕/导出封面')],
    sounds: [{ at: 1.2, sfx: 'mouse-click', gain: -14 }, { at: 1.3, sfx: 'whoosh-soft', gain: -20 }, { at: 2.6, sfx: 'snap', gain: -14 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const cols = items(sx.s('columns')).slice(0, 3)
      const others = items(sx.s('cards'))
      const b = panelBox(sx, 1.6, 0.8, 0.8)
      const n = 3
      const gap = u * 2
      const cw = (b.w - gap * (n - 1)) / n
      const ch = u * 7
      const colors = [pal.mute, pal.a2, pal.ok]
      const grab = 1.2
      const drop = 2.6
      const k = EZ.out(c01(sx.T / 0.7))
      c.save()
      c.globalAlpha *= k
      for (let i = 0; i < n; i++) {
        const x = b.x + i * (cw + gap)
        glass(sx, x, b.y, cw, b.h, u * 1.6, { a: 0.85 })
        circ(c, x + u * 2.4, b.y + u * 3, u * 0.6, colors[i])
        tx(c, cols[i] ?? '', x + u * 4, b.y + u * 3, { size: u * 1.85, weight: 650, color: pal.fg, maxW: cw - u * 10 })
        const cnt = (i === 0 ? 3 : i === 1 ? 2 : 1) + (i === 2 && sx.T > drop ? 1 : 0) - (i === 0 && sx.T > grab ? 1 : 0)
        tx(c, String(cnt), x + cw - u * 2.4, b.y + u * 3, { size: u * 1.7, weight: 650, color: pal.fg2, align: 'right' })
        const nCards = i === 0 ? 3 : i === 1 ? 2 : 1
        for (let j = 0; j < nCards; j++) {
          if (i === 0 && j === 0 && sx.T > grab) continue
          let yy = b.y + u * 6 + j * (ch + u * 1.2)
          if (i === 0 && sx.T > grab && j > 0) yy -= (ch + u * 1.2) * EZ.out(c01((sx.T - grab) / 0.4))
          const kk = EZ.out(c01((sx.T - 0.2 - (i * 3 + j) * 0.06) / 0.5))
          c.save()
          c.globalAlpha *= kk
          fillR(c, x + u, yy, cw - u * 2, ch, u * 1, pal.dark ? 'rgba(255,255,255,0.06)' : '#fff')
          strokeR(c, x + u, yy, cw - u * 2, ch, u * 1, pal.line2, 1)
          tx(c, i === 0 && j === 0 ? sx.s('card') : others[(i * 3 + j) % Math.max(1, others.length)] ?? '', x + u * 2.2, yy + ch * 0.38, { size: u * 1.6, weight: 600, color: pal.fg, maxW: cw - u * 5 })
          skel(sx, x + u * 2.2, yy + ch * 0.66, cw * 0.4, u * 0.8, u * 0.4, sx.t + j)
          c.restore()
        }
      }
      const from = { x: b.x + u, y: b.y + u * 6 }
      const to = { x: b.x + 2 * (cw + gap) + u, y: b.y + u * 6 + (ch + u * 1.2) }
      const f = EZ.io(c01((sx.T - grab - 0.1) / (drop - grab - 0.1)))
      const lift = sx.T > grab ? (sx.T < drop ? 1 : 1 - EZ.out(c01((sx.T - drop) / 0.3))) : 0
      const px = lerp(from.x, to.x, f)
      const py = lerp(from.y, to.y, f) - lift * u * 1.5
      c.save()
      c.translate(px + (cw - u * 2) / 2, py + ch / 2)
      c.rotate(lift * 0.05 * Math.sin(Math.PI * Math.max(0.2, f)))
      c.scale(1 + lift * 0.04, 1 + lift * 0.04)
      if (lift > 0) {
        c.shadowColor = 'rgba(0,0,0,0.5)'
        c.shadowBlur = u * 4 * lift
        c.shadowOffsetY = u * 2 * lift
      }
      fillR(c, -(cw - u * 2) / 2, -ch / 2, cw - u * 2, ch, u * 1, pal.dark ? mix('rgba(40,44,64,1)', pal.a1, 0.12 * lift) : '#fff')
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      strokeR(c, -(cw - u * 2) / 2, -ch / 2, cw - u * 2, ch, u * 1, lift > 0 ? pal.a1 : pal.line2, Math.max(1, u * 0.15))
      tx(c, sx.s('card'), -(cw - u * 2) / 2 + u * 1.2, -ch * 0.12, { size: u * 1.6, weight: 600, color: pal.fg, maxW: cw - u * 5 })
      badge(sx, sx.T > drop ? '已完成' : '剪辑中', -(cw - u * 2) / 2 + u * 1.2, ch * 0.2, sx.T > drop ? pal.ok : pal.a2, u * 1.2)
      c.restore()
      drawCursor(sx, [
        { t: 0.4, x: b.x + cw * 0.9, y: b.y + b.h * 0.8 },
        { t: grab, x: from.x + cw * 0.5, y: from.y + ch * 0.5, click: true },
        { t: drop, x: to.x + cw * 0.5, y: to.y + ch * 0.5 - u * 1.5, click: true },
        { t: 5, x: to.x + cw * 0.62, y: to.y + ch * 1.4 }
      ])
      c.restore()
    }
  },
  {
    id: 'table',
    cn: '数据表格',
    note: '表头 + 一行行数据从上往下错开滑进来（头像、名称、状态徽标、数值、迷你进度条），最后高亮其中一行',
    cat: 'ui',
    sec: 5,
    still: 2.4,
    params: [T('title', '表格标题', '本周项目'), T('rows', '行（/ 分开，每行「名称：状态：数值」，状态写 完成 / 进行中 / 待审 / 延期）', '产品发布会：完成：98%/品牌宣传片：进行中：64%/618 广告：待审：80%/用户访谈：进行中：35%/年终回顾：延期：12%'), R('hot', '高亮第几行（0 = 不高亮）', 'text', 0, 8, 1, 2)],
    sounds: [{ at: 0.2, sfx: 'swipe', gain: -20 }, { at: 1.9, sfx: 'tap', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const rows = items(sx.s('rows')).slice(0, 6).map((r) => r.split(/[:：]/))
      const b = panelBox(sx, 1.55, 0.74, 0.8)
      const k = EZ.out(c01(sx.T / 0.6))
      c.save()
      c.globalAlpha *= k
      glass(sx, b.x, b.y, b.w, b.h, u * 1.8, { strong: true })
      const pad = u * 2.6
      tx(c, sx.s('title'), b.x + pad, b.y + pad + u * 0.6, { size: u * 2.3, weight: 720, color: pal.fg })
      const hy = b.y + pad + u * 5
      const colX = [b.x + pad, b.x + b.w * 0.46, b.x + b.w * 0.66]
        ;['名称', '状态', '进度'].forEach((s, i) => tx(c, s, colX[i], hy, { size: u * 1.45, weight: 600, color: pal.mute }))
      line(c, b.x + pad, hy + u * 1.8, b.x + b.w - pad, hy + u * 1.8, pal.line, 1)
      const rh = (b.y + b.h - pad - (hy + u * 2.6)) / Math.max(4, rows.length)
      const st: Record<string, string> = { 完成: pal.ok, 进行中: pal.a2, 待审: pal.warn, 延期: pal.bad }
      const hot = Math.round(sx.n('hot', 2)) - 1
      rows.forEach(([name, status, val], i) => {
        const y = hy + u * 2.6 + i * rh + rh / 2
        const kk = EZ.out(c01((sx.T - 0.25 - i * 0.12) / 0.55))
        c.save()
        c.globalAlpha *= kk
        c.translate((1 - kk) * u * 3, 0)
        if (i === hot) {
          const hk = EZ.out(c01((sx.T - 1.9) / 0.4))
          fillR(c, b.x + u, y - rh * 0.44, b.w - u * 2, rh * 0.88, u * 1, al(pal.a1, 0.14 * hk))
          strokeR(c, b.x + u, y - rh * 0.44, b.w - u * 2, rh * 0.88, u * 1, al(pal.a1, 0.6 * hk), Math.max(1, u * 0.12))
        } else if (i) line(c, b.x + pad, y - rh / 2, b.x + b.w - pad, y - rh / 2, pal.line2, 1)
        avatar(sx, colX[0] + u * 1.5, y, u * 1.5, i + 1, name ?? '')
        tx(c, name ?? '', colX[0] + u * 4, y, { size: u * 1.75, weight: 600, color: pal.fg, maxW: colX[1] - colX[0] - u * 6 })
        badge(sx, status ?? '', colX[1], y, st[status ?? ''] ?? pal.a1, u * 1.35)
        const p = Number(String(val ?? '').replace(/[^\d.]/g, '')) / 100
        const bw = b.x + b.w - pad - colX[2] - u * 7
        fillR(c, colX[2], y - u * 0.4, bw, u * 0.8, u * 0.4, pal.line)
        fillR(c, colX[2], y - u * 0.4, bw * c01(p) * EZ.out(c01((sx.T - 0.5 - i * 0.12) / 0.9)), u * 0.8, u * 0.4, st[status ?? ''] ?? pal.a1)
        tx(c, val ?? '', b.x + b.w - pad, y, { size: u * 1.6, weight: 650, font: 'num', color: pal.fg, align: 'right' })
        c.restore()
      })
      c.restore()
    }
  },
  {
    id: 'darkmode',
    cn: '深浅色切换',
    note: '一张界面卡片，光标点一下右上角的太阳 / 月亮开关，新配色从开关那里一圈圆形扩散开，整张卡从深色换成浅色',
    cat: 'ui',
    sec: 5,
    still: 3.2,
    params: [T('title', '卡片标题', '外观'), T('caption', '卡片下面的字', '深色、浅色，跟着系统走')],
    sounds: [{ at: 1.4, sfx: 'mouse-click', gain: -14 }, { at: 1.5, sfx: 'whoosh-soft', gain: -18 }],
    draw: (sx) => {
      const { c, u } = sx
      const b = panelBox(sx, 1.4, 0.5, 0.7, 0.46)
      const k = EZ.out(c01(sx.T / 0.7))
      const sw = { x: b.x + b.w - u * 8, y: b.y + u * 4 }
      const f = EZ.io(c01((sx.T - 1.5) / 0.9))
      const dark = palOf({ ...sx.v, theme: sx.pal.dark ? sx.pal.id : 'midnight' })
      const light = palOf({ ...sx.v, theme: 'light' })
      const paint = (pal: typeof dark): void => {
        const s: Sx = { ...sx, pal }
        glass(s, b.x, b.y, b.w, b.h, u * 2, { strong: true, fill: pal.dark ? 'rgba(18,20,30,0.98)' : '#ffffff' })
        tx(c, sx.s('title'), b.x + u * 3, b.y + u * 4, { size: u * 2.4, weight: 720, color: pal.fg })
        fillR(c, sw.x - u * 0.5, sw.y - u * 1.8, u * 6.6, u * 3.6, u * 1.8, pal.dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)')
        circ(c, pal.dark ? sw.x + u * 1.3 : sw.x + u * 4.8, sw.y, u * 1.4, pal.dark ? '#ffffff' : '#0b1020')
        ico(c, pal.dark ? 'moon' : 'sun', pal.dark ? sw.x + u * 1.3 : sw.x + u * 4.8, sw.y, u * 1.7, pal.dark ? '#0b1020' : '#ffffff', { lw: 2 })
        const ib: Box = { x: b.x + u * 3, y: b.y + u * 8, w: b.w - u * 6, h: b.h - u * 11 }
        fillR(c, ib.x, ib.y, ib.w * 0.3, ib.h, u * 1.2, pal.dark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)')
        for (let i = 0; i < 4; i++) skel(s, ib.x + u * 1.4, ib.y + u * 2 + i * u * 3.6, ib.w * 0.3 - u * 2.8, u * 1.2, u * 0.6, sx.t + i)
        fillR(c, ib.x + ib.w * 0.34, ib.y, ib.w * 0.66, ib.h * 0.5, u * 1.2, gradX(c, ib.x, ib.x + ib.w, [al(pal.a1, 0.8), al(pal.a2, 0.8)]))
        for (let i = 0; i < 3; i++) skel(s, ib.x + ib.w * 0.34, ib.y + ib.h * 0.6 + i * u * 2.6, ib.w * (0.6 - i * 0.12), u * 1.2, u * 0.6, sx.t + i)
      }
      c.save()
      c.globalAlpha *= k
      c.translate(0, (1 - k) * u * 4)
      paint(dark)
      if (f > 0) {
        c.save()
        c.beginPath()
        c.arc(sw.x + u * 1.3, sw.y, Math.hypot(b.w, b.h) * f * 1.05, 0, TAU)
        c.clip()
        paint(light)
        c.restore()
      }
      tx(c, sx.s('caption'), sx.w / 2, b.y + b.h + u * 4, { size: u * 2, weight: 500, color: sx.pal.fg2, align: 'center', a: sx.k(0.5, 0.6) })
      c.restore()
      drawCursor(sx, [
        { t: 0.5, x: b.x + b.w * 0.6, y: b.y + b.h * 0.8 },
        { t: 1.4, x: sw.x + u * 1.6, y: sw.y + u * 0.4, click: true },
        { t: 3, x: sw.x + u * 3, y: sw.y + u * 6 }
      ])
    }
  }
]

/** 离屏 3D 倾斜画一个面板（paint 里拿到的 Sx 画布已经换成离屏层，坐标原点是面板左上角） */
function sxTilt(sx: Sx, key: string, b: Box, cy: number, sc: number, rot: number, paint: (s: Sx) => void): void {
  tilted(sx, key, b.w, b.h, b.x + b.w / 2, cy, sc, rot, 0, (c) => paint(onCtx(sx, c)))
}

export const UI_DESIGNS: SaasDesign[] = [...UI1, ...UI2_DESIGNS]
