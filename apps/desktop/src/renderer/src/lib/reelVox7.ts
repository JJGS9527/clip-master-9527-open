/**
 * 图文片（Vox2）第七版字段的校验和素材引用（纯函数，make_reel_scene 落地前调）。
 *
 * 22 条 Vox / EarnEdits 参考片逐帧看下来，抠像主体不是「贴上去就完了」：人从圆框里伸出头、背后一圈圈同心环在扭、
 * 绕着转的 3D 轨道环、背光一侧的轮廓光、倒影、劈成两半、白色排线擦掉露出本色、同一个位置按节拍换图；
 * 底在一镜里换掉而人不动、照片里的人抠出来盖在大字上面；字里透出画面、3D 透视、四角钉进照片里的屏幕……
 * 引擎（resources/mg/kit/reel.js）认这些字段；这里先把写错的报出来（比引擎悄悄不画好查），并列出它们引用的素材名。
 */

import {
  isReelColor,
  REEL_BG_SWAP_FX,
  REEL_BLENDS,
  REEL_COLOR_NAMES,
  REEL_KEY_NAMES,
  REEL_LAYERS,
  REEL_STICKER_FRAMES,
  REEL_UI_KINDS,
  resolveReelBg,
  resolveReelTreat
} from '../../../shared/reelScene'

type Raw = Record<string, unknown>

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const isObj = (v: unknown): v is Raw => Boolean(v && typeof v === 'object' && !Array.isArray(v))
const has = (v: unknown): boolean => v !== undefined && v !== null && v !== '' && v !== false
const COLORS = `颜色名 ${REEL_COLOR_NAMES.join(' / ')}，或 #rrggbb`

/** 只有贴纸（抠像主体）才认的样式字段 */
const STICKER_ONLY = ['matte', 'popOut', 'backdrop', 'ring3d', 'rim', 'mirror', 'fade', 'split', 'scribble', 'swapFx', 'swapEvery', 'cutColor'] as const

/** 抠像（matte / bg.front）的写法：true / "person" / "object" / { mode, points, bgPoints, box }（点 / 框走 SAM 自定义抠像） */
export type MatteSpec = { mode: 'person' | 'object'; points?: Array<[number, number]>; bgPoints?: Array<[number, number]>; box?: [number, number, number, number] }

export function matteSpecOf(v: unknown): MatteSpec | null {
  if (v === true || v === 'person' || v === '人像' || v === '人') return { mode: 'person' }
  if (v === 'object' || v === '物体' || v === '主体') return { mode: 'object' }
  if (!isObj(v)) return null
  const mode = v.mode === 'object' ? 'object' : 'person'
  const pts = (key: string): Array<[number, number]> | undefined =>
    Array.isArray(v[key]) ? (v[key] as unknown[]).filter((p) => Array.isArray(p) && p.length >= 2).map((p) => [Number((p as unknown[])[0]), Number((p as unknown[])[1])] as [number, number]) : undefined
  const box = Array.isArray(v.box) && v.box.length === 4 ? (v.box.map(Number) as [number, number, number, number]) : undefined
  const out: MatteSpec = { mode }
  const points = pts('points')
  const bgPoints = pts('bgPoints')
  if (points?.length) out.points = points
  if (bgPoints?.length) out.bgPoints = bgPoints
  if (box) out.box = box
  return out
}

/** 抠像写法的问题（label 是报错里的字段名） */
export function matteErrors(v: unknown, where: string, label: string): string[] {
  if (v === undefined || v === null || v === false) return []
  const errors: string[] = []
  const spec = matteSpecOf(v)
  if (!spec) {
    errors.push(`${where}：${label}="${String(v)}" 不认识（true / "person" 人像 / "object" 物体 / { points:[[x,y]…], bgPoints:[[x,y]…], box:[x0,y0,x1,y1] }，坐标是素材画面的 0–1）`)
    return errors
  }
  const inUnit = (n: number): boolean => Number.isFinite(n) && n >= 0 && n <= 1
  if (isObj(v)) {
    if (v.mode !== undefined && v.mode !== 'person' && v.mode !== 'object') errors.push(`${where}：${label}.mode 只认 person / object`)
    for (const key of ['points', 'bgPoints']) {
      const raw = v[key]
      if (raw === undefined) continue
      if (!Array.isArray(raw) || !raw.length || !raw.every((p) => Array.isArray(p) && p.length >= 2 && inUnit(Number(p[0])) && inUnit(Number(p[1])))) {
        errors.push(`${where}：${label}.${key} 要是 [[x, y], …]（素材画面的 0–1）`)
      } else if (raw.length > 16) errors.push(`${where}：${label}.${key} 最多 16 个点`)
    }
    if (v.box !== undefined) {
      const b = Array.isArray(v.box) ? v.box.map(Number) : []
      if (b.length !== 4 || !b.every(inUnit) || b[2] <= b[0] || b[3] <= b[1]) errors.push(`${where}：${label}.box 要是 [x0, y0, x1, y1]（素材画面 0–1，左上到右下）`)
    }
  }
  return errors
}

