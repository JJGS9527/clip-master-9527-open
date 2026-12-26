/**
 * 人像排版 风格29–33「头部跟踪 · 素净版」五种风格：各自的笔（字怎么画、字幕怎么画、全屏 MG 的底）和组件表（手册 3.19.1）。
 * 机制在 trackKit.ts，一帧怎么画在 trackScene.ts。
 *
 * 和 24–28（「跟头口播」，fxE2t*.ts）分开：那套包装偏花，这套素净。共同的硬规则：
 * - 主画面上只有文字和透明背景的 MG，不插视频 / 图片；
 * - 字可以是白色或偏淡的颜色，可以加很淡的发光，也可以都不加；没有底纹（色块、底板、胶囊、色带）、没有描边；
 * - 默认不加阴影，字后面那块画面偏亮时才自动加一层淡阴影（setLum 由 trackScene 每帧量画面亮度后传进来）；
 * - MG 卡片里的元素只用细线、淡色填充，没有面板底；
 * - 全屏 MG 的底：主画面压暗 / 模糊，或者一块朴素的背景（网格、点阵、横线纸、纯色、渐变、细边框、颗粒纸）。
 *
 * 五种风格靠字体、字重、字距、颜色、发光、排法、动作和全屏底区分：
 * - 29 留白细字：黑体中等字重、白字、淡暖黄强调、不发光；入场淡入 / 上浮 / 擦出；全屏底压暗、深色细网格、深色纯色。
 * - 30 宋体手札：宋体、暖白字、淡杏色强调、很淡的暖光；入场淡入 / 虚化 / 打字；全屏底模糊、奶白横线纸、浅渐变。
 * - 31 冷光细线：黑体粗、数字等宽、冷白字、淡青强调、淡青发光；入场擦出 / 打字 / 左右滑入；全屏底压暗、深蓝点阵、细边框。
 * - 32 淡彩手记：手写体、白字、淡粉 / 淡绿强调、不发光；入场写出 / 摇摆 / 弹出；全屏底模糊、颗粒纸、横线纸。
 * - 33 编号极简：黑体特粗大字 + 中等正文、灰白字、淡蓝强调、极淡白光；入场滑入 / 翻转 / 擦出；全屏底压暗、浅灰细边框、浅网格。
 */
import {
  alpha, hash, plainOf, rr, tw, txt, txtMark,
  type Box, type BoxOpt, type ChipOpt, type Ctx, type DemoKind, type Ent, type Geo, type LineOpt, type Pen, type TOpt
} from './pushKit'
import type { AnyPremiumKind } from './premiumMgAll'
import type { BehindKind, ChestKind, ChestSpec, HostZoom, HostZoomKind, KwSpec2, ListKind2, ListSpec2, SideKind, TransSpec } from './trackKit'

/** win：主画面缩成小窗（圆 / 方），MG 放在小窗旁边（叙事排版 风格6、7，2026-12-12：不全屏插入，都在主画面上完成） */
export type MgPlace = 'top' | 'below' | 'full' | 'win'
/** 主画面小窗的样子：circle 细圆环、ring2 双细环、ticks 带刻度的环、round 圆角方、square 细方框、corners 四角折线、offset 错位细框、tall 竖长方 */
export type WinShape = 'circle' | 'ring2' | 'ticks' | 'round' | 'square' | 'corners' | 'offset' | 'tall'
/** 小窗：land / port = [中心 x（占画面宽）, 中心 y（占画面高）, 高（占短边）]；tall 的宽 = 高 × 0.78，其余宽 = 高 */
export type WinSpec2 = { id: string; name: string; shape: WinShape; land: [number, number, number]; port: [number, number, number] }
/** kind：通用演示（pushKit 的 drawDemo）或叙事排版 的演示（风格1 premiumMg.ts，c 开头；风格2 premiumMg2.ts，q 开头） */
export type MgSpec = { storyIndex?: number; id: string; name: string; kind: DemoKind | AnyPremiumKind; place: MgPlace }
/** 全屏 MG 的底：dim / blur 用主画面（压暗 / 模糊），其余是朴素背景 */
/** news 起的十八种是叙事排版 风格9–17 自己的 MG 页底（风格9–12：报纸、分栏、终端、扫描线、笔记本、牛皮纸、瑞士网格、色块；风格13–17：砖墙、夜色、片头倒数、场记、黑板、坐标纸、搪瓷站牌、地铁瓷砖、宣纸、绫裱） */
export type FullBg = 'dim' | 'blur' | 'grid' | 'dots' | 'lined' | 'solid' | 'gradient' | 'frame' | 'grain' | 'news' | 'columns' | 'term' | 'scan' | 'note' | 'kraft' | 'swiss' | 'field' | 'brick' | 'night' | 'leader' | 'slate' | 'board' | 'graph' | 'enamel' | 'tunnel' | 'xuan' | 'silk'
export const FULL_BG_NAME: Record<FullBg, string> = { dim: '主画面压暗', blur: '主画面模糊', grid: '细网格', dots: '点阵', lined: '横线纸', solid: '纯色', gradient: '浅渐变', frame: '细边框留白', grain: '颗粒纸', news: '报纸版面', columns: '杂志分栏', term: '终端窗口', scan: '扫描线', note: '笔记本内页', kraft: '牛皮纸', swiss: '瑞士网格', field: '整块色面', brick: '砖墙', night: '夜色', leader: '胶片片头', slate: '宽银幕', board: '黑板', graph: '坐标纸', enamel: '搪瓷站牌', tunnel: '地铁瓷砖', xuan: '宣纸', silk: '绫裱' }
/** 画面亮度（0–1，画布坐标）；null = 不知道（全屏朴素背景上不用） */
export type LumFn = ((x: number, y: number) => number) | null
export type TrackStyle = {
  story?: boolean
  number: number
  name: string
  oneLine: string
  /** 压在真人画面上（主画面文字、透明 MG、字幕）；全屏 MG 底是 dim / blur 时也用它 */
  pen: Pen
  /** 全屏 MG 底是朴素背景时用的笔（浅底用深色字，深底用浅色字） */
  penFull: Pen
  /** 这种风格的全屏 MG 底（按段轮流取） */
  fullBgs: FullBg[]
  /** 朴素背景怎么画 */
  paintBg: (c: Ctx, g: Geo, kind: FullBg, t: number) => void
  /** 每帧把画面亮度传给笔：字后面偏亮时自动加淡阴影 */
  setLum: (f: LumFn) => void
  kws: KwSpec2[]
  lists: ListSpec2[]
  subs: ChestSpec[]
  mgs: MgSpec[]
  zooms: HostZoom[]
  trans: TransSpec[]
  /** 头部跟踪运镜：画面最多挪多远（占短边）、跟回头偏开的比例 */
  shake: { amp: number; follow: number }
  subDefault: string
  /** 主画面小窗（有 place = 'win' 的 MG 的风格才有） */
  wins?: WinSpec2[]
  /** 头部居中跟踪（叙事排版 风格8）：写了就不用跟拍晃动，改成把跟踪点一直拉到画面 (x, y)；zoom 是画面固定放大倍数（给平移留余量），strength 1 = 锁在目标点 */
  lock?: { zoom: number; x: number; y: number; strength: number }
  /** 这种风格笔的配置（tuneTrackStyle 按面板参数重做笔用） */
  cfg: Cfg
}

