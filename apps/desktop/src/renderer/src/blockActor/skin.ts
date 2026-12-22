/**
 * 方块人的皮肤：标准 Minecraft 64×64 皮肤格式（自定义皮肤直接能用；老的 64×32 皮肤自动补成 64×64），
 * 内置的女生 / 男生两款是程序画出来的（不用任何第三方素材）。
 *
 * 脸是另外画的（见 face.ts）：皮肤正脸 8×8 只当底色和刘海用，眼睛、眉毛、嘴每帧按表情和口型重画。
 */
import type { BlockSkinPreset } from './types'

/** 一个方块在皮肤图上的展开位置：左上角 (u, v)，宽 w、高 h、深 d（像素） */
export type BoxUV = { u: number; v: number; w: number; h: number; d: number }

/** 六个面在皮肤图上的矩形 [x, y, w, h] */
export function boxRects(b: BoxUV): Record<'right' | 'front' | 'left' | 'back' | 'top' | 'bottom', [number, number, number, number]> {
  const { u, v, w, h, d } = b
  return {
    right: [u, v + d, d, h],
    front: [u + d, v + d, w, h],
    left: [u + d + w, v + d, d, h],
    back: [u + 2 * d + w, v + d, w, h],
    top: [u + d, v, w, d],
    bottom: [u + d + w, v, w, d]
  }
}

/** 标准皮肤的各部位（第一层 / 第二层） */
export function skinLayout(slim: boolean): Record<string, { base: BoxUV; over: BoxUV }> {
  const aw = slim ? 3 : 4
  return {
    head: { base: { u: 0, v: 0, w: 8, h: 8, d: 8 }, over: { u: 32, v: 0, w: 8, h: 8, d: 8 } },
    body: { base: { u: 16, v: 16, w: 8, h: 12, d: 4 }, over: { u: 16, v: 32, w: 8, h: 12, d: 4 } },
    armR: { base: { u: 40, v: 16, w: aw, h: 12, d: 4 }, over: { u: 40, v: 32, w: aw, h: 12, d: 4 } },
    armL: { base: { u: 32, v: 48, w: aw, h: 12, d: 4 }, over: { u: 48, v: 48, w: aw, h: 12, d: 4 } },
    legR: { base: { u: 0, v: 16, w: 4, h: 12, d: 4 }, over: { u: 0, v: 32, w: 4, h: 12, d: 4 } },
    legL: { base: { u: 16, v: 48, w: 4, h: 12, d: 4 }, over: { u: 0, v: 48, w: 4, h: 12, d: 4 } }
  }
}

