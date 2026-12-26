/**
 * 三维动效 风格6「SaaS 网页动效」· 流程与 AI 类（15 款）：
 * 自动化工作流、集成轨道、光束汇聚、处理管线、AI 核心、节点网络、多端同步、接口请求、安全防护、杂乱变整齐、架构分层、产品路线图、三步上手、一键生成、AI 扫描识别。
 */
import { R, T } from './fxWgKit'
import {
  EZ,
  H,
  TAU,
  accentFill,
  al,
  appIcon,
  avaColor,
  badge,
  beam,
  button,
  c01,
  checkDot,
  chip,
  circ,
  cursor,
  cursorAt,
  curvePts,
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
  poly,
  pulseOn,
  ripple,
  skel,
  strokeR,
  tx,
  type Box,
  type Pt,
  type SaasDesign,
  type Sx
} from './fxEb7SaasKit'

/** 「名字:图标」拆开；没写图标按顺序给一个 */
const DEF_ICONS = ['video', 'microphone', 'photo', 'music', 'message-circle', 'world', 'database', 'cloud', 'mail', 'calendar', 'brand-tabler', 'chart-bar']
function nodesOf(raw: string, icons = DEF_ICONS): Array<{ name: string; icon: string }> {
  return items(raw).map((s, i) => {
    const m = /^(.*?)[:：]([a-z0-9-]+)$/.exec(s)
    return m ? { name: m[1], icon: m[2] } : { name: s, icon: icons[i % icons.length] }
  })
}

/** 一个节点卡（图标方块 + 名字），返回中心 */
function nodeCard(sx: Sx, x: number, y: number, w: number, h: number, name: string, icon: string, col: string, o: { a?: number; hot?: number; sub?: string } = {}): void {
  const { c, u, pal } = sx
  const a = o.a ?? 1
  if (a <= 0.01) return
  c.save()
  c.globalAlpha *= a
  if (o.hot) glow(c, x + w / 2, y + h / 2, w * 0.9, col, 0.35 * o.hot)
  glass(sx, x, y, w, h, Math.min(h * 0.28, u * 1.6), { strong: true, tint: o.hot ? col : undefined })
  const is = Math.min(h * 0.56, u * 5)
  appIcon(sx, icon, x + h * 0.5, y + h / 2, is, col)
  tx(c, name, x + h * 0.5 + is * 0.75, y + h / 2 - (o.sub ? u * 1.1 : 0), { size: Math.min(u * 1.8, h * 0.26), weight: 650, color: pal.fg, maxW: w - h * 0.5 - is })
  if (o.sub) tx(c, o.sub, x + h * 0.5 + is * 0.75, y + h / 2 + u * 1.4, { size: Math.min(u * 1.35, h * 0.2), weight: 500, color: pal.fg2, maxW: w - h * 0.5 - is })
  c.restore()
}

