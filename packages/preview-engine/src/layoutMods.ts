/**
 * 排版 / 分屏装饰里的「元件」（视频效果「排版」「分屏」两族共用，见 splitRef.ts / layoutPb/）。
 *
 * 一款模板的上层装饰由好几组画法拼成：标题 + 下面那道笔刷、标签 + 色块、清单、名片、涂鸦……
 * 每一组用 `mod(o, key, 名称, () => { …画这一组… })` 包起来就是一个元件。属性面板「元件」组里每个元件一节：
 * 显示、水平 / 垂直位移、缩放、旋转、不透明度；元件里读了主色 / 副色的，再给这个元件单独的主色 / 副色
 * （空 = 跟着效果的主色 / 副色）。
 *
 * - 参数 key：`m_<元件 key>_on / _x / _y / _s / _r / _o / _a / _b`。位移按画面宽 / 高的比例；缩放、旋转绕元件
 *   这一帧实际画出来的外接框中心（见 measure：把画法空跑一遍、只量不画）。
 * - 元件清单不用手写：效果登记时（splitRef 的 probeDeco）按缩略图状态把装饰真画一遍，记下进过哪些 mod()、
 *   元件里读没读主色 / 副色，参数表照着生成，顺序 = 画的顺序。所以 mod() 别放在只有某些画幅 / 文案才走到的
 *   分支里（probe 只量 9:16、16:9 两个画幅和默认文案），分支写进元件里面。
 * - 隐藏的元件照样空跑一遍再返回它的返回值：别的元件可能按它的位置排（标题框 → 下面的清单）。
 * - 元件不嵌套（嵌套的里层不再单独变换，参数也不登记）。
 * - 这一款自己的小参数（某块色块的颜色、清单行距……）用 `pcol / pnum / ptog / psel` 在画法里读：
 *   probe 时顺手登记，写在元件里就排进那个元件的一节，写在元件外面进「外观」组。
 */
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'

type C = CanvasRenderingContext2D

/** 元件要读写的那几样（splitRef 的装饰上下文 O 满足它） */
export type ModHost = { c: C; w: number; h: number; p: MotionValues; a: string; b: string }

export type ModInfo = {
  key: string
  label: string
  /** 元件里读了主色 / 副色 → 给它单独的颜色 */
  a: boolean
  b: boolean
}

type Extra = { def: MotionParamDef; mod: string | null }

export type ModProbe = { mods: ModInfo[]; extras: Extra[] }

type Live = ModProbe & { byKey: Map<string, ModInfo>; extraKeys: Set<string>; cur: ModInfo | null }

let probe: Live | null = null
/** 正在画的元件层数（嵌套的里层不再变换） */
let depth = 0
/** 正在空跑量外接框 */
let measuring = false

/** 元件参数 key */
export const modKey = (key: string, field: 'on' | 'x' | 'y' | 's' | 'r' | 'o' | 'a' | 'b'): string => `m_${key}_${field}`

// ═══════════════════════════════════════════════════════════════════
// 登记（效果注册时量一遍）
// ═══════════════════════════════════════════════════════════════════

/**
 * 把 fn 里画到的元件 / 小参数记进 acc（同一个 acc 可以连着量几个画幅，取并集，顺序按第一次出现）。
 * fn 要在 try 里自己兜住异常；这里只管登记。
 */
export function probeMods(fn: () => void, acc: ModProbe = { mods: [], extras: [] }): ModProbe {
  const prev = probe
  const prevDepth = depth
  probe = {
    ...acc,
    byKey: new Map(acc.mods.map((m) => [m.key, m])),
    extraKeys: new Set(acc.extras.map((e) => e.def.key)),
    cur: null
  }
  depth = 0
  try {
    fn()
  } finally {
    probe = prev
    depth = prevDepth
  }
  return acc
}

/** 装饰读了主色 / 副色（probe 里 O 的 a / b 取值器调它）：记到当前元件上 */
export function noteAccent(which: 'a' | 'b'): void {
  const cur = probe?.cur
  if (cur) cur[which] = true
}

function noteExtra(def: MotionParamDef): void {
  if (!probe || probe.extraKeys.has(def.key)) return
  probe.extraKeys.add(def.key)
  const cur = probe.cur
  probe.extras.push({ def: cur ? { ...def, group: 'mods', section: cur.label } : def, mod: cur?.key ?? null })
}

