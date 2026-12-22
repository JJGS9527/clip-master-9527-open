/**
 * 对话工具共用的「看一帧」小工具：取素材某一刻的画面（像素）、问画面理解模型某个东西在哪（框）、
 * 用 SAM 把框收紧成主体的真实外框、人脸框。频闪对齐（align_match_cut）和人物显隐（make_person_vanish）在用。
 *
 * 坐标一律是**源画面归一化**（0..1，左上角 0,0），和 clip.face、fx-brush-matte 的提示同一套。
 */
import { previewLog } from '@kb/preview-engine'
import type { Asset, Clip } from '@kb/project-schema'
import type { AgentChatMessage } from '../../../shared/agentChat'
import { preferredFor } from './capabilityPick'
import { cvDetectFaces } from './cv/cvClient'
import { pickVisionModel } from './sceneDetect'

export type Box = [number, number, number, number]

/** 片段里第 local 帧（片段内相对帧）对应素材的第几秒（按片段的变速算） */
export function sourceSecAt(clip: Clip, local: number, fps: number): number {
  const speed = clip.audio?.speed && clip.audio.speed > 0 ? clip.audio.speed : 1
  return Math.max(0, (clip.inFrame + local * speed) / Math.max(1, fps))
}

/** 素材显示宽高比（宽 / 高），不知道就按 16:9 */
export function assetAspect(asset: Asset): number {
  const w = asset.width ?? 0
  const h = asset.height ?? 0
  return w > 0 && h > 0 ? w / h : 16 / 9
}

async function bitmapOf(base64: string): Promise<ImageBitmap> {
  const blob = await (await fetch(`data:image/jpeg;base64,${base64}`)).blob()
  return createImageBitmap(blob)
}

export type GrabbedFrame = { sec: number; w: number; h: number; data: Uint8ClampedArray; jpeg: string }

/**
 * 素材这几秒的画面：读原始文件（不用代理），缩到长边 maxLong，返回 RGBA 像素和一份 JPEG（发给画面理解模型用）。
 * 抽不出来的那一秒跳过（返回里没有它）。
 */
export async function grabFrames(asset: Asset, secs: number[], maxLong = 1280, jpegLong = 768): Promise<GrabbedFrame[]> {
  if (!secs.length) return []
  const res = await window.desktop.extractFrames({ assetId: asset.id, filePath: asset.path, timestampsSec: secs })
  if (!res.ok && !res.frames.length) throw new Error(res.message || '抽帧失败')
  const out: GrabbedFrame[] = []
  for (const frame of res.frames) {
    try {
      const bmp = await bitmapOf(frame.base64)
      const k = Math.min(1, maxLong / Math.max(bmp.width, bmp.height))
      const w = Math.max(2, Math.round(bmp.width * k))
      const h = Math.max(2, Math.round(bmp.height * k))
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) continue
      ctx.drawImage(bmp, 0, 0, w, h)
      const data = ctx.getImageData(0, 0, w, h).data
      const kj = Math.min(1, jpegLong / Math.max(w, h))
      let jpeg = frame.base64
      if (kj < 0.999) {
        const small = document.createElement('canvas')
        small.width = Math.max(2, Math.round(w * kj))
        small.height = Math.max(2, Math.round(h * kj))
        small.getContext('2d')?.drawImage(canvas, 0, 0, small.width, small.height)
        jpeg = small.toDataURL('image/jpeg', 0.86).split(',')[1] ?? frame.base64
      }
      bmp.close()
      out.push({ sec: frame.timestampSec, w, h, data, jpeg })
    } catch (error) {
      previewLog.warn('agent', '取帧：一帧解不开，跳过', { asset: asset.name, sec: frame.timestampSec, message: error instanceof Error ? error.message : String(error) })
    }
  }
  return out
}

/** 这一秒画面里的人脸（按面积从大到小，源画面归一化） */
export async function facesAt(asset: Asset, sec: number): Promise<Array<{ box: Box; score: number }>> {
  const faces = await cvDetectFaces(window.desktop.toMediaUrl(asset.path), sec)
  return faces.map((f) => ({ box: [f.x, f.y, f.x + f.w, f.y + f.h] as Box, score: f.score }))
}

