import {
  defaultSettings, flowMainKind, flowProblems, type QfFlow, type QfMediaInfo,
  type QfNode, type QfNodeKind, type QfTaskInput
} from './quickFlow'
import { parseStyleRef, styleCap, styleFits } from './quickFlowStyles'

export const MAX_FLOW_ROWS = 200
export const rowId = (): string => 'qr-' + crypto.randomUUID()
export const makeNode = (kind: QfNodeKind): QfNode => ({
  id: 'qn-' + crypto.randomUUID(), kind, enabled: true, checkpoint: 'off', settings: defaultSettings(kind)
})

export function taskForVideo(flow: QfFlow, asset?: QfMediaInfo): QfTaskInput {
  const roles = { broll: [] as string[], ...(asset ? { main: asset.id, ...(asset.kind === 'video' ? { person: asset.id } : {}) } : {}) }
  return {
    id: rowId(), name: asset?.name.replace(/\.[^.]+$/, '').slice(0,60) || '未命名', roles,
    notes: [], enabled: true, flow: structuredClone(flow)
  }
}

export function changeVoice(flow: QfFlow, enabled: boolean): QfFlow {
  const nodes = [...flow.nodes]
  const hit = nodes.findIndex(n => n.kind === 'voice')
  if (hit >= 0) nodes[hit] = { ...nodes[hit], enabled }
  else if (enabled) {
    const pos = nodes.findIndex(n => ['subtitles','broll','style','grade','music','cover','review','export'].includes(n.kind))
    nodes.splice(pos < 0 ? nodes.length : pos, 0, makeNode('voice'))
  }
  return { ...flow, nodes }
}

export function rowProblems(flow: QfFlow, task: QfTaskInput, media?: QfMediaInfo[]): string[] {
  const problems = flowProblems(flow)
  const on = flow.nodes.filter(n => n.enabled)
  const has = (kind: QfNodeKind): boolean => on.some(n => n.kind === kind)
  const clip = media?.find(m => m.id === task.roles.main)
  const person = media?.find(m => m.id === task.roles.person)
  if (flow.scenario === 'talk' && !task.roles.main) problems.push('请选择视频或音频')
  if (media && task.roles.main && !clip) problems.push('原素材已移除，请重新选择')
  if (has('transcribe') && clip && !clip.hasAudio) problems.push('该素材没有音轨，请换片源或关闭转写')
  if (has('presenterFit') && (!task.roles.person || (media && person?.kind !== 'video'))) problems.push('请指定人物视频')
  if (has('source') && !task.link && !task.roles.main) problems.push('请指定取文稿的视频或链接')
  if (has('script') && !task.text?.trim() && on.find(n => n.kind === 'script')?.settings.mode === 'asis') problems.push('请填写要原样朗读的文稿')
  if (has('voice') && !has('script') && !has('article') && !task.text?.trim() && !(flow.scenario === 'talk' && has('transcribe'))) problems.push('请填写配音文稿或启用原声转写')
  if (has('voice') && has('subtitles') && on.findIndex(n=>n.kind==='voice') > on.findIndex(n=>n.kind==='subtitles')) problems.push('请将配音移到字幕之前')
  const style = on.find(n => n.kind === 'style')
  const ref = style && parseStyleRef(String(style.settings.style ?? ''))
  if (ref) {
    const cap = styleCap(ref.slug, ref.styleId)
    const fit = styleFits(cap, flowMainKind(flow))
    if (!fit.ok) problems.push(fit.why || '这个风格不适用当前输入')
    if (cap?.selfVoice && !has('voice')) problems.push('该风格自带配音，请换用支持原声的风格或启用配音')
  }
  return problems
}
