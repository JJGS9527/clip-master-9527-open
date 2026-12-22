import { isEffectChainAsset, type Asset, type AssetKind } from '@kb/project-schema'

export const ASSET_KIND_LABEL: Record<AssetKind, string> = {
  video: '视频',
  audio: '音频',
  image: '图像',
  subtitle: '字幕',
  motion: '动效',
  effect: '视频效果',
  sticker: '贴纸',
  transition: '转场',
  compound: '复合片段'
}

/** 复合片段要区分「独立画面层」和「效果链」，其它素材直接用 kind 的名字。 */
export function assetKindLabel(asset: Asset): string {
  if (isEffectChainAsset(asset)) return '效果链'
  return ASSET_KIND_LABEL[asset.kind]
}

export const ASSET_FILTERS = [
  ['all', '全部'],
  ['video', '视频'],
  ['audio', '音频'],
  ['image', '图像'],
  ['subtitle', '字幕'],
  ['compound', '复合']
] as const
