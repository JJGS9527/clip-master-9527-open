/**
 * 封面的自定义抠像（components/CoverMatteDialog.tsx 的窗口：AI 点选 / 自动 + 套索、矩形、椭圆、魔棒、画笔手动圈）：打开 / 应用 / 读图片透明度。
 *
 * 遮罩在窗口里按长边 1024 算（和 SAM 出的遮罩同一个尺寸，见 main/sam/samCore.maskSizeFor），运算在 lib/matteMask.ts：
 *   主体（SAM 点选 / 框选的结果；没点就是底稿：自动人像 / 主体、上次抠过的透明度、或整张）
 *   ∪ 保留笔 − 擦除笔 → 收缩 / 扩展 → 羽化。
 * 应用时交给主进程（main/coverMatte.ts）放大到原图尺寸、贴合边缘、乘进透明度，存成同样大小的透明 PNG。
 */
import { useCover, type CoverMatteTarget } from '../store/coverStore'
import { coverLayerCutoutable } from './coverTemplates'
import { uiAction } from './uiLog'

/** 目标现在的图（图层的 src / 底图）；目标不在了或不是本机图片返回 null */
export function coverMatteSrc(target: CoverMatteTarget): string | null {
  const cover = useCover.getState()
  if (target.kind === 'bg') return cover.bgSrc && coverLayerCutoutable({ src: cover.bgSrc }) ? cover.bgSrc : null
  const layer = cover.layers.find((item) => item.key === target.key)
  if (!layer || layer.kind !== 'image' || !coverLayerCutoutable(layer)) return null
  return layer.src
}

export function coverMatteLabel(target: CoverMatteTarget): string {
  if (target.kind === 'bg') return '底图'
  const layer = useCover.getState().layers.find((item) => item.key === target.key)
  return layer?.name || '图片'
}

/** 打开抠像窗口。返回空串 = 打开了；否则是打不开的原因（给状态栏） */
export function openCoverMatte(target: CoverMatteTarget): string {
  const cover = useCover.getState()
  if (target.kind === 'layer') {
    const layer = cover.layers.find((item) => item.key === target.key)
    if (!layer || layer.kind !== 'image') return '这个图层已经不在了'
    if (!coverLayerCutoutable(layer)) return '这张是预设里的示意图，先换成自己的照片再抠'
  } else if (!cover.bgSrc) {
    return '还没有底图：先选一张图片图层，或者给封面换一张底图'
  } else if (!coverLayerCutoutable({ src: cover.bgSrc })) {
    return '底图是预设里的示意图，先换成自己的照片再抠'
  }
  uiAction('cover', '打开抠像窗口', { 目标: target.kind === 'bg' ? '底图' : target.key, 名称: coverMatteLabel(target) })
  cover.setMatteTarget(target)
  return ''
}

/**
 * 把抠好的透明 PNG 换上去（一步撤销）。fromSrc = 打开窗口时的图：期间被换掉了就不动它。
 * 返回给状态栏的话。
 */
export function applyCoverMatte(target: CoverMatteTarget, fromSrc: string, path: string): string {
  const cover = useCover.getState()
  if (target.kind === 'bg') {
    if (cover.bgSrc !== fromSrc) return '抠像期间底图被换掉了，没有动它'
    cover.setBackground({ src: path })
    uiAction('cover', 'AI 抠像已应用', { 目标: '底图' })
    return '底图已换成抠好的透明图：透明的地方露出底色（Ctrl+Z 可撤销）'
  }
  const layer = cover.layers.find((item) => item.key === target.key)
  if (!layer || layer.kind !== 'image') return '这个图层已经不在了'
  if (layer.src !== fromSrc) return '抠像期间这张图被换掉了，没有动它'
  cover.updateLayer(target.key, { src: path })
  cover.select(target.key)
  uiAction('cover', 'AI 抠像已应用', { 目标: target.key, 名称: layer.name })
  return `「${layer.name || '图片'}」已换成抠好的透明图（框和取景不动，Ctrl+Z 可撤销）：要像贴纸那样包一圈边，在属性里勾「贴纸白边」`
}

/** 读一张图的透明度，缩放到 w×h（底稿：上次抠过的图 / 自动抠图的结果；原图自带的透明度） */
export function loadImageAlpha(url: string, w: number, h: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    // kb-media 对页面是跨源的：不带 crossOrigin 读不回像素（和封面图片缓存同一种加载方式）
    image.crossOrigin = 'anonymous'
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) throw new Error('画布不可用')
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(image, 0, 0, w, h)
        const data = ctx.getImageData(0, 0, w, h).data
        const out = new Uint8Array(w * h)
        for (let i = 0; i < out.length; i += 1) out[i] = data[i * 4 + 3] as number
        resolve(out)
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)))
      }
    }
    image.onerror = () => reject(new Error('图片读不出来'))
    image.src = url
  })
}
