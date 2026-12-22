/**
 * 三维动效 风格6「SaaS 网页动效」· 界面组件类（下半 12 款）：
 * AI 对话、AI 输入框、上传进度、代码编辑器、终端、日程、侧边导航、多人协作、AI 剪辑时间轴、支付结账、步骤引导、通知中心。
 */
import { R, T } from './fxWgKit'
import {
  EZ,
  H,
  TAU,
  al,
  avaColor,
  avatar,
  badge,
  bar,
  beam,
  button,
  c01,
  checkDot,
  chip,
  circ,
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
  mix,
  numTx,
  ripple,
  skel,
  strokeR,
  tx,
  windowFrame,
  type Box,
  type SaasDesign,
  type Sx
} from './fxEb7SaasKit'
import { input, panelBox } from './fxEb7SaasUiKit'

function drawCursor(sx: Sx, keys: Array<{ t: number; x: number; y: number; click?: boolean }>, a = 1, label?: string, color?: string): void {
  if (!keys.length || sx.T < keys[0].t) return
  const cur = cursorAt(keys, sx.T)
  if (cur.since < 0.6) ripple(sx, cur.cx, cur.cy, cur.since / 0.6, color)
  cursor(sx, cur.x, cur.y, { press: cur.press, a: a * c01((sx.T - keys[0].t) / 0.25), label, color })
}

/** 中文按宽度粗略折行（逐字） */
function wrapCJK(sx: Sx, s: string, size: number, maxW: number): string[] {
  const { c } = sx
  c.font = `500 ${Math.round(size)}px sans-serif`
  const out: string[] = []
  let line0 = ''
  for (const ch of Array.from(s)) {
    if (line0 && c.measureText(line0 + ch).width > maxW * 0.98) {
      out.push(line0)
      line0 = ch
    } else line0 += ch
  }
  if (line0) out.push(line0)
  return out
}

