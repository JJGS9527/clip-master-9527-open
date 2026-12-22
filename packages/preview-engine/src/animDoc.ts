/**
 * 手绘动画文档（AnimDoc）：「手绘动画」窗口里一笔一笔画出来的逐帧动画。
 *
 * - **笔迹**是点列（x, y, 压感），按笔刷画成变宽、两头收锋的笔带。AI 画的笔和人用鼠标 / 数位板画的笔
 *   是同一种数据、同一套画法，画完都能改（擦、挪、缩放、换色）。
 * - **平涂**是填色桶点出来的闭合轮廓（矢量，放大不糊），同一层里永远垫在线稿下面。
 * - **图层**自下而上；每帧每层一格（cel）。「共用层」（背景、固定道具）所有帧共用一份，复制帧不复制它。
 * - **停帧**：每张画停几拍（按文档 fps 计），一拍二 = hold 2。
 * - **部件**（二期）：一组笔迹存成可复用的部件（头、头发、眼睛、嘴型、手势…），帧里放实例（移动 / 旋转 / 缩放 / 翻转）。
 *
 * 文档存成 json（主进程 animDocFiles.ts），装载后注册成动效面板「手绘动画」分类：
 * 放上时间线后预览和导出都走 renderAnimFrame 同一个函数。
 */

export const ANIM_SCHEMA = 1

export type AnimBrush = 'pen' | 'marker' | 'pencil' | 'brush'
export const ANIM_BRUSHES: readonly AnimBrush[] = ['pen', 'marker', 'pencil', 'brush']
export const ANIM_BRUSH_LABEL: Record<AnimBrush, string> = {
  pen: '勾线笔（干净线稿，两头收锋）',
  marker: '马克笔（半透明、等宽）',
  pencil: '铅笔（细、带颗粒）',
  brush: '毛笔（压感粗细变化大）'
}

/**
 * 一笔。pts 是扁平点列 x0,y0,p0,x1,y1,p1…（文档像素，p = 压感 0..1）。
 * g = 分组名（「右手臂」「嘴」…）：AI 和选择工具按组一起挪、一起转，复制帧后改动作靠它
 */
export type AnimStroke = { t: 's'; id: string; pts: number[]; c: string; w: number; b?: AnimBrush; a?: number; g?: string }
/** 一块平涂。paths 是若干闭合轮廓（扁平 x,y），按奇偶规则填（洞也能表达） */
export type AnimFill = { t: 'f'; id: string; c: string; a?: number; paths: number[][]; g?: string }
/** 一笔橡皮（局部擦）：把它之前画在这一格里的东西擦掉 */
export type AnimErase = { t: 'e'; id: string; pts: number[]; w: number; g?: string }
/**
 * 部件实例（二期）：把部件库里的一个部件摆进这一格。
 * x/y = 部件锚点落在哪；r = 旋转（度）；s = 缩放；fx = 水平翻转；v = 变体（嘴型 A/E/O…、眼睛 open/closed…）
 */
export type AnimInstance = { t: 'i'; id: string; part: string; x: number; y: number; r?: number; s?: number; fx?: boolean; v?: string; g?: string }
export type AnimItem = AnimStroke | AnimFill | AnimErase | AnimInstance

export type AnimLayer = {
  id: string
  name: string
  visible: boolean
  locked: boolean
  opacity: number
  /** 共用层：所有帧共用 items（背景）；非共用层的内容在每帧的 cels 里 */
  shared: boolean
  items: AnimItem[]
}

export type AnimFrame = {
  id: string
  /** 这张画停几拍（文档 fps 下的帧数，≥1） */
  hold: number
  /** 图层 id → 这一格的内容 */
  cels: Record<string, AnimItem[]>
  /** 分镜备注：这一镜演什么、对应哪句台词（按字幕分镜时写，帧条上能看到） */
  note?: string
}

/** 部件的一个变体：一组笔迹（部件本地坐标，锚点在原点） */
export type AnimPartVariant = { id: string; name: string; items: AnimItem[] }

/** 部件（二期）：头 / 头发 / 眼睛 / 嘴型 / 手势 / 道具…；variants 里的第一个是默认 */
export type AnimPart = {
  id: string
  name: string
  kind: string
  /** 所属角色（同一个角色的部件放在一起） */
  character?: string
  variants: AnimPartVariant[]
}