const colorErr = (v: unknown, where: string, key: string): string[] => (has(v) && !isReelColor(v) ? [`${where}：${key}="${String(v)}" 不认识（${COLORS}）`] : [])
const rangeErr = (v: unknown, where: string, key: string, lo: number, hi: number, hint = ''): string[] => {
  if (v === undefined) return []
  const n = num(v)
  return n === undefined || n < lo || n > hi ? [`${where}：${key}=${String(v)} 不合适（${lo}–${hi}${hint ? `，${hint}` : ''}）`] : []
}
/** true 或一个对象（字段在 fields 里按区间查） */
const flagObj = (v: unknown, where: string, key: string, check?: (o: Raw) => string[]): string[] => {
  if (v === undefined || v === false || v === true) return []
  if (!isObj(v)) return [`${where}：${key} 要是 true 或对象`]
  return check ? check(v) : []
}

export function keyErrors(v: unknown, where: string): string[] {
  if (v === undefined || v === false || v === 'none' || v === true) return []
  const c = isObj(v) ? (v.color === undefined ? 'green' : v.color) : v
  const s = str(c).toLowerCase()
  const ok = (REEL_KEY_NAMES as readonly string[]).includes(s) || /^#[0-9a-f]{6}$/.test(s)
  const out = ok ? [] : [`${where}：key="${isObj(v) ? JSON.stringify(v) : String(v)}" 不认识（${REEL_KEY_NAMES.join(' / ')} / #rrggbb，或 { color, tol, soft }）`]
  if (isObj(v)) {
    out.push(...rangeErr(v.tol, where, 'key.tol', 0.01, 0.9, '容差，绿幕默认 0.16、黑白底 0.08'))
    out.push(...rangeErr(v.soft, where, 'key.soft', 0.01, 0.9, '软边，默认 0.12'))
  }
  return out
}

/**
 * 一个元件上第七版字段的问题。原地规范化：key:true → "green"。
 * ctx.bgKind / bgAsset：这一镜的底（fill:"bg" 要照片底）；d：这一镜多长（swap 的 at 不能超）。
 */
