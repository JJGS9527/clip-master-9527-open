/**
 * 联网找音效的两个对话工具：`search_web_sfx`（搜 CC 授权的真实录音）、`add_web_sfx`（下载 → 存进「我的音效」→ 落到音效轨）。
 *
 * 内置音效是合成的，「快门、收银机、翻书、键盘、人群欢呼、雨声」这类真实录音合成不像；
 * 这里从 Openverse（汇总 Freesound / Jamendo 等）和维基共享资源里找。主进程那半边见 main/webSfx.ts。
 *
 * 下载下来的文件存成文件型音效（useSfx，family = 'web'）：之后在音效面板「AI 生成」里也看得到，
 * 再用就是普通的 add_sfx；落轨走 placeSfx，和内置音效同一条路（自动进音效轨、被占会避让并如实报出来）。
 */
import type { AgentToolResult } from './agentTools'
import { fileEntry } from './sfxCatalog'
import { placeSfx } from './sfxPlace'
import { playheadOf, toolEditor as useEditor } from '../store'
import { useSfx } from '../store/sfxStore'
import { previewLog } from '@kb/preview-engine'
import { getTimeline } from '@kb/project-schema'
import type { WebSfxCandidate } from '../../../shared/webSfx'

export const WEB_SFX_TOOL_NAMES = new Set(['search_web_sfx', 'add_web_sfx'])

type Raw = Record<string, unknown>

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, visualEdit: false, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined

const PROVIDER_NAME: Record<string, string> = { freesound: 'Freesound', jamendo: 'Jamendo', ccmixter: 'ccMixter', wikimedia: 'Wikimedia Commons', wikimedia_audio: 'Wikimedia Commons' }

function providerName(candidate: WebSfxCandidate): string {
  return PROVIDER_NAME[candidate.provider ?? ''] ?? candidate.provider ?? (candidate.source === 'wikimedia' ? 'Wikimedia Commons' : 'Openverse')
}

function rightsNote(candidate: WebSfxCandidate): string {
  if (candidate.rights === 'free') return '可商用、不用署名'
  if (candidate.rights === 'attribution') return '可商用，要署名'
  return '不能商用 / 不能改编（只适合非商业作品）'
}

/** 署名行（CC BY / BY-SA 要写在视频简介或片尾） */
export function sfxCreditLine(candidate: WebSfxCandidate): string {
  return `音效「${candidate.title}」${candidate.author ? ` by ${candidate.author}` : ''}（${candidate.license}，来自 ${providerName(candidate)}）${candidate.pageUrl ? ` ${candidate.pageUrl}` : ''}`
}

/** 搜过的候选（渲染进程这边也留一份：add 的时候要回显标题、授权） */
const seen = new Map<string, WebSfxCandidate>()

async function searchTool(args: Raw): Promise<AgentToolResult> {
  const query = str(args.query)
  if (!query) return fail('缺少 query（音效关键词，中英文都行：快门 / 收银 / 翻书 / whoosh / camera shutter…，中文会自动换成音效库的英文叫法）')
  useEditor.getState().setStatus(`正在联网找音效：${query}…`)
  const result = await window.desktop
    .webSfxSearch({ query, count: num(args.count), maxSec: num(args.maxSec), commercial: args.commercial === true })
    .finally(() => useEditor.getState().setStatus(''))
  const reports = result.sources.map((item) => `${item.source}：${item.ok ? `${item.count} 条` : `失败（${item.message}）`}`)
  if (!result.candidates.length) {
    return fail(result.message, {
      来源情况: reports,
      怎么办:
        '① 用**英文**关键词（音效库的标签几乎都是英文）：快门 camera shutter、收银 cash register、翻书 page turn、键盘 keyboard typing、' +
        '人群欢呼 crowd cheer、心跳 heartbeat、水滴 water drop、硬币 coin、警报 alarm；② 关键词短一点（一两个词）；' +
        '③ 要长的环境声把 maxSec 调大；④ 两个库都连不上（国内一般要开代理）就用内置合成音效：list_sfx。'
    })
  }
  for (const item of result.candidates) seen.set(item.id, item)
  previewLog.log('agent', 'info', '联网找音效', { query, 条: result.candidates.length })
  return json({
    ok: true,
    message: result.message,
    visualEdit: false,
    关键词: query,
    ...(result.queries?.length ? { 实际检索词: result.queries } : {}),
    候选: result.candidates.map((item, index) => ({
      编号: index + 1,
      candidateId: item.id,
      名称: item.title,
      ...(item.durationSec !== undefined ? { 时长: `${item.durationSec} 秒` } : {}),
      授权: `${item.license}（${rightsNote(item)}）`,
      ...(item.author ? { 作者: item.author } : {}),
      来自: providerName(item),
      ...(item.tags?.length ? { 标签: item.tags.slice(0, 6).join(', ') } : {}),
      页面: item.pageUrl
    })),
    ...(result.sources.some((item) => !item.ok) ? { 不可用的库: reports.filter((line) => line.includes('失败')) } : {}),
    怎么挑: '名称和标签对得上、时长合适（点缀音 0.3–2 秒，转场 whoosh 1 秒左右，环境声按需要）的优先；授权优先挑「可商用、不用署名」的。',
    下一步: 'add_web_sfx({ candidateId, startSec }) 下载并落到音效轨（只想先存起来就不传 startSec）。CC BY 的结果里会给一行署名，记得放进视频简介。'
  })
}