/**
 * probe 结果 → 参数表：mods = 「元件」组（每个元件：显示 / 位移 / 缩放 / 旋转 / 不透明度 / 颜色 + 写在它里面的小参数），
 * look = 写在元件外面的小参数（进「外观」组）。
 */
export function modParamDefs(res: ModProbe): { mods: MotionParamDef[]; look: MotionParamDef[] } {
  const mods: MotionParamDef[] = []
  for (const m of res.mods) {
    const section = m.label
    const base = { group: 'mods' as const, section }
    mods.push(
      { ...base, key: modKey(m.key, 'on'), label: '显示', type: 'toggle', default: true },
      { ...base, key: modKey(m.key, 'x'), label: '水平位移', type: 'range', min: -0.5, max: 0.5, step: 0.005, hardMin: -1.5, hardMax: 1.5, default: 0 },
      { ...base, key: modKey(m.key, 'y'), label: '垂直位移', type: 'range', min: -0.5, max: 0.5, step: 0.005, hardMin: -1.5, hardMax: 1.5, default: 0 },
      { ...base, key: modKey(m.key, 's'), label: '缩放', type: 'range', min: 0.3, max: 2.5, step: 0.01, hardMin: 0.05, hardMax: 8, default: 1 },
      { ...base, key: modKey(m.key, 'r'), label: '旋转', type: 'range', min: -180, max: 180, step: 1, unit: '°', default: 0 },
      { ...base, key: modKey(m.key, 'o'), label: '不透明度', type: 'range', min: 0, max: 1, step: 0.01, default: 1 }
    )
    if (m.a) mods.push({ ...base, key: modKey(m.key, 'a'), label: '主色', type: 'color', default: '' })
    if (m.b) mods.push({ ...base, key: modKey(m.key, 'b'), label: '副色', type: 'color', default: '' })
    for (const e of res.extras) if (e.mod === m.key) mods.push(e.def)
  }
  const look = res.extras.filter((e) => e.mod === null).map((e) => e.def)
  return { mods, look }
}

// ═══════════════════════════════════════════════════════════════════
// 画
// ═══════════════════════════════════════════════════════════════════

/**
 * 一个元件：fn 画这一组，返回值原样带出来（标题框之类后面要用的）。
 * 参数都是默认值时就是直接 fn()，不多花一点工夫。
 */
export function mod<T>(o: ModHost, key: string, label: string, fn: () => T, scale = 1): T {
  if (probe) {
    if (depth > 0) return fn()
    let rec = probe.byKey.get(key)
    if (!rec) {
      rec = { key, label, a: false, b: false }
      probe.byKey.set(key, rec)
      probe.mods.push(rec)
    }
    const prev = probe.cur
    probe.cur = rec
    depth += 1
    try {
      return fn()
    } finally {
      depth -= 1
      probe.cur = prev
    }
  }
  if (depth > 0 || measuring) return fn()
  const p = o.p
  if (!boolParam(p, modKey(key, 'on'), true)) return measure(o.c, fn).value
  const al = numParam(p, modKey(key, 'o'), 1)
  if (al <= 0.001) return measure(o.c, fn).value
  const dx = numParam(p, modKey(key, 'x'), 0)
  const dy = numParam(p, modKey(key, 'y'), 0)
  const s = numParam(p, modKey(key, 's'), 1) * scale
  const r = numParam(p, modKey(key, 'r'), 0)
  const ca = strParam(p, modKey(key, 'a'), '')
  const cb = strParam(p, modKey(key, 'b'), '')
  const turn = Math.abs(s - 1) > 1e-6 || Math.abs(r) > 1e-6
  if (!dx && !dy && !turn && al >= 0.999 && !ca && !cb) return fn()
  const c = o.c
  // 缩放 / 旋转的中心 = 这一帧元件的外接框中心（量不出来就用画面中心）
  const pivot = turn ? (measure(c, fn).center ?? [o.w / 2, o.h / 2]) : null
  const a0 = o.a
  const b0 = o.b
  c.save()
  depth += 1
  try {
    if (al < 0.999) c.globalAlpha *= al
    if (dx || dy) c.translate(dx * o.w, dy * o.h)
    if (pivot) {
      c.translate(pivot[0], pivot[1])
      if (r) c.rotate((r * Math.PI) / 180)
      if (Math.abs(s - 1) > 1e-6) c.scale(Math.max(0.001, s), Math.max(0.001, s))
      c.translate(-pivot[0], -pivot[1])
    }
    if (ca) o.a = ca
    if (cb) o.b = cb
    return fn()
  } finally {
    o.a = a0
    o.b = b0
    depth -= 1
    c.restore()
  }
}

