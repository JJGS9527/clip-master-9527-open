/**
 * 快捷工作流：把输入拆成任务（一条任务一个成片），认出每条任务里素材的角色，估一下要多久。
 * - 素材库文件夹：一级文件夹一条任务，子文件夹里的素材算进它；
 * - 文字：用一行 `---` 分隔，一段一条，每段第一行（短的话）当任务名；
 * - 视频链接：一行一条。
 */
import { assetIdsInFolder, rootFolders, type Asset, type Project } from '@kb/project-schema'
import { NODE_SPECS, type QfFlow, type QfInputSource, type QfTaskInput } from '../../../../shared/quickFlow'
import { parseStyleRef, styleCap } from '../../../../shared/quickFlowStyles'

const uid = (): string => `qt-${crypto.randomUUID().slice(0, 10)}`
const MUSIC_RE = /bgm|配乐|音乐|music|伴奏/i

/** 人声：有转写的，或者带声音、名字不像配乐的 */
const voiced = (a: Asset): boolean => Boolean(a.transcript?.words?.length) || (a.hasAudio && !MUSIC_RE.test(a.name))

function rolesOf(flow: QfFlow, assets: Asset[]): { roles: QfTaskInput['roles']; notes: string[] } {
  const notes: string[] = []
  const videos = assets.filter((a) => a.kind === 'video' && !a.alpha)
  const byLen = (list: Asset[]): Asset[] => [...list].sort((x, y) => (y.durationSec ?? 0) - (x.durationSec ?? 0))
  const music = assets.find((a) => a.kind === 'audio' && MUSIC_RE.test(a.name))
  const roles: QfTaskInput['roles'] = { broll: [] }
  if (music) roles.music = music.id
  const wantsMain = flow.scenario === 'talk' || flow.scenario === 'remake' || flow.scenario === 'article'
  const wantsPerson = flow.scenario === 'silentTalk' || (flow.scenario === 'remake' && flow.tail === 'lipsync')
  if (wantsMain) {
    const main = byLen(videos.filter(voiced))[0] ?? byLen(assets.filter((a) => a.kind === 'audio' && voiced(a)))[0]
    if (main) roles.main = main.id
    else notes.push(flow.scenario === 'talk' ? '没找到带人声的口播视频' : '没找到带人声的视频 / 音频')
  }
  if (wantsPerson) {
    const person = roles.main ? assets.find((a) => a.id === roles.main) : byLen(videos.filter((a) => !voiced(a)))[0] ?? byLen(videos)[0]
    if (person) roles.person = person.id
    else notes.push('没找到人物视频')
  }
  const used = new Set([roles.main, roles.person, roles.music].filter(Boolean))
  roles.broll = assets.filter((a) => !used.has(a.id) && (a.kind === 'image' || a.kind === 'video')).map((a) => a.id)
  return { roles, notes }
}

/** 真人口播、视频翻新 / 转文章（从文件夹来时）要一段带人声的主素材 */
const needsMain = (flow: QfFlow): boolean => flow.scenario === 'talk' || flow.scenario === 'remake' || flow.scenario === 'article'
/** 无声口播、翻新接对口型要一段人物画面 */
const needsPerson = (flow: QfFlow): boolean => flow.scenario === 'silentTalk' || (flow.scenario === 'remake' && flow.tail === 'lipsync')

/** 一段文字看着像成稿（够长、有句子），而不是选题 */
export function looksLikeScript(text: string): boolean {
  const t = text.trim()
  return t.length >= 80 && (t.match(/[。！？!?]/g)?.length ?? 0) >= 2
}

