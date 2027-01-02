import { checkPigRequest, type PigRequest, type PigResult } from '../../../shared/pig2d'
import { experimentalOffMessage, isExperimentalOn } from './experimental'
import { ensureExternalAssets } from './externalAssets'
import { captureImportTarget } from './ingestMedia'

export async function runPig2d(req: PigRequest): Promise<PigResult & { assetId?: string }> {
  if (!isExperimentalOn('greasePencil2d')) throw Error(experimentalOffMessage('greasePencil2d'))
  checkPigRequest(req)
  const current = captureImportTarget()
  const result = await window.desktop.pig2dMake(req)
  if (req.action !== 'render') return result
  if (!result.video) throw Error('未收到动画文件。' + result.message)
  const video = result.video
  if (!current()) throw Error('工程已切换，未自动导入。动画保存在 ' + video)
  const [asset] = await ensureExternalAssets([video], current)
  if (!asset) throw Error('动画已生成，未能导入素材库。文件保存在 ' + video)
  return { ...result, assetId: asset.id, message: '已导入素材库。' + result.message }
}

export async function dashanTool(args: Record<string, unknown>, plan = false) {
  try {
    const { motion = 'SHOW', background = 'MOUNTAIN', speed = 1 } = args
    let voicePath: string | undefined
    if (args.audioAssetId !== undefined) {
      const { useEditor } = await import('../store')
      const voice = useEditor.getState().project.assets.find(a => a.id === args.audioAssetId && a.kind === 'audio')
      if (!voice?.path) throw Error('请提供当前素材库里的人声音频 ID')
      voicePath = voice.path
    }
    // Only render a bundled preset. Never let tool arguments request a GUI, script or path.
    const result = await runPig2d({ motion, background, speed, voicePath, strength: args.strength,
      action: plan ? 'plan' : 'render',
      ...(plan ? {story:{title:args.title, purpose:args.purpose, format:args.format, shots:args.shots}} : {storyId:args.storyId})
    } as PigRequest)
    if (plan && args.purpose === 'showcase') {
      const { presenterCatalog } = await import('./presenterCatalog')
      return { ok: true, ...result, catalog: presenterCatalog() }
    }
    return { ok: true, ...result }
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) }
  }
}
