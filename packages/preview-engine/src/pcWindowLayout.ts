/**
 * 电脑窗口（fx-split-pc-window）的纯函数层：效果 id、方案（字幕 + 隐藏的字幕片段）的编解码、窗口几何、这一刻的字幕。
 * 工具（pcWindowTools.ts）、画法（splitPcWindow.ts）和自检脚本共用。
 *
 * ## 比例适配（重点）
 * 参考图里的卡片大约 1.1:1、画面框也不是标准视频比例，不能照搬。这里的做法：
 * - 窗口的「边」（标题栏、字幕条、频道行、内边距、圆角、字号）全按单位 u 写，u ≈ 画幅短边 / 1000；
 * - 画面框按指定比例（默认跟画幅一样：剪辑画面本来就是按画幅构图的，放进窗口一点不裁）现算尺寸，
 *   窗口 = 画面框 + 四周的边，整体塞进画幅（四周留 4.5% 短边）后居中；
 * - 窗口太窄（竖的画面框放进横屏、方形画幅）时 u 跟着缩：保证窗口宽至少 minW 个 u（按钮、频道行排得下），
 *   边加起来不超过画面框高度的 0.9 倍、不超过可用高度的 55%（画面始终是主体）。
 * - 竖屏画幅（手机上看）u 再放大一点（9:16 最多 ×1.3），字幕和频道名不至于太小。
 * 所以 9:16 / 3:4 / 4:5 / 1:1 / 4:3 / 16:9 / 21:9 画幅、任意画面框比例，边的粗细、字号、按钮大小和窗口的比例关系都一样，
 * 不会被拉长压扁。自检见 pcLayoutIssues（tmp-audit/pc-window-layout-check.cjs 跑全部模板 × 画幅 × 画面框比例）。
 */
import { PC_TEMPLATES, pcTemplate, type PcTemplate } from './pcWindowTemplates'

export const PC_WINDOW_ID = 'fx-split-pc-window'

// ── 方案 ─────────────────────────────────────────────────────────────

/** 一条字幕：[开始秒, 结束秒, 文字]（相对效果条起点；`**字**` 是强调） */
export type PcCue = [number, number, string]

/** c 字幕；hs 这一次隐藏的字幕片段 id（重做 / 删掉时恢复）；so = 用户点名不要字幕行（重做时沿用） */
export type PcWindowPlan = { v: 1; c?: PcCue[]; hs?: string[]; so?: 1 }

const r3 = (v: number): number => Math.round(v * 1000) / 1000
const fin = (v: unknown): number | null => {
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export function encodePcWindowPlan(plan: PcWindowPlan): string {
  return JSON.stringify({
    v: 1,
    ...(plan.c?.length ? { c: plan.c.map(([a, b, t]) => [r3(a), r3(b), t]) } : {}),
    ...(plan.hs?.length ? { hs: plan.hs } : {}),
    ...(plan.so ? { so: 1 } : {})
  })
}

let planRaw = ''
let planCache: PcWindowPlan | null = null

export function decodePcWindowPlan(raw: unknown): PcWindowPlan | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  if (raw === planRaw) return planCache
  let out: PcWindowPlan | null = null
  try {
    const p = JSON.parse(raw) as Record<string, unknown>
    if (p && typeof p === 'object') {
      const cues: PcCue[] = []
      if (Array.isArray(p.c)) {
        for (const c of p.c) {
          if (!Array.isArray(c)) continue
          const a = fin(c[0])
          const b = fin(c[1])
          if (a === null || b === null || b <= a || typeof c[2] !== 'string') continue
          cues.push([Math.max(0, a), b, c[2].slice(0, 160)])
        }
        cues.sort((x, y) => x[0] - y[0])
      }
      const hs = Array.isArray(p.hs) ? p.hs.filter((x): x is string => typeof x === 'string' && x.length > 0) : []
      out = { v: 1, ...(cues.length ? { c: cues.slice(0, 2000) } : {}), ...(hs.length ? { hs } : {}), ...(p.so ? { so: 1 as const } : {}) }
    }
  } catch {
    out = null
  }
  planRaw = raw
  planCache = out
  return out
}

const EPS = 1e-3