export type Cfg = {
  /** 字：默认颜色、强调色、第二强调色 */
  text: string
  accent: string
  accent2: string
  /** 发光：颜色和强度（0 = 不发光；一般 ≤ 0.35，很淡） */
  glow: string
  glowK: number
  /** 字体：大字、正文、数字 / 代码 */
  head: string
  family: string
  mono: string
  headW: number
  bodyW: number
  /** 大字字距（占字号） */
  spacing: number
  /** 大字是纯数字时换用的字体（叙事排版 风格1 用细衬线数字；不写 = 和大字同一种，29–33 不变） */
  numFamily?: string
  /** 偏亮画面上自动阴影的浓度倍数（细字重的风格要更实一点才看得清；不写 = 1，29–33 不变） */
  textShadow?: number
  subContrast?: boolean; brightShadow?: number
  /** 人后大字按字距留的余量（占字号；写了以后大字以头为中心左右都不出画；不写 = 29–33 原来的算法） */
  fitPad?: number
  /** 偏亮画面上把强调色压暗（true = 压暗，原来 29–33 的做法）。不写 = 不压暗，保持原色、只加阴影（用户 2026-12-12：加了阴影的字不要变暗色） */
  darkenAccent?: boolean
  /** 头顶 MG 在头顶那条和头旁边之间挑放得更大的（不写 = 原来的：头顶够 14% 画面高就放头顶，29–33 不变） */
  mgPickBigger?: boolean
  /** 细线：粗细（1080 短边下的像素）、要不要虚线、卡片圆角（占短边） */
  lineW: number
  dash: boolean
  radius: number
  /** 朴素背景：底色、线色、深浅（浅底时全屏 MG 用深色字） */
  paper: string
  paperLine: string
  paperTone: 'light' | 'dark'
  /** 浅底时的字色 / 强调色 */
  ink: string
  inkAccent: string
}
function arrowHead(c: Ctx, pts: Array<[number, number]>, s: number): void {
  const [x1, y1] = pts[pts.length - 1]!
  const [x0, y0] = pts[pts.length - 2] ?? [x1 - 1, y1]
  const a = Math.atan2(y1 - y0, x1 - x0)
  c.beginPath()
  c.moveTo(x1 - Math.cos(a - 0.45) * s, y1 - Math.sin(a - 0.45) * s)
  c.lineTo(x1, y1)
  c.lineTo(x1 - Math.cos(a + 0.45) * s, y1 - Math.sin(a + 0.45) * s)
  c.stroke()
}
function glyph(c: Ctx, name: string, x: number, y: number, s: number, color: string, lw: number): void {
  c.save()
  c.translate(x, y)
  c.strokeStyle = color
  c.fillStyle = color
  c.lineWidth = lw
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const h = s / 2
  c.beginPath()
  if (name === 'check') { c.moveTo(-h * 0.6, 0); c.lineTo(-h * 0.15, h * 0.45); c.lineTo(h * 0.65, -h * 0.5); c.stroke() }
  else if (name === 'cross') { c.moveTo(-h * 0.5, -h * 0.5); c.lineTo(h * 0.5, h * 0.5); c.moveTo(h * 0.5, -h * 0.5); c.lineTo(-h * 0.5, h * 0.5); c.stroke() }
  else if (name === 'flag') { c.moveTo(-h * 0.4, h * 0.7); c.lineTo(-h * 0.4, -h * 0.7); c.lineTo(h * 0.6, -h * 0.4); c.lineTo(-h * 0.4, -h * 0.05); c.stroke() }
  else if (name === 'star') { for (let i = 0; i < 10; i++) { const r = i % 2 ? h * 0.42 : h; const a = -Math.PI / 2 + (i * Math.PI) / 5; if (i) c.lineTo(Math.cos(a) * r, Math.sin(a) * r); else c.moveTo(Math.cos(a) * r, Math.sin(a) * r) } c.closePath(); c.stroke() }
  else if (name === 'loop') { c.arc(0, 0, h * 0.7, 0.3, Math.PI * 1.8); c.stroke() }
  else if (name === 'person') { c.arc(0, -h * 0.35, h * 0.3, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.arc(0, h * 0.55, h * 0.55, Math.PI, 0); c.stroke() }
  else { c.arc(0, 0, h * 0.5, 0, Math.PI * 2); c.stroke() }
  c.restore()
}
const boxOf = (c: Ctx, s: string, x: number, y: number, size: number, align: 'left' | 'center' | 'right' | undefined, o: TOpt): Box => {
  const w = tw(c, plainOf(s), size, o)
  const bx = align === 'right' ? x - w : align === 'left' ? x : x - w / 2
  return { x: bx, y: y - size * 0.5, w, h: size }
}
/** 画面偏亮的门槛（0–1） */
const BRIGHT = 0.62

/**
 * 素净的笔。onPaper = 全屏 MG 的朴素背景上（浅底用深色字，不量亮度、不发光）。
 * lum 由 TrackStyle.setLum 每帧更新（同一种风格的笔共用）。
 */
function makePen(cf: Cfg, onPaper: boolean, lumRef: { f: LumFn }): Pen {
  const light = onPaper && cf.paperTone === 'light'
  const TEXT = light ? cf.ink : cf.text
  const ACC = light ? cf.inkAccent : cf.accent
  const LINE = light ? alpha(cf.ink, 0.75) : alpha(cf.text, 0.8)
  /** 强调色在偏亮的画面上压深一点（同一色相）：只有风格打开 darkenAccent 时才压；默认保持原色，靠阴影分开 */
  const accAt = (x: number, y: number, col: string): string => {
    if (!cf.darkenAccent || onPaper || !lumRef.f || !/^#[0-9a-f]{6}$/i.test(col)) return col
    const l = lumRef.f(x, y)
    if (l <= BRIGHT) return col
    const k = 1 - 0.42 * Math.min(1, (l - BRIGHT) / 0.25)
    const n = parseInt(col.slice(1), 16)
    const ch = (v: number): string => Math.round(v * k).toString(16).padStart(2, '0')
    return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`
  }
  /** 字的光影：偏亮的画面上一层淡阴影；否则按风格的淡发光；浅底上都不加 */
  const glowAt = (c: Ctx, x: number, y: number, size: number): void => {
    c.shadowOffsetX = 0
    c.shadowOffsetY = 0
    if (light || onPaper) { c.shadowColor = 'rgba(0,0,0,0)'; c.shadowBlur = 0; return }
    const l = lumRef.f ? lumRef.f(x, y) : 0
    // 越亮阴影越实（白衬衫上的淡黄强调字原来 0.47 封顶还是看不清）
    if (l > BRIGHT) { const kk = cf.brightShadow ?? 1; c.shadowColor = `rgba(0,0,0,${Math.min(0.92, (0.3 + 0.38 * Math.min(1, (l - BRIGHT) / 0.25)) * kk).toFixed(3)})`; c.shadowBlur = size * 0.32; c.shadowOffsetY = size * 0.03 }
    else if (cf.textShadow && !cf.glowK) { c.shadowColor='rgba(0,0,0,.85)';c.shadowBlur=size*cf.textShadow;c.shadowOffsetY=.055*size }
    else if (cf.glowK > 0) { c.shadowColor = alpha(cf.glow, cf.glowK); c.shadowBlur = size * 0.45 }
    else { c.shadowColor = 'rgba(0,0,0,0)'; c.shadowBlur = 0 }
  }
  const pen: Pen = {
    ink: TEXT, sub: alpha(TEXT, 0.7), accent: ACC, accent2: light ? cf.inkAccent : cf.accent2, soft: alpha(TEXT, 0.12), paper: light ? cf.paper : '#111111', card: TEXT, family: cf.family, head: cf.head, mono: cf.mono,
    bg(c, g, t) { paintBgOf(cf)(c, g, cf.paperTone === 'light' ? 'lined' : 'grid', t) },
    winBack() { },
    winFrame() { },
    chip(c, s, x, y, size, o: ChipOpt) {
      const kind = o.kind ?? 'chip'
      c.save()
      if (o.alpha !== undefined) c.globalAlpha *= o.alpha
      if (o.rot) { c.translate(x, y); c.rotate(o.rot); c.translate(-x, -y) }
      const al = o.align ?? 'center'
      // 没有容器：各种 kind 只是字的大小、字重、颜色不同
      const big = kind === 'big' || kind === 'outline'
      const fo0: TOpt = big
        ? { family: cf.numFamily && /^[\d\s.,%+:×~≈-]+$/.test(plainOf(s)) ? cf.numFamily : cf.head, weight: o.weight ?? cf.headW, spacing: cf.spacing }
        : kind === 'tag'
          ? { family: cf.family, weight: o.weight ?? cf.bodyW, spacing: 0.18 }
          : { family: cf.family, weight: o.weight ?? (kind === 'plain' ? cf.bodyW : Math.min(900, cf.bodyW + 100)) }
      const fo: TOpt = { ...fo0, ...(o.family ? { family: o.family } : {}), ...(o.spacing !== undefined ? { spacing: o.spacing } : {}) }
      const sz = kind === 'tag' ? size * 0.9 : size
      const col = o.color && o.color !== '#FFFFFF' ? o.color : o.acc || kind === 'hi' ? ACC : kind === 'note' ? (light ? cf.inkAccent : cf.accent2) : kind === 'tag' ? ACC : TEXT
      glowAt(c, x, y, sz)
      txtMark(c, s, x, y, sz, { ...fo, color: col === TEXT ? col : accAt(x, y, col), align: al }, { color: accAt(x, y, ACC) })
      const out = boxOf(c, s, x, y, sz, al, fo)
      c.restore()
      return out
    },
    stage() {
      // 不加底板（手册 3.19.1）
    },
    box(c, b, u, o: BoxOpt = {}) {
      // 卡片只用细线和很淡的填充
      c.save()
      const r = o.r ?? Math.min(b.w, b.h, 1080 * u) * cf.radius
      const fill = o.fill === 'accent' ? alpha(ACC, light ? 0.18 : 0.22) : o.fill === 'soft' ? alpha(TEXT, 0.08) : o.fill === 'none' ? 'rgba(0,0,0,0)' : alpha(TEXT, light ? 0.04 : 0.07)
      c.fillStyle = fill
      rr(c, b, r)
      c.fill()
      c.strokeStyle = o.fill === 'accent' || o.hi ? ACC : alpha(TEXT, 0.55)
      c.lineWidth = Math.max(1, cf.lineW * u * (o.hi ? 1.4 : 1))
      if (o.dash || cf.dash) c.setLineDash([6 * u, 5 * u])
      rr(c, b, r)
      c.stroke()
      c.restore()
    },
    line(c, pts, u, o: LineOpt = {}) {
      c.save()
      c.strokeStyle = o.color ?? LINE
      c.lineWidth = Math.max(1, (o.w ? Math.min(o.w, cf.lineW * 1.6) : cf.lineW) * u)
      c.lineCap = 'round'
      c.lineJoin = 'round'
      if (o.dash || cf.dash) c.setLineDash([8 * u, 7 * u])
      c.beginPath()
      pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
      c.stroke()
      if (o.arrow) { c.setLineDash([]); arrowHead(c, pts, 12 * u) }
      c.restore()
    },
    icon(c, name, x, y, s, u, color) { glyph(c, name, x, y, s, color ?? ACC, Math.max(1.5, cf.lineW * 1.3 * u)) },
    subText(c, s, x, y, size, o) {
      c.save()
      if (o.alpha !== undefined) c.globalAlpha *= o.alpha
      const al = o.align ?? 'center'
      glowAt(c, x, y, size)
      // Sample the whole line, including shoulders on either side of a dark neckline.
      // Stroke follows the glyphs (including coloured spans), never a full-width plate.
      const lift = cf.subContrast && !light && !onPaper && lumRef.f
        ? Math.max(lumRef.f(x, y), lumRef.f(x - 2*size, y), lumRef.f(x + 2*size, y)) : 0
      const k = Math.max(0,Math.min(1,(lift-.24)/.48))
      const edge = cf.subContrast && !light && !onPaper ? {stroke: 'rgba(16,18,27,'+(.65+.30*k)+')', sw:size*(.079+.051*k)} : {}
      if(lift>0) { c.shadowBlur = size*.12; c.shadowColor='rgba(12,15,23,.8)'; c.shadowOffsetY=size*.04 }
      const w = txtMark(c, s, x, y, size, { ...edge, family: cf.family, weight: Math.max(cf.bodyW, 600), color: o.acc ? accAt(x, y, ACC) : TEXT, align: al }, { color: accAt(x, y, ACC) })
      c.restore()
      return w
    }
  }
  return pen
}
/** 朴素背景（全屏 MG 的底） */
function paintBgOf(cf: Cfg): (c: Ctx, g: Geo, kind: FullBg, t: number) => void {
  return (c, g, kind, t) => {
    const { W, H, S } = g
    c.save()
    c.fillStyle = cf.paper
    c.fillRect(0, 0, W, H)
    c.strokeStyle = cf.paperLine
    c.fillStyle = cf.paperLine
    c.lineWidth = Math.max(1, S / 1080)
    if (kind === 'grid') {
      const step = S * 0.06
      for (let x = (W % step) / 2; x < W; x += step) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke() }
      for (let y = (H % step) / 2; y < H; y += step) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke() }
    } else if (kind === 'dots') {
      const step = S * 0.045
      for (let x = step / 2; x < W; x += step) for (let y = step / 2; y < H; y += step) { c.beginPath(); c.arc(x, y, S * 0.0022, 0, Math.PI * 2); c.fill() }
    } else if (kind === 'lined') {
      const step = S * 0.05
      for (let y = step * 1.5; y < H; y += step) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke() }
      c.beginPath(); c.moveTo(S * 0.1, 0); c.lineTo(S * 0.1, H); c.stroke()
    } else if (kind === 'gradient') {
      const gr = c.createLinearGradient(0, 0, W * 0.4, H)
      gr.addColorStop(0, cf.paper)
      gr.addColorStop(1, cf.paperLine)
      c.fillStyle = gr
      c.globalAlpha = 0.6
      c.fillRect(0, 0, W, H)
    } else if (kind === 'frame') {
      const m = S * 0.05
      c.strokeRect(m, m, W - m * 2, H - m * 2)
      c.strokeRect(m + S * 0.008, m + S * 0.008, W - m * 2 - S * 0.016, H - m * 2 - S * 0.016)
    } else if (kind === 'news') {
      // 报纸版面：报头双线、四栏细竖线、栏里淡淡的「字行」
      const m = S * 0.05
      c.fillRect(m, m, W - m * 2, S * 0.004); c.fillRect(m, m + S * 0.012, W - m * 2, S * 0.0015)
      const cols = 4
      for (let i = 1; i < cols; i++) { const x = m + ((W - m * 2) * i) / cols; c.fillRect(x, m * 1.8, S * 0.0012, H - m * 2.8) }
      c.globalAlpha = 0.35
      for (let i = 0; i < cols; i++) for (let y = m * 2.2; y < H - m; y += S * 0.022) { const x0 = m + ((W - m * 2) * i) / cols + S * 0.015; c.fillRect(x0, y, ((W - m * 2) / cols - S * 0.03) * (0.6 + 0.4 * hash(i * 31 + y)), S * 0.003) }
    } else if (kind === 'columns') {
      // 杂志分栏：左边一条宽页边、三栏细线、页码
      const m = S * 0.06
      c.fillRect(m, m, S * 0.0015, H - m * 2)
      for (let i = 1; i <= 3; i++) c.fillRect(m + ((W - m * 2) * i) / 3, m, S * 0.001, H - m * 2)
      c.fillRect(m, H - m, W - m * 2, S * 0.0015)
    } else if (kind === 'term') {
      // 终端窗口：顶上一条标题栏（三个小圆点），下面是细扫描线
      const m = S * 0.04
      c.globalAlpha = 0.9
      c.fillRect(m, m, W - m * 2, S * 0.0015)
      for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(m + S * (0.02 + i * 0.022), m - S * 0.015, S * 0.006, 0, Math.PI * 2); c.fill() }
      c.globalAlpha = 0.18
      for (let y = m; y < H; y += S * 0.006) c.fillRect(0, y, W, S * 0.0012)
    } else if (kind === 'scan') {
      // 扫描线：整屏细横线 + 一条慢慢往下走的亮带
      c.globalAlpha = 0.22
      for (let y = 0; y < H; y += S * 0.005) c.fillRect(0, y, W, S * 0.0012)
      c.globalAlpha = 0.08
      const yb = ((t * 0.12) % 1) * H
      c.fillRect(0, yb, W, S * 0.06)
    } else if (kind === 'note') {
      // 笔记本内页：浅横线、左边一条红页边线、三个装订孔
      const step = S * 0.055
      for (let y = step * 1.6; y < H; y += step) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke() }
      c.save(); c.strokeStyle = 'rgba(214,92,80,0.45)'; c.beginPath(); c.moveTo(S * 0.14, 0); c.lineTo(S * 0.14, H); c.stroke(); c.restore()
      for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(S * 0.06, H * (0.2 + i * 0.3), S * 0.014, 0, Math.PI * 2); c.stroke() }
    } else if (kind === 'kraft') {
      // 牛皮纸：先铺一层牛皮纸色，再画短纤维（固定种子），四角压一点暗
      c.save(); c.fillStyle = '#C9A982'; c.fillRect(0, 0, W, H); c.restore()
      const n = Math.round(((W * H) / (S * S)) * 900)
      for (let i = 0; i < n; i++) { const x = hash(i * 2.3) * W; const y = hash(i * 5.9) * H; const a = hash(i * 9.1) * Math.PI; c.globalAlpha = 0.12 + 0.2 * hash(i); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * S * 0.012, y + Math.sin(a) * S * 0.012); c.stroke() }
      const vg = c.createRadialGradient(W / 2, H / 2, S * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.6)
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(60,35,10,0.18)')
      c.globalAlpha = 1; c.fillStyle = vg; c.fillRect(0, 0, W, H)
    } else if (kind === 'swiss') {
      // 瑞士网格：12 栏模块，交点上一个小十字
      const cols = 12
      const cw = W / cols
      const rows = Math.round(H / cw)
      const rh = H / rows
      c.globalAlpha = 0.5
      for (let i = 1; i < cols; i++) for (let j = 1; j < rows; j++) { const x = i * cw; const y = j * rh; c.fillRect(x - S * 0.006, y, S * 0.012, S * 0.0012); c.fillRect(x, y - S * 0.006, S * 0.0012, S * 0.012) }
    } else if (kind === 'field') {
      // 整块色面：底色就是这一页，右下一条粗短横当记号
      c.globalAlpha = 0.9
      c.fillRect(W - S * 0.16, H - S * 0.07, S * 0.1, S * 0.012)
    } else if (kind === 'brick') {
      // 砖墙：错缝的砖缝细线，右上一点暖光
      const bw = S * 0.12
      const bh = S * 0.05
      for (let r = 0; r * bh < H; r++) { const y = r * bh; c.fillRect(0, y, W, S * 0.002); for (let x = (r % 2) * bw * 0.5; x < W; x += bw) c.fillRect(x, y, S * 0.002, bh) }
      const gl = c.createRadialGradient(W * 0.8, H * 0.2, 0, W * 0.8, H * 0.2, S * 0.9); gl.addColorStop(0, 'rgba(255,80,180,0.12)'); gl.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gl; c.fillRect(0, 0, W, H)
    } else if (kind === 'night') {
      // 夜色：上深下浅的渐变，几颗很淡的光点
      const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(92,225,255,0.08)'); c.fillStyle = gr; c.fillRect(0, 0, W, H)
      for (let i = 0; i < 40; i++) { c.globalAlpha = 0.2 + 0.3 * hash(i * 7.7); c.fillStyle = '#FFFFFF'; c.fillRect(hash(i * 3.3) * W, hash(i * 5.1) * H * 0.6, S * 0.002, S * 0.002) }
    } else if (kind === 'leader') {
      // 胶片片头：上下两排齿孔，中间一个细框
      c.fillStyle = 'rgba(255,255,255,0.14)'
      for (let x = S * 0.03; x < W; x += S * 0.06) { c.fillRect(x, S * 0.02, S * 0.03, S * 0.022); c.fillRect(x, H - S * 0.042, S * 0.03, S * 0.022) }
      c.strokeRect(S * 0.08, S * 0.09, W - S * 0.16, H - S * 0.18)
    } else if (kind === 'slate') {
      // 宽银幕：上下两条黑边，中间深灰
      c.fillStyle = '#000000'; c.fillRect(0, 0, W, H * 0.1); c.fillRect(0, H * 0.9, W, H * 0.1)
    } else if (kind === 'board') {
      // 黑板：墨绿底、粉笔灰抹过的痕迹、下沿一条粉笔槽
      for (let i = 0; i < 14; i++) { c.globalAlpha = 0.05; c.fillStyle = '#FFFFFF'; c.beginPath(); c.ellipse(hash(i * 2.1) * W, hash(i * 4.3) * H, S * (0.15 + 0.2 * hash(i)), S * 0.05, hash(i * 9) * 3, 0, Math.PI * 2); c.fill() }
      c.globalAlpha = 0.5; c.fillRect(0, H - S * 0.03, W, S * 0.008)
    } else if (kind === 'graph') {
      // 坐标纸：细格 + 每 5 格一道粗一点的线
      const step = S * 0.025
      for (let i = 0, x = 0; x < W; x += step, i++) { c.globalAlpha = i % 5 ? 0.35 : 0.8; c.fillRect(x, 0, S * 0.001, H) }
      for (let i = 0, y = 0; y < H; y += step, i++) { c.globalAlpha = i % 5 ? 0.35 : 0.8; c.fillRect(0, y, W, S * 0.001) }
    } else if (kind === 'enamel') {
      // 搪瓷站牌：白底，上沿一条线路色宽带，四角四颗铆钉
      c.globalAlpha = 1; c.fillStyle = cf.inkAccent; c.fillRect(0, 0, W, S * 0.05)
      c.fillStyle = 'rgba(0,0,0,0.25)'; for (const [x, y] of [[S * 0.04, S * 0.09], [W - S * 0.04, S * 0.09], [S * 0.04, H - S * 0.04], [W - S * 0.04, H - S * 0.04]]) { c.beginPath(); c.arc(x, y, S * 0.008, 0, Math.PI * 2); c.fill() }
    } else if (kind === 'tunnel') {
      // 地铁瓷砖：竖长方的瓷砖缝，腰线一条线路色
      const tw0 = S * 0.07
      const th = S * 0.14
      for (let x = 0; x < W; x += tw0) c.fillRect(x, 0, S * 0.0015, H)
      for (let y = 0; y < H; y += th) c.fillRect(0, y, W, S * 0.0015)
      c.globalAlpha = 0.85; c.fillStyle = cf.accent; c.fillRect(0, H * 0.62, W, S * 0.012)
    } else if (kind === 'xuan') {
      // 宣纸：暖白底上淡淡的纤维和几团水渍
      for (let i = 0; i < 900; i++) { const x = hash(i * 2.9) * W; const y = hash(i * 6.1) * H; const a = hash(i * 8.3) * Math.PI; c.globalAlpha = 0.1 + 0.15 * hash(i); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * S * 0.02, y + Math.sin(a) * S * 0.02); c.stroke() }
      for (let i = 0; i < 4; i++) { c.globalAlpha = 0.05; c.beginPath(); c.arc(hash(i * 11) * W, hash(i * 13) * H, S * (0.1 + 0.15 * hash(i * 17)), 0, Math.PI * 2); c.fill() }
    } else if (kind === 'silk') {
      // 绫裱：外面一圈深一点的绫边，里面一块浅色的画心
      const m = S * 0.07
      c.globalAlpha = 1; c.fillStyle = 'rgba(120,90,60,0.18)'; c.fillRect(0, 0, W, H)
      c.fillStyle = cf.paper; c.fillRect(m, m, W - m * 2, H - m * 2)
      c.strokeRect(m - S * 0.006, m - S * 0.006, W - m * 2 + S * 0.012, H - m * 2 + S * 0.012)
    } else if (kind === 'grain') {
      // 颗粒纸：固定种子的细点（不随时间跳，t 只用来让很少几颗点轻轻闪）
      const n = Math.round((W * H) / (S * S) * 2600)
      for (let i = 0; i < n; i++) {
        c.globalAlpha = 0.25 + 0.5 * hash(i * 1.7 + Math.floor(t * 2) * (i % 97 === 0 ? 1 : 0))
        c.fillRect(hash(i * 3.1) * W, hash(i * 7.3) * H, S * 0.0016, S * 0.0016)
      }
    }
    c.restore()
  }
}

// ── 表 ───────────────────────────────────────────────────────────────
const B = (id: string, name: string, kind: BehindKind, ent: Ent): KwSpec2 => ({ id, name, at: 'behind', kind, ent })
const Sd = (id: string, name: string, kind: SideKind, ent: Ent): KwSpec2 => ({ id, name, at: 'side', kind, ent })
const Li = (id: string, name: string, kind: ListKind2, ent: Ent): ListSpec2 => ({ id, name, kind, ent })
const Su = (id: string, name: string, kind: ChestKind): ChestSpec => ({ id, name, kind })
const Mg = (id: string, name: string, kind: DemoKind, place: MgPlace): MgSpec => ({ id, name, kind, place })
const Z = (id: string, name: string, kind: HostZoomKind, amt: number, dur: number): HostZoom => ({ id, name, kind, amt, dur })
const Tr = (id: string, name: string, kind: TransSpec['kind'], from: TransSpec['from'], dur: number, blur?: number): TransSpec => ({ id, name, kind, from, dur, blur })
const rot = <T,>(a: T[], k: number): T[] => [...a.slice(k), ...a.slice(0, k)]

/** 人后头顶 12 种 + 头两侧 12 种（没有色带、没有描边字：素净版不用 band / outline） */
const BEHIND: Array<[BehindKind, string]> = [['big', '大字'], ['twoLine', '两行大字'], ['arc', '绕头弧形'], ['spaced', '拉开字距'], ['split', '左右拆开'], ['kicker', '大字 + 小标题'], ['number', '大数字 + 单位'], ['echo', '淡影叠字'], ['stackDown', '三行递进'], ['tilted', '斜放大字'], ['rule', '大字 + 细线'], ['ghost', '淡大字垫底']]
const SIDE: Array<[SideKind, string]> = [['pairBig', '左大右小'], ['symmetric', '左右对称'], ['stack', '一侧三行'], ['column', '一侧竖写'], ['leader', '细引线指头'], ['bracket', '细括线归纳'], ['numberSide', '大数字 + 说明'], ['chips', '两侧散排'], ['qa', '左问右答'], ['rotated', '竖着转 90°'], ['underline', '细下划线拉出'], ['tagEar', '耳边小标']]
export function kwTable(ents: Ent[], order: number): KwSpec2[] {
  const b = rot(BEHIND, order)
  const s = rot(SIDE, order)
  return [
    ...b.map(([k, n], i) => B(`k${String(i + 1).padStart(2, '0')}`, `人后头顶 · ${n}`, k, ents[i % ents.length]!)),
    ...s.map(([k, n], i) => Sd(`k${String(i + 13).padStart(2, '0')}`, `头两侧 · ${n}`, k, ents[(i + 2) % ents.length]!))
  ]
}
const LISTS: Array<[ListKind2, string]> = [['bRow', '人后一排'], ['bStack', '人后叠三行'], ['bPyramid', '人后金字塔'], ['bArc', '人后弧形排'], ['bEquation', '人后等式'], ['bVs', '人后对比'], ['bDots', '人后时间点'], ['bGrid', '人后田字'], ['bCloud', '人后散落'], ['bCount', '人后编号'], ['sCol', '一侧一列'], ['sSplit', '两侧分列'], ['sNumbered', '一侧编号'], ['sCheck', '一侧打勾'], ['sLadder', '一侧错落'], ['sBrace', '一侧细括号'], ['sChips', '一侧散排'], ['sVs', '两侧对比'], ['sTimeline', '一侧时间轴'], ['sArc', '绕头半圈']]
/** 文字流程图 10 种（叙事排版 风格8：主画面上只有文字，流程图用字和箭头字符拼，画在人前） */
const FLOWS: Array<[ListKind2, string]> = [['fChain', '流程 · 头顶箭头链'], ['fDown', '流程 · 一侧往下'], ['fBranch', '流程 · 一分二'], ['fMerge', '流程 · 二合一'], ['fCycle', '流程 · 绕头循环'], ['fCause', '流程 · 因 → 果'], ['fStairs', '流程 · 阶梯上升'], ['fIf', '流程 · 是 / 否判断'], ['fFunnel', '流程 · 漏斗收成一个'], ['fLoop', '流程 · 回到第一步']]
/** 风格8 的并列词表：流程图 10 种在前，再接 picks 里的普通并列词（按 LISTS 的 kind 挑）；id 统一重排成 l01… */
export function flowListTable(ents: Ent[], picks: ListKind2[]): ListSpec2[] {
  const rows: Array<[ListKind2, string]> = [...FLOWS, ...picks.map((k) => LISTS.find((x) => x[0] === k)!).filter(Boolean)]
  return rows.map(([k, n], i) => Li(`l${String(i + 1).padStart(2, '0')}`, n, k, ents[i % ents.length]!))
}
export function listTable(ents: Ent[], order: number): ListSpec2[] {
  return rot(LISTS, order).map(([k, n], i) => Li(`l${String(i + 1).padStart(2, '0')}`, n, k, ents[i % ents.length]!))
}
/** 字幕 24 种（素净版不用色块 / 底卡 / 描边那几种，补了着重号、拉开字距、慢亮、细线） */
const SUB_NAME: Partial<Record<ChestKind, string>> = { plain: '整句', keyBig: '关键词放大（同一行）', keyBigSmallAbove: '关键词放大 + 上方小字', keyBigSmallBelow: '关键词放大 + 下方小字', keySandwich: '上下小字夹大词', twoStagger: '错开两行', karaoke: '逐字点亮', wordPop: '逐词弹出', type: '打字机', chips: '逐词浮现', keyUnderline: '关键词细下划线', stackLeft: '靠左两层', slideUp: '上滑', bounce: '逐字跳', fadeWords: '逐词淡入', keyTilt: '斜放大词', keyNumber: '大数字 + 小字', dimHalf: '前半暗后半亮', centerKey: '大词居中两边小字', quoteMarks: '引号句', keySpaced: '关键词拉开字距', keyDot: '关键词着重号', keyGlow: '关键词慢亮', thinRule: '细线 + 关键词小字' }
const SOFT_SUB: ChestKind[] = ['keyBig', 'keyBigSmallAbove', 'keyBigSmallBelow', 'keySandwich', 'centerKey', 'keySpaced', 'keyDot', 'keyGlow', 'thinRule', 'keyNumber', 'keyTilt', 'keyUnderline', 'dimHalf', 'stackLeft', 'twoStagger', 'karaoke', 'wordPop', 'chips', 'type', 'bounce', 'fadeWords', 'slideUp', 'quoteMarks', 'plain']
export function subTable(order: number): ChestSpec[] {
  return rot(SOFT_SUB, order).map((k, i) => Su(`s${String(i + 1).padStart(2, '0')}`, SUB_NAME[k] ?? k, k))
}
const MG_KINDS: Array<[DemoKind, string]> = [['steps', '步骤'], ['check', '清单'], ['timeline', '时间轴'], ['calendar', '日程'], ['progress', '进度条'], ['bigNum', '大数字'], ['compare', '对比'], ['pyramid', '金字塔'], ['matrix', '四象限'], ['cycle', '循环'], ['curve', '曲线'], ['bars', '柱状图'], ['timer', '计时'], ['flow', '流程'], ['quote', '引言'], ['code', '代码 / 脚本'], ['candle', 'K 线'], ['books', '资料堆'], ['mindmap', '导图'], ['habit', '打卡格'], ['question', '提问'], ['stream', '直播间']]
export const PLACE_NAME: Record<MgPlace, string> = { top: '透明叠加 · 头顶 / 头后', below: '透明叠加 · 字幕下', full: '全屏（可不用）', win: '主画面缩成小窗 · MG 在旁边' }
function mgTable(places: MgPlace[]): MgSpec[] {
  return MG_KINDS.map(([k, n], i) => { const pl = places[i % places.length]!; return Mg(`m${String(i + 1).padStart(2, '0')}`, `${n}（${PLACE_NAME[pl]}）`, k, pl) })
}
const ZOOM_BASE: Array<[HostZoomKind, number, number, string]> = [
  ['nudge', 0.05, 1.0, '轻推一下'], ['punch', 0.06, 1.1, '冲击'], ['push', 0.04, 1.8, '慢推'], ['hold', 0.05, 0.9, '推近停住'], ['spring', 0.05, 1.1, '弹簧'],
  ['bump2', 0.06, 1.0, '两段推'], ['steps', 0.07, 1.4, '三级推'], ['heart', 0.04, 1.6, '心跳'], ['pulse', 0.04, 1.2, '呼吸'], ['rack', 0.05, 1.2, '过冲回落'],
  ['focus', 0.06, 1.2, '聚焦'], ['snap', 0.05, 1.0, '一下切近'], ['creep', 0.04, 3.0, '慢爬'], ['whip', 0.05, 0.8, '甩近'], ['sway', 0.04, 2.0, '轻晃推近'],
  ['doubleTap', 0.05, 1.2, '双击'], ['slowIn', 0.05, 1.6, '缓入'], ['dolly', 0.05, 1.4, '推镜上抬'], ['tilt', 0.04, 1.2, '微推'], ['pull', 0.04, 1.2, '退一步']
]
export function zoomTable(order: number): HostZoom[] {
  return rot(ZOOM_BASE, order).map(([k, a, d, n], i) => Z(`z${String(i + 1).padStart(2, '0')}`, n, k, a, d))
}
/** 按名字挑几种主画面缩放（叙事排版 风格9–17：每种风格只用自己那几种，不和别的风格共用一整张表） */
export function zoomPick(kinds: HostZoomKind[]): HostZoom[] {
  return kinds.map((k) => ZOOM_BASE.find((z) => z[0] === k)!).filter(Boolean).map(([k, a, d, n], i) => Z(`z${String(i + 1).padStart(2, '0')}`, n, k, a, d))
}
export function transTable(order: Array<[TransSpec['kind'], TransSpec['from'], number, number?, string?]>): TransSpec[] {
  const DIR: Record<string, string> = { top: '上', bottom: '下', left: '左', right: '右' }
  return order.map(([k, f, d, b, n], i) => Tr(`t${String(i + 1).padStart(2, '0')}`, n ?? (k === 'cut' ? '硬切' : k === 'push' ? `推入 · 从${DIR[f ?? 'left']}` : `甩镜 · 往${DIR[f ?? 'left']}`), k, f, d, b))
}
export function style(o: Omit<TrackStyle, 'pen' | 'penFull' | 'paintBg' | 'setLum' | 'cfg'> & { cfg: Cfg }, autoShadow = true): TrackStyle {
  const ref: { f: LumFn } = { f: null }
  const { cfg } = o
  return { ...o, pen: makePen(cfg, false, ref), penFull: makePen(cfg, true, ref), paintBg: paintBgOf(cfg), setLum: (f) => { ref.f = autoShadow ? f : null } }
}
/** 面板参数改到这一种风格上（整片效果 fxTrackSoft.ts 用）：字色、强调色、发光、字体、晃动、缩放幅度、偏白自动阴影、全屏 MG 的底 */
export type TrackTune = { text?: string; accent?: string; glowK?: number; font?: string; shake?: number; follow?: number; zoomAmt?: number; autoShadow?: boolean; fullBg?: FullBg | ''; lockZoom?: number; lockX?: number; lockY?: number }
const tuneCache = new Map<string, TrackStyle>()
export function tuneTrackStyle(st: TrackStyle, t: TrackTune): TrackStyle {
  const key = `${st.name}|${st.number}|${JSON.stringify(t)}`
  const hit = tuneCache.get(key)
  if (hit) return hit
  const font = t.font || ''
  const cfg: Cfg = {
    ...st.cfg,
    subContrast: [29,30,32,33].includes(st.number) && t.autoShadow !== false,
    ...(t.text ? { text: t.text } : {}),
    ...(t.accent ? { accent: t.accent } : {}),
    ...(t.glowK !== undefined ? { glowK: t.glowK } : {}),
    ...(font ? { head: font, family: font } : {})
  }
  const out = style({
    ...st,
    cfg,
    shake: { amp: st.shake.amp * (t.shake ?? 1), follow: t.follow ?? st.shake.follow },
    // 居中跟踪：面板的「跟头运镜强度」当跟踪强度用（1 = 锁在目标点，0 = 不跟）
    ...(st.lock ? { lock: { zoom: t.lockZoom ?? st.lock.zoom, x: t.lockX ?? st.lock.x, y: t.lockY ?? st.lock.y, strength: Math.max(0, Math.min(1, st.lock.strength * (t.shake ?? 1))) } } : {}),
    zooms: st.zooms.map((z) => ({ ...z, amt: z.amt * (t.zoomAmt ?? 1) })),
    fullBgs: t.fullBg ? [t.fullBg] : st.fullBgs
  }, t.autoShadow ?? true)
  if (tuneCache.size > 60) tuneCache.clear()
  tuneCache.set(key, out)
  return out
}

/** 跟头运镜：画面最多挪短边的 6%、跟回头偏开的 85%（trackKit.ts headCamera；2026-12-12 由「同向轻晃」改成「反向跟拍」） */
export const SHAKE = { amp: 0.06, follow: 0.85 }

export const TRACK_STYLES: TrackStyle[] = [
  style({
    number: 29, name: '留白细字', oneLine: '白色黑体压在人后头顶和头两侧，淡暖黄只点关键词，不发光、没有底；全屏 MG 落在压暗的主画面或深色细网格上', subDefault: 's01',
    cfg: { brightShadow: 1.48, fitPad: 0.04, mgPickBigger: true, text: '#FFFFFF', accent: '#FFE6A3', accent2: '#E8E1D3', glow: '#FFFFFF', glowK: 0, head: 'Noto Sans SC', family: 'Noto Sans SC', mono: 'JetBrains Mono', headW: 700, bodyW: 500, spacing: 0.04, lineW: 1.6, dash: false, radius: 0.012, paper: '#1D1F22', paperLine: 'rgba(255,255,255,0.07)', paperTone: 'dark', ink: '#FFFFFF', inkAccent: '#FFE6A3' },
    fullBgs: ['dim', 'grid', 'solid'],
    kws: kwTable(['fade', 'rise', 'wipe', 'fade', 'rise'], 0), lists: listTable(['fade', 'rise', 'wipe'], 0), subs: subTable(0),
    mgs: mgTable(['top', 'below', 'full', 'below']), zooms: zoomTable(2),
    trans: transTable([['push', 'left', 0.45], ['cut', undefined, 0], ['push', 'right', 0.45], ['push', 'top', 0.45], ['push', 'bottom', 0.45], ['whip', 'left', 0.36, 45], ['cut', undefined, 0, undefined, '硬切（停顿后）'], ['whip', 'right', 0.36, 45], ['push', 'left', 0.7, undefined, '慢推 · 从左'], ['push', 'bottom', 0.7, undefined, '慢推 · 从下'], ['whip', 'top', 0.36, 45], ['push', 'right', 0.7, undefined, '慢推 · 从右']]),
    shake: SHAKE
  }),
  style({
    number: 30, name: '宋体手札', oneLine: '暖白宋体带一层很淡的暖光，关键词淡杏色；字少、留白多；全屏 MG 落在模糊的主画面或奶白横线纸上', subDefault: 's01',
    cfg: { brightShadow: 1.55, fitPad: 0.04, mgPickBigger: true, text: '#FFF8EC', accent: '#F6CDB0', accent2: '#E9DCC6', glow: '#FFE2C4', glowK: 0.22, head: 'Noto Serif SC', family: 'Noto Serif SC', mono: 'JetBrains Mono', headW: 500, bodyW: 500, spacing: 0.08, lineW: 1.2, dash: false, radius: 0.004, paper: '#F4EFE6', paperLine: 'rgba(120,96,70,0.16)', paperTone: 'light', ink: '#4A3F35', inkAccent: '#B97A58' },
    fullBgs: ['blur', 'lined', 'gradient'],
    kws: kwTable(['fade', 'blur', 'rise', 'type', 'fade'], 3), lists: listTable(['fade', 'blur', 'type'], 4), subs: subTable(7),
    mgs: mgTable(['below', 'top', 'full']), zooms: zoomTable(4),
    trans: transTable([['push', 'bottom', 0.6], ['push', 'top', 0.6], ['cut', undefined, 0], ['push', 'left', 0.6], ['push', 'right', 0.6], ['push', 'bottom', 0.9, undefined, '慢推 · 从下'], ['whip', 'left', 0.45, 35], ['push', 'top', 0.9, undefined, '慢推 · 从上'], ['whip', 'right', 0.45, 35], ['cut', undefined, 0, undefined, '硬切（句尾）'], ['push', 'left', 0.9, undefined, '慢推 · 从左'], ['whip', 'bottom', 0.45, 35]]),
    shake: SHAKE
  }),
  style({
    number: 31, name: '冷光细线', oneLine: '冷白黑体和等宽数字，淡青色细线和很淡的青光；关键词像从屏幕里亮起来；全屏 MG 落在压暗的主画面、深蓝点阵或细边框上', subDefault: 's01',
    cfg: { brightShadow: 1.46, fitPad: 0.04, mgPickBigger: true, text: '#EEF7FF', accent: '#A8E6FF', accent2: '#CFE0F5', glow: '#9EDCFF', glowK: 0.32, head: 'Noto Sans SC', family: 'Noto Sans SC', mono: 'JetBrains Mono', headW: 900, bodyW: 500, spacing: 0.02, lineW: 1.4, dash: false, radius: 0, paper: '#111925', paperLine: 'rgba(168,230,255,0.16)', paperTone: 'dark', ink: '#EEF7FF', inkAccent: '#A8E6FF' },
    fullBgs: ['dim', 'dots', 'frame'],
    kws: kwTable(['wipe', 'type', 'left', 'right', 'fade'], 6), lists: listTable(['wipe', 'type', 'left', 'right'], 8), subs: subTable(14),
    mgs: mgTable(['full', 'top', 'below', 'top']), zooms: zoomTable(9),
    trans: transTable([['whip', 'left', 0.3, 60], ['whip', 'right', 0.3, 60], ['cut', undefined, 0], ['push', 'left', 0.4], ['push', 'right', 0.4], ['whip', 'top', 0.3, 55], ['whip', 'bottom', 0.3, 55], ['push', 'top', 0.4], ['push', 'bottom', 0.4], ['cut', undefined, 0, undefined, '硬切（对拍）'], ['whip', 'left', 0.22, 75, '快甩 · 往左'], ['push', 'right', 0.25, undefined, '快推 · 从右']]),
    shake: SHAKE
  }),
  style({
    number: 32, name: '淡彩手记', oneLine: '手写体白字，淡粉、淡绿两种淡彩点重点，细虚线和小圆角；不发光；全屏 MG 落在模糊的主画面、颗粒纸或横线纸上', subDefault: 's01',
    cfg: { brightShadow: 1.52, fitPad: 0.04, mgPickBigger: true, text: '#FFFFFF', accent: '#FFC9D7', accent2: '#CDEBC6', glow: '#FFFFFF', glowK: 0, head: 'LXGW Marker Gothic', family: 'LXGW Marker Gothic', mono: 'JetBrains Mono', headW: 400, bodyW: 400, spacing: 0.03, lineW: 1.8, dash: true, radius: 0.03, paper: '#F6F1E8', paperLine: 'rgba(70,60,50,0.14)', paperTone: 'light', ink: '#3E3A35', inkAccent: '#D0849A' },
    fullBgs: ['blur', 'grain', 'lined'],
    kws: kwTable(['type', 'swing', 'pop', 'rise', 'fade'], 9), lists: listTable(['type', 'swing', 'pop', 'rise'], 12), subs: subTable(17),
    mgs: mgTable(['below', 'full', 'top']), zooms: zoomTable(14),
    trans: transTable([['push', 'right', 0.5], ['whip', 'left', 0.38, 50], ['push', 'left', 0.5], ['cut', undefined, 0], ['whip', 'right', 0.38, 50], ['push', 'bottom', 0.5], ['push', 'top', 0.5], ['whip', 'bottom', 0.38, 50], ['cut', undefined, 0, undefined, '硬切（对拍）'], ['whip', 'top', 0.38, 50], ['push', 'right', 0.3, undefined, '快推 · 从右'], ['push', 'left', 0.3, undefined, '快推 · 从左']]),
    shake: SHAKE
  }),
  style({
    number: 33, name: '编号极简', oneLine: '灰白特粗大字和编号压在人后，正文中等字重，淡蓝只给数字和关键词，极淡白光；全屏 MG 落在压暗的主画面、浅灰细边框或浅网格上', subDefault: 's01',
    cfg: { brightShadow: 1.35, fitPad: 0.04, mgPickBigger: true, text: '#F3F3F1', accent: '#C9DCFF', accent2: '#DADAD6', glow: '#FFFFFF', glowK: 0.14, head: 'Noto Sans SC', family: 'Noto Sans SC', mono: 'JetBrains Mono', headW: 900, bodyW: 500, spacing: -0.01, lineW: 1.5, dash: false, radius: 0.006, paper: '#F3F3F1', paperLine: 'rgba(40,40,40,0.12)', paperTone: 'light', ink: '#2A2A2A', inkAccent: '#4F72B0' },
    fullBgs: ['dim', 'frame', 'grid'],
    kws: kwTable(['left', 'right', 'rise', 'flip', 'wipe'], 5), lists: listTable(['left', 'right', 'flip', 'wipe'], 16), subs: subTable(10),
    mgs: mgTable(['top', 'full', 'below']), zooms: zoomTable(17),
    trans: transTable([['cut', undefined, 0], ['push', 'left', 0.4], ['push', 'right', 0.4], ['cut', undefined, 0, undefined, '硬切（对拍）'], ['push', 'top', 0.4], ['push', 'bottom', 0.4], ['whip', 'left', 0.28, 70], ['whip', 'right', 0.28, 70], ['cut', undefined, 0, undefined, '硬切（停顿后）'], ['push', 'left', 0.25, undefined, '快推 · 从左'], ['push', 'right', 0.25, undefined, '快推 · 从右'], ['whip', 'top', 0.28, 70]]),
    shake: SHAKE
  })
]
export const TRACK_STYLE_BY_NUMBER: Record<number, TrackStyle> = Object.fromEntries(TRACK_STYLES.map((s) => [s.number, s]))
void txt
export type { Geo }