type Rgb = [number, number, number]
const hex = (s: string): Rgb => {
  const n = parseInt(s.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** 带一点逐像素明暗噪点（方块风格的质感），种子固定，每次画出来一样 */
function painter(ctx: CanvasRenderingContext2D) {
  let seed = 12345
  const rnd = (): number => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    return seed / 0x7fffffff
  }
  const px = (x: number, y: number, c: Rgb, jitter = 0.04): void => {
    const k = 1 + (rnd() - 0.5) * 2 * jitter
    ctx.fillStyle = `rgb(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0})`
    ctx.fillRect(x, y, 1, 1)
  }
  const rect = (x: number, y: number, w: number, h: number, c: Rgb | ((x: number, y: number) => Rgb | null), jitter = 0.04): void => {
    for (let j = 0; j < h; j += 1)
      for (let i = 0; i < w; i += 1) {
        const col = typeof c === 'function' ? c(i, j) : c
        if (col) px(x + i, y + j, col, jitter)
      }
  }
  return { px, rect }
}

type PresetColors = { skin: Rgb; hair: Rgb; hair2: Rgb; shirt: Rgb; shirt2: Rgb; pants: Rgb; shoes: Rgb; longHair: boolean }
const PRESETS: Record<BlockSkinPreset, PresetColors> = {
  female: { skin: hex('#f3c6a5'), hair: hex('#5a3524'), hair2: hex('#7a4a33'), shirt: hex('#f28fae'), shirt2: hex('#e0769a'), pants: hex('#34497e'), shoes: hex('#3b3b46'), longHair: true },
  male: { skin: hex('#e9b48f'), hair: hex('#2f241e'), hair2: hex('#45352b'), shirt: hex('#3d93c4'), shirt2: hex('#2f7aa8'), pants: hex('#2d3149'), shoes: hex('#2a2a2e'), longHair: false }
}

/** 程序画的内置皮肤（64×64） */
export function presetSkin(preset: BlockSkinPreset): HTMLCanvasElement {
  const c = PRESETS[preset]
  const cv = document.createElement('canvas')
  cv.width = 64
  cv.height = 64
  const ctx = cv.getContext('2d') as CanvasRenderingContext2D
  ctx.clearRect(0, 0, 64, 64)
  const { rect } = painter(ctx)
  const L = skinLayout(false)
  const hairAt = (i: number, j: number): Rgb => ((i + j * 3) % 5 === 0 ? c.hair2 : c.hair)
  // 头：顶、后脑全是头发；两侧上半是头发（长发到底）；正脸上两行头发 + 刘海
  const H = boxRects(L.head.base)
  rect(...H.top.slice(0, 4) as [number, number, number, number], hairAt)
  rect(...H.bottom.slice(0, 4) as [number, number, number, number], c.skin)
  rect(...H.back.slice(0, 4) as [number, number, number, number], hairAt)
  for (const side of [H.right, H.left]) {
    const [x, y, w, h] = side
    rect(x, y, w, h, (i, j) => (j < (c.longHair ? 8 : 3) || (j < 5 && (side === H.right ? i < 3 : i > 4)) ? hairAt(i, j) : c.skin))
  }
  {
    const [x, y, w, h] = H.front
    rect(x, y, w, h, (i, j) => {
      if (j < 2) return hairAt(i, j)
      if (j === 2) return c.longHair ? (i === 0 || i === 7 || i % 3 !== 1 ? hairAt(i, j) : c.skin) : i === 0 || i === 7 || i === 3 ? hairAt(i, j) : c.skin
      if (c.longHair && (i === 0 || i === 7) && j < 7) return hairAt(i, j)
      return c.skin
    })
  }
  // 身体：上衣（领口一圈露脖子）
  const B = boxRects(L.body.base)
  for (const k of ['front', 'back', 'right', 'left'] as const) {
    const [x, y, w, h] = B[k]
    rect(x, y, w, h, (i, j) => {
      if (k === 'front' && j === 0 && i >= 2 && i <= 5) return c.skin
      if (k === 'back' && c.longHair && j < 3) return hairAt(i, j)
      if (j >= 10) return c.pants
      return j === 9 ? c.shirt2 : c.shirt
    })
  }
  rect(...(B.top as [number, number, number, number]), c.shirt)
  rect(...(B.bottom as [number, number, number, number]), c.pants)
  // 手臂：上面一截袖子，下面皮肤
  for (const part of ['armR', 'armL'] as const) {
    const A = boxRects(L[part].base)
    for (const k of ['front', 'back', 'right', 'left'] as const) {
      const [x, y, w, h] = A[k]
      rect(x, y, w, h, (_i, j) => (j < 4 ? (j === 3 ? c.shirt2 : c.shirt) : c.skin))
    }
    rect(...(A.top as [number, number, number, number]), c.shirt)
    rect(...(A.bottom as [number, number, number, number]), c.skin)
  }
  // 腿：裤子 + 鞋
  for (const part of ['legR', 'legL'] as const) {
    const G = boxRects(L[part].base)
    for (const k of ['front', 'back', 'right', 'left'] as const) {
      const [x, y, w, h] = G[k]
      rect(x, y, w, h, (_i, j) => (j >= 10 ? c.shoes : c.pants))
    }
    rect(...(G.top as [number, number, number, number]), c.pants)
    rect(...(G.bottom as [number, number, number, number]), c.shoes)
  }
  return cv
}

/** 内置款的瞳色 */
export function presetIris(preset: BlockSkinPreset): string {
  return preset === 'female' ? '#6a58d8' : '#5b3a26'
}

/** 读自定义皮肤（data URL）：64×32 的老格式补出左手左腿（镜像右边），返回 64×64 画布 */
export async function loadSkin(dataUrl: string): Promise<HTMLCanvasElement> {
  const img = new Image()
  img.src = dataUrl
  await img.decode()
  const cv = document.createElement('canvas')
  cv.width = 64
  cv.height = 64
  const ctx = cv.getContext('2d') as CanvasRenderingContext2D
  ctx.imageSmoothingEnabled = false
  const scale = 64 / Math.max(1, img.naturalWidth)
  const legacy = img.naturalHeight * scale <= 32.5
  ctx.drawImage(img, 0, 0, 64, legacy ? 32 : 64)
  if (legacy) {
    // 老格式只有右手右腿：左边的照右边镜像
    const mirror = (sx: number, sy: number, dx: number, dy: number): void => {
      ctx.save()
      ctx.translate(dx + 16, dy)
      ctx.scale(-1, 1)
      ctx.drawImage(cv, sx, sy, 16, 16, 0, 0, 16, 16)
      ctx.restore()
    }
    mirror(0, 16, 16, 48)
    mirror(40, 16, 32, 48)
  }
  return cv
}

/** 皮肤正脸里出现最多的颜色 = 肤色（眼睛嘴巴的位置用它抹平再重画） */
export function sampleSkinTone(skin: HTMLCanvasElement): string {
  const ctx = skin.getContext('2d') as CanvasRenderingContext2D
  const data = ctx.getImageData(8, 8, 8, 8).data
  const count = new Map<string, number>()
  for (let y = 3; y < 8; y += 1)
    for (let x = 1; x < 7; x += 1) {
      const i = (y * 8 + x) * 4
      if (data[i + 3] < 200) continue
      // 粗量化，噪点不算不同颜色
      const key = [data[i], data[i + 1], data[i + 2]].map((v) => (v >> 4) << 4).join(',')
      count.set(key, (count.get(key) ?? 0) + 1)
    }
  let best = '232,180,143'
  let n = -1
  for (const [k, v] of count) if (v > n) [best, n] = [k, v]
  return `rgb(${best})`
}

/** 头发色（画眉毛用）：正脸第一行的平均色，拿不到就深棕 */
export function sampleHairTone(skin: HTMLCanvasElement): string {
  const ctx = skin.getContext('2d') as CanvasRenderingContext2D
  const d = ctx.getImageData(8, 8, 8, 1).data
  let r = 0
  let g = 0
  let b = 0
  let k = 0
  for (let i = 0; i < 8; i += 1) {
    if (d[i * 4 + 3] < 200) continue
    r += d[i * 4]
    g += d[i * 4 + 1]
    b += d[i * 4 + 2]
    k += 1
  }
  if (!k) return '#3a2a20'
  // 眉毛比头发再深一点
  return `rgb(${(r / k) * 0.75 | 0},${(g / k) * 0.75 | 0},${(b / k) * 0.75 | 0})`
}
