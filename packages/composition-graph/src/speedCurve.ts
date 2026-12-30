/**
 * 变速曲线：给「变速」效果片段用。
 * - 曲线是一串 { t, v } 点，t 是效果片段内的进度（0~1），v 是速度倍数（1 = 原速）
 * - 画面取帧 = 原素材帧 + ∫(v-1)dt，所以 v>1 会往前多取（快进），v<1 会少取（慢放）
 */

import { schemaWarnOnce } from '@kb/project-schema'

const CAT = 'graph:speed'

/**
 * 变速曲线速度倍数 v 的允许范围 —— **全工程只有这一份**。
 *
 * 自定义曲线解析、整体强度缩放后的夹紧、属性面板曲线编辑器的纵轴、导出 atempo 的倍率夹紧
 * 都读这两个常量。以前四处各写各的（曲线 0.1~6、编辑器 0.1~4、预览 0.25~4、导出 0.25~4），
 * 结果是「画到 6× 播出来只有 4×、导出音频又和画面对不上」。
 *
 * 上限 100×：延时摄影式的快进（一段几分钟的素材几秒过完）要的就是这个量级。
 * 下限 0.05×：再慢就和定格没区别了，而且 ∫(v-1)dt 的积分表要按帧走，太小的 v 只会放大取整误差。
 * 预览播放元素自己的倍率上限是浏览器的 16×，超过的部分由引擎改成逐帧 seek（见 engine.ts 的 seekDrive）。
 */
export const SPEED_V_MIN = 0.05
export const SPEED_V_MAX = 100

/** 「整体强度」amount 的范围（在对数域缩放偏离 1× 的量，见 resolveSpeedCurve）。默认 1 = 曲线原值 */
export const SPEED_AMOUNT_MIN = 0.1
export const SPEED_AMOUNT_MAX = 3

/**
 * 倒放倍率 rate 的范围。上限 16 = 浏览器 `playbackRate` 的上限：
 * `<video>` 路径上倒放要让元素以 rate 推进，再往上元素就只能逐帧 seek 了，倒放本来就够抖。
 */
export const REVERSE_RATE_MIN = 0.1
export const REVERSE_RATE_MAX = 16

/**
 * 速度倍数夹到 SPEED_V_MIN ~ SPEED_V_MAX。
 * 0 和负数照旧夹到下限（和以前夹到 0.1 一个意思：接近定格），NaN 按 1× 处理，不让它污染积分表。
 */
export function clampSpeedV(v: number): number {
  if (Number.isNaN(v)) return 1
  return Math.min(SPEED_V_MAX, Math.max(SPEED_V_MIN, v))
}

export type SpeedPoint = { t: number; v: number }
export type SpeedPreset = { id: string; label: string; points: SpeedPoint[]; smooth?: number }

/** S 形多点曲线（平滑加速：慢 → 快） */
const S_TO_FAST: SpeedPoint[] = [
  { t: 0, v: 0.5 },
  { t: 0.12, v: 0.58 },
  { t: 0.28, v: 0.78 },
  { t: 0.5, v: 1.2 },
  { t: 0.72, v: 1.62 },
  { t: 0.88, v: 1.88 },
  { t: 1, v: 2 }
]

/** S 形多点曲线（平滑减速：快 → 慢） */
const S_TO_SLOW: SpeedPoint[] = [
  { t: 0, v: 2 },
  { t: 0.12, v: 1.88 },
  { t: 0.28, v: 1.62 },
  { t: 0.5, v: 1.2 },
  { t: 0.72, v: 0.78 },
  { t: 0.88, v: 0.58 },
  { t: 1, v: 0.5 }
]