export function planTasks(
  project: Project,
  flow: QfFlow,
  source: QfInputSource,
  input: { folderIds?: string[]; text?: string; links?: string }
): { tasks: QfTaskInput[]; estimate: string[] } {
  const tasks: QfTaskInput[] = []
  if (source === 'folders') {
    const tops = rootFolders(project.folders)
    const pick = input.folderIds?.length ? tops.filter((f) => input.folderIds!.includes(f.id)) : tops
    for (const folder of pick) {
      const ids = new Set(assetIdsInFolder(project.assets, project.folders, folder.id))
      const assets = project.assets.filter((a) => ids.has(a.id))
      const { roles, notes } = rolesOf(flow, assets)
      if (!assets.length) notes.push('文件夹是空的')
      // 这条工作流必须有的素材没认出来（真人口播没有口播视频、无声口播没有人物画面…）：默认不勾，免得跑到一半失败
      const missing = (needsMain(flow) && !roles.main) || (needsPerson(flow) && !roles.person)
      if (missing) notes.push('缺这条工作流要的素材，默认不跑（补好素材后重新拆任务，或者勾上试试）')
      tasks.push({ id: uid(), name: folder.name.slice(0, 60), folderId: folder.id, roles, notes, enabled: assets.length > 0 && !missing })
    }
  } else if (source === 'text') {
    const parts = (input.text ?? '')
      .replace(/\r\n/g, '\n')
      .split(/\n\s*-{3,}\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean)
    parts.forEach((part, i) => {
      const first = part.split('\n')[0].trim()
      const titled = first.length <= 30 && part.includes('\n')
      const name = (titled ? first : first.slice(0, 16)) || `第 ${i + 1} 条`
      const body = titled ? part.split('\n').slice(1).join('\n').trim() : part
      tasks.push({ id: uid(), name: name.replace(/[\\/:*?"<>|#]+/g, ' ').trim().slice(0, 40) || `第 ${i + 1} 条`, text: body, roles: { broll: [] }, notes: [], enabled: true })
    })
  } else {
    const links = (input.links ?? '').split(/\s+/).map((l) => l.trim()).filter((l) => /^https?:\/\//i.test(l))
    links.forEach((link, i) => tasks.push({ id: uid(), name: `链接 ${i + 1}`, link, roles: { broll: [] }, notes: [], enabled: true }))
  }
  return { tasks, estimate: estimateOf(flow, tasks) }
}

/** 跑之前的估算：几条、大概多久、哪些设置花钱 / 要下载 */
export function estimateOf(flow: QfFlow, tasks: QfTaskInput[]): string[] {
  const rows=tasks.filter(t=>t.enabled)
  const estimates=rows.map(t=>estimateFlow(t.flow??flow))
  const ai=estimates.reduce((n,v)=>n+v.ai,0)
  const steps=estimates.reduce((n,v)=>n+v.steps,0)
  const total=estimates.reduce((n,v)=>n+v.minutes,0)
  return [
    `本批 ${rows.length} 条，共 ${steps} 步${ai?'，其中 '+ai+' 步使用 AI 对话模型':''}`,
    ...new Set(estimates.flatMap(v=>v.lines)),
    rows.length?`预计约 ${Math.max(1,Math.round(total))} 分钟，实际时间取决于片长和模型`:'未选中工作流'
  ]
}

function estimateFlow(flow: QfFlow) {
  const on=flow.nodes.filter(node=>node.enabled)
  const ai=on.filter(n=>NODE_SPECS[n.kind].mode==='ai' && !(n.kind==='cleanup' && n.settings.judge==='rules')).length
  const lines:string[]=[]
  let perTask=ai*3
  if (on.some((nd) => nd.kind === 'lipsync')) {
    const engine = String(on.find((nd) => nd.kind === 'lipsync')?.settings.engine ?? 'musetalk')
    perTask += engine === 'musetalk' ? 3 : 30
    lines.push(engine === 'musetalk' ? 'AI 对口型（内置 MuseTalk）：1 分钟配音大约 2–4 分钟；第一次用要下载约 1 GB 模型' : 'AI 对口型（外部备用）：很慢，1 分钟配音可能要半小时以上')
  }
  if (on.some((nd) => nd.kind === 'character')) {
    perTask += 3
    lines.push('角色出镜：1 分钟配音大约 1–2 分钟出画面')
  }
  const style = on.find((nd) => nd.kind === 'style')
  const ref = style ? parseStyleRef(String(style.settings.style ?? '')) : null
  const cap = ref ? styleCap(ref.slug, ref.styleId) : null
  if (cap?.newTimeline) {
    perTask += 6
    lines.push('选的风格要渲染 MG / 三维画面，每条多几分钟')
  }
  if (cap?.note) lines.push(`风格提示：${cap.note}`)
  const broll = on.find((nd) => nd.kind === 'broll')
  if (broll?.settings.source === 'gen') lines.push('补素材允许 AI 生成画面：用云端出图会花钱')
  const voice = on.find((nd) => nd.kind === 'voice' || nd.kind === 'character')
  if (voice && /^c-/.test(String(voice.settings.voice ?? ''))) lines.push('选的是云端音色：按字数计费')
  return {ai,steps:on.length,lines,minutes:perTask+2}
}