/** 这一刻在说的字幕（没有 = null）：index 是第几条（换条时做进场动画用），age 是这条出来了多久 */
export function pcCueAt(plan: PcWindowPlan | null, time: number): { text: string; index: number; age: number; left: number } | null {
  const cues = plan?.c
  if (!cues?.length) return null
  let lo = 0
  let hi = cues.length - 1
  let hit = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (cues[mid][0] <= time + EPS) {
      hit = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  if (hit < 0) return null
  const [a, b, text] = cues[hit]
  if (time > b + EPS) return null
  return { text, index: hit, age: time - a, left: b - time }
}

// ── 画面框比例 ───────────────────────────────────────────────────────

/** auto = 跟画幅一样（剪辑画面按画幅构图，放进窗口不裁）；fill = 画面框铺满窗口剩下的地方（任意比例，画面按人脸裁） */
export const PC_ASPECT_OPTIONS: Array<[string, string]> = [
  ['auto', '跟随画幅（不裁画面）'],
  ['16:9', '16:9 横'],
  ['4:3', '4:3 横'],
  ['1:1', '1:1 方'],
  ['4:5', '4:5 竖'],
  ['3:4', '3:4 竖'],
  ['9:16', '9:16 竖'],
  ['21:9', '21:9 宽银幕'],
  ['fill', '铺满（画面按人脸裁）']
]

/** 画面框的宽高比：null = 铺满；解析不了按画幅 */
export function pcAspectOf(raw: unknown, W: number, H: number): number | null {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (text === 'fill') return null
  const m = /^(\d+(?:\.\d+)?)\s*[:/x×]\s*(\d+(?:\.\d+)?)$/.exec(text)
  if (m) {
    const v = Number(m[1]) / Number(m[2])
    if (Number.isFinite(v) && v > 0.2 && v < 5) return v
  }
  return Math.max(0.2, Math.min(5, W / Math.max(1, H)))
}

// ── 几何 ─────────────────────────────────────────────────────────────

/**
 * 窗口各部分的尺寸（单位 u，u ≈ 画幅短边 / 1000）：
 * padX 左右内边距、bar 标题栏高、frameGap 画面框和下面一行的间距、sub 字幕行高、gap 字幕行和频道行的间距、chan 频道行高、
 * bottom 底部内边距、lip 底下厚边、inline 字幕和频道同一行（sub 是那一行的高、chan / gap 不用）、minW 窗口最窄几个 u
 */
export type PcMetrics = {
  padX: number
  bar: number
  frameGap: number
  sub: number
  gap: number
  chan: number
  bottom: number
  lip: number
  inline: boolean
  minW: number
}

export const PC_BASE_METRICS: PcMetrics = { padX: 22, bar: 68, frameGap: 14, sub: 74, gap: 10, chan: 64, bottom: 16, lip: 0, inline: false, minW: 780 }

export function pcMetrics(tpl: PcTemplate): PcMetrics {
  return { ...PC_BASE_METRICS, ...(tpl.metrics ?? {}) }
}

export type Rect = { x: number; y: number; w: number; h: number }

export type PcGeomOptions = {
  /** 画面框宽高比（null = 铺满） */
  aspect: number | null
  /** 窗口大小（可用区域的倍数，0.5–1） */
  scale?: number
  /** 窗口上下挪（画幅高的比例，-0.3–0.3） */
  offsetY?: number
  /** 边的粗细倍数（0.6–1.6） */
  chrome?: number
  showSub?: boolean
  showChan?: boolean
}

export type PcGeom = {
  W: number
  H: number
  S: number
  /** 一个设计单位多少像素 */
  u: number
  /** 整个窗口（含底下厚边） */
  card: Rect
  /** 窗口主体（不含厚边） */
  body: Rect
  bar: Rect
  frame: Rect
  /** 字幕行（inline 模板是字幕 + 频道那一整行）；不画字幕也不画频道时为 null */
  sub: Rect | null
  /** 频道行（inline 模板为 null，频道在 sub 那一行里） */
  chan: Rect | null
  /** 底下厚边（没有为 null） */
  lip: Rect | null
  /** 三个按钮（最小化 / 最大化 / 关闭），从左到右 */
  buttons: [Rect, Rect, Rect]
  /** 标题栏左边图标的位置 */
  icon: Rect
  /** 窗口圆角 / 画面框圆角（像素） */
  radius: number
  frameRadius: number
  /** 画面框实际宽高比 */
  aspect: number
  /** 四周留白（像素） */
  margin: number
}

const clampN = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const rnd = (v: number): number => Math.round(v)
const rect = (x: number, y: number, w: number, h: number): Rect => ({ x: rnd(x), y: rnd(y), w: Math.max(1, rnd(w)), h: Math.max(1, rnd(h)) })

/**
 * 这个画幅、这个模板、这个画面框比例下窗口的每一块在哪（像素）。
 * 解法见文件头：先按短边定 u，再按「窗口不能比 minW 个 u 窄」「边不能比画面还厚」把 u 收小，最后按比例定画面框。
 */
export function pcWindowGeom(W: number, H: number, tpl: PcTemplate, opts: PcGeomOptions): PcGeom {
  const m = pcMetrics(tpl)
  const S = Math.max(1, Math.min(W, H))
  const margin = S * 0.045
  const scale = clampN(opts.scale ?? 1, 0.4, 1)
  const Aw = Math.max(8, (W - 2 * margin) * scale)
  const Ah = Math.max(8, (H - 2 * margin) * scale)
  const showSub = opts.showSub !== false
  const showChan = opts.showChan !== false && m.chan > 0
  // 竖直方向的边（单位 u）
  let rows = 0
  if (m.inline) rows = showSub || opts.showChan !== false ? m.frameGap + m.sub : 0
  else rows = (showSub ? m.frameGap + m.sub : 0) + (showChan ? (showSub ? m.gap : m.frameGap) + m.chan : 0)
  const chromeV = m.bar + rows + (rows ? m.bottom : Math.max(m.bottom, m.padX)) + m.lip
  const chromeH = 2 * m.padX
  // 竖屏（手机上看）边和字放大一点：3:4 约 ×1.12、9:16 ×1.3（下面窗口最窄 minW 个 u 的约束会再把它收住）
  const tall = clampN((H / W - 1) / 0.78, 0, 1)
  const u0 = (S / 1000) * clampN(opts.chrome ?? 1, 0.6, 1.6) * (1 + 0.3 * tall)
  const a = opts.aspect
  let u = u0
  // 边加起来不超过可用高度的 55%
  u = Math.min(u, (0.55 * Ah) / chromeV)
  if (a === null) {
    u = Math.min(u, Aw / m.minW)
  } else {
    // 按高度排满时窗口宽 = a·(Ah − chromeV·u) + chromeH·u，要 ≥ minW·u
    u = Math.min(u, (a * Ah) / Math.max(1, m.minW - chromeH + a * chromeV))
    // 按宽度排满时窗口宽 = Aw
    u = Math.min(u, Aw / m.minW)
    // 按宽度排满时边不比画面框高度的 0.9 倍还厚：chromeV·u ≤ 0.9·(Aw − chromeH·u)/a
    u = Math.min(u, (0.9 * Aw) / (a * chromeV + 0.9 * chromeH))
  }
  u = Math.max(0.05, u)
  let fw: number
  let fh: number
  if (a === null) {
    fw = Aw - chromeH * u
    fh = Ah - chromeV * u
  } else {
    fh = Math.min(Ah - chromeV * u, (Aw - chromeH * u) / a)
    fw = fh * a
  }
  fw = Math.max(4, fw)
  fh = Math.max(4, fh)
  const cw = fw + chromeH * u
  const ch = fh + chromeV * u
  const offY = clampN(opts.offsetY ?? 0, -0.3, 0.3) * H
  const cx = (W - cw) / 2
  const cy = clampN((H - ch) / 2 + offY, Math.min(margin, (H - ch) / 2), Math.max(H - margin - ch, (H - ch) / 2))
  const lipH = m.lip * u
  const card = rect(cx, cy, cw, ch)
  const body = rect(cx, cy, cw, ch - lipH)
  const bar = rect(cx, cy, cw, m.bar * u)
  const frame = rect(cx + m.padX * u, cy + m.bar * u, fw, fh)
  let y = frame.y + frame.h
  let sub: Rect | null = null
  let chan: Rect | null = null
  const innerX = cx + m.padX * u
  const innerW = cw - chromeH * u
  if (m.inline) {
    if (rows) sub = rect(innerX, y + m.frameGap * u, innerW, m.sub * u)
  } else {
    if (showSub) {
      sub = rect(innerX, y + m.frameGap * u, innerW, m.sub * u)
      y = sub.y + sub.h
    }
    if (showChan) chan = rect(innerX, y + (showSub ? m.gap : m.frameGap) * u, innerW, m.chan * u)
  }
  // 按钮：标题栏高的 0.58 倍见方，靠右（右边距 = 左右内边距），间距 0.2 倍
  const bs = m.bar * u * 0.58
  const bgap = bs * 0.24
  const by = cy + (m.bar * u - bs) / 2
  const bx3 = cx + cw - m.padX * u - bs
  const buttons: [Rect, Rect, Rect] = [rect(bx3 - 2 * (bs + bgap), by, bs, bs), rect(bx3 - (bs + bgap), by, bs, bs), rect(bx3, by, bs, bs)]
  const is = m.bar * u * 0.62
  const icon = rect(cx + m.padX * u, cy + (m.bar * u - is) / 2, is, is)
  return {
    W,
    H,
    S,
    u,
    card,
    body,
    bar,
    frame,
    sub,
    chan,
    lip: lipH > 0.5 ? rect(cx, cy + ch - lipH - tpl.radius * u * 0.5, cw, lipH + tpl.radius * u * 0.5) : null,
    buttons,
    icon,
    radius: Math.min(tpl.radius * u, cw / 2, ch / 2),
    frameRadius: Math.min(tpl.frameRadius * u, fw / 2, fh / 2),
    aspect: fw / fh,
    margin
  }
}

// ── 头像图 ───────────────────────────────────────────────────────────

/** 这条效果要预先解码的图（频道头像）：引擎在准备遍里解，导出会等它 */
export function pcWindowImagePaths(values: Record<string, unknown> | undefined): string[] {
  const p = typeof values?.avatar === 'string' ? values.avatar.trim() : ''
  return p ? [p] : []
}

// ── 自检 ─────────────────────────────────────────────────────────────

export type PcLayoutIssue = { template: string; what: string }

const inside = (a: Rect, box: Rect, tol: number): boolean => a.x >= box.x - tol && a.y >= box.y - tol && a.x + a.w <= box.x + box.w + tol && a.y + a.h <= box.y + box.h + tol
const overlap = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/**
 * 每个模板 × 每种画面框比例在这个画幅下：窗口在画幅里（四周留白）、画面框比例对（铺满除外）、画面框 / 字幕行 / 频道行 / 按钮
 * 都在窗口里且互不重叠、按钮不压图标、字幕行至少 0.028 短边高（字读得清）、画面框占窗口面积一半以上（画面是主体）。
 */
export function pcLayoutIssues(W: number, H: number, aspects: ReadonlyArray<string> = ['auto', '16:9', '4:3', '1:1', '4:5', '3:4', '9:16', '21:9', 'fill']): PcLayoutIssue[] {
  const out: PcLayoutIssue[] = []
  const S = Math.min(W, H)
  for (const tpl of PC_TEMPLATES) {
    for (const asp of aspects) {
      const aspect = pcAspectOf(asp, W, H)
      const g = pcWindowGeom(W, H, tpl, { aspect })
      const tag = `${asp}`
      const whole: Rect = { x: 0, y: 0, w: W, h: H }
      if (!inside(g.card, whole, 1)) out.push({ template: tpl.id, what: `${tag}：窗口出了画幅` })
      if (g.card.x < g.margin - 2 && g.card.y < g.margin - 2) out.push({ template: tpl.id, what: `${tag}：窗口贴边（没留白）` })
      if (aspect !== null && Math.abs(g.aspect - aspect) / aspect > 0.02) out.push({ template: tpl.id, what: `${tag}：画面框比例 ${g.aspect.toFixed(3)} ≠ ${aspect.toFixed(3)}` })
      const parts: Array<[string, Rect]> = [['画面框', g.frame], ['标题栏', g.bar]]
      if (g.sub) parts.push(['字幕行', g.sub])
      if (g.chan) parts.push(['频道行', g.chan])
      for (const [name, r] of parts) if (!inside(r, g.body, 1)) out.push({ template: tpl.id, what: `${tag}：${name}出了窗口` })
      const flow = parts.filter(([n]) => n !== '标题栏')
      for (let i = 0; i < flow.length; i += 1) for (let j = i + 1; j < flow.length; j += 1) if (overlap(flow[i][1], flow[j][1])) out.push({ template: tpl.id, what: `${tag}：${flow[i][0]}和${flow[j][0]}重叠` })
      for (const b of g.buttons) {
        if (!inside(b, g.bar, 1)) out.push({ template: tpl.id, what: `${tag}：按钮出了标题栏` })
      }
      if (tpl.icon !== 'none' || tpl.winText) {
        if (g.buttons[0].x < g.icon.x + g.icon.w + g.u * 8) out.push({ template: tpl.id, what: `${tag}：按钮压到图标` })
      }
      if (g.sub && g.sub.h < S * 0.028) out.push({ template: tpl.id, what: `${tag}：字幕行太矮（${g.sub.h}px）` })
      if (g.frame.w * g.frame.h < 0.5 * g.body.w * g.body.h) out.push({ template: tpl.id, what: `${tag}：画面框只占窗口 ${Math.round((100 * g.frame.w * g.frame.h) / (g.body.w * g.body.h))}%` })
    }
  }
  return out
}

/** 工具报告用：这个模板在这个画幅下各块的像素 */
export function pcGeomSummary(W: number, H: number, templateId: string, aspectRaw: string, opts: Omit<PcGeomOptions, 'aspect'> = {}): Record<string, string> {
  const tpl = pcTemplate(templateId)
  const g = pcWindowGeom(W, H, tpl, { ...opts, aspect: pcAspectOf(aspectRaw, W, H) })
  const s = (r: Rect | null): string => (r ? `${r.w}×${r.h}（${r.x},${r.y}）` : '无')
  return { 窗口: s(g.card), 画面框: `${s(g.frame)}，比例 ${g.aspect.toFixed(3)}`, 字幕行: s(g.sub), 频道行: g.chan ? s(g.chan) : pcMetrics(tpl).inline ? '和字幕同一行' : '无', 单位: `${g.u.toFixed(3)} px` }
}
