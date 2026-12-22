export type AspectPreset = {
  id: string
  label: string
  width: number
  height: number
}

export const ASPECT_PRESETS: AspectPreset[] = [
  { id: '16x9', label: '16:9', width: 1920, height: 1080 },
  { id: '9x16', label: '9:16', width: 1080, height: 1920 },
  { id: '1x1', label: '1:1', width: 1080, height: 1080 },
  { id: '4x5', label: '4:5', width: 1080, height: 1350 },
  { id: '3x4', label: '3:4', width: 1080, height: 1440 },
  { id: '4x3', label: '4:3', width: 1440, height: 1080 }
]

export function aspectKey(width: number, height: number): string {
  return `${width}x${height}`
}

/**
 * 语义名 → 上面那张表的 id。
 *
 * 给 AI 用的：模型说得出「竖屏」「16:9」，但记不住也不该记 `9x16` 这种内部 id。
 * 映射放在这里而不是另起一张表 —— 比例和分辨率的**真源只有 `ASPECT_PRESETS`**，
 * 再复制一份迟早会分叉（改了一处忘另一处，表现是 AI 改出来的画幅和界面下拉里的不一样）。
 */
export const ASPECT_ALIASES = {
  portrait: '9x16',
  landscape: '16x9',
  square: '1x1',
  'portrait-4-5': '4x5',
  'landscape-4-3': '4x3'
} as const

export type AspectAlias = keyof typeof ASPECT_ALIASES

/**
 * 按语义名 + 可选的短边清晰度算出宽高。
 *
 * 表里的预设短边都是 1080，所以不传 `shortSide` 就直接用表里的值。
 * 传了就等比缩放 —— **短边**是清晰度的锚：竖屏 1080 指宽 1080（高 1920），
 * 按长边算会让竖屏 1080p 变成 608×1080，比用户预期低一档。
 *
 * 结果交给调用方过 `normalizeFrameSize` 收成偶数（导出走 yuv420p，奇数尺寸 ffmpeg 直接拒）。
 */
export function sizeForAspectAlias(alias: AspectAlias, shortSide?: number): { width: number; height: number } | undefined {
  const preset = ASPECT_PRESETS.find((item) => item.id === ASPECT_ALIASES[alias])
  if (!preset) return undefined
  const base = Math.round(shortSide ?? 0)
  if (!base || base <= 0) return { width: preset.width, height: preset.height }
  const presetShort = Math.min(preset.width, preset.height)
  const scale = Math.max(64, base) / presetShort
  return { width: Math.round(preset.width * scale), height: Math.round(preset.height * scale) }
}

/** 一眼看出竖屏还是横屏，给日志和给模型的回报用。 */
export function describeAspect(width: number, height: number): string {
  if (width === height) return '方形'
  return height > width ? '竖屏' : '横屏'
}

export function presetFromKey(key: string): AspectPreset | undefined {
  return ASPECT_PRESETS.find((item) => aspectKey(item.width, item.height) === key)
}

export const ASPECT_AUTO = 'auto'

export function fitRect(
  boxW: number,
  boxH: number,
  aspect: number
): { x: number; y: number; w: number; h: number } {
  let w = boxW
  let h = boxW / aspect
  if (h > boxH) {
    h = boxH
    w = boxH * aspect
  }
  return { x: (boxW - w) / 2, y: (boxH - h) / 2, w, h }
}

export function containRect(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number
): { x: number; y: number; w: number; h: number } {
  if (srcW <= 0 || srcH <= 0) return { x: 0, y: 0, w: dstW, h: dstH }
  const scale = Math.min(dstW / srcW, dstH / srcH)
  const w = srcW * scale
  const h = srcH * scale
  return { x: (dstW - w) / 2, y: (dstH - h) / 2, w, h }
}