export function v7ItemErrors(it: Raw, kind: string, where: string, ctx: { d: number; bgKind?: string }): string[] {
  const errors: string[] = []
  if (it.key === true) it.key = 'green'
  // 任何元件都能写的
  if (has(it.blend) && !(REEL_BLENDS as readonly string[]).includes(str(it.blend))) errors.push(`${where}：blend="${String(it.blend)}" 不认识（${REEL_BLENDS.join(' / ')}）`)
  if (has(it.fill)) {
    const f = it.fill
    if (f === 'bg') {
      if (ctx.bgKind !== 'asset') errors.push(`${where}：fill:"bg" 要这一镜的底是照片 / 视频（bg.kind:"asset"）；别的底用 fill:{ asset:"名字" } 或 "ghost" / "glass"`)
    } else if (f === 'ghost' || f === 'glass') {
      // 深色 / 白色半透明
    } else if (isObj(f)) {
      if (!str(f.asset)) errors.push(`${where}：fill 写成对象时要给 asset（assets 里声明的名字）`)
    } else if (!str(f)) errors.push(`${where}：fill 只认 "bg" / "ghost" / "glass" / { asset }`)
    errors.push(...rangeErr(it.fillAlpha, where, 'fillAlpha', 0.05, 1))
    errors.push(...rangeErr(it.fillDim, where, 'fillDim', 0, 1, '字里的画面压暗多少'))
    errors.push(...colorErr(it.fillColor, where, 'fillColor'))
  }
  errors.push(
    ...flagObj(it.echo, where, 'echo', (o) => [...rangeErr(o.scale, where, 'echo.scale', 1.05, 4, '虚影放大到几倍，默认 1.6'), ...rangeErr(o.alpha, where, 'echo.alpha', 0.03, 0.8, '默认 0.14')])
  )
  if (it.tilt !== undefined && it.tilt !== false) {
    const deg = (v: unknown, key: string): string[] => rangeErr(v, where, key, -80, 80, '度')
    if (typeof it.tilt === 'number' || typeof it.tilt === 'string') errors.push(...deg(it.tilt, 'tilt'))
    else if (isObj(it.tilt)) {
      const t = it.tilt
      errors.push(...deg(t.x, 'tilt.x'), ...deg(t.y, 'tilt.y'), ...rangeErr(t.sec, where, 'tilt.sec', 0.2, 20))
      if (t.to !== undefined) {
        if (!isObj(t.to)) errors.push(`${where}：tilt.to 要是 { x, y }（这一镜慢慢转到的角度）`)
        else errors.push(...deg(t.to.x, 'tilt.to.x'), ...deg(t.to.y, 'tilt.to.y'))
      }
    } else errors.push(`${where}：tilt 要是度数（后仰）或 { x 后仰, y 侧转, to:{ x, y }, sec }`)
  }
  if (it.quad !== undefined) {
    const q = Array.isArray(it.quad) ? it.quad.map(Number) : []
    if (q.length !== 8 || !q.every((v) => Number.isFinite(v) && v >= -1 && v <= 2)) {
      errors.push(`${where}：quad 要 8 个数 [左上 x,y, 右上 x,y, 右下 x,y, 左下 x,y]（画面比例 0–1，可以略出画）`)
    }
  }
  // 贴纸专属
  if (kind !== 'sticker') {
    for (const key of STICKER_ONLY) if (it[key] !== undefined) errors.push(`${where}：${key} 只有 sticker（物件贴纸）认，${kind} 不认`)
    if ((it.frame === 'circle' || it.frame === 'stamp') && kind !== 'sticker') errors.push(`${where}：frame:"${String(it.frame)}" 只有 sticker 认`)
    if (it.key !== undefined && kind !== 'rain') errors.push(`${where}：key（色度抠像）只有 sticker / rain 认`)
  }
  if (kind === 'sticker' || kind === 'rain') errors.push(...keyErrors(it.key, where))
  if (has(it.keepColor) || it.keepTol !== undefined) {
    if (it.treat !== 'keep') errors.push(`${where}：keepColor / keepTol 要配 treat:"keep"（只留一种颜色）`)
    errors.push(...colorErr(it.keepColor, where, 'keepColor'), ...rangeErr(it.keepTol, where, 'keepTol', 0.02, 0.5, '色相容差，默认 0.09'))
  }
  if (kind === 'sticker') {
    errors.push(...matteErrors(it.matte, where, 'matte'))
    if (has(it.frame) && it.frame !== 'none' && !(REEL_STICKER_FRAMES as readonly string[]).includes(str(it.frame))) errors.push(`${where}：frame="${String(it.frame)}" 不认识（${REEL_STICKER_FRAMES.join(' / ')}）`)
    if (it.popOut !== undefined) {
      if (it.popOut !== 'top' && it.popOut !== 'all' && it.popOut !== true && it.popOut !== false) errors.push(`${where}：popOut 只认 "top"（头伸出圆框）/ "all"（整个人盖在圈上）`)
      else if (it.popOut && it.frame !== 'circle') errors.push(`${where}：popOut（破框）要配 frame:"circle"`)
    }
    if (it.ring !== false) errors.push(...colorErr(it.ring, where, 'ring'))
    errors.push(...rangeErr(it.ringWidth, where, 'ringWidth', 0.5, 30, 'px@1080'), ...rangeErr(it.circle, where, 'circle', 0.3, 1.2, '圆占照片短边的几成'))
    if (it.backdrop !== undefined && it.backdrop !== false) {
      const b = it.backdrop
      const bk = typeof b === 'string' ? b : isObj(b) ? str(b.kind) : ''
      if (bk !== 'contour' && bk !== 'hole') errors.push(`${where}：backdrop 只认 "contour"（沿轮廓的同心环）/ "hole"（背后撕开的洞），或 { kind, … }`)
      if (isObj(b)) {
        if (b.colors !== undefined && !(Array.isArray(b.colors) && b.colors.length && b.colors.every((c) => isReelColor(c)))) errors.push(`${where}：backdrop.colors 要是颜色数组（${COLORS}）`)
        errors.push(...rangeErr(b.width, where, 'backdrop.width', 4, 200, '环宽 px@1080'), ...rangeErr(b.wobble, where, 'backdrop.wobble', 0, 3), ...rangeErr(b.size, where, 'backdrop.size', 0.3, 2))
        errors.push(...colorErr(b.ring, where, 'backdrop.ring'))
      }
    }
    errors.push(
      ...flagObj(it.ring3d, where, 'ring3d', (o) => [
        ...rangeErr(o.tilt, where, 'ring3d.tilt', 0, 89, '轨道面倒下多少度'),
        ...rangeErr(o.roll, where, 'ring3d.roll', -60, 60),
        ...rangeErr(o.rx, where, 'ring3d.rx', 0.2, 2, '轨道半径是物件宽的几倍'),
        ...rangeErr(o.count, where, 'ring3d.count', 0, 24, '几颗小球'),
        ...rangeErr(o.speed, where, 'ring3d.speed', -4, 4, '每秒几圈'),
        ...colorErr(o.color, where, 'ring3d.color')
      ]),
      ...flagObj(it.rim, where, 'rim', (o) => [...colorErr(o.color, where, 'rim.color'), ...rangeErr(o.alpha, where, 'rim.alpha', 0, 1), ...rangeErr(o.blur, where, 'rim.blur', 0, 80)]),
      ...flagObj(it.mirror, where, 'mirror', (o) => [...rangeErr(o.alpha, where, 'mirror.alpha', 0.02, 1), ...rangeErr(o.fade, where, 'mirror.fade', 0.05, 1), ...rangeErr(o.gap, where, 'mirror.gap', -0.5, 0.5)]),
      ...flagObj(it.split, where, 'split', (o) => [...rangeErr(o.angle, where, 'split.angle', -90, 90), ...rangeErr(o.gap, where, 'split.gap', 0, 0.4), ...rangeErr(o.at, where, 'split.at', 0, ctx.d), ...rangeErr(o.sec, where, 'split.sec', 0.1, 4)]),
      ...flagObj(it.scribble, where, 'scribble', (o) => [
        ...colorErr(o.color, where, 'scribble.color'),
        ...rangeErr(o.at, where, 'scribble.at', 0, ctx.d),
        ...rangeErr(o.sec, where, 'scribble.sec', 0.1, 6),
        ...(o.dir !== undefined && !['up', 'down', 'left', 'right'].includes(str(o.dir)) ? [`${where}：scribble.dir 只认 up / down / left / right`] : [])
      ])
    )
    if (it.fade !== undefined && it.fade !== false && it.fade !== true && !['bottom', 'top', 'left', 'right'].includes(str(it.fade)) && !isObj(it.fade)) {
      errors.push(`${where}：fade 只认 true / "bottom" / "top" / "left" / "right" / { bottom, top, left, right }（每边渐隐占物件的几成）`)
    }
    errors.push(...colorErr(it.cutColor, where, 'cutColor'))
    // 换图
    if (it.swap !== undefined) {
      const list = Array.isArray(it.swap) ? it.swap : null
      if (!list || !list.length) errors.push(`${where}：swap 要是 [{ at 秒, asset }]（同一个位置到点换成另一张）`)
      else
        list.forEach((x, j) => {
          const o = isObj(x) ? x : {}
          const at = num(o.at)
          if (!str(o.asset)) errors.push(`${where}：swap 第 ${j + 1} 项要给 asset`)
          if (at === undefined || at < 0 || at > ctx.d) errors.push(`${where}：swap 第 ${j + 1} 项 at=${String(o.at)} 不合适（这一镜第几秒换，0–${ctx.d}）`)
        })
    }
    if (it.assets !== undefined) {
      if (!Array.isArray(it.assets) || it.assets.length < 2 || !it.assets.every((a) => str(a))) errors.push(`${where}：assets 要是至少两个素材名的数组（配 swapEvery 按节拍轮换）`)
      if (num(it.swapEvery) === undefined) errors.push(`${where}：assets（轮换）要配 swapEvery（几秒换一张，0.05–5）`)
    }
    errors.push(...rangeErr(it.swapEvery, where, 'swapEvery', 0.05, 5, '几秒换一张'))
    if (it.swapFx !== undefined && !['cut', 'pop', 'flip'].includes(str(it.swapFx))) errors.push(`${where}：swapFx 只认 cut（硬换）/ pop（弹一下）/ flip（硬币翻面）`)
  }
  if (kind === 'ui') {
    if (it.ui !== undefined && !(REEL_UI_KINDS as readonly string[]).includes(str(it.ui))) errors.push(`${where}：ui="${String(it.ui)}" 不认识（${REEL_UI_KINDS.join(' / ')}）`)
    if (!str(it.text) && it.ui !== 'search') errors.push(`${where}：要给 text（| 分行）`)
    if (it.buttons !== undefined && !(Array.isArray(it.buttons) && it.buttons.length && it.buttons.length <= 3 && it.buttons.every((b) => str(b)))) errors.push(`${where}：buttons 要是 1–3 个按钮字的数组（["Cancel","OK"]）`)
    if (it.style !== undefined && it.style !== 'win98' && it.style !== 'win' && it.style !== 'mac' && it.style !== 'ios') errors.push(`${where}：style 只认 "win98"（弹窗老 Windows）/ "win"（窗口 Windows 蓝标题栏）`)
    if (it.tail !== undefined && !['left', 'right', 'bottom', 'none'].includes(str(it.tail))) errors.push(`${where}：tail 只认 left / right / bottom / none`)
    if (it.swap !== undefined) {
      if (!isObj(it.swap)) errors.push(`${where}：ui 的 swap 要是 { text, color, at 秒, sec }（按钮到点被另一种颜色填满、换字）`)
      else errors.push(...colorErr(it.swap.color, where, 'swap.color'), ...rangeErr(it.swap.at, where, 'swap.at', 0, ctx.d), ...rangeErr(it.swap.sec, where, 'swap.sec', 0.05, 3))
    }
    errors.push(...colorErr(it.color, where, 'color'), ...rangeErr(it.size, where, 'size', 0.01, 0.08, '字号，画面高的比例'))
  } else if (kind !== 'sticker' && it.swap !== undefined) errors.push(`${where}：swap 只有 sticker（换图）/ ui（按钮换色换字）认`)
  if (kind === 'mark' && it.four !== undefined && typeof it.four !== 'boolean') errors.push(`${where}：four 要是 true / false（corners 角标画四个角）`)
  return errors
}