export const SPEED_PRESETS: SpeedPreset[] = [
  { id: 'const15', label: '匀速 1.5×', points: [{ t: 0, v: 1.5 }, { t: 1, v: 1.5 }] },
  { id: 'const2', label: '匀速 2×（快进）', points: [{ t: 0, v: 2 }, { t: 1, v: 2 }] },
  { id: 'const3', label: '匀速 3×（很快）', points: [{ t: 0, v: 3 }, { t: 1, v: 3 }] },
  /**
   * 高倍恒速（4× 起）。注意素材余量：90 帧的效果片段在 10× 下要吃掉 900 帧源素材，
   * 源不够长时后半段会停在最后一帧（getLayersAtFrame 会记 speed-exhausted 警告）。
   * 超过 16× 的段落预览走逐帧 seek（画面会跳帧但不会往回拽），导出逐帧精确。
   */
  { id: 'const4', label: '匀速 4×', points: [{ t: 0, v: 4 }, { t: 1, v: 4 }] },
  { id: 'const5', label: '匀速 5×', points: [{ t: 0, v: 5 }, { t: 1, v: 5 }] },
  { id: 'const8', label: '匀速 8×（快进跳过）', points: [{ t: 0, v: 8 }, { t: 1, v: 8 }] },
  { id: 'const10', label: '匀速 10×（延时感）', points: [{ t: 0, v: 10 }, { t: 1, v: 10 }] },
  { id: 'const16', label: '匀速 16×', points: [{ t: 0, v: 16 }, { t: 1, v: 16 }] },
  { id: 'const20', label: '匀速 20×（延时摄影）', points: [{ t: 0, v: 20 }, { t: 1, v: 20 }] },
  { id: 'const50', label: '匀速 50×（超快进）', points: [{ t: 0, v: 50 }, { t: 1, v: 50 }] },
  { id: 'const100', label: '匀速 100×（极速延时）', points: [{ t: 0, v: 100 }, { t: 1, v: 100 }] },
  { id: 'const05', label: '匀速 0.5×（慢动作）', points: [{ t: 0, v: 0.5 }, { t: 1, v: 0.5 }] },
  { id: 'const02', label: '匀速 0.2×（极慢特写）', points: [{ t: 0, v: 0.2 }, { t: 1, v: 0.2 }] },
  { id: 'smoothFast', label: '曲线加速（平滑 慢→快）', points: S_TO_FAST, smooth: 0.85 },
  { id: 'smoothSlow', label: '曲线减速（平滑 快→慢）', points: S_TO_SLOW, smooth: 0.85 },
  { id: 'slowFast', label: '直线 慢 → 快', points: [{ t: 0, v: 0.5 }, { t: 1, v: 2 }] },
  { id: 'fastSlow', label: '直线 快 → 慢', points: [{ t: 0, v: 2 }, { t: 1, v: 0.5 }] },
  {
    id: 'hero',
    label: '曲线 英雄登场（快→极慢→回速）',
    points: [
      { t: 0, v: 1.6 },
      { t: 0.18, v: 1.25 },
      { t: 0.4, v: 0.45 },
      { t: 0.6, v: 0.2 },
      { t: 0.8, v: 0.55 },
      { t: 1, v: 1.4 }
    ],
    smooth: 0.85
  },
  {
    id: 'punch',
    label: '曲线 冲刺回落（正常→2.6×→正常）',
    points: [
      { t: 0, v: 1 },
      { t: 0.18, v: 1.9 },
      { t: 0.32, v: 2.6 },
      { t: 0.55, v: 1.5 },
      { t: 0.78, v: 1.08 },
      { t: 1, v: 1 }
    ],
    smooth: 0.8
  },
  {
    id: 'wave',
    label: '曲线 波浪变速（快慢交替）',
    points: [
      { t: 0, v: 1 },
      { t: 0.2, v: 1.8 },
      { t: 0.4, v: 0.6 },
      { t: 0.6, v: 1.6 },
      { t: 0.8, v: 0.5 },
      { t: 1, v: 1 }
    ],
    smooth: 0.9
  },
  {
    id: 'vShape',
    label: '曲线 V 形（快→极慢→快）',
    points: [
      { t: 0, v: 2.2 },
      { t: 0.2, v: 1.2 },
      { t: 0.4, v: 0.35 },
      { t: 0.6, v: 0.35 },
      { t: 0.8, v: 1.2 },
      { t: 1, v: 2.2 }
    ],
    smooth: 0.9
  },
  {
    id: 'flashback',
    label: '曲线 闪回（快进→慢放停留）',
    points: [
      { t: 0, v: 2.6 },
      { t: 0.3, v: 1.5 },
      { t: 0.55, v: 0.55 },
      { t: 0.75, v: 0.35 },
      { t: 1, v: 0.4 }
    ],
    smooth: 0.85
  },
  {
    id: 'step3',
    label: '阶梯三段（正常→慢→快）',
    points: [
      { t: 0, v: 1 },
      { t: 0.3, v: 1 },
      { t: 0.32, v: 0.4 },
      { t: 0.6, v: 0.4 },
      { t: 0.62, v: 2 },
      { t: 1, v: 2 }
    ],
    smooth: 0.25
  },
  {
    id: 'rampHold',
    label: '曲线 慢放停留（快入→停→冲出）',
    points: [
      { t: 0, v: 1 },
      { t: 0.14, v: 0.32 },
      { t: 0.68, v: 0.3 },
      { t: 0.86, v: 1.5 },
      { t: 1, v: 1 }
    ],
    smooth: 0.85
  },
  {
    id: 'midSlow',
    label: '两头快中间慢（停留）',
    points: [{ t: 0, v: 1.6 }, { t: 0.5, v: 0.4 }, { t: 1, v: 1.6 }],
    smooth: 0.9
  },
  {
    id: 'midFast',
    label: '两头慢中间快（跳过）',
    points: [{ t: 0, v: 0.6 }, { t: 0.5, v: 2.2 }, { t: 1, v: 0.6 }],
    smooth: 0.9
  },
  {
    id: 'breathe',
    label: '慢→正常→慢（呼吸）',
    points: [{ t: 0, v: 0.5 }, { t: 0.5, v: 1 }, { t: 1, v: 0.5 }],
    smooth: 0.9
  },
  {
    id: 'spurt',
    label: '冲刺（正常→2.4×→正常）',
    points: [{ t: 0, v: 1 }, { t: 0.6, v: 2.4 }, { t: 1, v: 1 }],
    smooth: 0.8
  }
]