export const FLOW_DESIGNS: SaasDesign[] = [
  {
    id: 'workflow',
    cn: '自动化工作流',
    note: '触发器 → 几个动作节点一个个弹出，节点之间的曲线连上、光点沿线流过去，每到一个节点它就亮一下打勾（竖屏改成竖排）',
    cat: 'flow',
    sec: 6,
    still: 3.4,
    params: [T('items', '节点（/ 分开，可写「名字:图标」）', '上传素材:cloud-upload/AI 识别:sparkles/自动剪辑:movie/生成字幕:cursor-text/发布:send'), T('trigger', '第一个节点上的小字', '触发器')],
    sounds: [{ at: 0.2, sfx: 'pop', gain: -20 }, { at: 0.5, sfx: 'pop', gain: -20 }, { at: 0.8, sfx: 'pop', gain: -20 }, { at: 1.5, sfx: 'data', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const list = nodesOf(sx.s('items')).slice(0, 6)
      const n = list.length
      if (!n) return
      const P = sx.P
      const nw = P ? Math.min(sx.w * 0.66, u * 34) : Math.min((sx.w * 0.9) / n - u * 2, u * 26)
      const nh = Math.min(u * 7.6, nw * 0.4)
      const pts: Pt[] = list.map((_, i) => (P ? [sx.w / 2, sx.h * 0.1 + ((sx.h * 0.8) * (i + 0.5)) / n] : [sx.w * 0.05 + ((sx.w * 0.9) * (i + 0.5)) / n, sx.h / 2 + (i % 2 ? u * 5 : -u * 5)]))
      const cols = [pal.a1, pal.a2, pal.a3, pal.ok, pal.warn, mix(pal.a1, pal.a2, 0.5)]
      for (let i = 0; i < n - 1; i++) {
        const a: Pt = P ? [pts[i][0], pts[i][1] + nh / 2] : [pts[i][0] + nw / 2, pts[i][1]]
        const b: Pt = P ? [pts[i + 1][0], pts[i + 1][1] - nh / 2] : [pts[i + 1][0] - nw / 2, pts[i + 1][1]]
        const path = curvePts(a, b, P ? 0 : i % 2 ? 0.18 : -0.18, 30)
        const kk = EZ.io(c01((sx.T - 0.5 - i * 0.3) / 0.5))
        if (kk <= 0) continue
        poly(c, path.slice(0, Math.max(2, Math.round(path.length * kk))), al(pal.fg, 0.22), Math.max(1.5, u * 0.22))
        c.setLineDash([u * 0.6, u * 0.8])
        c.lineDashOffset = -t * u * 6
        poly(c, path.slice(0, Math.max(2, Math.round(path.length * kk))), al(cols[i % cols.length], 0.6), Math.max(1.5, u * 0.22))
        c.setLineDash([])
        if (kk >= 1) pulseOn(c, path, ((t - 1.5 - i * 0.35) * 0.7) % 1.2, cols[(i + 1) % cols.length], u * 0.45, 0.35)
      }
      list.forEach((d, i) => {
        const kk = EZ.back(c01((sx.T - 0.15 - i * 0.3) / 0.5))
        const hit = 1 - c01(Math.abs(((t - 1.5 - (i - 0.6) * 0.35) * 0.7) % 1.2 - 1) * 4)
        const hot = sx.T > 1.5 ? Math.max(0, hit) : 0
        c.save()
        c.translate(pts[i][0], pts[i][1])
        c.scale(lerp(0.7, 1, c01(kk)), lerp(0.7, 1, c01(kk)))
        nodeCard(sx, -nw / 2, -nh / 2, nw, nh, d.name, d.icon, cols[i % cols.length], { a: c01(kk), hot, sub: i === 0 ? sx.s('trigger') : undefined })
        c.restore()
        if (sx.T > 2 + i * 0.25) checkDot(sx, pts[i][0] + nw / 2 - u * 0.4, pts[i][1] - nh / 2 + u * 0.4, u * 1.2, c01((sx.T - 2 - i * 0.25) / 0.5))
      })
    }
  },
  {
    id: 'orbit',
    cn: '集成轨道',
    note: '中间是产品图标（发光），外面两圈轨道上一个个应用图标慢慢绕着转，图标和中心之间不时连起一道光线',
    cat: 'flow',
    sec: 6,
    still: 2.2,
    params: [T('center', '中心的字（一两个字母）', 'A'), T('apps', '外圈应用（/ 分开，可写「名字:图标」）', '飞书:message-circle/钉钉:bell/微信:message-dots/抖音:music/B站:player-play/Notion:notebook/Figma:palette/GitHub:git-branch/Google:world/Zoom:video'), T('caption', '下面的字', '和你已经在用的工具无缝衔接')],
    sounds: [{ at: 0.2, sfx: 'magic-shimmer', gain: -18 }, { at: 0.6, sfx: 'pop', gain: -22 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const apps = nodesOf(sx.s('apps')).slice(0, 14)
      const cx = sx.w / 2
      const cy = sx.h * 0.46
      const R0 = Math.min(sx.w, sx.h) * 0.36
      const k0 = EZ.out(c01(sx.T / 0.9))
      glow(c, cx, cy, R0 * 1.2, pal.a1, 0.3 * k0)
        ;[0.55, 1].forEach((f, i) => {
          c.beginPath()
          c.arc(cx, cy, R0 * f * k0, 0, TAU)
          c.strokeStyle = al(pal.fg, 0.1)
          c.lineWidth = 1
          c.setLineDash(i ? [] : [u * 0.6, u * 0.8])
          c.stroke()
          c.setLineDash([])
        })
      const inner = Math.ceil(apps.length * 0.38)
      apps.forEach((d, i) => {
        const ring = i < inner ? 0 : 1
        const idx = ring ? i - inner : i
        const cnt = ring ? apps.length - inner : inner
        const a = (idx / cnt) * TAU + t * (ring ? 0.12 : -0.18) + ring * 0.3
        const r = R0 * (ring ? 1 : 0.55)
        const x = cx + Math.cos(a) * r
        const y = cy + Math.sin(a) * r * (sx.P ? 1 : 0.92)
        const kk = EZ.back(c01((sx.T - 0.3 - i * 0.06) / 0.5))
        const ph = (t * 0.5 + H(i, 3)) % 2
        if (ph < 0.5 && sx.T > 1) {
          const path: Pt[] = [
            [x, y],
            [cx, cy]
          ]
          poly(c, path, al(avaColor(i), 0.25 * (1 - ph * 2)), Math.max(1, u * 0.15))
          pulseOn(c, path, ph * 2, avaColor(i), u * 0.4, 0.3)
        }
        appIcon(sx, d.icon, x, y, u * (ring ? 6 : 5.4), avaColor(i), { a: c01(kk) })
        tx(c, d.name, x, y + u * 4.4, { size: u * 1.3, weight: 600, color: pal.fg2, align: 'center', a: c01(kk) * 0.9 })
      })
      const ck = EZ.back(c01((sx.T - 0.1) / 0.6))
      c.save()
      c.translate(cx, cy)
      c.scale(c01(ck), c01(ck))
      const cs = u * 11
      glow(c, 0, 0, cs * 1.2, pal.a1, 0.6)
      fillR(c, -cs / 2, -cs / 2, cs, cs, cs * 0.28, gradX(c, -cs / 2, cs / 2, [pal.a1, pal.a2]))
      strokeR(c, -cs / 2, -cs / 2, cs, cs, cs * 0.28, 'rgba(255,255,255,0.4)', Math.max(1, u * 0.15))
      tx(c, sx.s('center'), 0, cs * 0.03, { size: cs * 0.5, weight: 850, color: '#fff', align: 'center' })
      c.restore()
      tx(c, sx.s('caption'), cx, cy + R0 + u * 5.4, { size: u * 2.2, weight: 600, color: pal.fg, align: 'center', a: sx.k(0.8, 0.6), maxW: sx.w * 0.86 })
    }
  },
  {
    id: 'beamhub',
    cn: '光束汇聚',
    note: '左边一列数据来源图标，光束沿曲线汇进中间的产品核心，再从右边分发到几个输出，光点一直在线上流',
    cat: 'flow',
    sec: 6,
    still: 2.4,
    params: [T('inputs', '左边来源（/ 分开，可写「名字:图标」）', '视频:video/录音:microphone/图片:photo/文档:file-text'), T('hub', '中间的字', 'AI'), T('outputs', '右边输出（/ 分开）', '短视频:device-mobile/长视频:device-tv/播客:headphones')],
    sounds: [{ at: 0.3, sfx: 'whoosh-soft', gain: -18 }, { at: 0.9, sfx: 'electric-charge', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const ins = nodesOf(sx.s('inputs')).slice(0, 5)
      const outs = nodesOf(sx.s('outputs')).slice(0, 4)
      const P = sx.P
      const panel = sx.s('region') === 'box' && sx.w > 1.5 * sx.h && c.canvas.height > c.canvas.width
      const hub: Pt = [sx.w * (panel && !outs.length ? .72 : .5), sx.h / 2]
      const side = (list: typeof ins, left: boolean): Pt[] =>
        list.map((_, i) => {
          const f = list.length > 1 ? i / (list.length - 1) : 0.5
          if (panel) return [sx.w * (left ? (outs.length ? .275 : .38) : .725), sx.h * (.17 + f * .66)]
          return P ? [sx.w * (0.15 + f * 0.7), left ? sx.h * 0.14 : sx.h * 0.86] : [left ? sx.w * 0.14 : sx.w * 0.86, sx.h * (0.2 + f * 0.6)]
        })
      const ip = side(ins, true)
      const op = side(outs, false)
      const cols = [pal.a1, pal.a2, pal.a3, pal.ok, pal.warn]
      ip.forEach((p, i) => {
        const path = curvePts(p, hub, P ? (i - (ip.length - 1) / 2) * 0.1 : (i - (ip.length - 1) / 2) * -0.12, 36)
        const kk = EZ.io(c01((sx.T - 0.3 - i * 0.1) / 0.7))
        poly(c, path.slice(0, Math.max(2, Math.round(path.length * kk))), al(cols[i % 5], 0.3), Math.max(1.2, u * 0.2))
        if (kk >= 1) pulseOn(c, path, (t * 0.6 + i * 0.27) % 1, cols[i % 5], u * 0.5, 0.3)
      })
      op.forEach((p, i) => {
        const path = curvePts(hub, p, P ? (i - (op.length - 1) / 2) * -0.1 : (i - (op.length - 1) / 2) * 0.12, 36)
        const kk = EZ.io(c01((sx.T - 1 - i * 0.1) / 0.7))
        poly(c, path.slice(0, Math.max(2, Math.round(path.length * kk))), al(pal.a1, 0.3), Math.max(1.2, u * 0.2))
        if (kk >= 1) pulseOn(c, path, (t * 0.6 + i * 0.31 + 0.5) % 1, pal.a2, u * 0.5, 0.3)
      })
      ins.forEach((d, i) => {
        const kk = EZ.back(c01((sx.T - 0.1 - i * 0.08) / 0.5))
        appIcon(sx, d.icon, ip[i][0], ip[i][1], u * 6, cols[i % 5], { a: c01(kk) })
        tx(c, d.name, ip[i][0] + (P ? 0 : -u * 4.4), ip[i][1] + (P ? u * 4.6 : 0), { size: u * (panel ? 7.35 : 1.5), weight: 600, color: panel ? pal.fg : pal.fg2, align: P ? 'center' : 'right', a: c01(kk), ...(panel ? {maxW: sx.w * (outs.length ? .22 : .34)} : {}) })
      })
      outs.forEach((d, i) => {
        const kk = EZ.back(c01((sx.T - 1.4 - i * 0.1) / 0.5))
        glass(sx, op[i][0] - u * 4, op[i][1] - u * 4, u * 8, u * 8, u * 2, { a: c01(kk), strong: true })
        ico(c, d.icon, op[i][0], op[i][1], u * 3.6, pal.fg, { lw: 2, a: c01(kk) })
        tx(c, d.name, op[i][0] + (P ? 0 : u * 5.4), op[i][1] + (P ? -u * 5.6 : 0), { size: u * (panel ? 6.45 : 1.5), weight: 600, color: panel ? pal.fg : pal.fg2, align: P ? 'center' : 'left', a: c01(kk), ...(panel ? {maxW: sx.w * .2} : {}) })
      })
      const hk = EZ.back(c01((sx.T - 0.6) / 0.6))
      const pulse = 1 + 0.04 * Math.sin(t * 3)
      c.save()
      c.translate(hub[0], hub[1])
      c.scale(c01(hk) * pulse, c01(hk) * pulse)
      const hs = panel ? Math.min(sx.w * (outs.length ? .30 : .40), sx.h * .78) : u * 13
      glow(c, 0, 0, hs * 1.4, pal.a1, 0.7)
      c.beginPath()
      c.arc(0, 0, hs / 2, 0, TAU)
      c.fillStyle = gradY(c, -hs / 2, hs / 2, [mix(pal.a1, '#fff', 0.2), mix(pal.a1, '#000', 0.3)])
      c.fill()
      c.strokeStyle = 'rgba(255,255,255,0.45)'
      c.lineWidth = Math.max(1, u * 0.2)
      c.stroke()
      tx(c, sx.s('hub'), 0, hs * 0.02, { size: hs * (panel ? Math.min(.31, .84 / Math.max(1, Array.from(sx.s('hub')).reduce((sum, ch) => sum + (/[ -~]/.test(ch) ? .61 : 1), 0))) : .34), weight: 850, color: '#fff', align: 'center', maxW: hs * 0.86 })
      c.restore()
    }
  },
  {
    id: 'pipeline',
    cn: '处理管线',
    note: '一条横向的管道，几个工序站点排开，一个发光的数据块从左到右穿过每一站（经过时站点亮起、上方弹出这一步耗时），最后变成成品',
    cat: 'flow',
    sec: 6,
    still: 3.6,
    params: [T('items', '工序（/ 分开，可写「名字:图标」）', '转写:microphone/理解:brain/剪辑:movie/包装:palette/导出:download'), T('times', '每步耗时（/ 分开）', '4s/2s/8s/5s/3s')],
    sounds: [{ at: 0.2, sfx: 'whoosh-soft', gain: -18 }, { at: 0.9, sfx: 'tick', gain: -20 }, { at: 1.5, sfx: 'tick', gain: -20 }, { at: 2.1, sfx: 'tick', gain: -20 }, { at: 3.3, sfx: 'success', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const list = nodesOf(sx.s('items')).slice(0, 6)
      const times = items(sx.s('times'))
      const n = list.length
      if (!n) return
      const P = sx.P
      const y = sx.h * 0.5
      const x0 = sx.w * 0.08
      const x1 = sx.w * 0.92
      const k0 = EZ.out(c01(sx.T / 0.8))
      const pipeH = u * 2.2
      const along = (f: number): Pt => (P ? [sx.w / 2, sx.h * (0.1 + 0.8 * f)] : [lerp(x0, x1, f), y])
      if (P) fillR(c, sx.w / 2 - pipeH / 2, sx.h * 0.1, pipeH, sx.h * 0.8 * k0, pipeH / 2, pal.dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)')
      else fillR(c, x0, y - pipeH / 2, (x1 - x0) * k0, pipeH, pipeH / 2, pal.dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)')
      const travel = EZ.io(c01((sx.T - 0.6) / 2.8))
      const fill = along(travel)
      if (P) fillR(c, sx.w / 2 - pipeH / 2, sx.h * 0.1, pipeH, fill[1] - sx.h * 0.1, pipeH / 2, gradY(c, sx.h * 0.1, sx.h * 0.9, [pal.a2, pal.a1]))
      else fillR(c, x0, y - pipeH / 2, fill[0] - x0, pipeH, pipeH / 2, gradX(c, x0, x1, [pal.a2, pal.a1]))
      list.forEach((d, i) => {
        const f = (i + 0.5) / n
        const p = along(f)
        const passed = travel >= f
        const kk = EZ.back(c01((sx.T - 0.15 - i * 0.1) / 0.5))
        const r = u * 4.2
        c.save()
        c.translate(p[0], p[1])
        c.scale(c01(kk), c01(kk))
        if (passed) glow(c, 0, 0, r * 2.2, pal.a1, 0.4)
        c.beginPath()
        c.arc(0, 0, r, 0, TAU)
        c.fillStyle = passed ? gradY(c, -r, r, [mix(pal.a1, '#fff', 0.2), pal.a1]) : pal.dark ? '#151824' : '#fff'
        c.fill()
        c.strokeStyle = passed ? 'rgba(255,255,255,0.4)' : pal.line
        c.lineWidth = Math.max(1, u * 0.15)
        c.stroke()
        ico(c, d.icon, 0, 0, r * 0.95, passed ? '#fff' : pal.fg2, { lw: 2 })
        c.restore()
        tx(c, d.name, p[0] + (P ? r + u * 2 : 0), p[1] + (P ? 0 : r + u * 2.6), { size: u * 1.7, weight: 650, color: passed ? pal.fg : pal.fg2, align: P ? 'left' : 'center', a: c01(kk) })
        const tk = EZ.back(c01((sx.T - 0.6 - f * 2.8) / 0.4))
        if (times[i] && tk > 0.01) chip(sx, times[i], p[0] + (P ? -r - u * 2 : 0), p[1] + (P ? 0 : -r - u * 2.6), { size: u * 1.3, align: P ? 'right' : 'center', icon: 'clock', a: c01(tk) * (1 - c01((sx.T - 0.6 - f * 2.8 - 1.2) / 0.4)) })
      })
      if (travel > 0 && travel < 1) {
        glow(c, fill[0], fill[1], u * 5, pal.a2, 0.8)
        fillR(c, fill[0] - u * 1.4, fill[1] - u * 1.4, u * 2.8, u * 2.8, u * 0.6, '#fff')
      }
      const dk = EZ.back(c01((sx.T - 3.4) / 0.5))
      if (dk > 0.01) {
        const p = along(1)
        badge(sx, '完成', P ? p[0] : p[0], P ? p[1] + u * 4 : p[1] - u * 7, pal.ok, u * 1.6, 'center', c01(dk))
      }
    }
  },
  {
    id: 'aicore',
    cn: 'AI 核心',
    note: '画面中央一颗发光的 AI 球：外面几圈细环反向旋转、粒子从四周被吸进来，核心一明一暗地「呼吸」，下面一行标题',
    cat: 'flow',
    sec: 6,
    still: 2.2,
    params: [T('label', '球上的字', 'AI'), T('title', '下面的标题', '理解每一帧画面'), T('sub', '副标题', '场景、人物、情绪、节奏，全部自动识别')],
    sounds: [{ at: 0.1, sfx: 'electric-charge', gain: -18 }, { at: 1.0, sfx: 'magic-shimmer', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const cx = sx.w / 2
      const cy = sx.h * 0.4
      const R0 = Math.min(sx.w, sx.h) * 0.16
      const k = EZ.out(c01(sx.T / 1.1))
      const br = 1 + 0.05 * Math.sin(t * 2.4)
      glow(c, cx, cy, R0 * 3.2 * br, pal.a1, 0.35 * k)
      glow(c, cx, cy, R0 * 2 * br, pal.a2, 0.25 * k)
      for (let i = 0; i < 60; i++) {
        const ph = (t * 0.35 + H(i, 1)) % 1
        const a = H(i, 2) * TAU + t * 0.2
        const r = R0 * (3.6 - ph * 2.6)
        const x = cx + Math.cos(a) * r
        const y = cy + Math.sin(a) * r * 0.9
        circ(c, x, y, u * (0.15 + 0.25 * ph), al(i % 2 ? pal.a2 : pal.a1, k * Math.sin(ph * Math.PI)))
      }
      ;[1.3, 1.6, 1.95].forEach((f, i) => {
        c.save()
        c.translate(cx, cy)
        c.rotate(t * (i % 2 ? -0.4 : 0.3) + i)
        c.scale(1, 0.32 + i * 0.12)
        c.beginPath()
        c.arc(0, 0, R0 * f * k, 0, TAU)
        c.strokeStyle = al(i === 1 ? pal.a2 : pal.a1, 0.45)
        c.lineWidth = Math.max(1, u * 0.14)
        c.stroke()
        c.restore()
      })
      c.beginPath()
      c.arc(cx, cy, R0 * k * br, 0, TAU)
      const g = c.createRadialGradient(cx - R0 * 0.3, cy - R0 * 0.35, R0 * 0.1, cx, cy, R0)
      g.addColorStop(0, mix(pal.a2, '#fff', 0.6))
      g.addColorStop(0.45, pal.a1)
      g.addColorStop(1, mix(pal.a1, '#000', 0.5))
      c.fillStyle = g
      c.fill()
      tx(c, sx.s('label'), cx, cy + R0 * 0.03, { size: R0 * 0.62 * k, weight: 850, color: '#fff', align: 'center' })
      const ty = cy + R0 * 2.4
      tx(c, sx.s('title'), cx, ty, { size: u * 3.8, weight: 780, color: accentFill(sx, cx - u * 20, cx + u * 20), align: 'center', a: sx.k(0.6, 0.7), maxW: sx.w * 0.88 })
      tx(c, sx.s('sub'), cx, ty + u * 4.6, { size: u * 2, weight: 500, color: pal.fg2, align: 'center', a: sx.k(0.9, 0.7), maxW: sx.w * 0.86 })
    }
  },
  {
    id: 'network',
    cn: '节点网络',
    note: '一张节点网络图：节点一个个冒出来、连线一条条画上，信号脉冲在网里四处跑，中心节点最大最亮（适合讲「连接」「知识库」）',
    cat: 'flow',
    sec: 6,
    still: 2.6,
    params: [T('center', '中心节点的字', '知识库'), T('nodes', '周围节点（/ 分开）', '品牌素材/脚本/字幕/BGM/镜头/客户/模板/成片'), T('caption', '下面的字（空 = 不要）', '所有素材，自动关联')],
    sounds: [{ at: 0.2, sfx: 'pop', gain: -22 }, { at: 0.6, sfx: 'data', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const names = items(sx.s('nodes')).slice(0, 12)
      const cx = sx.w / 2
      const cy = sx.h * 0.46
      const R0 = Math.min(sx.w * 0.4, sx.h * 0.36)
      const pts: Pt[] = names.map((_, i) => {
        const a = (i / names.length) * TAU + 0.3
        const r = R0 * (0.62 + H(i, 7) * 0.38)
        return [cx + Math.cos(a) * r * (sx.P ? 0.95 : 1.25), cy + Math.sin(a) * r]
      })
      const edges: Array<[number, number]> = []
      names.forEach((_, i) => {
        edges.push([-1, i])
        if (H(i, 9) > 0.4) edges.push([i, (i + 1) % names.length])
        if (H(i, 11) > 0.7) edges.push([i, (i + 3) % names.length])
      })
      const P = (i: number): Pt => (i < 0 ? [cx, cy] : pts[i])
      edges.forEach(([a, b], j) => {
        const kk = EZ.io(c01((sx.T - 0.4 - j * 0.04) / 0.5))
        if (kk <= 0) return
        const pa = P(a)
        const pb = P(b)
        const path: Pt[] = [pa, [lerp(pa[0], pb[0], kk), lerp(pa[1], pb[1], kk)]]
        poly(c, path, al(a < 0 ? pal.a1 : pal.fg, a < 0 ? 0.35 : 0.14), Math.max(1, u * (a < 0 ? 0.2 : 0.12)))
        if (kk >= 1 && H(j, 5) > 0.45) pulseOn(c, [pa, pb], (t * (0.4 + H(j, 6) * 0.4) + H(j, 8)) % 1, a < 0 ? pal.a1 : pal.a2, u * 0.35, 0.3)
      })
      names.forEach((s, i) => {
        const kk = EZ.back(c01((sx.T - 0.15 - i * 0.07) / 0.45))
        if (kk <= 0.01) return
        const [x, y] = pts[i]
        const r = u * 1.4
        glow(c, x, y, r * 3, avaColor(i), 0.4 * c01(kk))
        circ(c, x, y, r * c01(kk), avaColor(i))
        circ(c, x, y, r * 0.45 * c01(kk), '#fff')
        tx(c, s, x, y + r + u * 1.8, { size: u * 1.5, weight: 600, color: pal.fg2, align: 'center', a: c01(kk) })
      })
      const ck = EZ.back(c01((sx.T - 0.05) / 0.6))
      const cr = u * 6 * (1 + 0.03 * Math.sin(t * 2.5))
      glow(c, cx, cy, cr * 2.6, pal.a1, 0.5 * c01(ck))
      circ(c, cx, cy, cr * c01(ck), gradY(c, cy - cr, cy + cr, [mix(pal.a1, '#fff', 0.25), mix(pal.a1, '#000', 0.25)]))
      tx(c, sx.s('center'), cx, cy, { size: u * 1.9, weight: 750, color: '#fff', align: 'center', a: c01(ck), maxW: cr * 1.8 })
      tx(c, sx.s('caption'), cx, cy + R0 + u * 5.5, { size: u * 2.1, weight: 600, color: pal.fg, align: 'center', a: sx.k(1.2, 0.6), maxW: sx.w * 0.86 })
    }
  },
  {
    id: 'sync',
    cn: '多端同步',
    note: '中间一朵云，左右（竖屏上下）是电脑、手机、平板，同步箭头在云和设备之间来回转，设备屏幕上的进度一起走到 100% 并打勾',
    cat: 'flow',
    sec: 5.5,
    still: 3,
    params: [T('title', '云上的字', '实时同步'), T('devices', '设备（/ 分开）', '电脑/手机/平板')],
    sounds: [{ at: 0.3, sfx: 'whoosh-soft', gain: -18 }, { at: 1.0, sfx: 'data', gain: -20 }, { at: 2.6, sfx: 'success', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const names = items(sx.s('devices')).slice(0, 3)
      const icons = ['device-laptop', 'device-mobile', 'device-desktop']
      const cx = sx.w / 2
      const cy = sx.h * (sx.P ? 0.36 : 0.36)
      const k = EZ.back(c01(sx.T / 0.6))
      c.save()
      c.translate(cx, cy)
      c.scale(c01(k), c01(k))
      glow(c, 0, 0, u * 16, pal.a1, 0.4)
      appIcon(sx, 'cloud', 0, 0, u * 12, pal.a1)
      c.restore()
      tx(c, sx.s('title'), cx, cy + u * 9, { size: u * 2.2, weight: 700, color: pal.fg, align: 'center', a: c01(k) })
      const n = names.length
      const dy = sx.h * 0.74
      names.forEach((s, i) => {
        const x = sx.w * (0.5 + (i - (n - 1) / 2) * (sx.P ? 0.3 : 0.26))
        const kk = EZ.back(c01((sx.T - 0.4 - i * 0.12) / 0.5))
        const path = curvePts([cx, cy + u * 6], [x, dy - u * 6], (i - (n - 1) / 2) * 0.15, 30)
        poly(c, path, al(pal.fg, 0.14 * c01(kk)), Math.max(1, u * 0.16))
        if (sx.T > 1) {
          pulseOn(c, path, (t * 0.8 + i * 0.3) % 1, pal.a2, u * 0.45, 0.3)
          pulseOn(c, [...path].reverse(), (t * 0.8 + i * 0.3 + 0.5) % 1, pal.a1, u * 0.4, 0.3)
        }
        c.save()
        c.globalAlpha *= c01(kk)
        glass(sx, x - u * 7, dy - u * 6, u * 14, u * 13, u * 2, { strong: true })
        ico(c, icons[i % 3], x, dy - u * 1.2, u * 5, pal.fg, { lw: 1.8 })
        const p = EZ.io(c01((sx.T - 1 - i * 0.2) / 1.4))
        fillR(c, x - u * 5, dy + u * 3.2, u * 10, u * 0.8, u * 0.4, pal.line)
        fillR(c, x - u * 5, dy + u * 3.2, u * 10 * p, u * 0.8, u * 0.4, p >= 1 ? pal.ok : pal.a2)
        tx(c, s, x, dy + u * 9, { size: u * 1.7, weight: 600, color: pal.fg2, align: 'center' })
        c.restore()
        if (p >= 1) checkDot(sx, x + u * 6, dy - u * 5, u * 1.5, c01((sx.T - 2.4 - i * 0.2) / 0.5))
      })
    }
  },
  {
    id: 'apicall',
    cn: '接口请求',
    note: '左边一张 JSON 请求卡（一行行打出来），一道光沿箭头射到右边服务器图标，服务器闪一下，右边弹出绿色「200 OK · 38ms」的响应卡',
    cat: 'flow',
    sec: 5.5,
    still: 3.6,
    params: [T('method', '请求方法 + 地址', 'POST /v1/videos/auto-cut'), T('body', '请求内容（/ 分行）', '{/  "source": "launch.mp4",/  "length": 60,/  "style": "cinematic"/}'), T('status', '响应状态', '200 OK'), T('latency', '耗时', '38ms'), T('result', '响应内容（/ 分行）', '{/  "id": "vid_8x2k",/  "status": "done"/}')],
    sounds: [{ at: 0.3, sfx: 'keyboard', gain: -20 }, { at: 1.6, sfx: 'whoosh-soft', gain: -16 }, { at: 2.2, sfx: 'data', gain: -18 }, { at: 2.5, sfx: 'correct', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const P = sx.P
      const cw = P ? sx.w * 0.84 : sx.w * 0.34
      const ch = P ? sx.h * 0.28 : sx.h * 0.52
      const L: Box = P ? { x: sx.w / 2 - cw / 2, y: sx.h * 0.08, w: cw, h: ch } : { x: sx.w * 0.06, y: sx.h / 2 - ch / 2, w: cw, h: ch }
      const Rb: Box = P ? { x: sx.w / 2 - cw / 2, y: sx.h * 0.64, w: cw, h: ch } : { x: sx.w * 0.6, y: sx.h / 2 - ch / 2, w: cw, h: ch }
      const sp: Pt = P ? [sx.w / 2, sx.h * 0.5] : [sx.w * 0.5, sx.h * 0.5]
      const code = (b: Box, head: string, body: string, at: number, color: string, a: number): void => {
        if (a <= 0.01) return
        c.save()
        c.globalAlpha *= a
        glass(sx, b.x, b.y, b.w, b.h, u * 1.6, { strong: true, fill: pal.dark ? 'rgba(10,12,18,0.96)' : '#fbfcfe' })
        tx(c, head, b.x + u * 2, b.y + u * 2.6, { size: u * 1.5, weight: 700, font: 'mono', color, maxW: b.w - u * 4 })
        line(c, b.x, b.y + u * 4.8, b.x + b.w, b.y + u * 4.8, pal.line2, 1)
        const lines = body.split(/\/(?=\s*["{}\w])/)
        const fs = Math.min(u * 1.5, b.w / 30)
        let shown = Math.floor(Math.max(0, sx.T - at) * 40)
        lines.forEach((ln, i) => {
          const y = b.y + u * 7.4 + i * fs * 1.8
          if (y > b.y + b.h - u) return
          const s = ln.slice(0, Math.max(0, shown))
          shown -= ln.length
          let x = b.x + u * 2
          for (const tok of s.match(/"[^"]*"?|\d+|\s+|[^\s"\d]+/g) ?? []) x += tx(c, tok, x, y, { size: fs, weight: 450, font: 'mono', color: tok.startsWith('"') ? (tok.endsWith('":') || /"\s*$/.test(tok) && ln.includes(`${tok}:`) ? (pal.dark ? '#7dd3fc' : '#0369a1') : pal.dark ? '#a5d6a7' : '#15803d') : /^\d/.test(tok) ? '#f78c6c' : pal.fg2 })
        })
        c.restore()
      }
      code(L, sx.s('method'), sx.s('body'), 0.3, pal.a2, EZ.out(c01(sx.T / 0.5)))
      const fk = EZ.io(c01((sx.T - 1.5) / 0.6))
      const a: Pt = P ? [L.x + L.w / 2, L.y + L.h] : [L.x + L.w, L.y + L.h / 2]
      const b: Pt = P ? [Rb.x + Rb.w / 2, Rb.y] : [Rb.x, Rb.y + Rb.h / 2]
      if (fk > 0) {
        poly(c, [a, sp], al(pal.fg, 0.2), Math.max(1, u * 0.2))
        pulseOn(c, [a, sp], fk, pal.a2, u * 0.5, 0.4)
      }
      const sk = EZ.back(c01((sx.T - 0.8) / 0.5))
      const flash = c01((sx.T - 2.1) / 0.1) * (1 - c01((sx.T - 2.3) / 0.4))
      c.save()
      c.translate(sp[0], sp[1])
      c.scale(c01(sk), c01(sk))
      glow(c, 0, 0, u * 9, pal.a1, 0.3 + flash * 0.6)
      appIcon(sx, 'server', 0, 0, u * 9, mix(pal.a1, '#ffffff', flash * 0.5))
      c.restore()
      const rk = EZ.io(c01((sx.T - 2.15) / 0.4))
      if (rk > 0) {
        poly(c, [sp, b], al(pal.ok, 0.25), Math.max(1, u * 0.2))
        pulseOn(c, [sp, b], rk, pal.ok, u * 0.5, 0.4)
      }
      const respA = EZ.out(c01((sx.T - 2.5) / 0.5))
      code(Rb, `${sx.s('status')}  ·  ${sx.s('latency')}`, sx.s('result'), 2.6, pal.ok, respA)
    }
  },
  {
    id: 'security',
    cn: '安全防护',
    note: '一面发光的盾牌（中间一把锁），一道扫描线上下扫过，盾牌周围几个合规徽章（加密 / 备份 / 权限…）一个个打勾亮起',
    cat: 'flow',
    sec: 5.5,
    still: 3,
    params: [T('title', '标题', '企业级安全'), T('badges', '徽章（/ 分开）', '端到端加密/每日自动备份/细粒度权限/等保三级')],
    sounds: [{ at: 0.2, sfx: 'reveal', gain: -18 }, { at: 0.8, sfx: 'light-sweep', gain: -20 }, { at: 1.6, sfx: 'correct', gain: -20 }, { at: 2.0, sfx: 'correct', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const cx = sx.w / 2
      const cy = sx.h * (sx.P ? 0.34 : 0.42)
      const S0 = Math.min(sx.w, sx.h) * 0.2
      const k = EZ.back(c01(sx.T / 0.7))
      glow(c, cx, cy, S0 * 2.4, pal.a1, 0.35 * c01(k))
      c.save()
      c.translate(cx, cy)
      c.scale(c01(k), c01(k))
      const sh = new Path2D()
      sh.moveTo(0, -S0)
      sh.bezierCurveTo(S0 * 0.55, -S0 * 0.82, S0 * 0.8, -S0 * 0.8, S0 * 0.82, -S0 * 0.72)
      sh.bezierCurveTo(S0 * 0.86, S0 * 0.1, S0 * 0.55, S0 * 0.7, 0, S0)
      sh.bezierCurveTo(-S0 * 0.55, S0 * 0.7, -S0 * 0.86, S0 * 0.1, -S0 * 0.82, -S0 * 0.72)
      sh.bezierCurveTo(-S0 * 0.8, -S0 * 0.8, -S0 * 0.55, -S0 * 0.82, 0, -S0)
      c.fillStyle = gradY(c, -S0, S0, [al(pal.a1, 0.55), al(mix(pal.a1, pal.a2, 0.5), 0.2)])
      c.fill(sh)
      c.strokeStyle = al(mix(pal.a1, '#fff', 0.4), 0.9)
      c.lineWidth = Math.max(1.5, u * 0.3)
      c.stroke(sh)
      c.save()
      c.clip(sh)
      const sy = -S0 + ((t * 0.6) % 1) * S0 * 2
      c.fillStyle = gradY(c, sy - S0 * 0.3, sy, [al(pal.a2, 0), al(pal.a2, 0.5)])
      c.fillRect(-S0, sy - S0 * 0.3, S0 * 2, S0 * 0.3)
      line(c, -S0, sy, S0, sy, al('#ffffff', 0.8), Math.max(1, u * 0.2))
      c.restore()
      ico(c, 'lock', 0, -S0 * 0.02, S0 * 0.75, '#ffffff', { lw: 1.8 })
      c.restore()
      tx(c, sx.s('title'), cx, cy + S0 + u * 4.6, { size: u * 3.2, weight: 780, color: pal.fg, align: 'center', a: sx.k(0.5, 0.6), maxW: sx.w * 0.86 })
      const list = items(sx.s('badges')).slice(0, 6)
      const n = list.length
      const P = sx.P
      list.forEach((s, i) => {
        const kk = EZ.back(c01((sx.T - 1.2 - i * 0.3) / 0.45))
        if (kk <= 0.01) return
        let x: number
        let y: number
        if (P) {
          x = sx.w * (i % 2 ? 0.73 : 0.27)
          y = cy + S0 + u * 11 + Math.floor(i / 2) * u * 6.4
        } else {
          const side = i % 2 ? 1 : -1
          x = cx + side * S0 * 2.3
          y = cy - S0 * 0.6 + Math.floor(i / 2) * (S0 * 1.2 / Math.max(1, Math.ceil(n / 2) - 1 || 1))
        }
        c.save()
        c.translate(x, y)
        c.scale(c01(kk), c01(kk))
        const bw = u * 22
        glass(sx, -bw / 2, -u * 2.5, bw, u * 5, u * 2.5, { strong: true })
        checkDot(sx, -bw / 2 + u * 2.6, 0, u * 1.3, c01((sx.T - 1.3 - i * 0.3) / 0.5))
        tx(c, s, -bw / 2 + u * 4.8, 0, { size: u * 1.6, weight: 600, color: pal.fg, maxW: bw - u * 6 })
        c.restore()
      })
    }
  },
  {
    id: 'chaos',
    cn: '杂乱变整齐',
    note: '十几个零散的工具图标、通知、文件在画面里乱飘（讲痛点），然后全被吸到中间、合成一个产品图标，周围亮起一圈光（讲解决方案）',
    cat: 'flow',
    sec: 5.5,
    still: 3.4,
    params: [T('before', '前半段的字', '十几个工具来回切'), T('after', '合成后的字', '现在，一个就够'), T('logo', '合成后图标上的字', 'A'), R('at', '第几秒开始合并', 'anim', 0.5, 4, 0.05, 1.8)],
    sounds: [{ at: 0.1, sfx: 'notify-soft', gain: -22 }, { at: 0.5, sfx: 'notify-soft', gain: -22 }, { at: 1.75, sfx: 'whoosh-heavy', gain: -16 }, { at: 2.35, sfx: 'title-hit', gain: -16 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const at = sx.n('at', 1.8)
      const cx = sx.w / 2
      const cy = sx.h * 0.44
      const icons = ['message-circle', 'mail', 'file-text', 'calendar', 'folder', 'photo', 'video', 'music', 'chart-bar', 'bell', 'cloud', 'notebook', 'palette', 'microphone', 'database', 'world']
      const m = EZ.in(c01((sx.T - at) / 0.55))
      icons.forEach((n, i) => {
        const bx = sx.w * (0.08 + H(i, 1) * 0.84)
        const by = sx.h * (0.1 + H(i, 2) * 0.72)
        const x0 = bx + Math.sin(t * (0.6 + H(i, 3)) + i) * u * 2.5
        const y0 = by + Math.cos(t * (0.5 + H(i, 4)) + i * 2) * u * 2.5
        const x = lerp(x0, cx, m)
        const y = lerp(y0, cy, m)
        const kk = EZ.back(c01((sx.T - i * 0.05) / 0.4))
        const a = c01(kk) * (1 - c01((m - 0.85) / 0.15))
        if (a <= 0.01) return
        c.save()
        c.translate(x, y)
        c.rotate((H(i, 5) - 0.5) * 0.6 * (1 - m) + Math.sin(t + i) * 0.05)
        c.scale(lerp(1, 0.4, m), lerp(1, 0.4, m))
        if (i % 4 === 3) {
          glass(sx, -u * 9, -u * 2.6, u * 18, u * 5.2, u * 1.4, { a, strong: true })
          ico(c, n, -u * 6.5, 0, u * 2.2, avaColor(i), { lw: 2, a })
          skel(sx, -u * 4, -u * 0.5, u * 11, u * 1, u * 0.5, t + i)
        } else appIcon(sx, n, 0, 0, u * 6, avaColor(i), { a })
        c.restore()
      })
      const bk = 1 - c01((sx.T - at + 0.1) / 0.3)
      tx(c, sx.s('before'), cx, sx.h * 0.86, { size: u * 2.8, weight: 700, color: pal.fg2, align: 'center', a: bk * sx.k(0.3, 0.5), maxW: sx.w * 0.86 })
      const lk = EZ.back(c01((sx.T - at - 0.5) / 0.6))
      if (lk > 0.01) {
        const ring = EZ.out(c01((sx.T - at - 0.5) / 1))
        c.beginPath()
        c.arc(cx, cy, u * 8 + ring * Math.min(sx.w, sx.h) * 0.4, 0, TAU)
        c.strokeStyle = al(pal.a1, 0.5 * (1 - ring))
        c.lineWidth = Math.max(1.5, u * 0.4 * (1 - ring))
        c.stroke()
        c.save()
        c.translate(cx, cy)
        c.scale(c01(lk), c01(lk))
        const cs = u * 13
        glow(c, 0, 0, cs * 1.4, pal.a1, 0.7)
        fillR(c, -cs / 2, -cs / 2, cs, cs, cs * 0.28, gradX(c, -cs / 2, cs / 2, [pal.a1, pal.a2]))
        strokeR(c, -cs / 2, -cs / 2, cs, cs, cs * 0.28, 'rgba(255,255,255,0.45)', Math.max(1, u * 0.15))
        tx(c, sx.s('logo'), 0, cs * 0.03, { size: cs * 0.5, weight: 850, color: '#fff', align: 'center' })
        c.restore()
        tx(c, sx.s('after'), cx, sx.h * 0.8, { size: u * 3.6, weight: 780, color: accentFill(sx, cx - u * 20, cx + u * 20), align: 'center', a: c01(lk), maxW: sx.w * 0.86 })
      }
    }
  },
  {
    id: 'layers',
    cn: '架构分层',
    note: '几块斜着的等距平板（像官网的技术架构图）从下往上一层层叠起，然后层与层之间拉开距离，每层侧面标着名字，光点在层之间上下穿梭',
    cat: 'flow',
    sec: 6,
    still: 3,
    params: [T('items', '各层（/ 分开，从上到下）', '应用层 · 剪辑工作台/智能层 · AI 模型/数据层 · 素材与项目/基础设施 · 全球云渲染')],
    sounds: [{ at: 0.2, sfx: 'thud', gain: -20 }, { at: 0.5, sfx: 'thud', gain: -20 }, { at: 0.8, sfx: 'thud', gain: -20 }, { at: 1.6, sfx: 'whoosh-up', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const list = items(sx.s('items')).slice(0, 5)
      const n = list.length
      if (!n) return
      const cx = sx.P ? sx.w / 2 : sx.w * 0.4
      const cy = sx.h * 0.5
      const W0 = Math.min(sx.w * (sx.P ? 0.36 : 0.22), sx.h * 0.3)
      const spread = EZ.io(c01((sx.T - 1.5) / 0.8))
      const gap = lerp(u * 2.2, Math.min(u * 9, (sx.h * 0.6) / n), spread)
      const cols = [pal.a1, pal.a3, pal.a2, mix(pal.a2, pal.ok, 0.5), pal.warn]
      const layerY = (i: number): number => cy + (i - (n - 1) / 2) * gap
      for (let i = n - 1; i >= 0; i--) {
        const kk = EZ.out(c01((sx.T - 0.15 - (n - 1 - i) * 0.3) / 0.6))
        if (kk <= 0.01) continue
        const y = layerY(i) + (1 - kk) * u * 8
        const col = cols[i % cols.length]
        const top: Pt[] = [
          [cx, y - W0 * 0.5],
          [cx + W0, y],
          [cx, y + W0 * 0.5],
          [cx - W0, y]
        ]
        const th = u * 1.6
        c.save()
        c.globalAlpha *= kk
        c.beginPath()
        c.moveTo(top[3][0], top[3][1])
        c.lineTo(top[2][0], top[2][1])
        c.lineTo(top[1][0], top[1][1])
        c.lineTo(top[1][0], top[1][1] + th)
        c.lineTo(top[2][0], top[2][1] + th)
        c.lineTo(top[3][0], top[3][1] + th)
        c.closePath()
        c.fillStyle = al(mix(col, '#000', 0.4), 0.9)
        c.fill()
        c.beginPath()
        top.forEach((p, j) => (j ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
        c.closePath()
        c.fillStyle = gradX(c, cx - W0, cx + W0, [al(col, 0.3), al(col, 0.65)])
        c.fill()
        c.strokeStyle = al(mix(col, '#fff', 0.4), 0.8)
        c.lineWidth = Math.max(1, u * 0.15)
        c.stroke()
        for (let g = 1; g < 4; g++) {
          const f = g / 4
          line(c, lerp(top[3][0], top[0][0], f), lerp(top[3][1], top[0][1], f), lerp(top[2][0], top[1][0], f), lerp(top[2][1], top[1][1], f), al('#fff', 0.12), 1)
        }
        const lx = sx.P ? cx : cx + W0 + u * 4
        const ly = sx.P ? y + W0 * 0.5 + u * 2.6 : y
        if (!sx.P) line(c, cx + W0 + u * 0.6, y, lx - u * 0.6, y, al(col, 0.6), 1, [u * 0.4, u * 0.4])
        if (!sx.P || spread > 0.6) tx(c, list[i], lx, ly, { size: u * 1.9, weight: 650, color: pal.fg, align: sx.P ? 'center' : 'left', a: sx.P ? c01((spread - 0.6) * 2.5) : 1, maxW: sx.P ? sx.w * 0.8 : sx.w * 0.42 })
        c.restore()
      }
      if (spread >= 1) for (let j = 0; j < 4; j++) {
        const ph = (t * 0.5 + j * 0.25) % 1
        const y = lerp(layerY(n - 1), layerY(0), j % 2 ? 1 - ph : ph)
        const x = cx + (j - 1.5) * W0 * 0.3
        glow(c, x, y, u * 2, j % 2 ? pal.a2 : pal.a1, 0.8 * Math.sin(ph * Math.PI))
        circ(c, x, y, u * 0.4, '#fff')
      }
    }
  },
  {
    id: 'roadmap',
    cn: '产品路线图',
    note: '一条时间线从左画到右，几个里程碑节点依次亮起（已完成的打勾、当前的呼吸发光、未来的是虚线圈），每个节点上方一张小卡写季度和功能',
    cat: 'flow',
    sec: 6,
    still: 3.2,
    params: [T('items', '里程碑（/ 分开，每个「时间：内容」）', 'Q1：AI 粗剪/Q2：智能字幕/Q3：团队协作/Q4：多平台发布/2027：全自动成片'), R('now', '当前是第几个', 'text', 1, 8, 1, 3)],
    sounds: [{ at: 0.2, sfx: 'swipe', gain: -18 }, { at: 0.7, sfx: 'pop', gain: -22 }, { at: 1.1, sfx: 'pop', gain: -22 }, { at: 1.5, sfx: 'pop', gain: -22 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const list = items(sx.s('items')).slice(0, 6).map((s) => s.split(/[:：]/))
      const n = list.length
      if (!n) return
      const now = Math.round(sx.n('now', 3)) - 1
      const P = sx.P
      const lk = EZ.io(c01((sx.T - 0.2) / 1.4))
      const a0: Pt = P ? [sx.w * 0.18, sx.h * 0.08] : [sx.w * 0.06, sx.h * 0.58]
      const a1: Pt = P ? [sx.w * 0.18, sx.h * 0.92] : [sx.w * 0.94, sx.h * 0.58]
      const at = (f: number): Pt => [lerp(a0[0], a1[0], f), lerp(a0[1], a1[1], f)]
      const nowF = (now + 0.5) / n
      line(c, a0[0], a0[1], at(lk)[0], at(lk)[1], pal.line, Math.max(2, u * 0.3))
      const done = at(Math.min(lk, nowF))
      line(c, a0[0], a0[1], done[0], done[1], gradX(c, a0[0], a1[0], [pal.a2, pal.a1]), Math.max(2, u * 0.3))
      list.forEach(([when, what], i) => {
        const f = (i + 0.5) / n
        if (lk < f) return
        const p = at(f)
        const state = i < now ? 'done' : i === now ? 'now' : 'next'
        const kk = EZ.back(c01((sx.T - 0.2 - f * 1.4) / 0.4))
        const r = u * 1.6
        if (state === 'now') glow(c, p[0], p[1], r * 4 * (1 + 0.15 * Math.sin(t * 4)), pal.a1, 0.5)
        if (state === 'next') {
          c.setLineDash([u * 0.4, u * 0.4])
          strokeR(c, p[0] - r, p[1] - r, r * 2, r * 2, r, pal.fg2, Math.max(1, u * 0.18))
          c.setLineDash([])
        } else {
          circ(c, p[0], p[1], r * c01(kk), state === 'done' ? pal.a2 : pal.a1)
          if (state === 'done') ico(c, 'check', p[0], p[1], r * 1.1, '#fff', { lw: 3 })
        }
        const cw = P ? sx.w * 0.6 : Math.min(u * 22, (sx.w * 0.88) / n - u)
        const chh = u * 8.6
        const cx = P ? p[0] + u * 4 : p[0] - cw / 2
        const cy = P ? p[1] - chh / 2 : i % 2 ? p[1] + u * 3 : p[1] - u * 3 - chh
        c.save()
        c.globalAlpha *= c01(kk)
        glass(sx, cx, cy, cw, chh, u * 1.4, { strong: state === 'now', tint: state === 'now' ? pal.a1 : undefined })
        tx(c, when ?? '', cx + u * 1.6, cy + u * 2.4, { size: u * 1.45, weight: 700, font: 'num', color: state === 'now' ? pal.a1 : pal.mute })
        tx(c, what ?? '', cx + u * 1.6, cy + u * 5.6, { size: u * 1.8, weight: 650, color: state === 'next' ? pal.fg2 : pal.fg, maxW: cw - u * 3.2 })
        if (state === 'now') badge(sx, '进行中', cx + cw - u * 1.4, cy + u * 2.4, pal.a1, u * 1.15, 'right')
        c.restore()
      })
    }
  },
  {
    id: 'steps3',
    cn: '三步上手',
    note: '三张步骤卡（大号编号 1 2 3 + 图标 + 标题 + 一句话）依次从下面浮上来，卡与卡之间的箭头画出来，当前那张的边框流光',
    cat: 'flow',
    sec: 5.5,
    still: 2.6,
    params: [T('items', '步骤（/ 分开，每步「标题：说明」，2–4 步）', '上传：拖进你的素材/描述：说出想要的感觉/导出：一分钟拿到成片'), T('icons', '图标（/ 分开）', 'cloud-upload/message-chatbot/download')],
    sounds: [{ at: 0.2, sfx: 'pop', gain: -20 }, { at: 0.45, sfx: 'pop', gain: -20 }, { at: 0.7, sfx: 'pop', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const list = items(sx.s('items')).slice(0, 4).map((s) => s.split(/[:：]/))
      const icons = items(sx.s('icons'))
      const n = list.length
      if (!n) return
      const P = sx.P
      const gap = u * 3.4
      const W0 = sx.w * (P ? 0.84 : 0.86)
      const cw = P ? W0 : Math.min((W0 - gap * (n - 1)) / n, u * 40)
      const ch = P ? Math.min(u * 15, (sx.h * 0.8 - gap * (n - 1)) / n) : Math.min(cw * 1.05, sx.h * 0.6)
      const total = P ? ch * n + gap * (n - 1) : cw * n + gap * (n - 1)
      const cur = Math.floor((t * 0.5) % n)
      list.forEach(([title, desc], i) => {
        const x = P ? sx.w / 2 - cw / 2 : sx.w / 2 - total / 2 + i * (cw + gap)
        const y = P ? sx.h / 2 - total / 2 + i * (ch + gap) : sx.h / 2 - ch / 2
        const kk = EZ.out(c01((sx.T - 0.15 - i * 0.25) / 0.7))
        if (kk <= 0.01) return
        c.save()
        c.globalAlpha *= kk
        c.translate(0, (1 - kk) * u * 6)
        glass(sx, x, y, cw, ch, u * 2, { strong: true })
        if (sx.T > 1.4 && i === cur) beam(sx, x, y, cw, ch, u * 2, (t * 0.5) % 1)
        const ns = P ? ch * 0.5 : Math.min(u * 8, cw * 0.3)
        tx(c, String(i + 1).padStart(2, '0'), P ? x + u * 2.4 : x + u * 2.4, P ? y + ch / 2 : y + ns * 0.7, { size: ns, weight: 800, font: 'num', color: al(pal.fg, 0.1) })
        const ix = P ? x + cw - u * 6 : x + cw - u * 5.6
        const iy = P ? y + ch / 2 : y + u * 5.6
        appIcon(sx, icons[i] ?? 'sparkles', ix, iy, u * 6, [pal.a1, pal.a2, pal.a3, pal.ok][i % 4])
        const tx0 = x + (P ? ns * 1.3 + u * 2 : u * 2.6)
        const ty0 = P ? y + ch * 0.4 : y + ch * 0.62
        tx(c, title ?? '', tx0, ty0, { size: u * 2.6, weight: 750, color: pal.fg, maxW: P ? cw - ns * 1.3 - u * 12 : cw - u * 5 })
        tx(c, desc ?? '', tx0, ty0 + u * 3.6, { size: u * 1.75, weight: 450, color: pal.fg2, maxW: P ? cw - ns * 1.3 - u * 12 : cw - u * 5 })
        c.restore()
        if (i < n - 1) {
          const ak = EZ.io(c01((sx.T - 0.6 - i * 0.25) / 0.4))
          if (ak > 0) {
            const ax = P ? sx.w / 2 : x + cw + gap / 2
            const ay = P ? y + ch + gap / 2 : y + ch / 2
            ico(c, P ? 'arrow-down' : 'arrow-right', ax, ay, u * 2.4, pal.a1, { lw: 2.4, a: ak })
          }
        }
      })
    }
  },
  {
    id: 'magic',
    cn: '一键生成',
    note: '一张空的骨架屏卡片（灰条一闪一闪），光标按下中间的「一键生成」魔法按钮，星光粒子炸开，骨架屏被一道光从上往下扫过、变成做好的彩色内容',
    cat: 'flow',
    sec: 5.5,
    still: 3.2,
    params: [T('btn', '按钮', '一键生成'), T('title', '生成后的标题', '咖啡店开业 · 30 秒宣传片'), T('meta', '生成后的小字', '已配乐 · 已加字幕 · 1080p')],
    sounds: [{ at: 1.0, sfx: 'mouse-click', gain: -14 }, { at: 1.1, sfx: 'level-up-magic', gain: -16 }, { at: 1.4, sfx: 'light-sweep', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const b = { x: 0, y: 0, w: 0, h: 0 } as Box
      const ar = sx.P ? 0.9 : 1.5
      const maxW = sx.w * (sx.P ? 0.86 : 0.56)
      b.w = Math.min(maxW, sx.h * 0.7 * ar)
      b.h = b.w / ar
      b.x = sx.w / 2 - b.w / 2
      b.y = sx.h / 2 - b.h / 2
      const k = EZ.out(c01(sx.T / 0.6))
      c.save()
      c.globalAlpha *= k
      glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true })
      const pad = u * 2.4
      const media: Box = { x: b.x + pad, y: b.y + pad, w: b.w - pad * 2, h: b.h * 0.58 }
      const scan = EZ.io(c01((sx.T - 1.3) / 0.9))
      skel(sx, media.x, media.y, media.w, media.h, u * 1.2, t)
      skel(sx, b.x + pad, media.y + media.h + u * 2.4, b.w * 0.6, u * 1.8, u * 0.9, t + 0.2)
      skel(sx, b.x + pad, media.y + media.h + u * 5.4, b.w * 0.4, u * 1.3, u * 0.65, t + 0.4)
      if (scan > 0) {
        c.save()
        c.beginPath()
        c.rect(b.x, b.y, b.w, b.h * scan)
        c.clip()
        glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true, shadow: false })
        fillR(c, media.x, media.y, media.w, media.h, u * 1.2, gradY(c, media.y, media.y + media.h, [mix(pal.a3, '#ffd29a', 0.4), mix(pal.a1, '#000', 0.5)]))
        glow(c, media.x + media.w * 0.7, media.y + media.h * 0.3, media.h * 0.7, '#ffd9a8', 0.55)
        circ(c, media.x + media.w / 2, media.y + media.h / 2, u * 3, 'rgba(255,255,255,0.22)')
        ico(c, 'player-play', media.x + media.w / 2, media.y + media.h / 2, u * 3, '#fff', { fill: true })
        tx(c, sx.s('title'), b.x + pad, media.y + media.h + u * 3.2, { size: u * 2.2, weight: 720, color: pal.fg, maxW: b.w - pad * 2 })
        tx(c, sx.s('meta'), b.x + pad, media.y + media.h + u * 6.4, { size: u * 1.6, weight: 500, color: pal.fg2, maxW: b.w - pad * 2 })
        c.restore()
        if (scan < 1) {
          const sy = b.y + b.h * scan
          glow(c, b.x + b.w / 2, sy, b.w * 0.5, pal.a2, 0.4)
          line(c, b.x, sy, b.x + b.w, sy, '#fff', Math.max(1.5, u * 0.25))
        }
      }
      const bk = 1 - EZ.out(c01((sx.T - 1.1) / 0.3))
      if (bk > 0.01) {
        const press = c01((sx.T - 0.95) / 0.08) * (1 - c01((sx.T - 1.1) / 0.1))
        button(sx, sx.s('btn'), sx.w / 2, b.y + b.h * 0.34, { size: u * 2, primary: true, press, icon: 'wand', a: bk, shine: c01((sx.T - 0.2) / 0.8) })
      }
      c.restore()
      const burst = c01((sx.T - 1.05) / 0.9)
      if (burst > 0 && burst < 1)
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * TAU + H(i, 1)
          const r = u * (2 + 18 * EZ.out(burst) * (0.6 + H(i, 2) * 0.6))
          const x = sx.w / 2 + Math.cos(a) * r
          const y = b.y + b.h * 0.34 + Math.sin(a) * r
          const s = u * (0.5 + H(i, 3)) * (1 - burst)
          glow(c, x, y, s * 3, i % 2 ? pal.a2 : pal.a1, 0.8 * (1 - burst))
          ico(c, 'sparkles', x, y, s * 2.4, '#fff', { lw: 1.6, a: 1 - burst })
        }
      if (sx.T < 1.4) {
        const keys = [
          { t: 0.2, x: sx.w / 2 + u * 14, y: b.y + b.h * 0.8 },
          { t: 0.95, x: sx.w / 2 + u * 1, y: b.y + b.h * 0.34 + u * 0.6, click: true },
          { t: 1.5, x: sx.w / 2 + u * 6, y: b.y + b.h * 0.6 }
        ]
        drawCur(sx, keys)
      }
    }
  },
  {
    id: 'scan',
    cn: 'AI 扫描识别',
    note: '一张画面（截图或通用界面）上一道扫描光从上往下扫，扫过的地方冒出几个识别框（人物 / 字幕 / 产品…），每个框带标签和置信度',
    cat: 'flow',
    sec: 5.5,
    still: 3,
    params: [T('labels', '识别框标签（/ 分开）', '人物 · 98%/字幕 · 96%/产品 · 92%/情绪：开心 · 89%'), { key: 'img1', label: '要扫描的画面（不放 = 画通用界面）', type: 'image', group: 'image', default: '' }],
    sounds: [{ at: 0.4, sfx: 'light-sweep', gain: -18 }, { at: 1.0, sfx: 'pop', gain: -22 }, { at: 1.5, sfx: 'pop', gain: -22 }, { at: 2.0, sfx: 'pop', gain: -22 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const ar = sx.P ? 0.8 : 16 / 9
      const W1 = Math.min(sx.w * (sx.P ? 0.88 : 0.66), sx.h * 0.78 * ar)
      const b: Box = { x: sx.w / 2 - W1 / 2, y: sx.h / 2 - W1 / ar / 2, w: W1, h: W1 / ar }
      const k = EZ.out(c01(sx.T / 0.6))
      c.save()
      c.globalAlpha *= k
      glass(sx, b.x - u, b.y - u, b.w + u * 2, b.h + u * 2, u * 2, { strong: true })
      const pic = sx.pic('img1')
      c.save()
      c.beginPath()
      c.rect(b.x, b.y, b.w, b.h)
      c.clip()
      if (pic) {
        const s = Math.max(b.w / pic.width, b.h / pic.height)
        c.drawImage(pic.image, b.x + (b.w - pic.width * s) / 2, b.y + (b.h - pic.height * s) / 2, pic.width * s, pic.height * s)
      } else {
        fillR(c, b.x, b.y, b.w, b.h, 0, gradY(c, b.y, b.y + b.h, ['#26315e', '#0e1328']))
        glow(c, b.x + b.w * 0.7, b.y + b.h * 0.3, b.h * 0.6, '#ffcf99', 0.5)
        circ(c, b.x + b.w * 0.4, b.y + b.h * 0.42, b.h * 0.13, 'rgba(255,220,200,0.55)')
        fillR(c, b.x + b.w * 0.29, b.y + b.h * 0.56, b.w * 0.22, b.h * 0.44, b.h * 0.1, 'rgba(120,140,220,0.55)')
        fillR(c, b.x + b.w * 0.64, b.y + b.h * 0.58, b.w * 0.12, b.h * 0.2, b.h * 0.03, 'rgba(255,200,120,0.6)')
        fillR(c, b.x + b.w * 0.25, b.y + b.h * 0.85, b.w * 0.5, b.h * 0.07, b.h * 0.02, 'rgba(0,0,0,0.45)')
        tx(c, '欢迎来到我们的新店', b.x + b.w / 2, b.y + b.h * 0.885, { size: b.h * 0.04, weight: 650, color: '#fff', align: 'center' })
      }
      const sp = EZ.io(c01((sx.T - 0.4) / 1.6))
      const sy = b.y + b.h * sp
      if (sp > 0 && sp < 1) {
        c.fillStyle = gradY(c, sy - b.h * 0.25, sy, [al(pal.a2, 0), al(pal.a2, 0.35)])
        c.fillRect(b.x, sy - b.h * 0.25, b.w, b.h * 0.25)
        line(c, b.x, sy, b.x + b.w, sy, '#fff', Math.max(1.5, u * 0.25))
      }
      c.restore()
      const boxes: Box[] = [
        { x: 0.3, y: 0.26, w: 0.2, h: 0.72 },
        { x: 0.23, y: 0.83, w: 0.54, h: 0.11 },
        { x: 0.62, y: 0.55, w: 0.16, h: 0.26 },
        { x: 0.33, y: 0.3, w: 0.14, h: 0.24 }
      ]
      items(sx.s('labels')).slice(0, 4).forEach((lab, i) => {
        const bb = boxes[i]
        const bx = b.x + bb.x * b.w
        const by = b.y + bb.y * b.h
        const bw = bb.w * b.w
        const bh = bb.h * b.h
        const kk = EZ.out(c01((sx.T - 0.4 - (bb.y + bb.h * 0.3) * 1.6) / 0.4))
        if (kk <= 0.01) return
        const col = [pal.a1, pal.a2, pal.ok, pal.a3][i]
        c.save()
        c.globalAlpha *= kk
        const e = (1 - kk) * u * 2
        strokeR(c, bx - e, by - e, bw + e * 2, bh + e * 2, u * 0.6, col, Math.max(1.5, u * 0.22))
        fillR(c, bx - e, by - e, bw + e * 2, bh + e * 2, u * 0.6, al(col, 0.08))
        const fs = u * 1.35
        const lw = Math.max(u * 6, fs * Array.from(lab).length * 0.7 + fs * 1.6)
        fillR(c, bx - e, by - e - fs * 2, lw, fs * 1.8, u * 0.5, col)
        tx(c, lab, bx - e + fs * 0.6, by - e - fs * 1.1, { size: fs, weight: 700, color: '#fff', maxW: lw - fs })
        c.restore()
      })
      c.restore()
    }
  }
]

function drawCur(sx: Sx, keys: Array<{ t: number; x: number; y: number; click?: boolean }>): void {
  if (sx.T < keys[0].t) return
  const cur = cursorAt(keys, sx.T)
  if (cur.since < 0.6) ripple(sx, cur.cx, cur.cy, cur.since / 0.6)
  cursor(sx, cur.x, cur.y, { press: cur.press, a: c01((sx.T - keys[0].t) / 0.25) })
}
