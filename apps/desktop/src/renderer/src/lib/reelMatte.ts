/**
 * 图文片（Vox2）第七版：make_reel_scene 里的抠像，复用程序已有的三套能力 ——
 *
 * - 图片一键抠像（封面同一套 cover:cutout：BiRefNet / RMBG / BEN2 / U²-Net，person 人像优先、object 物体优先）；
 * - 图片自定义抠像（SAM 2.1：点 / 框 → 软边遮罩 → cover:maskApply 按原图边缘贴合，存成同样大小的透明 PNG）；
 * - 视频 AI 抠像（matting:apply：MODNet 快、BiRefNet 细，点 / 框走自定义抠像的 hints），出带透明通道的视频。
 *
 * 色度抠像（绿幕 / 黑底 / 白底）不在这里：引擎 reel.js 按元件的 key 逐像素做（和时间线的 fx-chroma / fx-luma 同一套数学）。
 * 网格变形（tilt / quad / wave）也在引擎里（和 fx-corner-warp 同一个投影映射）。
 *
 * 用在哪：
 * - sticker 的 matte（"person" / "object" / { points, bgPoints, box }）：抠好的透明图 / 透明视频换掉原素材，再裁掉四周留白；
 * - sticker 的 frame:"circle" + popOut（破框）：圆框里放原照片、抠出来的那一份（__front）盖在圆线上，头伸出圆框；
 * - bg.front：照片 / 视频底里的人抠一份（__front），引擎把它盖在大字上面 —— 字像插在人后面，换底时人留在原地。
 *
 * 抠出来的是派生的 MG 资源（和深度图一样直接进 __assets），不进素材库、不改工程。
 */

import type { Asset, Project } from '@kb/project-schema'
import { aiMattingPreferences, MATTING_NAMES, type AlgorithmMatting } from '../../../shared/matting'
import { availableMattingTarget } from './mattingPolicy'
import { matteSpecOf, type MatteSpec } from './reelVox7'
import { applyMattingPreferPreset, presetMatteOf, withPresetMatteEffect } from './presetMatte'
import { toolEditor as useEditor } from '../store'

type Raw = Record<string, unknown>
type MatteShot = { d: number; bg: Raw; items: Raw[] }

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const r3 = (v: number): number => Math.round(v * 1000) / 1000

export type MatteResult = { path: string; width: number; height: number; kind: 'image' | 'video'; how: string; durationSec?: number }
export type MatteFail = { error: string; nomodel?: boolean }

/** 同一次会话里同一张图 / 同一段视频、同一种抠法只抠一次 */
const cache = new Map<string, MatteResult>()
const remember = (key: string, value: MatteResult): MatteResult => {
  cache.set(key, value)
  while (cache.size > 48) cache.delete(cache.keys().next().value as string)
  return value
}

const projectDir = (): string | undefined => {
  const file = useEditor.getState().projectFilePath
  if (!file) return undefined
  const cut = Math.max(file.lastIndexOf('\\'), file.lastIndexOf('/'))
  return cut > 0 ? file.slice(0, cut) : undefined
}

const hasSelection = (spec: MatteSpec): boolean => Boolean(spec.box || spec.points?.length || spec.bgPoints?.length)

const matteHints = (spec: MatteSpec) => hasSelection(spec)
    ? {
      ...(spec.box ? { box: { x: spec.box[0], y: spec.box[1], w: spec.box[2] - spec.box[0], h: spec.box[3] - spec.box[1] } } : {}),
      ...(spec.points?.length ? { fg: spec.points.map((p) => ({ points: [p] })) } : {}),
      ...(spec.bgPoints?.length ? { bg: spec.bgPoints.map((p) => ({ points: [p] })) } : {})
    }
    : undefined

