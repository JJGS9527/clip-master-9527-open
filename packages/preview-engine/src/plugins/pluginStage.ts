/**
 * Canvas2D 管线里的「插件着色器」阶段。
 *
 * 插件效果只有 GL 实现，没有 Canvas2D 版本。引擎能整串走 GL 的时候（这一层只挂了插件效果）
 * 直接走 GlStage 快路径；走不了的时候（和内置效果混在一起、多轮效果链、动效 / 贴纸层、
 * 效果面板的缩略图），`blitWithEffects` 在逐像素阶段之后调到这里：
 * 把 work 上这一层绘制框里的画面拷出来，交给一个单独的 GlStage 跑插件着色器，再画回原位。
 *
 * 执行位置固定在「内置逐像素效果（applyPixels）之后、裁剪和遮罩之前」。和内置效果叠在
 * 同一层时引擎会强制走这条路（见 engine.ts tryPaintVisualGl），所以两条路径的执行顺序一致。
 *
 * 拿不到 WebGL2 时原样通过（画面不变），并记一次警告。
 */

import { setPluginShaderStage, type AppliedEffect, type DrawBox } from '../effects'
import { GlStage, type GlEffectItem } from '../gl/glStage'
import type { MotionValues } from '../motionParams'
import { previewLog } from '../previewLog'

let stage: GlStage | null = null
let region: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null
let installed = false

function regionCanvas(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (!region) {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) return null
    region = { canvas, ctx }
  }
  if (region.canvas.width !== width || region.canvas.height !== height) {
    region.canvas.width = width
    region.canvas.height = height
  } else {
    region.ctx.setTransform(1, 0, 0, 1, 0, 0)
    region.ctx.globalAlpha = 1
    region.ctx.globalCompositeOperation = 'source-over'
    region.ctx.filter = 'none'
    region.ctx.clearRect(0, 0, width, height)
  }
  return region
}

function runPluginShaders(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  effects: readonly AppliedEffect[],
  values: (item: AppliedEffect) => MotionValues
): void {
  if (!effects.length) return
  const width = Math.max(1, Math.round(box.w))
  const height = Math.max(1, Math.round(box.h))
  if (width < 2 || height < 2) return
  const items: GlEffectItem[] = effects.map((item) => ({
    id: item.id,
    values: values(item),
    progress: item.progress ?? 0,
    time: item.time ?? 0,
    duration: item.duration,
    frameSec: item.frameSec,
    winStart: item.winStart,
    winEnd: item.winEnd
  }))
  stage ??= new GlStage()
  if (!stage.canHandle(items)) {
    previewLog.warnOnce(
      `plugin-stage-missing:${items.map((item) => item.id).join(',')}`,
      'plugin',
      '插件效果的着色器没有登记（插件被禁用或加载失败），画面原样通过',
      { 效果: items.map((item) => item.id) }
    )
    return
  }
  const scratch = regionCanvas(width, height)
  if (!scratch) return
  // 源矩形伸出 work 画布的部分按规范裁掉，目标里对应的位置留透明：和全 GL 路径的绘制框一致
  scratch.ctx.drawImage(work, box.x, box.y, box.w, box.h, 0, 0, width, height)
  const out = stage.render(scratch.canvas, width, height, width, height, items, {
    canvasWidth: work.width,
    canvasHeight: work.height,
    boxX: box.x,
    boxY: box.y
  })
  if (!out) {
    previewLog.warnOnce('plugin-stage-gl', 'plugin', '插件效果这一帧没能在 GPU 上运行（拿不到 WebGL2 或着色器出错），画面原样通过', {
      效果: items.map((item) => item.id)
    })
    return
  }
  const x0 = Math.floor(box.x)
  const y0 = Math.floor(box.y)
  workCtx.save()
  workCtx.setTransform(1, 0, 0, 1, 0, 0)
  workCtx.globalAlpha = 1
  workCtx.globalCompositeOperation = 'source-over'
  workCtx.filter = 'none'
  // 插件可能改 alpha：先把绘制框整块清掉再画回，不能叠在旧像素上
  workCtx.clearRect(x0, y0, Math.ceil(box.x + box.w) - x0, Math.ceil(box.y + box.h) - y0)
  workCtx.drawImage(out.canvas, out.sx, out.sy, out.sw, out.sh, box.x, box.y, box.w, box.h)
  workCtx.restore()
  previewLog.count('plugin.shaderStage')
}

/** 第一次登记插件效果时装上（不在模块加载时装：effects.ts 和这里互相引用，加载顺序不保证） */
export function installPluginShaderStage(): void {
  if (installed) return
  installed = true
  setPluginShaderStage(runPluginShaders)
}

/** 诊断：插件着色器阶段的 GL 状态 */
export function pluginStageSnapshot(): Record<string, unknown> | null {
  return stage ? stage.snapshot() : null
}