/** 角色站姿里的一个位置：哪个部件、哪个变体、相对角色原点（脖子）的位置 / 角度 / 缩放，属于哪个部位分组 */
export type AnimRigSlot = { part: string; v?: string; x: number; y: number; r?: number; s?: number; fx?: boolean; g: string }

/**
 * 角色：一组部件 + 默认站姿。摆进画里 = 按站姿放一组实例（每个实例单独能挪、转、换变体），
 * 分组名是「角色名·部位」（小圆·头 / 小圆·右臂…），之后按组做动作
 */
export type AnimCharacter = { id: string; name: string; rig: AnimRigSlot[]; note?: string }

/** 镜头关键帧（二期）：x/y = 画面中心对准文档里哪一点，zoom = 推近倍数，rot = 旋转（度）；到下一个关键帧之间按 ease 插值 */
export type AnimCameraKey = { tick: number; x: number; y: number; zoom: number; rot?: number; ease?: 'linear' | 'ease' | 'hold' }

/**
 * 自动表演轨（二期）：按时间（拍）切换某个部件的变体，**和帧无关** ——
 * 一张画停两秒，嘴照样一张一合（对口型）、眼睛照样眨。帧里所有这个部件的实例都跟着换。
 */
export type AnimTrack = {
  id: string
  kind: 'mouth' | 'blink' | 'custom'
  part: string
  /** 从第 tick 拍起用变体 v（v = 变体名），按 tick 升序 */
  keys: Array<{ tick: number; v: string }>
}

export type AnimDoc = {
  schema: 1
  id: string
  name: string
  /** 画布尺寸（文档像素）。所有坐标、笔宽都按它算 */
  width: number
  height: number
  /** 动画帧率（拍/秒），默认 24 */
  fps: number
  /** 背景色；空 = 透明（叠在视频上） */
  bg: string
  /** 片段比动画长时循环（否则停在最后一帧） */
  loop: boolean
  layers: AnimLayer[]
  frames: AnimFrame[]
  parts: AnimPart[]
  characters: AnimCharacter[]
  /** 活线：线条每隔 1/fps 秒轻轻抖一下（amp = 抖动幅度，文档像素；0 = 不抖） */
  boil: { amp: number; fps: number }
  camera: AnimCameraKey[]
  tracks: AnimTrack[]
  /** 配音（自动对口型用）：素材路径 + 在动画里从第几秒开始 */
  audio?: { path: string; offsetSec: number; name?: string }
}

export const ANIM_LIMITS = { minSize: 64, maxSize: 4096, maxFps: 60, maxHold: 600, maxFrames: 2000, maxLayers: 32 } as const

const ID_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789'

/** 短 id（笔迹 / 帧 / 图层用；只在一份文档里唯一即可） */
export function animUid(prefix = 'k'): string {
  let s = ''
  for (let i = 0; i < 7; i += 1) s += ID_CHARS[Math.floor(Math.random() * ID_CHARS.length)]
  return `${prefix}${s}`
}

/** 一份空白文档：线稿层 + 上色层 + 共用背景层，一帧 */
export function blankAnimDoc(width: number, height: number, name = '未命名动画'): AnimDoc {
  const w = clampInt(width, ANIM_LIMITS.minSize, ANIM_LIMITS.maxSize, 1920)
  const h = clampInt(height, ANIM_LIMITS.minSize, ANIM_LIMITS.maxSize, 1080)
  const layers: AnimLayer[] = [
    { id: animUid('L'), name: '背景', visible: true, locked: false, opacity: 1, shared: true, items: [] },
    { id: animUid('L'), name: '上色', visible: true, locked: false, opacity: 1, shared: false, items: [] },
    { id: animUid('L'), name: '线稿', visible: true, locked: false, opacity: 1, shared: false, items: [] }
  ]
  return {
    schema: ANIM_SCHEMA,
    id: `anim-${animUid('')}`,
    name,
    width: w,
    height: h,
    fps: 24,
    bg: '#ffffff',
    loop: true,
    layers,
    frames: [{ id: animUid('F'), hold: 2, cels: {} }],
    parts: [],
    characters: [],
    boil: { amp: 0, fps: 8 },
    camera: [],
    tracks: []
  }
}

function clampInt(v: unknown, lo: number, hi: number, fallback: number): number {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback
}

function clampNum(v: unknown, lo: number, hi: number, fallback: number): number {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback
}

