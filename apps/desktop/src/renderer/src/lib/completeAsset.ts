import type { Asset } from '@kb/project-schema'
import { uiAction, uiDebug, uiWarn, uiFail } from './uiLog'

function framesFromSeconds(seconds: number, fps: number): number {
  return Math.max(1, Math.round(Math.max(0, seconds) * fps))
}

function loadMetadata(asset: Asset): Promise<{ duration: number; width?: number; height?: number }> {
  return new Promise((resolve, reject) => {
    const el = document.createElement(asset.kind === 'audio' ? 'audio' : 'video')
    const timer = window.setTimeout(() => {
      cleanup()
      reject(new Error('读取素材超时'))
    }, 8000)
    const cleanup = (): void => {
      window.clearTimeout(timer)
      el.removeAttribute('src')
      el.load()
    }
    el.preload = 'metadata'
    el.crossOrigin = 'anonymous'
    el.onloadedmetadata = () => {
      const duration = Number(el.duration)
      const width = el instanceof HTMLVideoElement && el.videoWidth > 0 ? el.videoWidth : undefined
      const height = el instanceof HTMLVideoElement && el.videoHeight > 0 ? el.videoHeight : undefined
      cleanup()
      if (!Number.isFinite(duration) || duration <= 0) {
        reject(new Error('无法读取时长'))
        return
      }
      resolve({ duration, width, height })
    }
    el.onerror = () => {
      cleanup()
      reject(new Error(`无法解码：${asset.name}`))
    }
    el.src = window.desktop.toMediaUrl(asset.path)
  })
}

export async function completeAsset(asset: Asset, fps: number, validate = false): Promise<Asset> {
  if (asset.kind !== 'video' && asset.kind !== 'audio') return asset
  const needsDuration = asset.durationSec <= 0.05
  const needsSize = asset.kind === 'video' && (!asset.width || !asset.height)
  if (!needsDuration && !needsSize) return asset
  // 走到这里说明主进程的 ffprobe 没读全，要靠浏览器解码兜一次
  uiDebug('asset', '素材信息不全，用浏览器补读', {
    name: asset.name,
    kind: asset.kind,
    缺时长: needsDuration,
    缺尺寸: needsSize,
    当前时长秒: asset.durationSec
  })
  try {
    const meta = await loadMetadata(asset)
    const next = {
      ...asset,
      durationSec: needsDuration ? meta.duration : asset.durationSec,
      durationFrames: needsDuration ? framesFromSeconds(meta.duration, fps) : asset.durationFrames,
      width: asset.width ?? meta.width,
      height: asset.height ?? meta.height
    }
    uiAction('asset', '素材信息已补全', {
      name: asset.name,
      时长秒: next.durationSec,
      时长帧: next.durationFrames,
      尺寸: next.width && next.height ? `${next.width}x${next.height}` : undefined
    })
    return next
  } catch (error) {
    if (validate) {
      uiWarn('asset', '浏览器也未能补读素材信息，导入工具将校验时长并返回失败项', {
        name: asset.name, kind: asset.kind, reason: error instanceof Error ? error.message : String(error)
      })
      return asset
    }
    // 原来是空 catch：素材带着 durationSec=0 进时间线，表现成「拖进去只有一帧」，
    // 而 ffprobe 和浏览器解码都失败这件事没有任何记录。
    uiFail('asset', '素材补读失败，会带着不完整信息入库（时间线上可能只有一帧）', error, {
      name: asset.name,
      path: asset.path,
      kind: asset.kind,
      当前时长秒: asset.durationSec
    })
    return asset
  }
}

export async function completeAssets(assets: Asset[], fps: number, validate = false): Promise<Asset[]> {
  return Promise.all(assets.map((asset) => completeAsset(asset, fps, validate)))
}