/** 输出原尺寸透明 PNG。纯算法选区直接进入本地分割，其他点选进入 SAM。 */
export async function matteImage(path: string, spec: MatteSpec, aspect: number, forceAlgorithm = false, options?: AlgorithmMatting): Promise<MatteResult | MatteFail> {
  const algorithm = forceAlgorithm || aiMattingPreferences().aiMethod === 'algorithm'
  const sig = `img|${algorithm}|${JSON.stringify(options)}|${projectDir()}|${JSON.stringify(aiMattingPreferences())}|${path}|${JSON.stringify(spec)}`
  const hit = cache.get(sig)
  if (hit) return hit
  if (!algorithm && hasSelection(spec)) {
    if (typeof window.desktop.samSegment !== 'function') return { error: '此窗口不能按指定的点或框抠像，请检查自定义抠像组件。', nomodel: true }
    const points = [...(spec.points ?? []).map(([x, y]) => ({ x, y, label: 1 as const })), ...(spec.bgPoints ?? []).map(([x, y]) => ({ x, y, label: 0 as const }))]
    const seg = await window.desktop
      .samSegment({ path, time: 0, fps: 30, aspect, prompt: { box: spec.box ?? null, points }, maskLong: 1024 })
      .catch((e: unknown) => ({ ok: false as const, message: e instanceof Error ? e.message : String(e) }))
    if (seg.ok && seg.score > 0) {
      const applied = await window.desktop
        .coverMaskApply({ path, mask: seg.alpha, w: seg.w, h: seg.h, snap: true })
        .catch((e: unknown) => ({ ok: false as const, message: e instanceof Error ? e.message : String(e) }))
      if (applied.ok) return remember(sig, { path: applied.path, width: applied.width, height: applied.height, kind: 'image', how: `SAM 自定义抠像（${points.length ? `${points.length} 个点` : ''}${spec.box ? `${points.length ? ' + ' : ''}一个框` : ''}，边缘按原图贴合）` })
      return { error: `自定义抠像合成没做成：${applied.message}` }
    }
    if (!seg.ok) return { error: '按指定选区抠像失败。' + seg.message, nomodel: 'missingModel' in seg && !!seg.missingModel }
    return { error: '没有认出选区内的主体，可以换个点或放大选框。' }
  }
  const res = await window.desktop
    .cutoutCoverImage({ path, mode: spec.mode, ...(algorithm ? { aiMethod: 'algorithm', hints: matteHints(spec), algorithm: options } : {}) })
    .catch((e: unknown) => ({ ok: false as const, reason: 'error' as const, message: e instanceof Error ? e.message : String(e) }))
  if (!res.ok) return { error: res.message, nomodel: res.reason === 'nomodel' }
  return remember(sig, {
    path: res.path,
    width: res.width,
    height: res.height,
    kind: 'image',
    how: `AI 抠${spec.mode === 'object' ? '物体' : '人像'}（${res.modelName}，抠出 ${Math.round(res.share * 100)}%）`
  })
}

/** 底层统一选模型，角色主播仍可复用已有的透明素材。 */
async function mattingEffect(): Promise<import('../../../shared/matting').AiMattingEffectId | null> {
  return withPresetMatteEffect(await availableMattingTarget())
}