export const UI2_DESIGNS: SaasDesign[] = [
  {
    id: 'aichat',
    cn: 'AI 对话',
    note: '用户的问题气泡从右边弹出，AI 头像旁三个点跳着「思考」，然后回答一个字一个字流出来（带闪光图标），最后弹出两三个建议追问胶囊',
    cat: 'ui',
    sec: 6,
    still: 4.2,
    params: [T('ask', '用户的问题', '帮我把这段采访剪成 60 秒的精华'), T('answer', 'AI 的回答', '好的！我挑出了 6 个金句，按「问题 → 转折 → 结论」排好了顺序，并配上了字幕和背景音乐。'), T('chips', '建议追问（/ 分开）', '换一种节奏/加上片头/导出竖屏'), T('name', 'AI 的名字', 'Acme AI')],
    sounds: [{ at: 0.2, sfx: 'send', gain: -16 }, { at: 0.9, sfx: 'message-in', gain: -18 }, { at: 1.5, sfx: 'type', gain: -22 }, { at: 3.9, sfx: 'pop', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const b = panelBox(sx, 1.15, 0.5, 0.86)
      const k0 = EZ.out(c01(sx.T / 0.5))
      c.save()
      c.globalAlpha *= k0
      glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true })
      const pad = u * 2.6
      fillR(c, b.x + pad, b.y + pad, u * 3.6, u * 3.6, u * 1, gradX(c, b.x, b.x + u * 6, [pal.a1, pal.a2]))
      ico(c, 'sparkles', b.x + pad + u * 1.8, b.y + pad + u * 1.8, u * 2.1, '#fff', { lw: 2 })
      tx(c, sx.s('name'), b.x + pad + u * 4.8, b.y + pad + u * 1.8, { size: u * 1.9, weight: 700, color: pal.fg })
      badge(sx, '在线', b.x + b.w - pad, b.y + pad + u * 1.8, pal.ok, u * 1.3, 'right')
      line(c, b.x, b.y + pad * 2 + u * 3.2, b.x + b.w, b.y + pad * 2 + u * 3.2, pal.line2, 1)
      const fs = Math.min(u * 1.9, b.w * 0.042)
      // 用户
      const ask = sx.s('ask')
      const ka = EZ.back(c01((sx.T - 0.2) / 0.45))
      const al1 = wrapCJK(sx, ask, fs, b.w * 0.62)
      const aw = Math.min(b.w * 0.66, Math.max(...al1.map((l) => fs * Array.from(l).length * 1.0)) + fs * 2)
      const ah = al1.length * fs * 1.5 + fs * 1.4
      const ay = b.y + pad * 2 + u * 5.4
      const ax = b.x + b.w - pad - aw
      if (ka > 0.01) {
        c.save()
        c.globalAlpha *= c01(ka)
        c.translate(ax + aw, ay + ah)
        c.scale(lerp(0.6, 1, ka), lerp(0.6, 1, ka))
        c.translate(-(ax + aw), -(ay + ah))
        fillR(c, ax, ay, aw, ah, fs * 0.9, gradX(c, ax, ax + aw, [pal.a1, mix(pal.a1, pal.a2, 0.45)]))
        al1.forEach((l, i) => tx(c, l, ax + fs, ay + fs * 1.45 + i * fs * 1.5, { size: fs, weight: 550, color: '#fff' }))
        c.restore()
      }
      // AI
      const by = ay + ah + u * 2.4
      const kb = EZ.out(c01((sx.T - 0.9) / 0.4))
      if (kb > 0.01) {
        avatar(sx, b.x + pad + u * 1.8, by + u * 1.8, u * 1.8, 4, 'A', { a: kb })
        const ans = sx.s('answer')
        const n = Math.floor(Math.max(0, sx.T - 1.5) * 16)
        const lines = wrapCJK(sx, ans, fs, b.w - pad * 2 - u * 8)
        const bx = b.x + pad + u * 4.6
        const bw = b.w - pad * 2 - u * 4.6
        if (n <= 0) {
          const dh = fs * 2.6
          fillR(c, bx, by, fs * 5, dh, fs * 0.9, pal.dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)')
          for (let i = 0; i < 3; i++) circ(c, bx + fs * (1.4 + i * 1.1), by + dh / 2 - Math.abs(Math.sin(sx.t * 6 + i)) * fs * 0.35, fs * 0.22, pal.fg2)
        } else {
          let left = n
          const shown = lines.map((l) => {
            const a = Array.from(l)
            const s = a.slice(0, Math.max(0, left)).join('')
            left -= a.length
            return s
          })
          const bh = Math.max(1, shown.filter(Boolean).length) * fs * 1.55 + fs * 1.4
          fillR(c, bx, by, bw, bh, fs * 0.9, pal.dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)')
          shown.forEach((l, i) => {
            if (l) tx(c, l, bx + fs, by + fs * 1.45 + i * fs * 1.55, { size: fs, weight: 450, color: pal.fg })
          })
          const done = n >= Array.from(ans).length
          if (!done) ico(c, 'sparkles', bx + bw - fs * 1.2, by + fs * 1.2, fs * 1.1, pal.a1, { lw: 2, a: 0.6 + 0.4 * Math.sin(sx.t * 8) })
          const cy = by + bh + u * 2.4
          const doneT = 1.5 + Array.from(ans).length / 16
          let cx = bx
          items(sx.s('chips')).slice(0, 3).forEach((s, i) => {
            const kc = EZ.back(c01((sx.T - doneT - 0.1 - i * 0.12) / 0.4))
            if (kc <= 0.01) return
            cx += chip(sx, s, cx, cy, { size: u * 1.5, icon: 'sparkles', a: c01(kc), color: pal.fg }) + u
          })
        }
      }
      // 底部输入
      const ih = u * 4.6
      input(sx, { x: b.x + pad, y: b.y + b.h - pad - ih, w: b.w - pad * 2, h: ih }, { value: '', typed: 0, focus: 0, placeholder: '问点什么…', icon: 'message-chatbot' })
      c.restore()
    }
  },
  {
    id: 'prompt',
    cn: 'AI 输入框',
    note: '一个大输入框，边框一圈流光一直在转，里面一句提示词被打出来，按下「生成」后下面三张结果卡从骨架屏变成彩色缩略图',
    cat: 'ui',
    sec: 6,
    still: 4,
    params: [T('prompt', '提示词', '一条 30 秒的咖啡店开业宣传片，温暖、复古胶片感'), T('btn', '按钮', '生成'), T('results', '三张结果卡的名字（/ 分开）', '版本 A · 胶片/版本 B · 暖调/版本 C · 快剪')],
    sounds: [{ at: 0.4, sfx: 'keyboard', gain: -18 }, { at: 2.1, sfx: 'mouse-click', gain: -14 }, { at: 2.3, sfx: 'magic-shimmer', gain: -16 }, { at: 3.3, sfx: 'reveal', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const pw = Math.min(sx.w * (sx.P ? 0.9 : 0.62), u * 86)
      const ph = u * 10
      const px = sx.w / 2 - pw / 2
      const py = sx.h * (sx.P ? 0.26 : 0.24)
      const k = EZ.out(c01(sx.T / 0.6))
      c.save()
      c.globalAlpha *= k
      glow(c, sx.w / 2, py + ph / 2, pw * 0.6, pal.a1, 0.22)
      glass(sx, px, py, pw, ph, u * 2.4, { strong: true })
      beam(sx, px, py, pw, ph, u * 2.4, (sx.t * 0.35) % 1, { len: 0.22 })
      const p = sx.s('prompt')
      const n = Math.round(Array.from(p).length * c01((sx.T - 0.4) / 1.4))
      const shown = Array.from(p).slice(0, n).join('')
      const lines = wrapCJK(sx, shown, u * 2, pw - u * 18)
      let lastW = 0
      lines.slice(0, 2).forEach((l, i) => {
        lastW = tx(c, l, px + u * 2.4, py + u * 3.2 + i * u * 3, { size: u * 2, weight: 500, color: pal.fg })
      })
      if (n < Array.from(p).length && Math.floor(sx.t * 2.4) % 2 === 0) fillR(c, px + u * 2.6 + lastW, py + u * 3.2 + (Math.min(2, Math.max(1, lines.length)) - 1) * u * 3 - u * 1.2, Math.max(1.5, u * 0.16), u * 2.4, 1, pal.a1)
      const press = c01((sx.T - 2.05) / 0.08) * (1 - c01((sx.T - 2.2) / 0.1))
      button(sx, sx.s('btn'), px + pw - u * 8.4, py + ph - u * 3.4, { size: u * 1.7, primary: true, press, icon: 'sparkles', w: u * 13 })
      c.restore()
      const res = items(sx.s('results')).slice(0, 3)
      const n3 = sx.P ? 1 : 3
      const gap = u * 2
      const cw = sx.P ? pw : (pw - gap * 2) / 3
      const ch = cw * (sx.P ? 0.36 : 0.72)
      res.slice(0, sx.P ? 3 : n3).forEach((s, i) => {
        const kk = EZ.out(c01((sx.T - 2.3 - i * 0.15) / 0.6))
        if (kk <= 0.01) return
        const x = sx.P ? px : px + i * (cw + gap)
        const y = sx.P ? py + ph + u * 3 + i * (ch + gap) : py + ph + u * 4
        c.save()
        c.globalAlpha *= kk
        c.translate(0, (1 - kk) * u * 3)
        glass(sx, x, y, cw, ch, u * 1.6, { strong: true })
        const ib: Box = { x: x + u, y: y + u, w: cw - u * 2, h: ch - u * 5 }
        const ready = EZ.out(c01((sx.T - 3.2 - i * 0.2) / 0.6))
        skel(sx, ib.x, ib.y, ib.w, ib.h, u * 1, sx.t)
        if (ready > 0) {
          c.save()
          c.globalAlpha *= ready
          const col1 = [pal.a1, pal.a3, pal.a2][i]
          fillR(c, ib.x, ib.y, ib.w, ib.h, u * 1, gradY(c, ib.y, ib.y + ib.h, [mix(col1, '#ffffff', 0.2), mix(col1, '#000000', 0.55)]))
          glow(c, ib.x + ib.w * 0.7, ib.y + ib.h * 0.3, ib.h * 0.6, '#ffd9a8', 0.5)
          circ(c, ib.x + ib.w / 2, ib.y + ib.h / 2, Math.min(ib.w, ib.h) * 0.13, 'rgba(255,255,255,0.25)')
          ico(c, 'player-play', ib.x + ib.w / 2, ib.y + ib.h / 2, Math.min(ib.w, ib.h) * 0.14, '#fff', { fill: true })
          c.restore()
        }
        tx(c, s, x + u * 1.4, y + ch - u * 2, { size: u * 1.6, weight: 600, color: pal.fg, maxW: cw - u * 3 })
        c.restore()
      })
      drawCursor(sx, [
        { t: 1.2, x: px + pw * 0.6, y: py + ph + u * 10 },
        { t: 2.0, x: px + pw - u * 8, y: py + ph - u * 3, click: true },
        { t: 3.2, x: px + pw - u * 3, y: py + ph + u * 8 }
      ])
    }
  },
  {
    id: 'upload',
    cn: '上传进度',
    note: '虚线框的拖放区，一个文件图标被光标拖进来，框亮起；进度条走到 100%（文件名、大小、百分比跟着跳），最后打勾「上传完成」',
    cat: 'ui',
    sec: 5.5,
    still: 3.8,
    params: [T('file', '文件名', '发布会-原片.mp4'), T('size', '大小', '2.4 GB'), T('hint', '拖放区的提示', '把素材拖到这里'), T('done', '完成后的字', '上传完成，AI 正在分析')],
    sounds: [{ at: 0.9, sfx: 'whoosh-soft', gain: -18 }, { at: 1.3, sfx: 'pop', gain: -16 }, { at: 1.4, sfx: 'riser', gain: -22 }, { at: 3.4, sfx: 'success', gain: -16 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const b = panelBox(sx, 1.5, 0.5, 0.66)
      const k = EZ.out(c01(sx.T / 0.6))
      c.save()
      c.globalAlpha *= k
      glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true })
      const dz: Box = { x: b.x + u * 2.4, y: b.y + u * 2.4, w: b.w - u * 4.8, h: b.h * 0.56 }
      const over = c01((sx.T - 0.9) / 0.3) * (1 - c01((sx.T - 1.4) / 0.4))
      fillR(c, dz.x, dz.y, dz.w, dz.h, u * 1.4, al(pal.a1, 0.05 + over * 0.12))
      c.setLineDash([u * 1, u * 0.8])
      c.lineDashOffset = -sx.t * u * 3
      strokeR(c, dz.x, dz.y, dz.w, dz.h, u * 1.4, over > 0.05 ? pal.a1 : al(pal.fg, 0.25), Math.max(1.2, u * 0.16))
      c.setLineDash([])
      ico(c, 'cloud-upload', dz.x + dz.w / 2, dz.y + dz.h * 0.42, u * 4.6, over > 0.1 ? pal.a1 : pal.fg2, { lw: 1.8 })
      tx(c, sx.s('hint'), dz.x + dz.w / 2, dz.y + dz.h * 0.74, { size: u * 1.8, weight: 550, color: pal.fg2, align: 'center' })
      // 进度行
      const p = EZ.io(c01((sx.T - 1.4) / 1.9))
      const ry = b.y + b.h * 0.8
      const kr = EZ.out(c01((sx.T - 1.3) / 0.4))
      if (kr > 0) {
        c.save()
        c.globalAlpha *= kr
        fillR(c, b.x + u * 2.4, ry - u * 2.6, u * 5.2, u * 5.2, u * 1.2, al(pal.a2, 0.16))
        ico(c, 'movie', b.x + u * 5, ry, u * 2.6, pal.a2, { lw: 2 })
        tx(c, sx.s('file'), b.x + u * 9, ry - u * 1.2, { size: u * 1.8, weight: 650, color: pal.fg, maxW: b.w * 0.5 })
        tx(c, `${(p * 100).toFixed(0)}% · ${sx.s('size')}`, b.x + b.w - u * 2.4, ry - u * 1.2, { size: u * 1.5, weight: 600, font: 'num', color: pal.fg2, align: 'right' })
        bar(sx, b.x + u * 9, ry + u * 1.2, b.w - u * 11.4, u * 0.9, p, p >= 1 ? pal.ok : gradX(c, b.x, b.x + b.w, [pal.a1, pal.a2]))
        c.restore()
      }
      const dn = EZ.out(c01((sx.T - 3.4) / 0.5))
      if (dn > 0) {
        c.save()
        c.globalAlpha *= dn
        fillR(c, dz.x, dz.y, dz.w, dz.h, u * 1.4, pal.dark ? 'rgba(14,16,24,0.92)' : 'rgba(255,255,255,0.95)')
        checkDot(sx, dz.x + dz.w / 2, dz.y + dz.h * 0.4, u * 3.6, c01((sx.T - 3.4) / 0.7))
        tx(c, sx.s('done'), dz.x + dz.w / 2, dz.y + dz.h * 0.78, { size: u * 1.9, weight: 650, color: pal.fg, align: 'center', maxW: dz.w * 0.9 })
        c.restore()
      }
      c.restore()
      // 拖进来的文件
      const fk = EZ.io(c01((sx.T - 0.4) / 0.9))
      if (sx.T > 0.3 && sx.T < 1.45) {
        const fx = lerp(b.x + b.w + u * 6, dz.x + dz.w / 2, fk)
        const fy = lerp(b.y - u * 6, dz.y + dz.h * 0.45, fk)
        c.save()
        c.translate(fx, fy)
        c.rotate((1 - fk) * 0.2)
        glass(sx, -u * 4, -u * 5, u * 8, u * 10, u * 1.2, { strong: true })
        ico(c, 'movie', 0, -u * 0.6, u * 4, pal.a2, { lw: 2 })
        tx(c, 'MP4', 0, u * 3, { size: u * 1.3, weight: 700, color: pal.fg2, align: 'center' })
        c.restore()
        cursor(sx, fx + u * 3, fy + u * 3, { press: 1 })
      }
    }
  },
  {
    id: 'code',
    cn: '代码编辑器',
    note: '编辑器窗口（行号、语法高亮），一行行代码打出来，AI 补全的灰色幽灵字出现、按 Tab 后变成正常代码，右下角弹出「AI 补全」小标',
    cat: 'ui',
    sec: 6,
    still: 4.2,
    params: [T('file', '文件名', 'export.ts'), T('code', '代码（/ 分行）', "import { Studio } from '@acme/sdk'/const video = await Studio.open('launch.mp4')/await video.autoCut({ length: 60 })/await video.subtitles({ lang: 'zh' })/await video.export('4k')"), R('ghost', '从第几行开始是 AI 补全', 'text', 1, 10, 1, 4)],
    sounds: [{ at: 0.3, sfx: 'keyboard', gain: -18 }, { at: 1.6, sfx: 'keyboard', gain: -18 }, { at: 3.1, sfx: 'tap', gain: -14 }, { at: 3.2, sfx: 'sparkle', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const b = panelBox(sx, 1.62, 0.78, 0.8)
      const k = EZ.out(c01(sx.T / 0.7))
      c.save()
      c.globalAlpha *= k
      c.translate(0, (1 - k) * u * 4)
      const inner = windowFrame(sx, b.x, b.y, b.w, b.h, { kind: 'mac', title: sx.s('file') })
      const lines = sx.s('code').split(/\s*\/(?=\S)(?![\/*])/).filter(Boolean)
      const ghostFrom = Math.max(1, Math.round(sx.n('ghost', 4))) - 1
      const fs = Math.min(u * 1.75, (inner.w - u * 8) / 44)
      const lh = fs * 1.9
      const x0 = inner.x + u * 6
      const y0 = inner.y + u * 3
      const kw = /^(import|from|const|await|export|async|function|return|let)$/
      const accept = sx.T > 3.1
      let typedChars = Math.floor(Math.max(0, sx.T - 0.3) * 30)
      lines.forEach((ln, i) => {
        const y = y0 + i * lh
        if (y > inner.y + inner.h - lh) return
        tx(c, String(i + 1), inner.x + u * 3.6, y, { size: fs, weight: 400, font: 'mono', color: pal.mute, align: 'right' })
        const ghost = i >= ghostFrom
        let shown = ln
        if (!ghost) {
          shown = ln.slice(0, Math.max(0, typedChars))
          typedChars -= ln.length
        } else if (sx.T < 2.4) return
        const ga = ghost ? EZ.out(c01((sx.T - 2.4 - (i - ghostFrom) * 0.08) / 0.4)) : 1
        let x = x0
        for (const tok of shown.match(/'[^']*'?|\w+|\s+|[^\w\s]/g) ?? []) {
          const col = ghost && !accept ? pal.mute : tok.startsWith("'") ? '#a5d6a7' : kw.test(tok) ? '#c792ea' : /^\d/.test(tok) ? '#f78c6c' : /^[A-Z]/.test(tok) ? '#ffcb6b' : /^\w/.test(tok) ? (pal.dark ? '#d6deeb' : '#24292e') : '#89ddff'
          x += tx(c, tok, x, y, { size: fs, weight: 450, font: 'mono', color: pal.dark || ghost ? col : mix(col, '#000000', 0.35), a: ga * (ghost && !accept ? 0.7 : 1) })
        }
        if (!ghost && shown.length < ln.length && shown.length > 0 && Math.floor(sx.t * 2.4) % 2 === 0) fillR(c, x + 1, y - fs * 0.6, Math.max(1.5, u * 0.15), fs * 1.2, 1, pal.a1)
      })
      if (sx.T > 2.5 && !accept) {
        const gy = y0 + ghostFrom * lh
        chip(sx, 'Tab 接受', x0 + inner.w * 0.5, gy - lh * 0.9, { size: u * 1.3, icon: 'sparkles', a: EZ.out(c01((sx.T - 2.5) / 0.3)) })
      }
      const tk = EZ.back(c01((sx.T - 3.2) / 0.45))
      if (tk > 0) chip(sx, 'AI 补全 · 已接受 4 行', inner.x + inner.w - u * 2, inner.y + inner.h - u * 3, { size: u * 1.4, align: 'right', icon: 'sparkles', a: c01(tk), color: pal.fg })
      c.restore()
    }
  },
  {
    id: 'terminal',
    cn: '终端',
    note: '黑色终端窗口，一条命令打出来回车，下面滚出几行带对勾的输出，最后一行绿色「完成 · 用时」',
    cat: 'ui',
    sec: 5.5,
    still: 3.8,
    params: [T('cmd', '命令', 'npx acme deploy --prod'), T('out', '输出（/ 分开）', '打包 132 个文件/上传到 12 个节点/预热 CDN 缓存/健康检查通过'), T('done', '最后一行', '✓ 已上线 · 用时 8.2s')],
    sounds: [{ at: 0.3, sfx: 'keyboard', gain: -18 }, { at: 1.2, sfx: 'tap', gain: -16 }, { at: 3.4, sfx: 'success', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const b = panelBox(sx, 1.7, 0.7, 0.72)
      const k = EZ.out(c01(sx.T / 0.6))
      c.save()
      c.globalAlpha *= k
      c.translate(0, (1 - k) * u * 4)
      const dark = { ...sx, pal: { ...pal, dark: true, card2: 'rgba(8,9,13,0.97)' } }
      const inner = windowFrame(dark, b.x, b.y, b.w, b.h, { kind: 'mac', title: 'zsh — acme' })
      const fs = Math.min(u * 1.8, (inner.w - u * 6) / 40)
      const lh = fs * 1.9
      let y = inner.y + u * 3
      const x0 = inner.x + u * 3
      const cmd = sx.s('cmd')
      const n = Math.floor(Math.max(0, sx.T - 0.3) * 26)
      const pw = tx(c, '➜ ~ ', x0, y, { size: fs, weight: 600, font: 'mono', color: '#7ee787' })
      const tw = tx(c, cmd.slice(0, n), x0 + pw, y, { size: fs, weight: 500, font: 'mono', color: '#e6edf3' })
      if (n < cmd.length || sx.T < 1.2) if (Math.floor(sx.t * 2.4) % 2 === 0) fillR(c, x0 + pw + tw + 2, y - fs * 0.6, fs * 0.55, fs * 1.2, 1, '#e6edf3')
      const outs = items(sx.s('out')).slice(0, 6)
      outs.forEach((s, i) => {
        const at = 1.3 + i * 0.45
        if (sx.T < at) return
        y += lh
        const spin = sx.T < at + 0.35
        tx(c, spin ? '⠋⠙⠹⠸⠼⠴⠦⠧'[Math.floor(sx.t * 14) % 8] : '✓', x0, y, { size: fs, weight: 600, font: 'mono', color: spin ? pal.a2 : '#7ee787' })
        tx(c, s, x0 + fs * 1.6, y, { size: fs, weight: 450, font: 'mono', color: '#c9d1d9', maxW: inner.w - u * 8 })
        tx(c, `${(0.3 + H(i, 2) * 1.6).toFixed(1)}s`, inner.x + inner.w - u * 3, y, { size: fs * 0.9, weight: 450, font: 'mono', color: '#6e7681', align: 'right', a: spin ? 0 : 1 })
      })
      const dt = 1.3 + outs.length * 0.45 + 0.2
      if (sx.T > dt) {
        y += lh * 1.4
        const dk = EZ.out(c01((sx.T - dt) / 0.4))
        tx(c, sx.s('done'), x0, y, { size: fs * 1.05, weight: 700, font: 'mono', color: '#7ee787', a: dk })
      }
      c.restore()
    }
  },
  {
    id: 'calendar',
    cn: '日程',
    note: '一周的日历格子，几个彩色日程块一个个弹进对应的时间格，其中一块被光标往下拉长（时长变化），右上角的数字跟着改',
    cat: 'ui',
    sec: 5.5,
    still: 3.4,
    params: [T('title', '标题', '11 月 · 第 3 周'), T('events', '日程（/ 分开，每个「星期几(1–5)：开始小时：时长：名字」）', '1:10:1.5:选题会/2:14:2:拍摄/3:9:1:粗剪/3:15:1.5:客户审片/4:11:2:精剪/5:10:1:发布')],
    sounds: [{ at: 0.4, sfx: 'pop', gain: -20 }, { at: 0.7, sfx: 'pop', gain: -20 }, { at: 1.0, sfx: 'pop', gain: -20 }, { at: 2.2, sfx: 'mouse-click', gain: -14 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const b = panelBox(sx, 1.55, 0.74, 0.8)
      const k = EZ.out(c01(sx.T / 0.6))
      c.save()
      c.globalAlpha *= k
      glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true })
      const pad = u * 2.4
      tx(c, sx.s('title'), b.x + pad, b.y + pad + u, { size: u * 2.2, weight: 720, color: pal.fg })
      const gx = b.x + pad + u * 4
      const gy = b.y + pad + u * 6
      const gw = b.w - pad * 2 - u * 4
      const gh = b.h - pad * 2 - u * 6
      const days = ['周一', '周二', '周三', '周四', '周五']
      const dw = gw / 5
      const h0 = 9
      const h1 = 18
      const hh = gh / (h1 - h0)
      days.forEach((d, i) => tx(c, d, gx + dw * (i + 0.5), gy - u * 1.8, { size: u * 1.5, weight: 600, color: i === 2 ? pal.a1 : pal.fg2, align: 'center' }))
      for (let hr = h0; hr <= h1; hr += 1) {
        const y = gy + (hr - h0) * hh
        line(c, gx, y, gx + gw, y, pal.line2, 1)
        if (hr % 2 === 1) tx(c, `${hr}:00`, gx - u * 0.8, y, { size: u * 1.2, weight: 500, font: 'num', color: pal.mute, align: 'right' })
      }
      for (let i = 1; i < 5; i++) line(c, gx + dw * i, gy, gx + dw * i, gy + gh, pal.line2, 1)
      const evs = items(sx.s('events')).map((e) => e.split(/[:：]/))
      evs.forEach(([d, st, len, name], i) => {
        const day = Math.max(1, Math.min(5, Number(d) || 1)) - 1
        let L = Number(len) || 1
        const kk = EZ.back(c01((sx.T - 0.35 - i * 0.2) / 0.45))
        if (kk <= 0.01) return
        if (i === 3) L += EZ.io(c01((sx.T - 2.3) / 0.7)) * 1
        const x = gx + dw * day + u * 0.4
        const y = gy + ((Number(st) || 9) - h0) * hh + u * 0.2
        const hgt = L * hh - u * 0.4
        const col = avaColor(i + 1)
        c.save()
        c.globalAlpha *= c01(kk)
        c.translate(x + dw / 2, y + hgt / 2)
        c.scale(lerp(0.7, 1, kk), lerp(0.7, 1, kk))
        c.translate(-(x + dw / 2), -(y + hgt / 2))
        fillR(c, x, y, dw - u * 0.8, hgt, u * 0.7, al(col, pal.dark ? 0.28 : 0.2))
        fillR(c, x, y, u * 0.4, hgt, u * 0.2, col)
        tx(c, name ?? '', x + u * 1.2, y + u * 1.6, { size: u * 1.4, weight: 650, color: pal.fg, maxW: dw - u * 2.4 })
        if (hgt > u * 4) tx(c, `${st}:00 · ${L.toFixed(1)}h`, x + u * 1.2, y + u * 3.6, { size: u * 1.15, weight: 500, font: 'num', color: pal.fg2, maxW: dw - u * 2.4 })
        c.restore()
        if (i === 3) {
          const by = y + hgt
          const ex = x + (dw - u * 0.8) / 2
          drawCursor(sx, [
            { t: 1.4, x: ex + u * 8, y: by + u * 8 },
            { t: 2.2, x: ex, y: by - u * 0.4, click: true },
            { t: 3.0, x: ex, y: by - u * 0.4 },
            { t: 4.4, x: ex + u * 4, y: by + u * 5 }
          ])
        }
      })
      c.restore()
    }
  },
  {
    id: 'sidebar',
    cn: '侧边导航',
    note: '左侧导航栏一项项滑出来，选中高亮块沿着菜单一路往下滑（每停一下右边内容区换一块），底部是团队头像和存储用量条',
    cat: 'ui',
    sec: 6,
    still: 1.6,
    params: [T('items', '菜单（/ 分开）', '首页/项目/素材库/模板/团队/设置'), R('every', '每项停几秒', 'anim', 0.4, 2, 0.05, 0.9)],
    sounds: [{ at: 0.2, sfx: 'swipe', gain: -20 }, { at: 1.5, sfx: 'tick', gain: -20 }, { at: 2.4, sfx: 'tick', gain: -20 }, { at: 3.3, sfx: 'tick', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const b = panelBox(sx, 1.6, 0.78, 0.82)
      const k = EZ.out(c01(sx.T / 0.6))
      c.save()
      c.globalAlpha *= k
      glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true })
      const sw = Math.min(b.w * 0.3, u * 30)
      fillR(c, b.x, b.y, sw, b.h, u * 2, pal.dark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.03)')
      line(c, b.x + sw, b.y, b.x + sw, b.y + b.h, pal.line2, 1)
      fillR(c, b.x + u * 2, b.y + u * 2.2, u * 3.6, u * 3.6, u * 1, gradX(c, b.x, b.x + u * 6, [pal.a1, pal.a2]))
      tx(c, 'Acme', b.x + u * 6.6, b.y + u * 4, { size: u * 2, weight: 750, color: pal.fg })
      const list = items(sx.s('items')).slice(0, 7)
      const icons = ['home', 'folder', 'photo', 'layout-grid', 'users', 'settings', 'chart-bar']
      const rh = u * 5
      const y0 = b.y + u * 9
      const every = sx.n('every', 0.9)
      const T0 = Math.max(0, sx.T - 0.8)
      const idx = Math.min(list.length - 1, Math.floor(T0 / every))
      const f = EZ.io(c01((T0 - idx * every - (every - 0.3)) / 0.3))
      const pos = Math.min(list.length - 1, idx + (idx < list.length - 1 ? f : 0))
      fillR(c, b.x + u * 1.2, y0 + pos * rh + u * 0.4, sw - u * 2.4, rh - u * 0.8, u * 1, al(pal.a1, 0.18))
      fillR(c, b.x + u * 1.2, y0 + pos * rh + u * 1.4, u * 0.35, rh - u * 2.8, u * 0.2, pal.a1)
      list.forEach((s, i) => {
        const kk = EZ.out(c01((sx.T - 0.15 - i * 0.07) / 0.5))
        const on = 1 - c01(Math.abs(i - pos))
        c.save()
        c.globalAlpha *= kk
        c.translate((1 - kk) * -u * 3, 0)
        ico(c, icons[i % icons.length], b.x + u * 4, y0 + i * rh + rh / 2, u * 2.1, mix(pal.fg2, pal.a1, on), { lw: 2 })
        tx(c, s, b.x + u * 6.6, y0 + i * rh + rh / 2, { size: u * 1.8, weight: on > 0.5 ? 650 : 500, color: mix(pal.fg2, pal.fg, on), maxW: sw - u * 8 })
        c.restore()
      })
      tx(c, '存储', b.x + u * 2.4, b.y + b.h - u * 6.5, { size: u * 1.35, weight: 600, color: pal.mute })
      bar(sx, b.x + u * 2.4, b.y + b.h - u * 4.6, sw - u * 4.8, u * 0.8, 0.62 * EZ.out(c01((sx.T - 0.6) / 1.2)), gradX(c, b.x, b.x + sw, [pal.a1, pal.a2]))
      for (let i = 0; i < 4; i++) avatar(sx, b.x + u * 3.4 + i * u * 2.6, b.y + b.h - u * 2.2, u * 1.3, i + 2, '林周王陈'[i], { ring: pal.dark ? '#14161f' : '#fff' })
      // 内容区
      const cx = b.x + sw + u * 3
      const cw = b.w - sw - u * 6
      const kk = EZ.out(c01((T0 - idx * every) / 0.4))
      c.save()
      c.globalAlpha *= sx.T < 0.8 ? EZ.out(c01((sx.T - 0.3) / 0.5)) : kk
      tx(c, list[idx] ?? '', cx, b.y + u * 4.4, { size: u * 2.6, weight: 750, color: pal.fg })
      const cols = 3
      const tw = (cw - u * 2 * (cols - 1)) / cols
      for (let i = 0; i < 6; i++) {
        const x = cx + (i % cols) * (tw + u * 2)
        const y = b.y + u * 9 + Math.floor(i / cols) * (tw * 0.75 + u * 2)
        if (y + tw * 0.75 > b.y + b.h - u) break
        fillR(c, x, y, tw, tw * 0.62, u * 1.1, gradY(c, y, y + tw * 0.62, [al(avaColor(i + idx), 0.45), al(avaColor(i + idx + 2), 0.12)]))
        skel(sx, x, y + tw * 0.62 + u * 0.8, tw * 0.6, u * 0.9, u * 0.45, sx.t + i)
      }
      c.restore()
      c.restore()
    }
  },
  {
    id: 'collab',
    cn: '多人协作',
    note: '一块画布上几张卡片，三个带名字的彩色光标同时在动（一个在选中框、一个在拖卡片、一个在打字），右上角头像叠在一起「3 人在线」',
    cat: 'ui',
    sec: 6,
    still: 2.4,
    params: [T('names', '三个人的名字（/ 分开）', '小林/阿周/Mia'), T('title', '画布标题', '发布会分镜 · 共享')],
    sounds: [{ at: 0.3, sfx: 'pop', gain: -20 }, { at: 1.2, sfx: 'tap', gain: -20 }, { at: 2.2, sfx: 'type', gain: -22 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const names = items(sx.s('names')).slice(0, 3)
      const b = panelBox(sx, 1.6, 0.8, 0.82)
      const k = EZ.out(c01(sx.T / 0.6))
      c.save()
      c.globalAlpha *= k
      glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true })
      c.save()
      c.beginPath()
      c.rect(b.x, b.y, b.w, b.h)
      c.clip()
      for (let gx = b.x + u * 2; gx < b.x + b.w; gx += u * 3) for (let gy = b.y + u * 7; gy < b.y + b.h; gy += u * 3) circ(c, gx, gy, Math.max(0.6, u * 0.08), al(pal.fg, 0.14))
      c.restore()
      tx(c, sx.s('title'), b.x + u * 2.4, b.y + u * 3.4, { size: u * 1.9, weight: 700, color: pal.fg })
      names.forEach((n, i) => avatar(sx, b.x + b.w - u * 4 - i * u * 2.8, b.y + u * 3.4, u * 1.5, i + 1, n, { ring: pal.dark ? '#14161f' : '#fff' }))
      badge(sx, `${names.length} 人在线`, b.x + b.w - u * 4 - names.length * u * 2.8 - u * 1.4, b.y + u * 3.4, pal.ok, u * 1.25, 'right')
      const cards: Box[] = [
        { x: b.x + b.w * 0.08, y: b.y + b.h * 0.22, w: b.w * 0.25, h: b.h * 0.3 },
        { x: b.x + b.w * 0.4, y: b.y + b.h * 0.3, w: b.w * 0.25, h: b.h * 0.3 },
        { x: b.x + b.w * 0.7, y: b.y + b.h * 0.2, w: b.w * 0.22, h: b.h * 0.3 },
        { x: b.x + b.w * 0.15, y: b.y + b.h * 0.62, w: b.w * 0.32, h: b.h * 0.26 }
      ]
      const drag = Math.sin(t * 1.3) * u * 3
      cards.forEach((cb, i) => {
        const kk = EZ.back(c01((sx.T - 0.2 - i * 0.12) / 0.5))
        if (kk <= 0.01) return
        const dx = i === 1 ? drag : 0
        c.save()
        c.globalAlpha *= c01(kk)
        fillR(c, cb.x + dx, cb.y, cb.w, cb.h, u * 1.1, pal.dark ? 'rgba(255,255,255,0.06)' : '#fff')
        strokeR(c, cb.x + dx, cb.y, cb.w, cb.h, u * 1.1, pal.line, 1)
        fillR(c, cb.x + dx + u, cb.y + u, cb.w - u * 2, cb.h * 0.5, u * 0.8, gradY(c, cb.y, cb.y + cb.h * 0.5, [al(avaColor(i + 3), 0.55), al(avaColor(i + 5), 0.18)]))
        skel(sx, cb.x + dx + u, cb.y + cb.h * 0.5 + u * 2, cb.w * 0.6, u * 0.9, u * 0.45, t + i)
        c.restore()
      })
      // 选中框（第一个人）
      const sel = cards[0]
      const sk = EZ.out(c01((sx.T - 0.9) / 0.4))
      if (sk > 0) {
        c.strokeStyle = al(avaColor(1), sk)
        c.lineWidth = Math.max(1.5, u * 0.18)
        c.strokeRect(sel.x - u * 0.6, sel.y - u * 0.6, sel.w + u * 1.2, sel.h + u * 1.2)
      }
      const typed = '主视觉换成暖色调'.slice(0, Math.max(0, Math.floor((sx.T - 2) * 6)))
      if (typed) {
        const tb = cards[3]
        fillR(c, tb.x + u, tb.y + tb.h - u * 4, tb.w - u * 2, u * 3, u * 0.6, al(avaColor(3), 0.15))
        tx(c, typed, tb.x + u * 1.8, tb.y + tb.h - u * 2.5, { size: u * 1.4, weight: 550, color: pal.fg, maxW: tb.w - u * 4 })
      }
      const paths: Array<Array<{ t: number; x: number; y: number; click?: boolean }>> = [
        [
          { t: 0.4, x: sel.x + sel.w * 1.2, y: sel.y + sel.h * 1.4 },
          { t: 0.9, x: sel.x + sel.w, y: sel.y + sel.h, click: true },
          { t: 3, x: sel.x + sel.w * 0.9, y: sel.y + sel.h * 0.85 },
          { t: 6, x: sel.x + sel.w * 1.05, y: sel.y + sel.h * 1.1 }
        ],
        [
          { t: 0.6, x: cards[1].x, y: cards[1].y + cards[1].h * 1.6 },
          { t: 1.2, x: cards[1].x + cards[1].w * 0.5, y: cards[1].y + cards[1].h * 0.3, click: true }
        ],
        [
          { t: 0.8, x: cards[3].x + cards[3].w * 1.4, y: cards[3].y + cards[3].h },
          { t: 2.0, x: cards[3].x + cards[3].w * 0.6, y: cards[3].y + cards[3].h - u * 1.5, click: true },
          { t: 6, x: cards[3].x + cards[3].w * 0.7, y: cards[3].y + cards[3].h - u * 1.2 }
        ]
      ]
      paths.forEach((keys, i) => {
        if (!names[i]) return
        let ks = keys
        if (i === 1) ks = [...keys, { t: 6, x: cards[1].x + cards[1].w * 0.5 + drag, y: cards[1].y + cards[1].h * 0.3 }]
        const cur = cursorAt(ks, sx.T)
        const x = i === 1 && sx.T > 1.2 ? cards[1].x + cards[1].w * 0.5 + drag : cur.x
        if (sx.T > ks[0].t) cursor(sx, x, cur.y, { color: avaColor(i * 2 + 1), label: names[i], press: cur.press, a: c01((sx.T - ks[0].t) / 0.3) })
      })
      c.restore()
    }
  },
  {
    id: 'aicut',
    cn: 'AI 剪辑时间轴',
    note: '剪辑软件的时间轴：一堆素材块乱放着，按下「AI 粗剪」后它们一块块飞进轨道排好（视频 / 字幕 / 音乐三条），播放头开始走，右上角显示「节省 3 小时」',
    cat: 'ui',
    sec: 6,
    still: 4,
    params: [T('btn', '按钮', 'AI 一键粗剪'), T('saved', '右上角的字', '节省 3 小时'), T('tracks', '三条轨的名字（/ 分开）', '视频/字幕/音乐')],
    sounds: [{ at: 1.0, sfx: 'mouse-click', gain: -14 }, { at: 1.1, sfx: 'magic-shimmer', gain: -16 }, { at: 1.3, sfx: 'whoosh-soft', gain: -18 }, { at: 2.6, sfx: 'snap', gain: -16 }, { at: 3.0, sfx: 'ding', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const b = panelBox(sx, 1.75, 0.82, 0.76)
      const k = EZ.out(c01(sx.T / 0.6))
      c.save()
      c.globalAlpha *= k
      glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true })
      const pad = u * 2.4
      const press = c01((sx.T - 0.95) / 0.08) * (1 - c01((sx.T - 1.1) / 0.1))
      const bb = button(sx, sx.s('btn'), b.x + pad, b.y + pad + u * 1.6, { size: u * 1.6, primary: true, press, icon: 'sparkles', align: 'left', shine: c01((sx.T - 0.2) / 0.8) })
      const sv = EZ.back(c01((sx.T - 3.0) / 0.5))
      if (sv > 0) chip(sx, sx.s('saved'), b.x + b.w - pad, b.y + pad + u * 1.6, { size: u * 1.5, align: 'right', icon: 'clock', a: c01(sv), color: pal.fg })
      const names = items(sx.s('tracks')).slice(0, 3)
      const ty = b.y + pad + u * 6.5
      const th = (b.y + b.h - pad - ty) / 3
      const lx = b.x + pad + u * 6
      const lw = b.w - pad * 2 - u * 6
      const colors = [pal.a1, pal.a2, pal.a3]
      names.forEach((n, r) => {
        const y = ty + r * th
        fillR(c, lx, y + th * 0.1, lw, th * 0.8, u * 0.8, pal.dark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.03)')
        tx(c, n, b.x + pad, y + th / 2, { size: u * 1.5, weight: 600, color: pal.fg2 })
      })
      // 素材块：先散着，按下后飞进轨道
      const blocks = 12
      for (let i = 0; i < blocks; i++) {
        const r = i % 3
        const slot = Math.floor(i / 3)
        const w = lw / 4 - u * 0.6
        const tx0 = lx + slot * (lw / 4) + u * 0.3
        const ty0 = ty + r * th + th * 0.16
        const sx0 = bb.x + bb.w + u * 4 + H(i, 1) * (b.w * 0.5)
        const sy0 = b.y + pad + H(i, 2) * u * 4 - u
        const f = EZ.out(c01((sx.T - 1.25 - i * 0.08) / 0.7))
        const x = lerp(sx0, tx0, f)
        const y = lerp(sy0, ty0, f)
        const bw = lerp(w * 0.4, w, f)
        const bh = lerp(th * 0.4, th * 0.68, f)
        c.save()
        c.translate(x + bw / 2, y + bh / 2)
        c.rotate((1 - f) * (H(i, 3) - 0.5) * 0.6)
        fillR(c, -bw / 2, -bh / 2, bw, bh, u * 0.6, r === 0 ? gradY(c, -bh / 2, bh / 2, [al(colors[r], 0.9), al(mix(colors[r], '#000', 0.4), 0.9)]) : al(colors[r], 0.45))
        if (r === 2) for (let j = 0; j < bw / (u * 0.6); j++) {
          const hh = bh * 0.6 * (0.2 + 0.8 * Math.abs(Math.sin(j * 1.3 + i)))
          c.fillStyle = al(colors[r], 0.95)
          c.fillRect(-bw / 2 + j * u * 0.6, -hh / 2, u * 0.3, hh)
        }
        if (r === 1) skel(sx, -bw / 2 + u * 0.6, -u * 0.4, bw * 0.7, u * 0.8, u * 0.4, sx.t + i)
        c.restore()
      }
      if (sx.T > 2.7) {
        const p = ((sx.T - 2.7) * 0.18) % 1
        const px = lx + lw * p
        line(c, px, ty - u * 0.6, px, ty + th * 3, '#ff4d6d', Math.max(1.5, u * 0.22))
        circ(c, px, ty - u * 0.6, u * 0.6, '#ff4d6d')
      }
      c.restore()
      drawCursor(sx, [
        { t: 0.3, x: bb.x + bb.w * 1.6, y: bb.y + bb.h * 3 },
        { t: 0.95, x: bb.x + bb.w * 0.6, y: bb.y + bb.h * 0.55, click: true },
        { t: 2.4, x: bb.x + bb.w * 1.2, y: bb.y + bb.h * 2.6 }
      ])
    }
  },
  {
    id: 'checkout',
    cn: '支付结账',
    note: '结账卡片：左边订单金额，右边卡号 / 有效期一个个打进去，「支付」按钮按下转圈，然后整块变成绿色对勾和金额「支付成功」',
    cat: 'ui',
    sec: 5.5,
    still: 4,
    params: [T('plan', '套餐名', 'Pro 年付'), T('price', '金额', '¥1,288'), T('card', '卡号', '6222 •••• •••• 8888'), T('ok', '成功后的字', '支付成功，欢迎加入 Pro')],
    sounds: [{ at: 0.6, sfx: 'type', gain: -20 }, { at: 1.6, sfx: 'type', gain: -20 }, { at: 2.5, sfx: 'mouse-click', gain: -14 }, { at: 3.3, sfx: 'cash', gain: -16 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const b = panelBox(sx, sx.P ? 0.85 : 1.6, sx.P ? 0.86 : 0.66, 0.72)
      const k = EZ.out(c01(sx.T / 0.6))
      c.save()
      c.globalAlpha *= k
      c.translate(0, (1 - k) * u * 4)
      glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true })
      const done = EZ.out(c01((sx.T - 3.3) / 0.5))
      const pad = u * 3
      const split = sx.P ? 0 : b.w * 0.42
      if (done < 1) {
        c.save()
        c.globalAlpha *= 1 - done
        const lx = b.x + pad
        const ly = b.y + pad + u
        tx(c, '订单', lx, ly, { size: u * 1.5, weight: 600, color: pal.mute })
        tx(c, sx.s('plan'), lx, ly + u * 3.4, { size: u * 2.2, weight: 700, color: pal.fg })
        tx(c, sx.s('price'), lx, ly + u * 8, { size: u * 4.4, weight: 800, font: 'num', color: pal.fg })
        if (!sx.P) line(c, b.x + split, b.y + pad, b.x + split, b.y + b.h - pad, pal.line2, 1)
        const fx = sx.P ? b.x + pad : b.x + split + pad
        const fw = sx.P ? b.w - pad * 2 : b.w - split - pad * 2
        const fy = sx.P ? ly + u * 14 : b.y + pad + u * 3
        const fh = u * 5
        input(sx, { x: fx, y: fy, w: fw, h: fh }, { label: '卡号', value: sx.s('card'), typed: c01((sx.T - 0.6) / 0.8), focus: c01((sx.T - 0.5) / 0.1) * (1 - c01((sx.T - 1.45) / 0.1)), icon: 'credit-card' })
        input(sx, { x: fx, y: fy + fh + u * 4, w: fw * 0.48, h: fh }, { label: '有效期', value: '09 / 29', typed: c01((sx.T - 1.6) / 0.4), focus: c01((sx.T - 1.5) / 0.1) * (1 - c01((sx.T - 2.1) / 0.1)) })
        input(sx, { x: fx + fw * 0.52, y: fy + fh + u * 4, w: fw * 0.48, h: fh }, { label: 'CVC', value: '•••', typed: c01((sx.T - 2.0) / 0.3), focus: 0 })
        const by = fy + fh * 2 + u * 9
        const press = c01((sx.T - 2.5) / 0.08) * (1 - c01((sx.T - 2.65) / 0.1))
        if (sx.T < 2.6) button(sx, `支付 ${sx.s('price')}`, fx + fw / 2, by, { size: u * 1.8, primary: true, press, w: fw, icon: 'lock' })
        else {
          fillR(c, fx, by - u * 2.4, fw, u * 4.8, u * 1.5, gradX(c, fx, fx + fw, [pal.a1, pal.a2]))
          c.beginPath()
          c.arc(fx + fw / 2, by, u * 1.3, sx.t * 8, sx.t * 8 + TAU * 0.7)
          c.strokeStyle = '#fff'
          c.lineWidth = Math.max(1.5, u * 0.3)
          c.lineCap = 'round'
          c.stroke()
        }
        c.restore()
        drawCursor(sx, [{ t: 1.9, x: (sx.P ? b.x + pad : b.x + split + pad) + (sx.P ? b.w - pad * 2 : b.w - split - pad * 2) * 0.7, y: b.y + b.h + u * 6 }, { t: 2.45, x: (sx.P ? b.x + b.w / 2 : b.x + split + (b.w - split) / 2), y: (sx.P ? b.y + pad + u * 15 : b.y + pad + u * 3) + u * 19, click: true }, { t: 4, x: b.x + b.w * 0.8, y: b.y + b.h + u * 4 }], 1 - done)
      }
      if (done > 0) {
        c.save()
        c.globalAlpha *= done
        glow(c, b.x + b.w / 2, b.y + b.h * 0.4, b.h * 0.6, pal.ok, 0.25)
        checkDot(sx, b.x + b.w / 2, b.y + b.h * 0.36, u * 5, c01((sx.T - 3.3) / 0.7))
        numTx(c, sx.s('price'), b.x + b.w / 2, b.y + b.h * 0.6, { size: u * 4, weight: 800, color: pal.fg, align: 'center' })
        tx(c, sx.s('ok'), b.x + b.w / 2, b.y + b.h * 0.76, { size: u * 2, weight: 600, color: pal.fg2, align: 'center', maxW: b.w * 0.9 })
        c.restore()
      }
      c.restore()
    }
  },
  {
    id: 'stepper',
    cn: '步骤引导',
    note: '一条横向步骤条（圆点 + 连线），当前步的圆点呼吸发光、连线一段段填满、走过的变成对勾；下面的内容卡跟着换成这一步的标题和说明',
    cat: 'ui',
    sec: 6,
    still: 3,
    params: [T('steps', '步骤（/ 分开，每步「标题：说明」，2–5 步）', '导入素材：拖进视频、图片、音乐/AI 粗剪：自动挑出好镜头/精修包装：字幕、配乐、转场/一键发布：多平台同步上传'), R('every', '每步停几秒', 'anim', 0.6, 3, 0.05, 1.1)],
    sounds: [{ at: 0.6, sfx: 'pop', gain: -18 }, { at: 1.7, sfx: 'correct', gain: -18 }, { at: 2.8, sfx: 'correct', gain: -18 }, { at: 3.9, sfx: 'correct', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const steps = items(sx.s('steps')).slice(0, 5).map((s) => s.split(/[:：]/))
      const n = steps.length
      if (!n) return
      const every = sx.n('every', 1.1)
      const W0 = Math.min(sx.w * (sx.P ? 0.86 : 0.72), u * 100)
      const x0 = sx.w / 2 - W0 / 2
      const y0 = sx.h * 0.32
      const T0 = Math.max(0, sx.T - 0.5)
      const cur = Math.min(n - 1, Math.floor(T0 / every))
      const k = EZ.out(c01(sx.T / 0.6))
      c.save()
      c.globalAlpha *= k
      const gap = n > 1 ? W0 / (n - 1) : 0
      for (let i = 0; i < n - 1; i++) {
        const fill = EZ.io(c01((T0 - (i + 1) * every + 0.35) / 0.35))
        line(c, x0 + i * gap, y0, x0 + (i + 1) * gap, y0, pal.line, Math.max(2, u * 0.3))
        if (fill > 0) line(c, x0 + i * gap, y0, x0 + i * gap + gap * fill, y0, gradX(c, x0, x0 + W0, [pal.a1, pal.a2]), Math.max(2, u * 0.3))
      }
      steps.forEach(([title], i) => {
        const x = x0 + i * gap
        const done = i < cur
        const on = i === cur
        const r = u * 2
        if (on) glow(c, x, y0, r * 3.5, pal.a1, 0.35 + 0.15 * Math.sin(sx.t * 4))
        circ(c, x, y0, r, done ? pal.a1 : on ? (pal.dark ? '#181b28' : '#fff') : pal.dark ? '#14161f' : '#f1f3f8')
        strokeR(c, x - r, y0 - r, r * 2, r * 2, r, done || on ? pal.a1 : pal.line, Math.max(1.5, u * 0.22))
        if (done) ico(c, 'check', x, y0, r * 1.1, '#fff', { lw: 3 })
        else tx(c, String(i + 1), x, y0 + u * 0.1, { size: u * 1.7, weight: 700, font: 'num', color: on ? pal.a1 : pal.mute, align: 'center' })
        tx(c, title ?? '', x, y0 + u * 4.4, { size: u * (sx.P ? 1.6 : 1.75), weight: on ? 700 : 550, color: on ? pal.fg : pal.fg2, align: 'center', maxW: Math.max(u * 8, gap * 0.9) })
      })
      const cb: Box = { x: x0 - u * 2, y: y0 + u * 9, w: W0 + u * 4, h: sx.h * 0.36 }
      glass(sx, cb.x, cb.y, cb.w, cb.h, u * 2, { strong: true })
      const ck = EZ.out(c01((T0 - cur * every) / 0.45))
      const [title, desc] = steps[cur]
      c.save()
      c.globalAlpha *= ck
      c.translate((1 - ck) * u * 3, 0)
      tx(c, `STEP ${cur + 1}`, cb.x + u * 3, cb.y + u * 4, { size: u * 1.5, weight: 700, font: 'mono', color: pal.a1 })
      tx(c, title ?? '', cb.x + u * 3, cb.y + u * 8, { size: u * 3, weight: 750, color: pal.fg, maxW: cb.w - u * 6 })
      tx(c, desc ?? '', cb.x + u * 3, cb.y + u * 12, { size: u * 1.9, weight: 450, color: pal.fg2, maxW: cb.w - u * 6 })
      for (let i = 0; i < 3; i++) skel(sx, cb.x + u * 3, cb.y + u * (15.6 + i * 2.6), (cb.w - u * 6) * (0.9 - i * 0.2), u * 1, u * 0.5, sx.t + i)
      c.restore()
      c.restore()
    }
  },
  {
    id: 'bell',
    cn: '通知中心',
    note: '铃铛图标晃起来，右上角的红色数字一下下往上跳，然后下拉出一个通知面板，几条消息（头像 + 一句话 + 时间）依次滑入，未读的带主色小圆点',
    cat: 'ui',
    sec: 5.5,
    still: 3,
    params: [T('items', '消息（/ 分开，每条「谁：做了什么」）', '小林：给「发布会」留了 3 条批注/AI 助手：粗剪已完成，共 12 个片段/阿周：把你加进了「品牌片」项目/系统：本月导出额度还剩 80%'), R('count', '最后的未读数', 'text', 1, 99, 1, 4)],
    sounds: [{ at: 0.2, sfx: 'notify', gain: -16 }, { at: 0.5, sfx: 'tick', gain: -18 }, { at: 0.8, sfx: 'tick', gain: -18 }, { at: 1.2, sfx: 'popup', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const list = items(sx.s('items')).slice(0, 5)
      const pw = Math.min(sx.w * (sx.P ? 0.86 : 0.44), u * 60)
      const bx = sx.w / 2 + pw / 2 - u * 3
      const by = sx.h * 0.18
      const k = EZ.back(c01(sx.T / 0.45))
      const swing = Math.sin(sx.T * 22) * Math.exp(-sx.T * 2.2) * 0.4
      c.save()
      c.globalAlpha *= c01(k)
      glass(sx, bx - u * 3, by - u * 3, u * 6, u * 6, u * 1.6, { strong: true })
      c.save()
      c.translate(bx, by - u * 1.6)
      c.rotate(swing)
      ico(c, 'bell', 0, u * 1.6, u * 3, pal.fg, { lw: 2 })
      c.restore()
      const cnt = Math.min(Math.round(sx.n('count', 4)), Math.max(1, Math.floor((sx.T - 0.2) / 0.3) + 1))
      const ck = EZ.back(c01((sx.T - 0.2) / 0.3))
      circ(c, bx + u * 2.2, by - u * 2.2, u * 1.4 * ck, pal.bad)
      tx(c, String(cnt), bx + u * 2.2, by - u * 2.15, { size: u * 1.4, weight: 750, font: 'num', color: '#fff', align: 'center', a: ck })
      c.restore()
      const open = EZ.out(c01((sx.T - 1.2) / 0.5))
      if (open <= 0.01) return
      const px = sx.w / 2 - pw / 2
      const py = by + u * 5
      const rh = u * 7.2
      const ph = u * 6 + list.length * rh
      c.save()
      c.beginPath()
      c.rect(px - u * 5, py - u, pw + u * 10, (ph + u * 6) * open)
      c.clip()
      glass(sx, px, py, pw, ph, u * 1.8, { strong: true, fill: pal.dark ? 'rgba(20,22,32,0.98)' : '#fff' })
      tx(c, '通知', px + u * 2.4, py + u * 3, { size: u * 2, weight: 720, color: pal.fg })
      tx(c, '全部已读', px + pw - u * 2.4, py + u * 3, { size: u * 1.45, weight: 600, color: pal.a1, align: 'right' })
      list.forEach((s, i) => {
        const [who, what] = s.split(/[:：]/)
        const y = py + u * 6 + i * rh
        const kk = EZ.out(c01((sx.T - 1.4 - i * 0.12) / 0.45))
        c.save()
        c.globalAlpha *= kk
        c.translate((1 - kk) * u * 3, 0)
        if (i) line(c, px + u * 2, y, px + pw - u * 2, y, pal.line2, 1)
        avatar(sx, px + u * 4, y + rh / 2, u * 2, i + 1, who ?? '')
        tx(c, who ?? '', px + u * 7.2, y + rh * 0.36, { size: u * 1.7, weight: 700, color: pal.fg, maxW: pw * 0.4 })
        tx(c, what ?? '', px + u * 7.2, y + rh * 0.68, { size: u * 1.5, weight: 450, color: pal.fg2, maxW: pw - u * 13 })
        tx(c, `${i * 5 + 2} 分钟前`, px + pw - u * 2.4, y + rh * 0.36, { size: u * 1.25, weight: 500, color: pal.mute, align: 'right' })
        if (i < 2) circ(c, px + pw - u * 2.8, y + rh * 0.68, u * 0.55, pal.a1)
        c.restore()
      })
      c.restore()
    }
  }
]
