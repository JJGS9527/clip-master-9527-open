import { z } from 'zod'

const reserved = new Set(['x', 'y', 'scale', 'rotate', 'intensity', 'speed', 'offset', 'follow', 'pose',
  'fadeIn', 'fadeOut', 'brightness', 'tint', 'constructor', 'prototype', ...Object.getOwnPropertyNames(Object.prototype)])
const key = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,47}$/).refine(k => !reserved.has(k), '参数名与系统控件冲突')
const common = { key, label: z.string().trim().min(1).max(64) }
const control = z.discriminatedUnion('type', [
  z.object({ ...common, type: z.literal('range'), min: z.number().finite(), max: z.number().finite(),
    step: z.number().finite().positive().default(.01), default: z.number().finite(), unit: z.string().max(12).optional() }),
  z.object({ ...common, type: z.literal('color'), default: z.string().regex(/^#[a-fA-F0-9]{6}$/) }),
  z.object({ ...common, type: z.literal('toggle'), default: z.boolean() }),
  z.object({ ...common, type: z.literal('text'), default: z.string().max(4096) })
])

/** One portable program per editable asset. Code is only consumed by an isolated graphics worker. */
export const graphicSchema = z.object({
  version: z.literal(1).default(1),
  mode: z.enum(['webgl2', 'three', 'canvas2d', 'glsl']),
  inputAssetId: z.string().max(180).optional(),
  inputStart: z.number().finite().nonnegative().optional(),
  source: z.string().trim().min(1).max(131072),
  controls: z.array(control).max(64).default([])
}).superRefine((spec, ctx) => {
  const seen = new Set<string>()
  spec.controls.forEach((c, index) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message, path: ['controls', index] })
    if (seen.has(c.key)) issue('重复参数 ' + c.key)
    seen.add(c.key)
    if (c.type === 'range' && (c.min >= c.max || c.default < c.min || c.default > c.max)) issue('请检查数值范围和默认值')
    if (spec.mode === 'glsl' && (c.type === 'text' || ['time', 'resolution', 'progress', 'frame', 'duration', 'fps', 'sourceImage'].includes(c.key)))
      issue('GLSL 只接受数值、开关、颜色，请避开内置变量名')
  })
})
export type Graphic = z.infer<typeof graphicSchema>
