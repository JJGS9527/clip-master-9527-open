/**
 * 导出封面：按封面原尺寸离屏重画（等图片 / 字体 / 贴纸素材就绪，不带选中框），
 * 写成 PNG，再导入素材库。封面窗口的按钮和 AI 的 export_cover 共用这一份。
 *
 * - scope=cache：进当前工程缓存「封面」（清缓存会被清掉，适合反复试）；
 * - scope=asset：直接进资产目录「封面」（所有工程可用，软件里删不掉）。
 */

import { COVER_FORMAT_LABEL, type CoverFormat, type CoverWriteRequest } from '../../../shared/coverFile'
import { toolEditor as useEditor } from '../store'
import { COVER_VARIANT_RATIOS, hasVisibleCoverContent, useCover, type CoverVariantRatio } from '../store/coverStore'
import { completeAssets } from './completeAsset'
import { coverHasAnimation, coverSize, renderCoverFrames, renderCoverSpec, type CoverSpec } from './coverDraw'
import { desktopCall, uiAction, uiFail } from './uiLog'

export type CoverExportResult = {
  ok: boolean
  message: string
  path?: string
  assetId?: string
  assetName?: string
  width?: number
  height?: number
}

function safeName(name: string | undefined): string {
  const cleaned = (name ?? '').replace(/[\\/:*?"<>|]+/g, '_').trim().slice(0, 40)
  return cleaned || `封面-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}`
}

export async function exportCoverImage(scope: 'cache' | 'asset', name?: string): Promise<CoverExportResult> {
  const editor = useEditor.getState()
  const project = editor.project
  const fps = Math.max(1, project.fps)
  const spec = useCover.getState().spec()
  if (!coverIsDesigned(spec)) return { ok:false, message:'当前封面没有可见内容，请添加底图或显示图层后再导出' }
  const { W, H } = coverSize(spec.aspect, project.width, project.height)
  uiAction('cover', scope === 'asset' ? '封面存为资产' : '导出封面 PNG', { 尺寸: `${W}x${H}`, 图层: spec.layers.length })
  const rendered = await renderCoverSpec(spec, W, H, { mime: 'image/png' })
  if (!rendered) return { ok: false, message: '封面渲染失败（画布不可用）' }
  const base = safeName(name)
  let path = ''
  if (scope === 'asset') {
    const saved = await window.desktop.storageWriteFile({ category: 'cover', scope: 'asset', name: `${base}.png`, dataBase64: rendered.data })
    if (!saved.ok || !saved.path) return { ok: false, message: saved.message || '封面保存失败' }
    path = saved.path
  } else {
    const saved = await window.desktop.saveFrame({ dataBase64: rendered.data, name: base, category: 'cover', ext: '.png' })
    if (!saved.ok || !saved.path) return { ok: false, message: saved.message || '封面保存失败' }
    path = saved.path
  }
  const imported = await window.desktop.importMediaPaths([path], fps)
  const assets = await completeAssets(imported.assets, fps)
  if (assets.length > 0) useEditor.getState().addAssets(assets)
  const asset = assets[0]
  return {
    ok: true,
    path,
    assetId: asset?.id,
    assetName: asset?.name,
    width: rendered.width,
    height: rendered.height,
    message:
      scope === 'asset'
        ? `封面已存为资产（资产目录「封面」，所有工程可用）并加入素材页：${asset?.name ?? path}`
        : `封面已导出到工程缓存「封面」并加入素材页：${asset?.name ?? path}（需要长期保留请「存为资产」）`
  }
}

// ---------------------------------------------------------------------------
// 导出到用户选的位置（封面窗口的「导出」） / 随视频一并导出同名封面（导出弹窗）
// ---------------------------------------------------------------------------

/**
 * 当前封面算不算「设计过」：有图层，或者有底图。
 *
 * 只改了底色不算 —— 一张纯色图当封面没有意义，导出视频时也不该凭空多出一张纯色 PNG。
 */
export function coverIsDesigned(spec: Pick<CoverSpec, 'layers' | 'bgSrc' | 'bgDataUrl'> = useCover.getState()): boolean {
  return hasVisibleCoverContent(spec)
}

/** 封面里有会动的图层：可以导出 GIF 动图 */
export function coverCanAnimate(spec: Pick<CoverSpec, 'layers'> = useCover.getState()): boolean {
  return coverHasAnimation(spec)
}

type CoverPayload = Pick<CoverWriteRequest, 'dataBase64' | 'frames' | 'fps'> & { width: number; height: number }

/** 按格式把当前封面渲染好：PNG / JPG 一整张；GIF 逐帧 */
async function renderCoverPayload(format: CoverFormat): Promise<CoverPayload | null> {
  const project = useEditor.getState().project
  const spec = useCover.getState().spec()
  const { W, H } = coverSize(spec.aspect, project.width, project.height)
  if (format === 'gif') {
    const anim = await renderCoverFrames(spec, W, H)
    return anim ? { frames: anim.frames, fps: anim.fps, width: anim.width, height: anim.height } : null
  }
  const rendered = await renderCoverSpec(spec, W, H, format === 'jpg' ? { mime: 'image/jpeg', quality: 0.92 } : { mime: 'image/png' })
  return rendered ? { dataBase64: rendered.data, width: rendered.width, height: rendered.height } : null
}

export type CoverSaveResult = { ok: boolean; canceled?: boolean; message: string; path?: string }

/**
 * 封面窗口的「导出」：先弹保存对话框（选位置、选 PNG / JPG，有动画时还能选 GIF 动图），再渲染、写盘。
 *
 * 和 {@link exportCoverImage} 分开：那一条是 AI 工具用的（写工程缓存 / 资产并导入素材库），
 * 这里是用户明确要一份文件放到自己选的地方，不往素材库里塞东西。
 */
export async function exportCoverAs(): Promise<CoverSaveResult> {
  const spec = useCover.getState().spec()
  if (!coverIsDesigned(spec)) return { ok: false, message: '封面还是空的：先取帧 / 导入底图，或拖贴纸、动效、文字上来' }
  const animated = coverHasAnimation(spec)
  const project = useEditor.getState().project
  uiAction('cover', '导出封面（选择位置）', { 图层: spec.layers.length, 有动画: animated })
  const picked = await desktopCall('cover', 'coverPickSave', () =>
    window.desktop.coverPickSave({ defaultName: `${project.name || '封面'}-封面`, animated })
  )
  if (picked.canceled) return { ok: false, canceled: true, message: '已取消导出封面' }
  try {
    const payload = await renderCoverPayload(picked.format)
    if (!payload) return { ok: false, message: '封面渲染失败（画布不可用）' }
    const { width, height, ...data } = payload
    // 提示词（图层区「提示词」页）有内容就一起写：图片旁边的同名 .txt
    const promptText = useCover.getState().prompt.trim() ? useCover.getState().prompt : undefined
    const saved = await desktopCall('cover', 'coverWrite', () =>
      window.desktop.coverWrite({
        target: { kind: 'picked', path: picked.path },
        format: picked.format,
        ...data,
        ...(promptText ? { promptText } : {})
      })
    )
    if (!saved.ok) return { ok: false, message: saved.message }
    const promptNote = !promptText ? '' : saved.promptPath ? `；提示词：${saved.promptPath}` : '；提示词 .txt 没写上（详见日志）'
    return {
      ok: true,
      path: saved.path,
      message: `封面已导出（${COVER_FORMAT_LABEL[picked.format]}，${width}×${height}）：${saved.path}${promptNote}`
    }
  } catch (error) {
    return { ok: false, message: uiFail('cover', '导出封面失败', error, { format: picked.format }) }
  }
}

/**
 * 导出视频成功之后，在每个视频旁边写一张同名封面（xxx.mp4 → xxx.png）。
 *
 * 没设计封面就什么都不做（返回空消息）。封面只渲染一次，多条时间线共用。
 * 失败不影响视频本身：视频已经写好了，这里只把原因拼进状态栏。
 */
export async function exportCoverSidecars(videoPaths: string[], format: CoverFormat): Promise<string> {
  const outputs = videoPaths.filter(Boolean)
  if (!outputs.length) return ''
  const variantNote = await exportVariantSidecars(outputs, format === 'gif' ? 'png' : format)
  // 编辑器里打开的就是某个比例版本：那张已经按版本写过了，不再多写一张一模一样的「视频名.png」
  if (!coverIsDesigned() || useCover.getState().activeVariant) return variantNote
  const mainNote = await exportMainSidecars(outputs, format)
  return [mainNote, variantNote].filter(Boolean).join('；')
}

/** 封面有没有比例版本（自动封面做的 4:3 / 3:4…） */
export function coverHasVariants(): boolean {
  return Object.values(useCover.getState().variants).some(hasVisibleCoverContent)
}

/** 比例版本的出图尺寸：短边 1080（3:4 → 1080×1440，4:3 → 1440×1080，9:16 → 1080×1920），平台要的封面一般就是这个档 */
export function variantSize(ratio: CoverVariantRatio): { W: number; H: number } {
  const [w, h] = ratio.split(':').map(Number)
  const short = 1080
  return w >= h ? { W: Math.round((short * w) / h), H: short } : { W: short, H: Math.round((short * h) / w) }
}

/**
 * 每个比例版本在每个视频旁边写一张 `视频名-4x3.png`。
 * 版本是静帧封面（平台的封面位都是静图），GIF 选项在这里按 PNG 出。
 */
export async function exportVariantSidecars(outputs: string[], format: 'png' | 'jpg'): Promise<string> {
  const variants = useCover.getState().variants
  const ratios = COVER_VARIANT_RATIOS.filter((ratio) => hasVisibleCoverContent(variants[ratio]))
  if (!ratios.length) return ''
  uiAction('cover', '随视频导出比例版本封面', { 视频数: outputs.length, 比例: ratios, 格式: format })
  const written: string[] = []
  const failed: string[] = []
  for (const ratio of ratios) {
    const spec = variants[ratio] as CoverSpec
    const { W, H } = variantSize(ratio)
    try {
      const rendered = await renderCoverSpec(spec, W, H, format === 'jpg' ? { mime: 'image/jpeg', quality: 0.92 } : { mime: 'image/png' })
      if (!rendered) {
        failed.push(`${ratio} 渲染失败`)
        continue
      }
      for (const videoPath of outputs) {
        const saved = await desktopCall('cover', 'coverWrite', () =>
          window.desktop.coverWrite({ target: { kind: 'sidecar', videoPath, ratio }, format, dataBase64: rendered.data })
        )
        if (saved.ok) written.push(saved.path)
        else failed.push(`${ratio}：${saved.message}`)
      }
    } catch (error) {
      failed.push(uiFail('cover', `比例版本 ${ratio} 封面没导出`, error))
    }
  }
  if (!written.length) return failed.length ? `比例版本封面没写上：${failed[0]}` : ''
  const where = written.length <= 2 ? written.join('、') : `${written.length} 张，和各自的视频放在一起`
  return `比例版本封面（${ratios.join(' / ')}）：${where}${failed.length ? `；${failed.length} 张失败：${failed[0]}` : ''}`
}

async function exportMainSidecars(outputs: string[], format: CoverFormat): Promise<string> {
  const effective: CoverFormat = format === 'gif' && !coverCanAnimate() ? 'png' : format
  uiAction('cover', '随视频导出同名封面', { 视频数: outputs.length, 格式: effective })
  try {
    const payload = await renderCoverPayload(effective)
    if (!payload) return '封面渲染失败（画布不可用），视频已导出'
    const { width: _width, height: _height, ...data } = payload
    const written: string[] = []
    const failed: string[] = []
    for (const videoPath of outputs) {
      const saved = await desktopCall('cover', 'coverWrite', () =>
        window.desktop.coverWrite({ target: { kind: 'sidecar', videoPath }, format: effective, ...data })
      )
      if (saved.ok) written.push(saved.path)
      else failed.push(saved.message)
    }
    if (!written.length) return `封面没写上：${failed[0] ?? '未知原因'}`
    const where = written.length === 1 ? written[0] : `${written.length} 张，和各自的视频放在一起`
    return `同名封面（${COVER_FORMAT_LABEL[effective]}）：${where}${failed.length ? `；${failed.length} 张失败：${failed[0]}` : ''}`
  } catch (error) {
    return uiFail('cover', '随视频导出封面失败', error, { 视频数: outputs.length })
  }
}