// ---------------------------------------------------------------------------
// 校验 / 归一化（装载磁盘文件、AI 写入都过这一道；坏掉的笔迹丢掉，不拖垮整份文档）
// ---------------------------------------------------------------------------

function numList(v: unknown, stride: number, max = 90000): number[] | null {
  if (!Array.isArray(v)) return null
  const out: number[] = []
  for (const x of v) {
    const n = Number(x)
    if (!Number.isFinite(n)) return null
    out.push(n)
  }
  out.length -= out.length % stride
  return out.length > max ? out.slice(0, max - (max % stride)) : out
}

function colorOf(v: unknown, fallback: string): string {
  return typeof v === 'string' && v.trim() && v.length <= 40 ? v.trim() : fallback
}

function normItem(raw: unknown): AnimItem | null {
  const item = normItemCore(raw)
  if (!item) return null
  const g = (raw as Record<string, unknown>).g
  return typeof g === 'string' && g.trim() ? { ...item, g: g.trim().slice(0, 40) } : item
}

function normItemCore(raw: unknown): AnimItem | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const id = typeof r.id === 'string' && r.id ? r.id.slice(0, 40) : animUid()
  if (r.t === 's' || r.t === 'e') {
    const pts = numList(r.pts, 3)
    if (!pts || pts.length < 3) return null
    const w = clampNum(r.w, 0.2, 600, 6)
    if (r.t === 'e') return { t: 'e', id, pts, w }
    const b = ANIM_BRUSHES.includes(r.b as AnimBrush) ? (r.b as AnimBrush) : undefined
    const a = r.a === undefined ? undefined : clampNum(r.a, 0, 1, 1)
    return { t: 's', id, pts, w, c: colorOf(r.c, '#111111'), ...(b && b !== 'pen' ? { b } : {}), ...(a !== undefined && a < 1 ? { a } : {}) }
  }
  if (r.t === 'f') {
    if (!Array.isArray(r.paths)) return null
    const paths = r.paths.map((p) => numList(p, 2)).filter((p): p is number[] => Boolean(p && p.length >= 6))
    if (!paths.length) return null
    const a = r.a === undefined ? undefined : clampNum(r.a, 0, 1, 1)
    return { t: 'f', id, c: colorOf(r.c, '#cccccc'), paths, ...(a !== undefined && a < 1 ? { a } : {}) }
  }
  if (r.t === 'i') {
    if (typeof r.part !== 'string' || !r.part) return null
    const x = Number(r.x)
    const y = Number(r.y)
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null
    const out: AnimInstance = { t: 'i', id, part: r.part, x, y }
    if (r.r !== undefined) out.r = clampNum(r.r, -3600, 3600, 0)
    if (r.s !== undefined) out.s = clampNum(r.s, 0.02, 50, 1)
    if (r.fx === true) out.fx = true
    if (typeof r.v === 'string' && r.v) out.v = r.v.slice(0, 40)
    return out
  }
  return null
}

function normItems(v: unknown): AnimItem[] {
  if (!Array.isArray(v)) return []
  const out: AnimItem[] = []
  for (const raw of v) {
    const item = normItem(raw)
    if (item) out.push(item)
  }
  return out
}

export type AnimDocParsed = { ok: true; doc: AnimDoc; fixes: string[] } | { ok: false; message: string }