const FALLBACK: SpeedPoint[] = [
  { t: 0, v: 1 },
  { t: 1, v: 1 }
]

export function speedPresetPoints(id: string): SpeedPoint[] {
  const preset = SPEED_PRESETS.find((item) => item.id === id)
  if (!preset) {
    // 回退曲线是恒定 1×，也就是「一点变速效果都没有」。这个必须能查到。
    schemaWarnOnce(`speed-preset:${id}`, CAT, '变速预设 id 不存在，回退成恒定 1×（等于不变速）', {
      preset: id,
      可用预设: SPEED_PRESETS.map((item) => item.id)
    })
    return FALLBACK.map((point) => ({ ...point }))
  }
  return preset.points.map((point) => ({ ...point }))
}

export function speedPresetSmooth(id: string): number {
  const preset = SPEED_PRESETS.find((item) => item.id === id)
  return preset?.smooth ?? 0
}

/** 解析曲线文本（JSON：[[t,v],…] 或 [{t,v},…]），失败返回 null */
export function parseSpeedCurve(raw: unknown): SpeedPoint[] | null {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text) {
    // 属性面板里填了非字符串（比如数字）也算没填，会静默走预设
    if (raw !== undefined && raw !== null && typeof raw !== 'string') {
      schemaWarnOnce(`curve-type:${typeof raw}`, CAT, '自定义变速曲线不是字符串，已忽略并改用预设', {
        类型: typeof raw
      })
    }
    return null
  }
  // 自定义曲线写错时会静默退回预设，用户只会看到「我改的曲线没生效」
  const key = `curve:${text.slice(0, 80)}`
  try {
    const parsed = JSON.parse(text) as unknown
    if (!Array.isArray(parsed)) {
      schemaWarnOnce(key, CAT, '自定义变速曲线不是数组，已忽略并改用预设', { 曲线文本: text.slice(0, 200) })
      return null
    }
    const points: SpeedPoint[] = []
    let skipped = 0
    for (const item of parsed) {
      if (Array.isArray(item) && item.length >= 2) {
        const t = Number(item[0])
        const v = Number(item[1])
        if (Number.isFinite(t) && Number.isFinite(v)) points.push({ t, v })
        else skipped += 1
      } else if (item && typeof item === 'object') {
        const t = Number((item as { t?: unknown }).t)
        const v = Number((item as { v?: unknown }).v)
        if (Number.isFinite(t) && Number.isFinite(v)) points.push({ t, v })
        else skipped += 1
      } else {
        skipped += 1
      }
    }
    if (skipped) {
      schemaWarnOnce(`${key}|skip`, CAT, `自定义变速曲线里有 ${skipped} 个点格式不对，已跳过`, {
        曲线文本: text.slice(0, 200),
        有效点数: points.length
      })
    }
    if (points.length < 2) {
      schemaWarnOnce(`${key}|few`, CAT, '自定义变速曲线不足 2 个点，已忽略并改用预设', {
        曲线文本: text.slice(0, 200),
        有效点数: points.length,
        格式: `[[t,v],…] 或 [{t,v},…]，t 是 0~1 的进度，v 是速度倍数（${SPEED_V_MIN}~${SPEED_V_MAX}）`
      })
      return null
    }
    points.sort((a, b) => a.t - b.t)
    const clamped = points.map((point) => ({
      t: Math.min(1, Math.max(0, point.t)),
      v: clampSpeedV(point.v)
    }))
    const outOfRange = points.filter(
      (point, index) => point.t !== clamped[index]?.t || point.v !== clamped[index]?.v
    )
    if (outOfRange.length) {
      // 速度被夹到 SPEED_V_MIN~SPEED_V_MAX、进度被夹到 0~1，曲线形状会和填的不一样
      schemaWarnOnce(`${key}|clamp`, CAT, `自定义变速曲线有 ${outOfRange.length} 个点超出范围，已夹紧`, {
        曲线文本: text.slice(0, 200),
        范围: `t 限 0~1，v 限 ${SPEED_V_MIN}~${SPEED_V_MAX}`,
        越界点: outOfRange.slice(0, 6).map((point) => `t=${point.t},v=${point.v}`)
      })
    }
    return clamped
  } catch (error) {
    schemaWarnOnce(key, CAT, '自定义变速曲线 JSON 解析失败，已忽略并改用预设', {
      曲线文本: text.slice(0, 200),
      错误: error instanceof Error ? error.message : String(error)
    })
    return null
  }
}