// ── 这一款自己的小参数 ──────────────────────────────────────────────

/** 颜色参数（空 / 原色 = def） */
export function pcol(o: ModHost, key: string, label: string, def: string): string {
  if (probe) noteExtra({ key, label, type: 'color', group: 'look', default: def })
  return strParam(o.p, key, def) || def
}

/** 数值参数 */
export function pnum(o: ModHost, key: string, label: string, def: number, min: number, max: number, step: number, unit?: string): number {
  if (probe) noteExtra({ key, label, type: 'range', group: 'look', min, max, step, default: def, ...(unit ? { unit } : {}) })
  return numParam(o.p, key, def)
}

/** 开关参数 */
export function ptog(o: ModHost, key: string, label: string, def: boolean): boolean {
  if (probe) noteExtra({ key, label, type: 'toggle', group: 'look', default: def })
  return boolParam(o.p, key, def)
}

/** 下拉参数（options：[值, 显示名]） */
export function psel<V extends string>(o: ModHost, key: string, label: string, def: V, options: Array<[V, string]>): V {
  if (probe) noteExtra({ key, label, type: 'select', group: 'look', default: def, options: options.map(([value, text]) => ({ value, label: text })) })
  const v = strParam(o.p, key, def)
  return (options.some(([value]) => value === v) ? v : def) as V
}

// ═══════════════════════════════════════════════════════════════════
// 量外接框：画法空跑一遍，只记坐标不出像素
// ═══════════════════════════════════════════════════════════════════

type Mat = { a: number; b: number; c: number; d: number; e: number; f: number }

/**
 * 把 fn 在 c 上空跑一遍：所有出像素的调用（fill / stroke / fillText / drawImage …）临时换成「只记范围」，
 * 路径、变换、save / restore 照常走。返回 fn 的返回值和外接框中心（fn 开始时的用户坐标）。
 * Path2D 画的东西量不到（这里的装饰都不用 Path2D）。
 */