/** 底（bg）上一项换底（bg.swap 的一项）的问题；原地规范化中文名 */
function bgSwapEntryErrors(o: Raw, where: string, d: number, mainKind: unknown): string[] {
  const errors: string[] = []
  const t = num(o.at)
  if (t === undefined || t < 0 || t > d) errors.push(`${where} at=${String(o.at)} 不合适（这一镜第几秒换，0–${d}）`)
  if (o.kind !== undefined) {
    const k = resolveReelBg(o.kind)
    if (!k) errors.push(`${where} kind="${String(o.kind)}" 不认识（底的种类，同 bg.kind）`)
    else o.kind = k
  }
  if (o.kind === 'asset' && !str(o.asset) && mainKind !== 'asset') errors.push(`${where} kind:"asset" 要给 asset`)
  if (o.kind === undefined && !str(o.asset) && o.treat === undefined && o.tint === undefined) errors.push(`${where}要给 asset（换成哪张）、kind（换成哪种底）或 treat（换个调色）`)
  if (o.treat !== undefined) {
    const tr = resolveReelTreat(o.treat)
    if (!tr) errors.push(`${where} treat="${String(o.treat)}" 不认识`)
    else o.treat = tr
  }
  if (o.fx !== undefined && !(REEL_BG_SWAP_FX as readonly string[]).includes(str(o.fx))) errors.push(`${where} fx="${String(o.fx)}" 不认识（${REEL_BG_SWAP_FX.join(' / ')}）`)
  if (o.front !== undefined && o.front !== false) errors.push(`${where} front 只能写 false（这一张不要前景；前景默认跟着换、人留在原地）`)
  return errors
}