/** alpha（w×h，0..255）里主体的外框（归一化）；没有主体返回 null */
export function bboxOfAlpha(alpha: ArrayLike<number>, w: number, h: number, threshold = 128): Box | null {
  let x0 = w
  let y0 = h
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < h; y += 1) {
    const row = y * w
    for (let x = 0; x < w; x += 1) {
      if (alpha[row + x] < threshold) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  if (x1 < 0) return null
  return [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h]
}

export type SamPick = { box: Box; coverage: number; alpha: Uint8Array; w: number; h: number }

/**
 * SAM 单帧分割：框 / 点 → 主体遮罩和外框。没装模型返回 { missing: true }，分不出来返回 null。
 */
export async function samAt(
  asset: Asset,
  sec: number,
  prompt: { box?: Box | null; points?: Array<[number, number]>; bgPoints?: Array<[number, number]> },
  maskLong = 768
): Promise<SamPick | { missing: true } | null> {
  const points = [
    ...(prompt.points ?? []).map(([x, y]) => ({ x, y, label: 1 as const })),
    ...(prompt.bgPoints ?? []).map(([x, y]) => ({ x, y, label: 0 as const }))
  ]
  const res = await window.desktop.samSegment({
    path: asset.path,
    time: sec,
    fps: asset.nativeFps,
    aspect: assetAspect(asset),
    prompt: { box: prompt.box ?? null, points },
    maskLong
  })
  if (!res.ok) {
    if (res.missingModel) return { missing: true }
    previewLog.warn('agent', 'SAM 单帧分割失败', { asset: asset.name, sec, message: res.message })
    return null
  }
  if (res.score <= 0) return null
  const box = bboxOfAlpha(res.alpha, res.w, res.h)
  if (!box) return null
  return { box, coverage: res.coverage, alpha: res.alpha, w: res.w, h: res.h }
}

const LOCATE_PROMPT =
  '你是画面标注员。用户给你一张图和一个要找的东西。图片四周可能有黑边（为了补成正方形），坐标照整张正方形图算。' +
  '找出画面里最明显的那一个，给它的外接框：x0、y0 是左上角，x1、y1 是右下角，单位是像素（整张图 1000×1000）。框要紧贴物体本身。' +
  '只输出一个 JSON：{"found":true,"x0":…,"y0":…,"x1":…,"y1":…,"what":"一句话说你框的是什么"}；画面里没有就输出 {"found":false}。'

/** 画面理解模型能不能用（没配就返回原因） */
export async function visionReady(): Promise<{ ok: true; providerId: string; modelId: string } | { ok: false; message: string }> {
  const settings = await window.desktop.getApiSettings().catch(() => null)
  const pick = pickVisionModel(settings, preferredFor('vision'))
  if (!pick) return { ok: false, message: '没有可用的画面理解模型（「API 配置」里开一个能看图的厂商）' }
  return { ok: true, providerId: pick.providerId, modelId: pick.modelId }
}

/**
 * 问画面理解模型「X 在哪」：图先补成 1000×1000 的正方形（黑边），让「像素坐标」和「0–1000 归一化坐标」两种习惯说的是同一个数，
 * 回来再去掉黑边换成源画面 0..1。
 */
export async function locateByVision(frame: GrabbedFrame, query: string): Promise<{ box: Box; what: string } | null> {
  const ready = await visionReady()
  if (!ready.ok) throw new Error(ready.message)
  const bmp = await bitmapOf(frame.jpeg)
  const side = 1000
  const k = side / Math.max(bmp.width, bmp.height)
  const dw = bmp.width * k
  const dh = bmp.height * k
  const ox = (side - dw) / 2
  const oy = (side - dh) / 2
  const canvas = document.createElement('canvas')
  canvas.width = side
  canvas.height = side
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, side, side)
  ctx.drawImage(bmp, ox, oy, dw, dh)
  bmp.close()
  const data = canvas.toDataURL('image/jpeg', 0.85).split(',')[1] ?? ''
  const messages: AgentChatMessage[] = [
    { role: 'system', content: LOCATE_PROMPT },
    { role: 'user', content: `要找的东西：${query}`, images: [{ mime: 'image/jpeg', data }] }
  ]
  const reply = await window.desktop.agentChat({ providerId: ready.providerId as never, modelId: ready.modelId, messages, jsonOutput: true, thinking: false })
  if (!reply.ok) throw new Error(reply.message || '画面理解模型没回话')
  const text = reply.content ?? ''
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>
  } catch {
    return null
  }
  if (parsed.found === false) return null
  const nums = ['x0', 'y0', 'x1', 'y1'].map((key) => Number(parsed[key]))
  if (nums.some((n) => !Number.isFinite(n))) return null
  // 0..1 的小数也认（有的模型不听话）
  const scale = Math.max(...nums) <= 1.001 ? side : 1
  const [ax, ay, bx, by] = nums.map((n) => n * scale)
  const toSrc = (px: number, py: number): [number, number] => [Math.min(1, Math.max(0, (px - ox) / dw)), Math.min(1, Math.max(0, (py - oy) / dh))]
  const [x0, y0] = toSrc(Math.min(ax, bx), Math.min(ay, by))
  const [x1, y1] = toSrc(Math.max(ax, bx), Math.max(ay, by))
  if (x1 - x0 < 0.004 || y1 - y0 < 0.004) return null
  return { box: [x0, y0, x1, y1], what: typeof parsed.what === 'string' ? parsed.what : query }
}

export function iou(a: Box, b: Box): number {
  const ix = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]))
  const iy = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]))
  const inter = ix * iy
  const ua = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
  return ua > 0 ? inter / ua : 0
}

/** 把一张 RGBA 像素存成工程缓存里的图片，返回路径（jpg 不带透明；png 带） */
export async function saveRgba(data: Uint8ClampedArray, w: number, h: number, name: string, projectDir: string | undefined, ext: '.jpg' | '.png' = '.jpg'): Promise<string> {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('画布建不出来')
  const img = ctx.createImageData(w, h)
  img.data.set(data)
  ctx.putImageData(img, 0, 0)
  const url = ext === '.png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.93)
  const saved = await window.desktop.saveFrame({ dataBase64: url.split(',')[1] ?? '', name, projectDir, category: 'matting', ext })
  if (!saved.ok) throw new Error(saved.message || '图片没存下来')
  return saved.path
}

/** 读回一张本地图片的像素（缩放到 w×h） */
export async function readImagePixels(path: string, w: number, h: number): Promise<Uint8ClampedArray> {
  const res = await fetch(window.desktop.toMediaUrl(path))
  if (!res.ok) throw new Error(`图片读不出来（HTTP ${res.status}）`)
  const bmp = await createImageBitmap(await res.blob())
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('画布建不出来')
  ctx.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  return ctx.getImageData(0, 0, w, h).data
}