/** 一段视频抠成带透明通道的视频（从 startSec 抠 durationSec 秒）；点 / 框交给自定义抠像的 hints */
export async function matteVideo(asset: Asset, spec: MatteSpec, startSec: number, durationSec: number, fps: number, forceAlgorithm = false, options?: AlgorithmMatting): Promise<MatteResult | MatteFail> {
  const algorithm = forceAlgorithm || aiMattingPreferences().aiMethod === 'algorithm'
  const sig = `vid|${algorithm}|${JSON.stringify(options)}|${projectDir()}|${JSON.stringify(aiMattingPreferences())}|${asset.path}|${JSON.stringify(spec)}|${r3(startSec)}|${r3(durationSec)}|${fps}`
  const hit = cache.get(sig)
  if (hit) return hit
  // 角色主播自带透明版（逐帧对齐、边缘干净）：直接截那一段，不跑人像模型（见 presetMatte.ts）
  if (!algorithm && !hasSelection(spec) && presetMatteOf(asset.path)) {
    const res = await applyMattingPreferPreset({ effectId: 'fx-auto-matte', sourcePath: asset.path, startSec, durationSec, fps, sourceName: asset.name, hasAudio: false })
    if (res.ok && res.asset) {
      return remember(sig, {
        path: res.asset.path,
        width: res.asset.width ?? asset.width ?? 0,
        height: res.asset.height ?? asset.height ?? 0,
        kind: 'video',
        durationSec: res.asset.durationSec,
        how: `角色主播自带的透明版（第 ${r3(startSec)} 秒起 ${r3(durationSec)} 秒，没跑抠像模型）`
      })
    }
  }
  const effectId = algorithm ? 'fx-algorithm-matte' : await mattingEffect()
  if (!effectId) return { error: '没装视频抠像模型（设置 → API 配置 → AI 抠像里下载 SAM 2.1、MODNet 或 BiRefNet）', nomodel: true }
  const hints = matteHints(spec)
  const res = await window.desktop
    .applyMatting({
      effectId, sourcePath: asset.path, startSec, durationSec, fps, projectDir: projectDir(), sourceName: asset.name, hasAudio: false,
      ...(algorithm ? { algorithm: options, algorithmTarget: spec.mode } : {}), ...(hints ? { hints } : {})
    })
    .catch((e: unknown) => ({ ok: false, message: e instanceof Error ? e.message : String(e), asset: undefined }))
  if (!res.ok || !res.asset) return { error: res.message || '视频抠像没做成' }
  return remember(sig, {
    path: res.asset.path,
    width: res.asset.width ?? asset.width ?? 0,
    height: res.asset.height ?? asset.height ?? 0,
    kind: 'video',
    durationSec: res.asset.durationSec,
    how: `AI 视频抠像（${res.method ? MATTING_NAMES[res.method] : '自动抠像'}${hints ? '，按点 / 框' : ''}，第 ${r3(startSec)} 秒起 ${r3(durationSec)} 秒）`
  })
}

export type MatteContext = {
  project: Project
  assetIds: Record<string, string>
  assetUrls: Record<string, string>
  aspects: Record<string, number>
  videoAssets: string[]
  fps: number
}

/**
 * 按镜头表把要抠的都抠了（原地改 shots / assetUrls / aspects / videoAssets）：
 * - 元件 asset 换成抠好的（破框的另记 __front）；视频抠出来从 in 那一秒起，元件的 in 改成 0、标 __alpha（不再按照片卡放）；
 * - 底记 __front（视频底的前景从 bg.in 抠起，记 __frontFrom，引擎按它对齐）。
 * 返回每一处怎么抠的（给模型看）、要找人脸的图（压脸检查用），抠不成的不阻断：照原来的画法，说清楚为什么。
 */