export function parseAnimDoc(input: unknown): AnimDocParsed {
  if (!input || typeof input !== 'object') return { ok: false, message: '手绘动画文档不是对象' }
  const raw = input as Record<string, unknown>
  const id = typeof raw.id === 'string' ? raw.id : ''
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(id)) return { ok: false, message: `id「${id}」只能用字母、数字、短横线和下划线` }
  const fixes: string[] = []
  const width = clampInt(raw.width, ANIM_LIMITS.minSize, ANIM_LIMITS.maxSize, 1920)
  const height = clampInt(raw.height, ANIM_LIMITS.minSize, ANIM_LIMITS.maxSize, 1080)
  const layers: AnimLayer[] = []
  const seen = new Set<string>()
  for (const item of Array.isArray(raw.layers) ? raw.layers.slice(0, ANIM_LIMITS.maxLayers) : []) {
    if (!item || typeof item !== 'object') continue
    const l = item as Record<string, unknown>
    let lid = typeof l.id === 'string' && l.id ? l.id.slice(0, 40) : animUid('L')
    if (seen.has(lid)) lid = animUid('L')
    seen.add(lid)
    layers.push({
      id: lid,
      name: typeof l.name === 'string' && l.name.trim() ? l.name.trim().slice(0, 40) : `图层 ${layers.length + 1}`,
      visible: l.visible !== false,
      locked: l.locked === true,
      opacity: clampNum(l.opacity, 0, 1, 1),
      shared: l.shared === true,
      items: l.shared === true ? normItems(l.items) : []
    })
  }
  if (!layers.length) {
    layers.push({ id: animUid('L'), name: '线稿', visible: true, locked: false, opacity: 1, shared: false, items: [] })
    fixes.push('没有图层，补了一个「线稿」层')
  }
  const celLayers = new Set(layers.filter((l) => !l.shared).map((l) => l.id))
  const frames: AnimFrame[] = []
  for (const item of Array.isArray(raw.frames) ? raw.frames.slice(0, ANIM_LIMITS.maxFrames) : []) {
    if (!item || typeof item !== 'object') continue
    const f = item as Record<string, unknown>
    const cels: Record<string, AnimItem[]> = {}
    const rawCels = f.cels && typeof f.cels === 'object' ? (f.cels as Record<string, unknown>) : {}
    for (const [lid, list] of Object.entries(rawCels)) {
      if (!celLayers.has(lid)) continue
      const items = normItems(list)
      if (items.length) cels[lid] = items
    }
    frames.push({
      id: typeof f.id === 'string' && f.id ? f.id.slice(0, 40) : animUid('F'),
      hold: clampInt(f.hold, 1, ANIM_LIMITS.maxHold, 2),
      cels,
      ...(typeof f.note === 'string' && f.note.trim() ? { note: f.note.trim().slice(0, 300) } : {})
    })
  }
  if (!frames.length) {
    frames.push({ id: animUid('F'), hold: 2, cels: {} })
    fixes.push('没有帧，补了一帧空白')
  }
  const parts: AnimPart[] = []
  for (const item of Array.isArray(raw.parts) ? raw.parts.slice(0, 400) : []) {
    if (!item || typeof item !== 'object') continue
    const p = item as Record<string, unknown>
    if (typeof p.id !== 'string' || !p.id) continue
    const variants: AnimPartVariant[] = []
    for (const v of Array.isArray(p.variants) ? p.variants.slice(0, 40) : []) {
      if (!v || typeof v !== 'object') continue
      const vv = v as Record<string, unknown>
      const name = typeof vv.name === 'string' && vv.name.trim() ? vv.name.trim().slice(0, 40) : `变体${variants.length + 1}`
      if (variants.some((x) => x.name === name)) continue
      variants.push({ id: typeof vv.id === 'string' && vv.id ? vv.id.slice(0, 40) : animUid('V'), name, items: normItems(vv.items) })
    }
    if (!variants.length) continue
    parts.push({
      id: p.id.slice(0, 60),
      name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 40) : p.id,
      kind: typeof p.kind === 'string' && p.kind ? p.kind.slice(0, 20) : 'prop',
      ...(typeof p.character === 'string' && p.character ? { character: p.character.slice(0, 40) } : {}),
      variants
    })
  }
  const partIds = new Set(parts.map((p) => p.id))
  const characters: AnimCharacter[] = []
  for (const item of Array.isArray(raw.characters) ? raw.characters.slice(0, 40) : []) {
    if (!item || typeof item !== 'object') continue
    const c = item as Record<string, unknown>
    if (typeof c.id !== 'string' || !c.id) continue
    const rig: AnimRigSlot[] = []
    for (const slot of Array.isArray(c.rig) ? c.rig.slice(0, 60) : []) {
      if (!slot || typeof slot !== 'object') continue
      const s = slot as Record<string, unknown>
      const x = Number(s.x)
      const y = Number(s.y)
      if (typeof s.part !== 'string' || !partIds.has(s.part) || !Number.isFinite(x) || !Number.isFinite(y)) continue
      rig.push({
        part: s.part,
        x,
        y,
        g: typeof s.g === 'string' && s.g.trim() ? s.g.trim().slice(0, 30) : '身体',
        ...(typeof s.v === 'string' && s.v ? { v: s.v.slice(0, 40) } : {}),
        ...(s.r !== undefined ? { r: clampNum(s.r, -3600, 3600, 0) } : {}),
        ...(s.s !== undefined ? { s: clampNum(s.s, 0.02, 50, 1) } : {}),
        ...(s.fx === true ? { fx: true } : {})
      })
    }
    if (!rig.length) continue
    characters.push({
      id: c.id.slice(0, 60),
      name: typeof c.name === 'string' && c.name.trim() ? c.name.trim().slice(0, 20) : c.id.slice(0, 20),
      rig,
      ...(typeof c.note === 'string' && c.note.trim() ? { note: c.note.trim().slice(0, 300) } : {})
    })
  }
  const camera: AnimCameraKey[] = []
  for (const item of Array.isArray(raw.camera) ? raw.camera.slice(0, 500) : []) {
    if (!item || typeof item !== 'object') continue
    const k = item as Record<string, unknown>
    const ease = k.ease === 'linear' || k.ease === 'hold' ? k.ease : 'ease'
    camera.push({
      tick: clampInt(k.tick, 0, 1e7, 0),
      x: clampNum(k.x, -width * 4, width * 5, width / 2),
      y: clampNum(k.y, -height * 4, height * 5, height / 2),
      zoom: clampNum(k.zoom, 0.1, 20, 1),
      ...(k.rot !== undefined ? { rot: clampNum(k.rot, -3600, 3600, 0) } : {}),
      ease
    })
  }
  camera.sort((a, b) => a.tick - b.tick)
  const tracks: AnimTrack[] = []
  for (const item of Array.isArray(raw.tracks) ? raw.tracks.slice(0, 40) : []) {
    if (!item || typeof item !== 'object') continue
    const t = item as Record<string, unknown>
    if (typeof t.part !== 'string' || !t.part) continue
    const keys = (Array.isArray(t.keys) ? t.keys : [])
      .map((k) => (k && typeof k === 'object' ? (k as Record<string, unknown>) : null))
      .filter((k): k is Record<string, unknown> => Boolean(k && typeof k.v === 'string'))
      .map((k) => ({ tick: clampInt(k.tick, 0, 1e7, 0), v: String(k.v).slice(0, 40) }))
      .sort((a, b) => a.tick - b.tick)
      .slice(0, 50000)
    const kind = t.kind === 'mouth' || t.kind === 'blink' ? t.kind : 'custom'
    tracks.push({ id: typeof t.id === 'string' && t.id ? t.id.slice(0, 40) : animUid('T'), kind, part: t.part, keys })
  }
  const boilRaw = raw.boil && typeof raw.boil === 'object' ? (raw.boil as Record<string, unknown>) : {}
  const audioRaw = raw.audio && typeof raw.audio === 'object' ? (raw.audio as Record<string, unknown>) : null
  const doc: AnimDoc = {
    schema: ANIM_SCHEMA,
    id,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 60) : '未命名动画',
    width,
    height,
    fps: clampInt(raw.fps, 1, ANIM_LIMITS.maxFps, 24),
    bg: typeof raw.bg === 'string' ? raw.bg.trim().slice(0, 40) : '#ffffff',
    loop: raw.loop !== false,
    layers,
    frames,
    parts,
    characters,
    boil: { amp: clampNum(boilRaw.amp, 0, 20, 0), fps: clampInt(boilRaw.fps, 1, 24, 8) },
    camera,
    tracks,
    ...(audioRaw && typeof audioRaw.path === 'string' && audioRaw.path
      ? { audio: { path: audioRaw.path, offsetSec: clampNum(audioRaw.offsetSec, -3600, 3600, 0), ...(typeof audioRaw.name === 'string' ? { name: audioRaw.name } : {}) } }
      : {})
  }
  return { ok: true, doc, fixes }
}

