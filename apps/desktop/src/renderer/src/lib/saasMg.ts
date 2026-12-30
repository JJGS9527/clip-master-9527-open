/**
 * 三维动效 风格6 的三维 MG 模板（eb7p-mg-* / fx-eb7p-mg-*，表在 preview-engine/src/fxEb7SaasMg.ts）在剪辑页里的落地：
 * - 启动时登记面板预览图（assets/saas3d/<key>.jpg，成片抽的 8 帧横条；scripts/skill-previews/saas-mg-sprites.mjs 生成）；
 * - 动效 / 视频效果窗口双击、拖到时间线时（store → externalInsert）认领：按工程画幅保存 MG 场景 → 渲染（带音效）→ 当视频片段放到那条轨的那一帧。
 *   渲染要几十秒，期间状态栏报进度；同一时间只跑一个，再点会提示「正在渲染」。
 * 编排工具 走的是同一条路（write_mg_scene 模板模式 + render_mg_scene），只是参数由 plan 给。
 */
import { SAAS_MG_TEMPLATES, previewLog, registerSaasMgSprites, saasMgTemplate, type SaasMgTemplate } from '@kb/preview-engine'
import { getTimeline, insertTrackOfKind, mapTimeline, syncTimelineTracks } from '@kb/project-schema'
import { toolEditor as useEditor } from '../store'
import { placeAssetOnTrack, resolveTargetTrack, trackTailFrame } from './agentTools'
import { registerExternalInsert } from './externalInsert'
import { runMgSceneTool, type MgToolDeps } from './mgSceneTools'
import { saasMgSceneNote } from './saasMgEdit'
import phoneMacro from '../assets/saas3d/phone-macro.jpg'
import laptopDolly from '../assets/saas3d/laptop-dolly.jpg'
import keynoteType from '../assets/saas3d/keynote-type.jpg'
import liquidGlass from '../assets/saas3d/liquid-glass.jpg'
import launchX from '../assets/saas3d/launch-x.jpg'

const SPRITES: Record<string, string> = {
  'phone-macro': phoneMacro,
  'laptop-dolly': laptopDolly,
  'keynote-type': keynoteType,
  'liquid-glass': liquidGlass,
  'launch-x': launchX
}

export const SAAS_MG_DEPS: MgToolDeps = { placeAssetOnTrack, resolveTargetTrack, trackTailFrame }

type Raw = Record<string, unknown>
const parse = (content: string): Raw => {
  try {
    return JSON.parse(content) as Raw
  } catch {
    return { ok: false, message: content.slice(0, 200) }
  }
}

let busy = ''

/**
 * 放哪条轨：给的是没锁的视频轨、这一段时间空着就用它；否则（字幕轨 / 音频轨 / 被占了）在最上面新建一条视频轨。
 * 成片是整屏不透明的，放在最上面盖住下面的画面。
 */
function laneFor(timelineId: string, trackId: string, from: number, frames: number): string {
  const project = useEditor.getState().project
  const tl = getTimeline(project, timelineId)
  const free = (id: string): boolean => !tl.clips.some((c) => c.trackId === id && c.startFrame < from + frames && c.startFrame + (c.outFrame - c.inFrame) > from)
  const want = tl.tracks.find((x) => x.id === trackId)
  if (want && want.kind === 'video' && !want.locked && free(want.id)) return want.id
  const ins = insertTrackOfKind(tl.tracks, 'video')
  useEditor.setState({ project: mapTimeline(project, timelineId, (item) => syncTimelineTracks({ ...item, tracks: ins.tracks })) })
  return ins.track.id
}