/** 底（bg）上第七版字段的问题：swap 一镜里换底、front 前景抠出来盖在字上 */
export function v7BgErrors(bg: Raw, at: string, d: number): string[] {
  const errors: string[] = []
  if (bg.swap !== undefined) {
    if (!Array.isArray(bg.swap) || !bg.swap.length) errors.push(`${at}：bg.swap 要是 [{ at 秒, asset | kind | treat, fx }]（一镜里换底）`)
    else {
      // 拷一份再规范化（中文名换成 key），不改调用方传进来的对象
      const list = (bg.swap as unknown[]).map((x) => (isObj(x) ? { ...x } : {}))
      bg.swap = list
      list.forEach((o, j) => errors.push(...bgSwapEntryErrors(o, `${at}：bg.swap 第 ${j + 1} 项`, d, bg.kind)))
    }
  }
  if (bg.front !== undefined && bg.front !== false) {
    if (bg.kind !== 'asset') errors.push(`${at}：bg.front（前景抠出来盖在字上）要底是照片 / 视频（bg.kind:"asset"）`)
    errors.push(...matteErrors(bg.front, at, 'bg.front'))
  }
  if (bg.frontAbove !== undefined && !REEL_LAYERS.some((l) => l.key === bg.frontAbove)) errors.push(`${at}：bg.frontAbove="${String(bg.frontAbove)}" 不认识（层：${REEL_LAYERS.map((l) => l.key).join(' / ')}）`)
  if (has(bg.keepColor) && bg.treat !== 'keep') errors.push(`${at}：bg.keepColor 要配 bg.treat:"keep"`)
  errors.push(...colorErr(bg.keepColor, at, 'bg.keepColor'))
  return errors
}