async function addTool(args: Raw): Promise<AgentToolResult> {
  const candidateId = str(args.candidateId)
  if (!candidateId) return fail('缺少 candidateId（search_web_sfx 返回的那个）')
  useEditor.getState().setStatus('正在下载音效…')
  const got = await window.desktop.webSfxFetch({ candidateId }).finally(() => useEditor.getState().setStatus(''))
  if (!got.ok || !got.path || !got.candidate) {
    return fail(got.message, { 怎么办: '换一条候选再试；候选过期了（应用重启过）就重新 search_web_sfx。' })
  }
  const candidate = got.candidate
  // 存进「我的音效」：同一个文件不重复存
  const store = useSfx.getState()
  const item =
    store.items.find((entry) => entry.path === got.path) ??
    store.add({
      name: (str(args.name) || candidate.title).slice(0, 40),
      path: got.path,
      durationSec: candidate.durationSec ?? 0,
      prompt: candidate.title,
      negativePrompt: '',
      modelId: providerName(candidate),
      family: 'web',
      seed: 0,
      steps: 0,
      guidance: 0
    })
  const credit = candidate.rights === 'free' ? '' : sfxCreditLine(candidate)
  const place = args.startSec !== undefined || args.startFrame !== undefined || args.place === true
  if (!place) {
    return json({
      ok: true,
      message: `已存进「我的音效」：${item.name}`,
      visualEdit: false,
      sfxId: item.id,
      授权: `${candidate.license}（${rightsNote(candidate)}）`,
      ...(credit ? { 署名: credit } : {}),
      下一步: `要用时 add_sfx({ sfxId: "${item.id}", startSec })`
    })
  }
  const fps = useEditor.getState().project.fps
  const startFrame =
    num(args.startFrame) !== undefined
      ? Math.max(0, Math.round(num(args.startFrame) as number))
      : num(args.startSec) !== undefined
        ? Math.max(0, Math.round((num(args.startSec) as number) * fps))
        : playheadOf(useEditor.getState())
  const placed = await placeSfx(fileEntry(item), { startFrame })
  // 文件型音效的音量要落轨之后在片段上调（placeSfx 的 volume 只对合成音效生效）
  const volume = num(args.volume)
  let clipId = ''
  if (placed.ok && placed.trackId) {
    const timeline = getTimeline(useEditor.getState().project)
    clipId = timeline.clips.find((clip) => clip.trackId === placed.trackId && clip.assetId === placed.assetId && clip.startFrame === placed.startFrame)?.id ?? ''
    if (clipId && volume !== undefined) useEditor.getState().setClipVolume(clipId, Math.min(2, Math.max(0, volume)))
  }
  previewLog.log('agent', 'info', '联网音效已落轨', { candidateId, ok: placed.ok, trackId: placed.trackId, startFrame: placed.startFrame })
  return json({
    ok: placed.ok,
    message: placed.message,
    visualEdit: false,
    sfxId: item.id,
    ...(clipId ? { clipId } : {}),
    trackId: placed.trackId,
    起点秒: placed.startFrame !== undefined ? Number((placed.startFrame / fps).toFixed(2)) : undefined,
    时长秒: placed.durationSec,
    ...(volume !== undefined && clipId ? { 音量: volume } : {}),
    授权: `${candidate.license}（${rightsNote(candidate)}）`,
    ...(credit ? { 署名: credit, 署名放哪: '视频简介或片尾出处（CC BY 要求署名；add_source_credits 读得到它的出处旁注）' } : {}),
    说明: '口播里音效压在人声下面：音量一般 0.3–0.5（volume 参数），同一个音效以后直接 add_sfx 用这个 sfxId。'
  })
}

export async function runWebSfxTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (name === 'search_web_sfx') return searchTool(args)
  if (name === 'add_web_sfx') return addTool(args)
  return null
}
