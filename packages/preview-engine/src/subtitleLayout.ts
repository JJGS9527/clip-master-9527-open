/**
 * 字幕的版面口径（字号比例、占的那一条），和 engine.ts 的 paintSubtitleText 共用。
 * 单独一个文件：要知道「字幕占了画面哪一截」的地方（Vox2 场景的安全区）不用把整个预览引擎拉进来，自检也能直接测。
 */

/** Caption slot near the start of the lower third, clear of short-video UI. */
export const PORTRAIT_CAPTION_TOP = 0.582
export const PORTRAIT_CAPTION_BOTTOM = 0.682
/** 9:16 竖屏短视频：字幕放在离底部约 1/3 高的位置（底部留给平台按钮）。3:4、4:5、1:1 及更宽的都是底部字幕 */
export const isShortVideoPortrait = (aspect: number): boolean => aspect < 0.67
export const DEPTH_PUSH_CAPTION_RANGE = [.75, .854] as const
// A directed top push keeps its speaker under the evidence. Give the
// moving chin a little more room than the static split, but keep the
// old band for saved timelines which do not opt into this treatment.
export const depthCaptionRange = (nativeReading=false):readonly [number,number] =>
  nativeReading ? [.66,.764] : DEPTH_PUSH_CAPTION_RANGE

export function editorCaptionRange(aspect: number): readonly [number, number] {
  if (isShortVideoPortrait(aspect)) return [PORTRAIT_CAPTION_TOP, PORTRAIT_CAPTION_BOTTOM]
  return aspect < 1 ? [.882, .946] : [.875, .951]
}

export function editorCaptionStyle(
  params: Record<string, unknown>, text: string, width: number, height: number,
  range = editorCaptionRange(width / height)
): { x: number; y: number; maxWidth: number; scale: number; align: 'center' } {
  const [top, bottom] = range
  const y = (top + bottom) / 2
  const maxWidth = Math.min(0.84, Math.max(0.30, Number(params.maxWidth) || 0.84))
  let scale = Math.min(0.92, Math.max(0.25, Number(params.scale) || 0.92))
  const room = bottom - top - (isShortVideoPortrait(width / height) ? .020 : .010)
  while (scale > 0.25) {
    const band = subtitleBand({ ...params, y, maxWidth, scale }, text, width, height)
    if (band.bottom - band.top <= room) break
    scale = Math.max(0.25, scale - 0.025)
  }
  return { x: 0.5, y, maxWidth, scale, align: 'center' }
}

export function depthPushPortraitCaptionStyle(params: Record<string, unknown>, text: string, width: number, height: number, nativeReading=false) {
  const scale = Math.min(.77, Number(params.scale) || .77)
  return editorCaptionStyle({ ...params, maxWidth: .82, scale }, text, width, height, depthCaptionRange(nativeReading))
}

/** 字幕字号占画面高的比例（再乘 scale） */
export function subtitleFontRatio(style: string): number {
  return style === 'pop'
    ? 0.072
    : style === 'block'
      ? 0.056
      : style === 'minimal'
        ? 0.036
        : style === 'gradient' || style === 'neon'
          ? 0.062
          : 0.046
}

/**
 * 一条字幕在画面里大概占的那一条（画面高的比例，上沿 / 下沿）。
 * 和 paintSubtitleText 同一套参数：中心线 y（默认 0.86）、样式字号、scale、行高、最大宽（按字数估折几行）、第二行；
 * 带底条 / 底块 / 卡片的样式加上下内边距，其余的给描边和阴影留一点。进场动画的位移不算（只有几帧）。
 */
export function subtitleBand(
  params: Record<string, unknown> | undefined,
  text: string,
  width: number,
  height: number
): { top: number; bottom: number } {
  const p = params ?? {}
  const num = (key: string, fallback: number): number => {
    const raw = p[key]
    const value = Number(raw)
    return raw === undefined || raw === null || raw === '' || !Number.isFinite(value) ? fallback : value
  }
  const style = typeof p.style === 'string' && p.style ? p.style : 'default'
  const scale = Math.max(0.2, num('scale', 1))
  const y = Math.min(1, Math.max(0.02, num('y', 0.86)))
  const H = Math.max(1, height)
  const fontPx = Math.max(10, H * subtitleFontRatio(style) * scale)
  const lineH = fontPx * Math.min(3, Math.max(0.8, num('lineHeight', 1.18)))
  const maxW = Math.min(1, Math.max(0.2, num('maxWidth', 0.92))) * Math.max(1, width)
  let units = 0
  for (const ch of String(text ?? '')) units += /[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(ch) ? 1 : 0.55
  const lines = Math.max(1, Math.ceil((units * fontPx) / maxW))
  const second =
    typeof p.secondText === 'string' && p.secondText.trim() ? lineH * Math.min(1.6, Math.max(0.35, num('secondScale', 0.7))) : 0
  const boxed = style === 'bar' || style === 'block' || style === 'card' || style === 'box'
  const pad = fontPx * (boxed ? 0.42 : 0.16)
  const half = (lines * lineH + second) / 2 + pad
  return { top: Math.max(0, y - half / H), bottom: Math.min(1, y + half / H) }
}