// ---------------------------------------------------------------------------
// 时间：拍（tick）= 文档 fps 下的一帧；帧（frame）= 一张画，停 hold 拍
// ---------------------------------------------------------------------------

const startsCache = new WeakMap<AnimFrame[], number[]>()

/** 每张画从第几拍开始（最后多一项 = 总拍数） */
export function animFrameStarts(doc: AnimDoc): number[] {
  const hit = startsCache.get(doc.frames)
  if (hit) return hit
  const out = [0]
  for (const f of doc.frames) out.push(out[out.length - 1] + Math.max(1, f.hold))
  startsCache.set(doc.frames, out)
  return out
}

export function animTotalTicks(doc: AnimDoc): number {
  const s = animFrameStarts(doc)
  return Math.max(1, s[s.length - 1])
}

export function animDurationSec(doc: AnimDoc): number {
  return animTotalTicks(doc) / Math.max(1, doc.fps)
}

/** 第 tick 拍落在哪张画上（tick 已经过循环 / 停尾处理） */
export function animFrameAtTick(doc: AnimDoc, tick: number): number {
  const s = animFrameStarts(doc)
  let lo = 0
  let hi = doc.frames.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (s[mid] <= tick) lo = mid
    else hi = mid - 1
  }
  return lo
}

/** 秒 → 拍。超出动画长度：loop 就绕回去，否则停在最后一拍 */
export function animTickAtTime(doc: AnimDoc, sec: number, loop = doc.loop): number {
  const total = animTotalTicks(doc)
  const tick = Math.max(0, Math.floor(sec * Math.max(1, doc.fps) + 1e-6))
  if (tick < total) return tick
  return loop ? tick % total : total - 1
}