/** 渲染一个三维 MG 模板并放上时间线（面板入口；参数用模板默认的，放上之后要改字在 AI 对话里说） */
export async function placeSaasMgTemplate(id: string, trackId: string, startFrame: number, timelineId?: string): Promise<boolean> {
  const t = saasMgTemplate(id)
  const ed = useEditor.getState()
  if (!t) return false
  if (busy) {
    ed.setStatus(`正在渲染「${busy}」，等它放上去再加下一个`)
    return false
  }
  const project = ed.project
  const tlId = timelineId ?? project.activeTimelineId
  trackId = laneFor(tlId, trackId, Math.max(0, Math.floor(startFrame)), Math.round(t.sec * Math.max(1, project.fps)))
  // render_mg_scene 放在当前时间线上
  if (tlId !== project.activeTimelineId) ed.setActiveTimeline(tlId)
  busy = t.cn
  ed.setStatus(`正在准备 3D 产品镜头「${t.cn}」（${project.width}×${project.height}）…`)
  try {
    const w = parse(
      (await runMgSceneTool('write_mg_scene', { template: t.example, name: `SaaS·3D·${t.cn}`, notes: saasMgSceneNote(t), width: project.width, height: project.height }, SAAS_MG_DEPS))
        ?.content ?? ''
    )
    const sceneId = typeof w.sceneId === 'string' ? w.sceneId : ''
    if (w.ok === false || !sceneId) throw new Error(String(w.message ?? '场景没保存成'))
    const fps = Math.max(1, useEditor.getState().project.fps)
    const r = parse(
      (await runMgSceneTool('render_mg_scene', { sceneId, wait: true, place: 'at', startSec: Math.max(0, startFrame) / fps, trackId, audio: 'declared' }, SAAS_MG_DEPS))?.content ?? ''
    )
    if (r.ok === false) throw new Error(String(r.message ?? '渲染失败'))
    useEditor
      .getState()
      .setStatus(`已放入 3D 产品镜头「${t.cn}」（${String(r.durationSec ?? t.sec)} 秒，自带音效）——选中这段视频，在属性面板里改字 / 外观 / 时长后点「重新渲染」；换截图在 AI 对话里说`)
    previewLog.info('motion', '3D 产品镜头已放入', { 模板: t.example, 场景: sceneId, 片段: r.clipId })
    return true
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    useEditor.getState().setStatus(`3D 产品镜头「${t.cn}」没放上：${message}`)
    previewLog.warn('motion', '3D 产品镜头没放上', { 模板: t.example, message })
    return false
  } finally {
    busy = ''
  }
}

/** 正在渲染的那个（属性面板上的「重新渲染」按钮按它灰掉） */
export function saasMgBusy(): string {
  return busy
}

/**
 * 属性面板「重新渲染」：同一个场景按改过的参数 / 时长再存一版（模板代码重新取，素材映射沿用），
 * 再渲染、原位换掉时间线上用着这个场景的片段（render_mg_scene place:'replace'，整次替换算一步撤销）。
 */
export async function rerenderSaasMgScene(sceneId: string, t: SaasMgTemplate, params: Record<string, unknown>, duration?: number): Promise<boolean> {
  const ed = useEditor.getState()
  if (busy) {
    ed.setStatus(`正在渲染「${busy}」，等它好了再重新渲染`)
    return false
  }
  busy = t.cn
  ed.setStatus(`正在按新参数重新渲染 3D 产品镜头「${t.cn}」…`)
  try {
    const clean = { ...params }
    delete clean.__assets
    delete clean.__assetIds
    const w = parse(
      (await runMgSceneTool('write_mg_scene', { sceneId, template: t.example, params: clean, notes: saasMgSceneNote(t), ...(duration ? { duration } : {}) }, SAAS_MG_DEPS))?.content ?? ''
    )
    if (w.ok === false) throw new Error(String(w.message ?? '场景没保存成'))
    const r = parse((await runMgSceneTool('render_mg_scene', { sceneId, wait: true, place: 'replace', audio: 'declared' }, SAAS_MG_DEPS))?.content ?? '')
    if (r.ok === false) throw new Error(String(r.message ?? '渲染失败'))
    useEditor.getState().setStatus(`3D 产品镜头「${t.cn}」已按新参数重新渲染：${String(r.message ?? '已替换')}`)
    previewLog.info('motion', '3D 产品镜头已重新渲染', { 模板: t.example, 场景: sceneId, 结果: r.message })
    return true
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    useEditor.getState().setStatus(`3D 产品镜头「${t.cn}」没重新渲染成：${message}`)
    previewLog.warn('motion', '3D 产品镜头重新渲染失败', { 模板: t.example, 场景: sceneId, message })
    return false
  } finally {
    busy = ''
  }
}

let installed = false

/** App 启动时调一次：登记预览图 + 认领动效 / 视频效果窗口里的 3D 产品镜头条目 */
export function installSaasMg(): void {
  if (installed) return
  installed = true
  registerSaasMgSprites(SPRITES)
  registerExternalInsert((_kind, id, trackId, startFrame, timelineId) => {
    if (!saasMgTemplate(id) || !/^(fx-)?eb7p-mg-/.test(id)) return false
    void placeSaasMgTemplate(id, trackId, startFrame, timelineId)
    return true
  })
  previewLog.info('motion', '3D 产品镜头已登记', { 条: SAAS_MG_TEMPLATES.length })
}
