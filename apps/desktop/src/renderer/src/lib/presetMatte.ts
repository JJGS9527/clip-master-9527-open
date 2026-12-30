/**
 * 现成的透明版（Asset.matte）：角色主播（make_character_talk）渲染时一次出两份，带背景的当口播主画面、透明的挂在它的 matte 上。
 *
 * 各处抠像（apply_matting、抠出一层 matte_layer、抠素材 cutout_asset、讲解卡片 / 分镜卡点这些风格里的抠像…）
 * 碰到有现成透明版的素材就直接用它，不跑人像模型 —— 人像模型认不出水果和方块人，抠出来是一团糟；
 * 透明版是同一次渲染出来的，逐帧对齐、边缘干净，而且是立刻好。
 *
 * 抠像结果的约定是「从这一段的开头起算」（store.applyMattingResult 把覆盖段的入点设成 0）：
 * 要的是从头开始的就直接给整条透明版；要的是中间一段就让主进程把那一段截出来（重新编码，几秒钟）。
 */
import { getTimeline, type Asset } from '@kb/project-schema'
import { toolEditor as useEditor } from '../store'
import { aiMattingPreferences, type MattingApplyRequest, type MattingApplyResult } from '../../../shared/matting'

/** 这个文件（按路径找素材）的现成透明版 */
export function presetMatteOf(sourcePath: string): { host: Asset; matte: Asset } | null {
  if (!sourcePath) return null
  const assets = useEditor.getState().project.assets
  const host = assets.find((a) => a.path === sourcePath && a.matte?.assetId)
  if (!host?.matte) return null
  const matte = assets.find((a) => a.id === host.matte?.assetId)
  return matte?.path ? { host, matte } : null
}

/**
 * 当前时间线上有没有带现成透明版的素材：本机没装人像抠像模型时，各风格「能不能抠」的判断按它放行
 * （放行以后真正抠的那一步走 applyMattingPreferPreset：有透明版的立刻好，没有的照常报「没装模型」）
 */
export function timelineHasPresetMatte(): boolean {
  const project = useEditor.getState().project
  let timeline
  try {
    timeline = getTimeline(project)
  } catch {
    return false
  }
  const withMatte = new Set(project.assets.filter((a) => a.matte?.assetId).map((a) => a.id))
  return withMatte.size > 0 && timeline.clips.some((c) => withMatte.has(c.assetId))
}

/** 「本机能用的抠像效果」：没装模型、但时间线上有带透明版的素材时也给一个（真正抠的时候走透明版） */
export function withPresetMatteEffect(found: import('../../../shared/matting').AiMattingEffectId | null): import('../../../shared/matting').AiMattingEffectId | null {
  return found ?? (timelineHasPresetMatte() ? 'fx-auto-matte' : null)
}

/** 抠像：素材有现成透明版就用它（要的是中间一段就截出来），没有就照常跑模型 */
export async function applyMattingPreferPreset(req: MattingApplyRequest): Promise<MattingApplyResult> {
  const algorithm = req.effectId === 'fx-algorithm-matte' || (req.aiMethod ?? aiMattingPreferences().aiMethod) === 'algorithm'
  const hit = req.output === 'roto' || req.hints || algorithm ? null : presetMatteOf(req.sourcePath)
  if (!hit) {
    // 手工窗口和 3D 节点已持有自己的任务号。批量风格的进度只回写发起本次任务的时间线。
    if (req.jobId || !window.desktop.onMattingProgress) return window.desktop.applyMatting(req)
    const jobId = 'ai-matte-' + crypto.randomUUID()
    const owner = useEditor.getState()
    const timeline = owner.project.activeTimelineId
    const off = window.desktop.onMattingProgress(p => {
      if (p.jobId !== jobId) return
      const state = useEditor.getState()
      if (state.projectEpoch !== owner.projectEpoch || state.project.activeTimelineId !== timeline) return
      state.setStatus(p.message + '（' + Math.round(p.percent) + '%）')
    })
    try {
      owner.setStatus('准备抠像 · ' + req.sourceName + '（' + (req.startSec || 0).toFixed(1) + ' 秒起）')
      return await window.desktop.applyMatting({ ...req, jobId })
    } finally {
      off()
    }
  }
  const { matte } = hit
  const fps = Math.max(1, req.fps)
  const startFrame = Math.round(Math.max(0, req.startSec) * fps)
  const wantFrames = Math.max(1, Math.round(Math.max(0, req.durationSec) * fps))
  const hasAudio = Boolean(req.hasAudio && matte.hasAudio)
  const base = { width: matte.width, height: matte.height, nativeFps: matte.nativeFps, alpha: true }
  if (startFrame <= 0) {
    return {
      ok: true,
      message: '用的是角色主播自带的透明版（没跑抠像模型）',
      asset: { ...base, path: matte.path, name: matte.name, durationSec: matte.durationSec, durationFrames: matte.durationFrames ?? Math.round(matte.durationSec * fps), hasAudio }
    }
  }
  const cut = await window.desktop.characterHostCutMatte({ path: matte.path, startSec: startFrame / fps, durationSec: wantFrames / fps, hasAudio, name: `${req.sourceName || matte.name}-透明版-${startFrame}` })
  if (!cut.ok || !cut.path) return { ok: false, message: cut.message || '透明版截不出来' }
  return {
    ok: true,
    message: '用的是角色主播自带的透明版（截了要抠的那一段，没跑抠像模型）',
    asset: { ...base, path: cut.path, name: `${matte.name}（${(startFrame / fps).toFixed(1)}s 起）`, durationSec: wantFrames / fps, durationFrames: wantFrames, hasAudio }
  }
}