// ---------------------------------------------------------------------------
// 读写一格、部件、轨道
// ---------------------------------------------------------------------------

/** 某张画在某层上的内容（共用层返回共用内容） */
export function animCelItems(doc: AnimDoc, frameIndex: number, layer: AnimLayer): AnimItem[] {
  if (layer.shared) return layer.items
  return doc.frames[frameIndex]?.cels[layer.id] ?? []
}

/** 换掉某张画某层的内容（不可变更新；共用层改的是共用内容） */
export function animWithCel(doc: AnimDoc, frameIndex: number, layerId: string, items: AnimItem[]): AnimDoc {
  const layer = doc.layers.find((l) => l.id === layerId)
  if (!layer) return doc
  if (layer.shared) return { ...doc, layers: doc.layers.map((l) => (l.id === layerId ? { ...l, items } : l)) }
  const frame = doc.frames[frameIndex]
  if (!frame) return doc
  const cels = { ...frame.cels }
  if (items.length) cels[layerId] = items
  else delete cels[layerId]
  const frames = doc.frames.slice()
  frames[frameIndex] = { ...frame, cels }
  return { ...doc, frames }
}

/** 点列保留到 0.1 像素 / 压感 0.01：存盘体积小一半，肉眼看不出差别 */
export function compactPts(pts: number[], stride = 3): number[] {
  const out = new Array<number>(pts.length)
  for (let i = 0; i < pts.length; i += 1) {
    const isP = stride === 3 && i % 3 === 2
    out[i] = isP ? Math.round(Math.min(1, Math.max(0, pts[i])) * 100) / 100 : Math.round(pts[i] * 10) / 10
  }
  return out
}

export function animPart(doc: AnimDoc, id: string): AnimPart | undefined {
  return doc.parts.find((p) => p.id === id)
}

/** 部件的某个变体（按名字；找不到用第一个） */
export function animPartVariant(part: AnimPart, name?: string): AnimPartVariant {
  return (name ? part.variants.find((v) => v.name === name) : undefined) ?? part.variants[0]
}

/**
 * 第 tick 拍时轨道给这个部件指定的变体（没有轨道 / 还没到第一个关键点 = undefined）。
 * 关键点的变体写空串 = 「交还」：这段时间不覆盖，实例用自己的变体（说话停顿时嘴回到画面里的表情）
 */
export function animTrackVariantAt(doc: AnimDoc, partId: string, tick: number): string | undefined {
  for (const track of doc.tracks) {
    if (track.part !== partId || !track.keys.length) continue
    let lo = 0
    let hi = track.keys.length - 1
    if (track.keys[0].tick > tick) continue
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (track.keys[mid].tick <= tick) lo = mid
      else hi = mid - 1
    }
    if (track.keys[lo].v) return track.keys[lo].v
  }
  return undefined
}

/** 2D 仿射 [a, b, c, d, e, f]：x' = a x + c y + e，y' = b x + d y + f */
export type AnimMatrix = [number, number, number, number, number, number]

export function animInstanceMatrix(inst: AnimInstance): AnimMatrix {
  const s = inst.s ?? 1
  const r = ((inst.r ?? 0) * Math.PI) / 180
  const cos = Math.cos(r) * s
  const sin = Math.sin(r) * s
  const fx = inst.fx ? -1 : 1
  return [cos * fx, sin * fx, -sin, cos, inst.x, inst.y]
}

function apply(m: AnimMatrix, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
}

