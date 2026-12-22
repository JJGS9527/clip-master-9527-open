import { CURSOR_FLEET_ID, allMotionAssets } from '@kb/preview-engine'
import { experimentalOffMessage, isExperimentalOn } from './experimental'

// 只过滤创作入口。预览和导出必须继续从完整注册表读已有工程。
export function enabledMotionAssets() {
  return allMotionAssets().filter((item) => item.id !== CURSOR_FLEET_ID)
}

export function motionCreationHint(id: string | undefined | null): string | undefined {
  if (id !== CURSOR_FLEET_ID) return undefined
  return motionDisabledHint(id) ?? '请打开已剪辑的工程，点击菜单栏「鼠标片头」，从当前时间线生成。'
}

export function motionDisabledHint(id: string | undefined | null): string | undefined {
  return id === CURSOR_FLEET_ID && !isExperimentalOn('cursorFleet') ? experimentalOffMessage('cursorFleet') : undefined
}
