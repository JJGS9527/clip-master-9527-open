import { isEffectChainAsset, pictureFields, type Asset, type Clip } from '@kb/project-schema'
import type { MotionParamDef } from './motionParams'

type Source = Pick<Asset, 'kind' | 'path' | 'compoundRole'>
export function hasPictureControls(clip: Clip, asset?: Source | null): boolean {
  if (!clip.hasVideo || !asset || clip.element?.node || asset.path.startsWith('kb-caption:')) return false
  return asset.kind === 'video' || asset.kind === 'image' ||
    (asset.kind === 'compound' && !isEffectChainAsset(asset))
}
export function hasOpacityControl(clip: Clip, asset?: Source | null): boolean {
  return Boolean(clip.hasVideo && asset && asset.kind !== 'effect' && asset.kind !== 'transition' && !isEffectChainAsset(asset))
}
const range = (key: string, label: string, min: number, max: number, step: number, value: number): MotionParamDef =>
  ({key, label, type:'range', group:'transform', min, max, step, default:value})

export const subtitleNumberFields = [
  range('strokeWidth','描边粗细',0,1.5,0.01,0.12),
  range('bgOpacity','背景不透明度',0,1,0.01,0.72),
  range('letterSpacing','字距',0,2,0.005,0),
  range('lineHeight','行距',0.4,6,0.01,1.18),
  range('maxWidth','最大宽度',0.05,1,0.01,0.92),
  range('x','水平位置',0,1,0.005,0.5),
  range('secondScale','副行字号',0.05,4,0.01,0.7),
  range('secondGap','副行间距',0,4,0.01,0.35),
  range('accentScale','强调放大',0.2,5,0.01,1.25),
  range('rollDim','滚动变暗',0,1,0.01,0.78),
  range('rollBlur','滚动模糊',0,6,0.01,0.55),
  range('scale','字号比例',0.05,8,0.01,1),
  range('y','垂直位置',-0.5,1.5,0.005,0.86),
  range('subStartOpacity','入场最低不透明度',0,1,0.01,0),
  range('animSec','进场时长',0,20,0.01,0.35),
  range('outSec','退场时长',0,20,0.01,0.25)
]
const media = pictureFields.map(f => range(f.key, f.label, f.min, f.max, f.step, f.default))
const opacity = range('clipOpacity','片段不透明度',0,1,0.01,1)

export function visualControls(clip: Clip, asset?: Source | null): MotionParamDef[] {
  const specs = hasOpacityControl(clip, asset) ? [opacity] : []
  if (hasPictureControls(clip, asset)) specs.push(...media)
  if (asset?.kind === 'subtitle' || asset?.path.startsWith('kb-caption:')) specs.push(...subtitleNumberFields)
  return specs
}