/** 把笔迹 / 平涂 / 橡皮 / 实例按矩阵变换（笔宽按面积比例缩放） */
export function transformAnimItem(item: AnimItem, m: AnimMatrix): AnimItem {
  const k = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1
  if (item.t === 's' || item.t === 'e') {
    const pts = item.pts.slice()
    for (let i = 0; i + 2 < pts.length; i += 3) {
      const q = apply(m, pts[i], pts[i + 1])
      pts[i] = q[0]
      pts[i + 1] = q[1]
    }
    return { ...item, pts: compactPts(pts), w: Math.max(0.2, Math.round(item.w * k * 100) / 100) }
  }
  if (item.t === 'f') {
    return {
      ...item,
      paths: item.paths.map((path) => {
        const out = path.slice()
        for (let i = 0; i + 1 < out.length; i += 2) {
          const q = apply(m, out[i], out[i + 1])
          out[i] = q[0]
          out[i + 1] = q[1]
        }
        return compactPts(out, 2)
      })
    }
  }
  // 新实例 = M·R(r)·S·F^fx。M 拆成 R(θ)·k·F^g（g = 带镜像），F·R(r) = R(-r)·F
  // ⇒ r' = θ ± r，fx' = fx ⊕ g；带镜像时 θ 要从 -a、-b 里取
  const q = apply(m, item.x, item.y)
  const flip = m[0] * m[3] - m[1] * m[2] < 0
  const theta = ((flip ? Math.atan2(-m[1], -m[0]) : Math.atan2(m[1], m[0])) * 180) / Math.PI
  let r = theta + (flip ? -(item.r ?? 0) : item.r ?? 0)
  r = ((((r + 180) % 360) + 360) % 360) - 180
  const out: AnimInstance = { ...item, x: Math.round(q[0] * 10) / 10, y: Math.round(q[1] * 10) / 10, r: Math.round(r * 10) / 10, s: Math.round((item.s ?? 1) * k * 1000) / 1000 }
  if (flip) {
    if (item.fx) delete out.fx
    else out.fx = true
  }
  return out
}

/** 内容换成以 anchor 为原点的部件本地坐标（存成部件变体时用）；部件里平涂排在线前面（自己的颜色垫在自己的线下） */
export function animItemsToLocal(items: AnimItem[], anchor: [number, number]): AnimItem[] {
  const m: AnimMatrix = [1, 0, 0, 1, -anchor[0], -anchor[1]]
  const local = items.map((item) => transformAnimItem(item, m))
  return [...local.filter((i) => i.t === 'f'), ...local.filter((i) => i.t !== 'f')]
}

/** 部件实例拆回普通内容（文档坐标、换新 id，带上实例的分组）；变体里套的实例仍是实例 */
export function animExplodeInstance(doc: AnimDoc, inst: AnimInstance): AnimItem[] {
  const part = animPart(doc, inst.part)
  if (!part) return []
  const m = animInstanceMatrix(inst)
  return animPartVariant(part, inst.v).items.map((item) => {
    const next = { ...transformAnimItem(item, m), id: animUid(item.t) }
    return inst.g ? { ...next, g: inst.g } : next
  })
}

/**
 * 按角色站姿生成一组实例：(x, y) = 角色原点（脖子）落在哪；scale 整体缩放；flip = 镜像（面朝另一边）。
 * 分组 =「角色名·部位」
 */
export function animCharacterInstances(character: AnimCharacter, x: number, y: number, opts: { scale?: number; flip?: boolean } = {}): AnimInstance[] {
  const k = opts.scale && opts.scale > 0 ? opts.scale : 1
  const flip = opts.flip === true
  return character.rig.map((slot) => {
    const inst: AnimInstance = {
      t: 'i',
      id: animUid('i'),
      part: slot.part,
      x: Math.round((x + (flip ? -slot.x : slot.x) * k) * 10) / 10,
      y: Math.round((y + slot.y * k) * 10) / 10,
      g: `${character.name}·${slot.g}`
    }
    const r = (flip ? -1 : 1) * (slot.r ?? 0)
    if (r) inst.r = r
    const s = (slot.s ?? 1) * k
    if (Math.abs(s - 1) > 1e-6) inst.s = Math.round(s * 1000) / 1000
    if (Boolean(slot.fx) !== flip) inst.fx = true
    if (slot.v) inst.v = slot.v
    return inst
  })
}

export type AnimBounds = [number, number, number, number]