export function measure<T>(c: C, fn: () => T): { value: T; center: [number, number] | null } {
  if (measuring) return { value: fn(), center: null }
  const base = c.getTransform()
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  /** 当前路径点（设备坐标，x / y 交替） */
  let pts: number[] = []
  const T = (): Mat => c.getTransform()
  const add = (m: Mat, x: number, y: number): void => {
    pts.push(m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f)
  }
  const quad = (m: Mat, x: number, y: number, w: number, h: number): void => {
    add(m, x, y)
    add(m, x + w, y)
    add(m, x, y + h)
    add(m, x + w, y + h)
  }
  const flush = (list: number[], pad: number): void => {
    for (let i = 0; i + 1 < list.length; i += 2) {
      const x = list[i]
      const y = list[i + 1]
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue
      if (x - pad < x0) x0 = x - pad
      if (y - pad < y0) y0 = y - pad
      if (x + pad > x1) x1 = x + pad
      if (y + pad > y1) y1 = y + pad
    }
  }
  const lwPad = (): number => {
    const m = T()
    return (Math.max(0, c.lineWidth) * Math.sqrt(Math.abs(m.a * m.d - m.b * m.c))) / 2
  }
  /** 单独一块（矩形 / 文字 / 图）：不动当前路径 */
  const solo = (fill: (m: Mat) => void, pad: number): void => {
    const keep = pts
    pts = []
    fill(T())
    flush(pts, pad)
    pts = keep
  }
  const text = (s: unknown, x: number, y: number, maxW: unknown, pad: number): void => {
    const tm = c.measureText(String(s))
    let l = tm.actualBoundingBoxLeft
    let r = tm.actualBoundingBoxRight
    if (typeof maxW === 'number' && maxW > 0 && tm.width > maxW) {
      const k = maxW / tm.width
      l *= k
      r *= k
    }
    const up = tm.actualBoundingBoxAscent
    const down = tm.actualBoundingBoxDescent
    solo((m) => {
      add(m, x - l, y - up)
      add(m, x + r, y - up)
      add(m, x - l, y + down)
      add(m, x + r, y + down)
    }, pad)
  }
  const size = (img: unknown): [number, number] => {
    const v = img as { width?: number; height?: number; videoWidth?: number; videoHeight?: number }
    return [Number(v?.videoWidth || v?.width || 0), Number(v?.videoHeight || v?.height || 0)]
  }
  const patch: Record<string, (...args: never[]) => unknown> = {
    beginPath: () => {
      pts = []
    },
    closePath: () => undefined,
    moveTo: (x: number, y: number) => add(T(), x, y),
    lineTo: (x: number, y: number) => add(T(), x, y),
    quadraticCurveTo: (cx: number, cy: number, x: number, y: number) => {
      const m = T()
      add(m, cx, cy)
      add(m, x, y)
    },
    bezierCurveTo: (ax: number, ay: number, bx: number, by: number, x: number, y: number) => {
      const m = T()
      add(m, ax, ay)
      add(m, bx, by)
      add(m, x, y)
    },
    arc: (x: number, y: number, r: number) => quad(T(), x - r, y - r, r * 2, r * 2),
    arcTo: (ax: number, ay: number, bx: number, by: number) => {
      const m = T()
      add(m, ax, ay)
      add(m, bx, by)
    },
    ellipse: (x: number, y: number, rx: number, ry: number) => {
      const R = Math.max(Math.abs(rx), Math.abs(ry))
      quad(T(), x - R, y - R, R * 2, R * 2)
    },
    rect: (x: number, y: number, w: number, h: number) => quad(T(), x, y, w, h),
    roundRect: (x: number, y: number, w: number, h: number) => quad(T(), x, y, w, h),
    fill: () => flush(pts, 0),
    stroke: () => flush(pts, lwPad()),
    clip: () => undefined,
    fillRect: (x: number, y: number, w: number, h: number) => solo((m) => quad(m, x, y, w, h), 0),
    strokeRect: (x: number, y: number, w: number, h: number) => solo((m) => quad(m, x, y, w, h), lwPad()),
    clearRect: () => undefined,
    fillText: (s: string, x: number, y: number, maxW?: number) => text(s, x, y, maxW, 0),
    strokeText: (s: string, x: number, y: number, maxW?: number) => text(s, x, y, maxW, lwPad()),
    drawImage: (img: unknown, ...a: number[]) => {
      let dx = 0
      let dy = 0
      let dw = 0
      let dh = 0
      if (a.length >= 8) [, , , , dx, dy, dw, dh] = a
      else if (a.length >= 4) [dx, dy, dw, dh] = a
      else {
        ;[dx, dy] = a
          ;[dw, dh] = size(img)
      }
      solo((m) => quad(m, dx, dy, dw, dh), 0)
    },
    putImageData: () => undefined,
    drawFocusIfNeeded: () => undefined
  }
  const host = c as unknown as Record<string, unknown>
  const own = Object.keys(patch).filter((k) => Object.prototype.hasOwnProperty.call(host, k))
  // 极少见：上下文实例上本来就挂着同名的自有方法 —— 不覆盖它，直接照常画（量不到就不量）
  if (own.length) return { value: fn(), center: null }
  for (const k of Object.keys(patch)) host[k] = patch[k]
  measuring = true
  let value: T
  try {
    c.save()
    try {
      value = fn()
    } finally {
      c.restore()
    }
  } finally {
    measuring = false
    for (const k of Object.keys(patch)) delete host[k]
  }
  if (!(x1 > x0) || !(y1 > y0)) return { value, center: null }
  // 设备坐标 → fn 开始时的用户坐标
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const det = base.a * base.d - base.b * base.c
  if (Math.abs(det) < 1e-9) return { value, center: [cx, cy] }
  const ux = (base.d * (cx - base.e) - base.c * (cy - base.f)) / det
  const uy = (-base.b * (cx - base.e) + base.a * (cy - base.f)) / det
  return { value, center: [ux, uy] }
}