/**
 * 效果参数（preset / curve / smooth / amount）→ 实际曲线：自定义 curve 优先，否则用预设。
 *
 * amount（整体强度，1 = 曲线原值）：在对数域里缩放每个点「偏离 1 倍速」的量 ——
 * 2 倍速在强度 0.5 下变成 √2 倍速、0.5 倍速变成 0.71 倍速，强度 2 则加倍偏离；1 倍速的点不动。
 * 原来面板上有这个滑块、渲染时哪儿都不读。默认 1 原样返回，没动过的工程不变。
 * 上限从 2 放到 SPEED_AMOUNT_MAX（3）：配合高倍预设（例如 10× 在强度 2 下就是 100×），
 * 原来 0.1~2 之内的值算出来和以前完全一样，只是缩放后的夹紧范围跟着放宽到 SPEED_V_MIN~SPEED_V_MAX。
 * 引擎取帧、音频、属性面板画的曲线都走这里，三者始终一致。
 *
 * 为什么没有再加一个「整条曲线乘 N 倍」的参数：属性面板里手拖曲线时，画出来的点已经乘过
 * 所有缩放，存回 curve 后只把 amount 归 1（Inspector 的 SpeedCurveEditor onChange）。
 * 多一个乘数而不在那里同步归 1，拖一下曲线就会被乘两遍。要加得两处一起改。
 */
