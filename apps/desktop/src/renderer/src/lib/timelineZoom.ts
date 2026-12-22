/**
 * 时间线缩放（pixelsPerFrame，每帧多少像素）的取值范围。只此一份。
 *
 * 以前 store 夹在 0.2~24、时间线组件的滑块按 0.02~24 映射，两边对不上：
 * 滑块拖到最左算出 0.02，被 store 夹回 0.2，受控滑块立刻弹回三分之一处（左边一截全是死区）；
 * 「适应时间线」算出来的值同样被夹住，长时间线（30fps 下约 3 分钟以上）怎么点都铺不满一屏。
 *
 * - `TIMELINE_ZOOM_MIN`：绝对下限。要够小，几个小时的时间线也能整条塞进一屏。
 * - `TIMELINE_ZOOM_SLIDER_MIN`：滑块最左端的常规值。时间线很长、适应缩放比它还小时，
 *   滑块最左端就跟着降到「适应缩放」，保证拖到底一定能看到全部片段（见 Timeline.tsx）。
 */
export const TIMELINE_ZOOM_MIN = 0.001
export const TIMELINE_ZOOM_MAX = 24
export const TIMELINE_ZOOM_SLIDER_MIN = 0.02

export function clampTimelineZoom(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return TIMELINE_ZOOM_MIN
  return Math.min(TIMELINE_ZOOM_MAX, Math.max(TIMELINE_ZOOM_MIN, value))
}