/** 一项内容的包围盒（文档像素，含笔宽）；实例按部件变体算 */
export function animItemBounds(doc: AnimDoc, item: AnimItem, depth = 0): AnimBounds | null {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  const add = (x: number, y: number, pad = 0): void => {
    x0 = Math.min(x0, x - pad)
    y0 = Math.min(y0, y - pad)
    x1 = Math.max(x1, x + pad)
    y1 = Math.max(y1, y + pad)
  }
  if (item.t === 's' || item.t === 'e') {
    for (let i = 0; i + 2 < item.pts.length; i += 3) add(item.pts[i], item.pts[i + 1], item.w / 2)
  } else if (item.t === 'f') {
    for (const path of item.paths) for (let i = 0; i + 1 < path.length; i += 2) add(path[i], path[i + 1])
  } else {
    const part = animPart(doc, item.part)
    if (!part || depth > 3) return null
    const inner = animUnionBounds(doc, animPartVariant(part, item.v).items, depth + 1)
    if (!inner) return null
    const m = animInstanceMatrix(item)
    for (const [cx, cy] of [
      [inner[0], inner[1]],
      [inner[2], inner[1]],
      [inner[0], inner[3]],
      [inner[2], inner[3]]
    ]) {
      const q = apply(m, cx, cy)
      add(q[0], q[1])
    }
  }
  return Number.isFinite(x0) ? [x0, y0, x1, y1] : null
}

export function animUnionBounds(doc: AnimDoc, items: AnimItem[], depth = 0): AnimBounds | null {
  let out: AnimBounds | null = null
  for (const item of items) {
    if (item.t === 'e') continue
    const b = animItemBounds(doc, item, depth)
    if (!b) continue
    out = out ? [Math.min(out[0], b[0]), Math.min(out[1], b[1]), Math.max(out[2], b[2]), Math.max(out[3], b[3])] : b
  }
  return out
}

/** 给 AI 看的文档概况（不含点列，几百字） */
export function animDocSummary(doc: AnimDoc, frameLimit = 80): Record<string, unknown> {
  const starts = animFrameStarts(doc)
  const celLayers = doc.layers.filter((l) => !l.shared)
  return {
    id: doc.id,
    name: doc.name,
    画布: `${doc.width}×${doc.height}`,
    fps: doc.fps,
    背景: doc.bg || '透明',
    循环: doc.loop,
    总拍数: animTotalTicks(doc),
    时长秒: Number(animDurationSec(doc).toFixed(2)),
    图层: doc.layers.map((l, i) => ({
      序号: i,
      id: l.id,
      name: l.name,
      ...(l.shared ? { 共用: true, 内容数: l.items.length } : {}),
      ...(l.visible ? {} : { 隐藏: true }),
      ...(l.locked ? { 锁定: true } : {}),
      ...(l.opacity < 1 ? { 不透明度: l.opacity } : {})
    })),
    帧: doc.frames.slice(0, frameLimit).map((f, i) => ({
      序号: i,
      停拍: f.hold,
      起拍: starts[i],
      ...(f.note ? { 分镜: f.note } : {}),
      内容: Object.fromEntries(celLayers.map((l) => [l.name, f.cels[l.id]?.length ?? 0]).filter(([, n]) => Number(n) > 0))
    })),
    ...(doc.frames.length > frameLimit ? { 帧数: doc.frames.length, 说明: `只列了前 ${frameLimit} 帧` } : {}),
    ...(doc.parts.length
      ? { 部件: doc.parts.map((p) => ({ id: p.id, name: p.name, kind: p.kind, ...(p.character ? { 角色: p.character } : {}), 变体: p.variants.map((v) => v.name) })) }
      : {}),
    ...(doc.characters.length
      ? { 角色: doc.characters.map((c) => ({ id: c.id, name: c.name, 部位: [...new Set(c.rig.map((s) => s.g))], ...(c.note ? { 说明: c.note } : {}) })) }
      : {}),
    ...(doc.tracks.length ? { 表演轨: doc.tracks.map((t) => ({ kind: t.kind, part: t.part, 关键点: t.keys.length })) } : {}),
    ...(doc.camera.length ? { 镜头关键帧: doc.camera } : {}),
    ...(doc.boil.amp > 0 ? { 活线: doc.boil } : {}),
    ...(doc.audio ? { 配音: doc.audio } : {})
  }
}