export function resolveSpeedCurve(params: Record<string, unknown> | null | undefined): {
  points: SpeedPoint[]
  smooth: number
} {
  const custom = parseSpeedCurve(params?.curve)
  const preset = typeof params?.preset === 'string' ? params.preset : 'const2'
  const smoothParam = typeof params?.smooth === 'number' ? params.smooth : null
  const smooth =
    smoothParam !== null ? Math.min(1, Math.max(0, smoothParam)) : custom ? 0.6 : speedPresetSmooth(preset)
  const base = custom ?? speedPresetPoints(preset)
  const raw = typeof params?.amount === 'number' && Number.isFinite(params.amount) ? params.amount : 1
  const amount = Math.min(SPEED_AMOUNT_MAX, Math.max(SPEED_AMOUNT_MIN, raw))
  if (Math.abs(amount - 1) < 1e-6) return { points: base, smooth }
  return {
    // 夹到和自定义曲线一样的 SPEED_V_MIN~SPEED_V_MAX 倍速
    points: base.map((point) => ({ ...point, v: clampSpeedV(Math.exp(Math.log(Math.max(1e-3, point.v)) * amount)) })),
    smooth
  }
}

/** 兼容旧调用：只要曲线点 */
export function resolveSpeedPoints(params: Record<string, unknown> | null | undefined): SpeedPoint[] {
  return resolveSpeedCurve(params).points
}

/** 某个进度处的速度倍数（smooth=0 线性；smooth>0 用 smoothstep 平滑过渡 = 曲线变速） */
export function speedAt(points: SpeedPoint[], t: number, smooth = 0): number {
  if (points.length === 0) return 1
  const first = points[0] as SpeedPoint
  const last = points[points.length - 1] as SpeedPoint
  if (t <= first.t) return first.v
  if (t >= last.t) return last.v
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i] as SpeedPoint
    const b = points[i + 1] as SpeedPoint
    if (t >= a.t && t <= b.t) {
      const span = b.t - a.t
      let k = span <= 0.000001 ? 0 : (t - a.t) / span
      if (smooth > 0.001) {
        const eased = k * k * (3 - 2 * k)
        k = k + (eased - k) * smooth
      }
      return a.v + (b.v - a.v) * k
    }
  }
  return last.v
}

/** 结果缓存：同一份曲线 + 同一时长不必重复积分 */
const extraCache = new Map<string, { key: string; table: Float64Array }>()

function curveKey(points: SpeedPoint[], totalFrames: number, smooth: number): string {
  // Rounding any component here makes adjacent curves reuse the wrong integral on long clips.
  const shape = points.map((point) => `${point.t}:${point.v}`).join(',')
  return `${totalFrames}|${smooth}|${shape}`
}

/**
 * 从效果片段开头到 elapsed 帧，累计多走的帧数 ∫(v-1)dt（逐帧积分，带缓存）。
 * 返回值单位是「源素材帧」，加到原取帧上即可实现变速。
 */
export function speedExtraFrames(
  points: SpeedPoint[],
  elapsed: number,
  totalFrames: number,
  smooth = 0
): number {
  const total = Math.max(1, Math.round(totalFrames))
  const index = Math.min(total, Math.max(0, elapsed))
  if (points.length === 0) return 0
  if (points.length === 2 && points[0]!.v === points[1]!.v) return index * (points[0]!.v - 1)
  const key = curveKey(points, total, smooth)
  let entry = extraCache.get(key)
  if (!entry) {
    const table = new Float64Array(total + 1)
    let acc = 0
    for (let i = 1; i <= total; i += 1) {
      const tMid = (i - 0.5) / total
      acc += speedAt(points, tMid, smooth) - 1
      table[i] = acc
    }
    entry = { key, table }
    extraCache.set(key, entry)
    if (extraCache.size > 64) {
      const oldest = extraCache.keys().next().value
      if (oldest !== undefined) extraCache.delete(oldest)
    }
  }
  const lower = Math.floor(index)
  const upper = Math.min(total, lower + 1)
  const k = index - lower
  const a = entry.table[lower] ?? 0
  const b = entry.table[upper] ?? a
  return a + (b - a) * k
}