export async function applyReelMattes(shots: MatteShot[], ctx: MatteContext): Promise<{ notes: Raw[]; faces: Map<string, string>; count: number }> {
  const notes: Raw[] = []
  const faces = new Map<string, string>()
  const made = new Map<string, string>()
  let count = 0
  const assetOf = (key: string): Asset | undefined => ctx.project.assets.find((a) => a.id === ctx.assetIds[key])
  const uniq = (base: string): string => {
    let key = base
    let n = 2
    while (Object.prototype.hasOwnProperty.call(ctx.assetUrls, key)) key = `${base}${n++}`
    return key
  }
  /** 抠好的结果登记成一个 MG 资源名（同一份结果只登记一次） */
  const register = (base: string, out: MatteResult): string => {
    const sig = `${out.kind}|${out.path}`
    const had = made.get(sig)
    if (had) return had
    const key = uniq(base)
    ctx.assetUrls[key] = window.desktop.toMediaUrl(out.path)
    if (out.width > 0 && out.height > 0) ctx.aspects[key] = r3(out.height / out.width)
    if (out.kind === 'video') ctx.videoAssets.push(key)
    made.set(sig, key)
    return key
  }
  const aspectOf = (a: Asset): number => (a.width && a.height ? a.width / a.height : 1)

  for (let i = 0; i < shots.length; i += 1) {
    const shot = shots[i] as MatteShot
    for (const it of shot.items) {
      if (it.kind !== 'sticker') continue
      const popOut = it.frame === 'circle' && (it.popOut === 'top' || it.popOut === 'all' || it.popOut === true)
      if (it.matte === undefined && !popOut) continue
      if (it.matte === false) continue
      const key = str(it.asset)
      const asset = key ? assetOf(key) : undefined
      if (!asset) continue
      const spec = matteSpecOf(it.matte ?? 'person') ?? { mode: 'person' }
      const where = { 镜头: i + 1, 素材: asset.name, 用法: popOut ? '破框（头伸出圆框）' : '抠像贴纸' }
      // 记下原来的素材名：换了名字以后，排版还知道这张图已经用上了（不拿去当别的镜头的底）
      it.__matteFrom = key
      if (asset.kind === 'image') {
        const out = await matteImage(asset.path, spec, aspectOf(asset))
        if ('error' in out) {
          notes.push({ ...where, 处理: `没抠成：${out.error}。${popOut ? '圆框里照常放照片，头不伸出来' : '按原来的贴纸抠图处理（纯色底去底 / 实景按照片卡）'}` })
          continue
        }
        count += 1
        if (popOut) {
          // 圆框里放原照片（不再按颜色抠），抠出来的那一份盖在圆线上
          const raw = made.get(`raw|${asset.path}`) ?? uniq(`${key}·原图`)
          ctx.assetUrls[raw] = window.desktop.toMediaUrl(asset.path)
          if (asset.width && asset.height) ctx.aspects[raw] = r3(asset.height / asset.width)
          made.set(`raw|${asset.path}`, raw)
          it.asset = raw
          it.__front = register(`${key}·抠像`, out)
          faces.set(raw, asset.path)
        } else {
          // 抠好的透明图再裁掉四周留白（按 w 放的才是主体本身那么大）
          const trimmed = await window.desktop.cutoutSticker(out.path).catch(() => null)
          const use: MatteResult = trimmed && trimmed.ok ? { ...out, path: trimmed.path, width: trimmed.width, height: trimmed.height } : out
          it.asset = register(`${key}·抠像`, use)
          faces.set(str(it.asset), use.path)
        }
        notes.push({ ...where, 处理: out.how })
        continue
      }
      if (asset.kind === 'video') {
        const inSec = Math.max(0, num(it.in) ?? 0)
        const total = asset.durationSec > 0 ? asset.durationSec : shot.d
        const want = it.loop === true ? Math.min(30, total - inSec) : Math.min(total - inSec, Math.max(0.5, shot.d - (num(it.delay) ?? 0) + 0.6))
        const out = await matteVideo(asset, spec, inSec, Math.max(0.3, want), ctx.fps)
        if ('error' in out) {
          notes.push({ ...where, 处理: `没抠成：${out.error}。${popOut ? '圆框里照常放视频' : '按照片卡（白边 + 投影）放这段视频'}` })
          continue
        }
        count += 1
        if (popOut) {
          it.__front = register(`${key}·抠像`, out)
          it.__frontFrom = inSec
        } else {
          it.asset = register(`${key}·抠像`, out)
          it.in = 0
          it.__alpha = true
          if (it.loop === true && total - inSec > 30) notes.push({ ...where, 处理: '循环的视频只抠了 30 秒（再长就从头循环这 30 秒）' })
        }
        notes.push({ ...where, 处理: out.how })
      }
    }
    // 底：照片 / 视频里的人抠一份盖在大字上面
    const bg = shot.bg
    if (bg.kind === 'asset' && bg.front !== undefined && bg.front !== false) {
      const key = str(bg.asset)
      const asset = key ? assetOf(key) : undefined
      if (!asset) continue
      const spec = matteSpecOf(bg.front) ?? { mode: 'person' }
      const where = { 镜头: i + 1, 素材: asset.name, 用法: '前景盖在字上（bg.front）' }
      const out =
        asset.kind === 'video'
          ? await matteVideo(asset, spec, Math.max(0, num(bg.in) ?? 0), Math.max(0.5, Math.min((asset.durationSec || shot.d) - (num(bg.in) ?? 0), shot.d + 0.6)), ctx.fps)
          : await matteImage(asset.path, spec, aspectOf(asset))
      if ('error' in out) {
        notes.push({ ...where, 处理: `没抠成：${out.error}。字照常压在照片上面` })
        continue
      }
      count += 1
      bg.__front = register(`${key}·前景`, out)
      if (out.kind === 'video') bg.__frontFrom = Math.max(0, num(bg.in) ?? 0)
      notes.push({ ...where, 处理: out.how })
    }
  }
  return { notes, faces, count }
}