/** 整屏覆盖层（make_reel_scene 的 overlay） */
export function v7OverlayErrors(v: unknown): string[] {
  if (v === undefined || v === null || v === false) return []
  if (!isObj(v)) return ['overlay 要是对象 { gobo, aberration, halftone, cell, lines, lineAlpha }']
  const errors: string[] = []
  const known = new Set(['gobo', 'aberration', 'halftone', 'cell', 'lines', 'lineAlpha'])
  for (const k of Object.keys(v)) if (!known.has(k)) errors.push(`overlay.${k} 不认识（有 ${[...known].join(' / ')}）`)
  errors.push(
    ...flagObj(v.gobo, 'overlay', 'gobo', (o) => [
      ...rangeErr(o.angle, 'overlay', 'gobo.angle', -90, 90),
      ...rangeErr(o.count, 'overlay', 'gobo.count', 1, 10),
      ...rangeErr(o.strength, 'overlay', 'gobo.strength', 0.02, 0.9),
      ...rangeErr(o.drift, 'overlay', 'gobo.drift', -0.5, 0.5)
    ])
  )
  errors.push(...rangeErr(v.aberration, 'overlay', 'aberration', 0, 12, '红青错开几像素 px@1080，1–6 常用'))
  errors.push(...rangeErr(v.halftone, 'overlay', 'halftone', 0, 1), ...rangeErr(v.cell, 'overlay', 'cell', 2, 30, '网点大小 px@1080'), ...rangeErr(v.lineAlpha, 'overlay', 'lineAlpha', 0, 1))
  if (v.lines !== undefined && v.lines !== false && v.lines !== 'v' && v.lines !== 'h') errors.push('overlay：lines 只认 "v"（细竖条纹）/ "h"（扫描线）')
  return errors
}

/** 元件第七版字段里引用的素材名：换图（swap / assets）、字里透的画面（fill） */
export function v7ItemAssets(it: Raw): { swap: string[]; fill: string[] } {
  const swap: string[] = []
  const fill: string[] = []
  if (it.kind === 'sticker') {
    if (Array.isArray(it.swap)) for (const x of it.swap) if (isObj(x) && str(x.asset)) swap.push(str(x.asset))
    if (Array.isArray(it.assets)) for (const a of it.assets) if (str(a)) swap.push(str(a))
  }
  if (isObj(it.fill) && str(it.fill.asset)) fill.push(str(it.fill.asset))
  else if (typeof it.fill === 'string' && !['bg', 'ghost', 'glass'].includes(it.fill) && str(it.fill)) fill.push(str(it.fill))
  return { swap, fill }
}

/** 底里换底引用的素材名 */
export function v7BgAssets(bg: Raw): string[] {
  const out: string[] = []
  if (Array.isArray(bg.swap)) for (const x of bg.swap) if (isObj(x) && str(x.asset) && (x.kind === undefined || x.kind === 'asset')) out.push(str(x.asset))
  return out
}

/** 改名（抠好的贴纸另起名字）之后，元件里换图引用的名字跟着换 */
export function renameItemAssets(it: Raw, renamed: ReadonlyMap<string, string>): void {
  if (Array.isArray(it.swap)) it.swap = it.swap.map((x) => (isObj(x) && renamed.has(str(x.asset)) ? { ...x, asset: renamed.get(str(x.asset)) } : x))
  if (Array.isArray(it.assets)) it.assets = it.assets.map((a) => (renamed.has(str(a)) ? renamed.get(str(a)) : a))
}
