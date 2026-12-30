import { z } from 'zod'

/** Media placement is clip-local. Never share values via an asset or a packaging preset. */
export const pictureFields = [
  { key: 'pictureX', label: '水平位移', effect: 'x', min: -2, max: 2, step: 0.001, default: 0 },
  { key: 'pictureY', label: '垂直位移', effect: 'y', min: -2, max: 2, step: 0.001, default: 0 },
  { key: 'pictureScale', label: '缩放', effect: 'scale', min: 0.01, max: 8, step: 0.01, default: 1 },
  { key: 'pictureScaleX', label: '横向缩放', effect: 'scaleX', min: 0.01, max: 8, step: 0.01, default: 1 },
  { key: 'pictureScaleY', label: '纵向缩放', effect: 'scaleY', min: 0.01, max: 8, step: 0.01, default: 1 },
  { key: 'pictureRotate', label: '旋转', effect: 'rotate', min: -3600, max: 3600, step: 0.1, default: 0 }
] as const
export type PictureKey = typeof pictureFields[number]['key']
export const pictureSchema = z.object(Object.fromEntries(pictureFields.map(field => [
  field.key, z.number().finite().min(field.min).max(field.max).optional()
])) as Record<PictureKey, z.ZodOptional<z.ZodNumber>>)
