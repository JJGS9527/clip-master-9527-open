/**
 * cutout_asset：把素材库里的一张图 / 一段视频抠成透明素材，作为新素材入库（原素材不动）。
 *
 * 给 Vox1（MG 纸拼贴 collage：C.popOut 破框、C.layered 字插在人后、C.contour 同心环都要一张抠好的透明 PNG）、
 * 封面、画中画这些「要先有一张抠好的图」的地方用。make_reel_scene 不用先调它：元件写 matte / bg.front 程序自己抠。
 *
 * 复用程序已有的能力（和 reelMatte 同一套）：
 * - 图片：AI 一键抠像（person 人像 / object 物体）、SAM 2.1 自定义抠像（points / bgPoints / box 点哪抠哪）；
 *   what:"要抠的东西" 先问画面理解模型它在哪（框），再交给 SAM；
 * - 视频：AI 视频抠像（MODNet / BiRefNet），点 / 框当自定义抠像的提示，出带透明通道的视频。
 */

import { aiMattingPreferences, normalizeAlgorithm } from '../../../shared/matting'
import { createId, type Asset } from '@kb/project-schema'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { grabFrames, locateByVision } from './frameKit'
import { matteImage, matteVideo } from './reelMatte'
import { matteErrors, matteSpecOf, type MatteSpec } from './reelVox7'

export const CUTOUT_ASSET_TOOL_NAMES: ReadonlySet<string> = new Set(['cutout_asset'])

type Raw = Record<string, unknown>
const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const r3 = (v: number): number => Math.round(v * 1000) / 1000

export async function runCutoutAssetTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (name !== 'cutout_asset') return null
  const state = useEditor.getState()
  const project = state.project
  const asset = project.assets.find((a) => a.id === str(args.assetId))
  if (!asset) return fail(`素材库里没有「${String(args.assetId)}」（list_assets 查 id）`)
  if (asset.kind !== 'image' && asset.kind !== 'video') return fail(`「${asset.name}」是 ${asset.kind}，只能抠图片或视频`)
  const mode = args.mode === 'object' ? 'object' : 'person'
  if (args.mode !== undefined && args.mode !== 'person' && args.mode !== 'object') return fail('mode 只认 person（人像）/ object（物体）')
  const raw: Raw = { mode }
  for (const key of ['points', 'bgPoints', 'box']) if (args[key] !== undefined) raw[key] = args[key]
  const errors = matteErrors(raw, '抠像', 'cutout')
  if (errors.length) return fail(errors.join('；'))
  let spec = matteSpecOf(raw) as MatteSpec
  let located = ''
  // what：先问画面理解模型那个东西在哪，框交给 SAM（自己给了 box / points 就不问）
  if (args.method !== undefined && args.method !== 'algorithm') return fail('method 可指定 algorithm，或省略以跟随全局偏好。')
  const prefs = aiMattingPreferences()
  const options = args.algorithm && typeof args.algorithm === 'object' && !Array.isArray(args.algorithm)
    ? normalizeAlgorithm({ ...prefs.algorithm, ...args.algorithm }) : undefined
  const algorithm = args.method === 'algorithm' || prefs.aiMethod === 'algorithm' || !!options
  const what = str(args.what)
  if (what && !spec.box && !spec.points?.length) {
    if (algorithm) return fail('纯算法不会调用视觉模型按文字定位，请用 box 框选或 points 指出主体。')
    try {
      const sec = asset.kind === 'video' ? Math.max(0, num(args.startSec) ?? 0) : 0
      const [frame] = await grabFrames(asset, [sec])
      if (!frame) return fail('取不到这一帧的画面，没法找「' + what + '」；改用 box / points 指出来')
      const hit = await locateByVision(frame, what)
      if (!hit) return fail(`画面里没找到「${what}」（换个说法，或者用 box:[x0,y0,x1,y1] 框出来）`)
      spec = { ...spec, box: hit.box.map(r3) as [number, number, number, number] }
      located = `画面理解模型找到「${hit.what}」，框 [${spec.box?.join(', ')}]`
    } catch (error) {
      return fail(`找「${what}」没成：${error instanceof Error ? error.message : String(error)}；改用 box / points 指出来`)
    }
  }
  let made: { path: string; width: number; height: number; kind: 'image' | 'video'; how: string; durationSec?: number }
  if (asset.kind === 'image') {
    const out = await matteImage(asset.path, spec, asset.width && asset.height ? asset.width / asset.height : 1, algorithm, options)
    if ('error' in out) return fail(`没抠成：${out.error}`, out.nomodel ? { 怎么办: '设置 → AI 抠像里下载一个抠像模型（BiRefNet Portrait / RMBG 2.0 / BEN2）；点 / 框要 SAM 2.1' } : undefined)
    made = out
    // 默认裁掉四周留白（贴纸 / 物件按宽度放才是主体那么大）；破框、字插在人后要和原图一样大，trim:false
    if (args.trim !== false) {
      const trimmed = await window.desktop.cutoutSticker(out.path, algorithm ? 'algorithm' : undefined).catch(() => null)
      if (trimmed && trimmed.ok) made = { ...out, path: trimmed.path, width: trimmed.width, height: trimmed.height, how: `${out.how}，裁掉了四周留白` }
    }
  } else {
    const fps = project.fps
    const start = Math.max(0, num(args.startSec) ?? 0)
    const total = asset.durationSec > 0 ? asset.durationSec : 10
    const end = Math.min(total, num(args.endSec) ?? Math.min(total, start + 30))
    if (end - start < 0.2) return fail(`startSec / endSec 不对：要抠的这一段太短（${r3(end - start)} 秒）`)
    if (end - start > 60) return fail('一次最多抠 60 秒视频（太长了等很久）；分几段抠，或只抠用得上的那一段')
    const out = await matteVideo(asset, spec, start, end - start, fps, algorithm, options)
    if ('error' in out) return fail(`没抠成：${out.error}`)
    made = out
  }
  const id = createId('asset')
  const fresh: Asset = {
    id,
    path: made.path,
    name: `${asset.name} 抠像`,
    kind: made.kind,
    durationSec: made.kind === 'video' ? made.durationSec ?? asset.durationSec : asset.durationSec,
    durationFrames: made.kind === 'video' ? Math.max(1, Math.round((made.durationSec ?? asset.durationSec) * project.fps)) : asset.durationFrames,
    ...(made.width ? { width: made.width } : {}),
    ...(made.height ? { height: made.height } : {}),
    hasAudio: false,
    ...(algorithm ? { mattingMethod: 'algorithm' as const } : {}),
    alpha: true
  }
  useEditor.getState().addAssets([fresh])
  useEditor.getState().setStatus(`已抠好并加入素材库：${fresh.name}`)
  return json({
    ok: true,
    assetId: id,
    name: fresh.name,
    kind: fresh.kind,
    size: made.width && made.height ? `${made.width}x${made.height}` : undefined,
    怎么抠的: [located, made.how].filter(Boolean).join('；'),
    ...(asset.kind === 'image' ? { 裁边: args.trim === false ? '没裁（和原图一样大，破框 / 字插在人后对得上原图）' : '裁掉了四周留白' } : {}),
    用法:
      'Vox1 纸拼贴（write_mg_scene 的 collage）：assets 里引用这个 id —— C.popOut 破框 / C.layered 字插在人后要原图 + trim:false 的这一张；C.contour 同心环、贴纸直接用。' +
      'Vox2 make_reel_scene 不用先抠（元件写 matte / bg.front 程序自己抠），要用就当 sticker 的 asset（已经透明，不会再按照片卡放）。place_asset 会把它放在画面上层。'
  })
}
