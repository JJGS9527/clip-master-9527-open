/**
 * 学习复刻场景：参考视频 → 按帧间隔抽帧 + 切点检测 → 联系表分批阅读 → 用动效设计 / 自定义效果复刻。
 *
 * 循环本体复用 agentRun（多轮工具调用、流式、裁剪、中断都一样），这里只提供：
 * - 场景自己的提示词（shared/learnReplicate.ts 的 LEARN_SYSTEM_PROMPT）；
 * - 五个专用工具（learn_open / learn_view_frames / preview_asset / open_in_motion_design / learn_save_report）；
 * - 从剪辑工具里挑出来复用的那一批（design_motion、define_effect、add_motion、capture_preview…），
 *   执行直接交给 runAgentTool —— 同一份实现，不另写。
 */

import {
  drawMotionAsset,
  drawStickerAsset,
  fontsReady,
  motionAssetById,
  stickerAssetById
} from '@kb/preview-engine'
import { AGENT_TOOLS, type AgentImagePart, type AgentToolDef } from '../../../shared/agentChat'
import {
  LEARN_SHARED_TOOL_NAMES,
  LEARN_SYSTEM_PROMPT,
  LEARN_TOOLS,
  type LearnExtractResult
} from '../../../shared/learnReplicate'
import { toolEditor as useEditor } from '../store'
import { useMotionDesign } from '../store/motionDesignStore'
import { useSettings } from '../store/settingsStore'
import type { AgentScene } from './agentRun'
import { runAgentTool, type AgentToolResult } from './agentTools'
import { compactTimelineSnapshot } from './timelineDigest'
import { customDocInfo } from './customAssets'
import { creatorProfilePrompt } from './creatorProfile'
import { uiAction } from './uiLog'
import { openWindow } from './windowOpeners'

function reply(payload: Record<string, unknown>): AgentToolResult {
  return { content: JSON.stringify(payload) }
}

function num(value: unknown): number | undefined {
  const parsed = typeof value === 'string' ? Number(value) : value
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : undefined
}

/** 本次会话抽过的结果（重启后丢了也没关系：读帧时主进程会把切点等概况一起带回来） */
const sessions = new Map<string, LearnExtractResult>()
/** 每个学习会话读到第几张了（下一批从哪开始），写进系统段，「继续」之后模型不用从头翻历史 */
const readProgress = new Map<string, number>()

/**
 * 进行中的学习会话概况，每轮注入系统段。
 *
 * 一次学习动辄十几批联系表，跑满轮数后用户说「继续」，新一轮的历史裁剪会先丢掉最早的消息 ——
 * 恰好是 learn_open 的返回（会话 id、帧率、间隔、切点统计）。没有这些，模型只能重新抽帧或凭残缺的笔记汇总。
 */
function activeSessionsPrompt(): string {
  const recent = [...sessions.values()].slice(-3)
  if (!recent.length) return ''
  const lines = recent.map((item) => {
    const read = readProgress.get(item.sessionId) ?? 0
    const stats = item.kind === 'video' ? shotStats(item.cuts, item.durationSec, item.fps) : null
    return (
      `- sessionId=${item.sessionId}：${item.kind === 'image' ? '参考图' : `视频 ${item.durationSec} 秒，${item.fps} fps`}，` +
      `共 ${item.frames.length} 张（每 ${item.effectiveInterval} 帧一张），已读到第 ${read} 张` +
      (read < item.frames.length ? `，下一批 from:${read}` : '，已全部读完') +
      (stats ? `；镜头 ${String(stats.镜头数)} 个，平均 ${String(stats.平均镜头秒)} 秒，每分钟 ${String(stats.每分钟刀数)} 刀` : '')
    )
  })
  return ['', '<learn_sessions>', ...lines, '</learn_sessions>'].join('\n')
}

function newSessionId(): string {
  return `learn-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 6)}`
}

function timecode(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec - m * 60
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`
}

/** 切点 → 每个镜头的时长统计（节奏分析的硬数据） */
function shotStats(cuts: number[], durationSec: number, fps: number): Record<string, unknown> | null {
  if (durationSec <= 0) return null
  const bounds = [0, ...cuts.filter((cut) => cut > 0 && cut < durationSec), durationSec]
  const shots = bounds.slice(1).map((end, index) => end - (bounds[index] ?? 0)).filter((len) => len > 0.02)
  if (!shots.length) return null
  const sorted = [...shots].sort((a, b) => a - b)
  const avg = shots.reduce((sum, len) => sum + len, 0) / shots.length
  const median = sorted[Math.floor(sorted.length / 2)] ?? avg
  const toFrames = (sec: number): number => Math.round(sec * Math.max(1, fps))
  return {
    镜头数: shots.length,
    平均镜头秒: Number(avg.toFixed(2)),
    中位镜头秒: Number(median.toFixed(2)),
    最短镜头: `${sorted[0]?.toFixed(2)} 秒（${toFrames(sorted[0] ?? 0)} 帧）`,
    最长镜头: `${sorted[sorted.length - 1]?.toFixed(2)} 秒`,
    每分钟刀数: Number(((cuts.length / Math.max(0.1, durationSec)) * 60).toFixed(1)),
    镜头时长序列秒: shots.slice(0, 60).map((len) => Number(len.toFixed(2)))
  }
}

async function learnOpen(args: Record<string, unknown>, signal?: AbortSignal): Promise<AgentToolResult> {
  const path = typeof args.path === 'string' ? args.path.trim() : ''
  if (!path) return reply({ ok: false, message: '要给 path（用户附件那行里的路径）' })
  if (signal?.aborted) return reply({ ok: false, message: '已停止' })
  const ai = useSettings.getState().ai
  const interval = num(args.interval) ?? ai.learnFrameInterval
  const sessionId = newSessionId()
  uiAction('learn', '学习复刻：抽帧', { path, interval, sessionId })
  useEditor.getState().setStatus('学习复刻：正在按帧间隔抽帧、检测镜头切换…')
  // 停止按钮 → 主进程 kill 正在跑的 ffmpeg。不接的话长参考要等两遍完整解码跑完才停得下来
  const onAbort = (): void => {
    void window.desktop.learnCancel(sessionId).catch(() => undefined)
  }
  signal?.addEventListener('abort', onAbort, { once: true })
  let result: LearnExtractResult
  try {
    result = await window.desktop.learnExtract({
      path,
      frameInterval: interval,
      maxFrames: ai.learnMaxFrames,
      shortSide: ai.learnShortSide,
      startSec: num(args.startSec),
      durationSec: num(args.durationSec),
      sceneThreshold: num(args.sceneThreshold),
      sessionId
    })
  } finally {
    signal?.removeEventListener('abort', onAbort)
  }
  if (result.cancelled) {
    useEditor.getState().setStatus('学习复刻：已停止抽帧')
    return reply({ ok: false, message: '用户停止了抽帧' })
  }
  if (!result.ok) {
    useEditor.getState().setStatus(`学习复刻：${result.message}`)
    return reply({ ok: false, message: result.message })
  }
  sessions.set(result.sessionId, result)
  useEditor.getState().setStatus(`学习复刻：${result.message}`)
  if (result.kind === 'image') {
    return reply({
      ok: true,
      message: '参考图已读入。用 learn_view_frames detail:true 看它。',
      sessionId: result.sessionId,
      kind: 'image',
      尺寸: `${result.width}×${result.height}`
    })
  }
  const stats = shotStats(result.cuts, result.durationSec, result.fps)
  const perSheet = 12
  return reply({
    ok: true,
    message:
      `${result.message}。共 ${result.frames.length} 张，每 ${result.effectiveInterval} 帧一张` +
      `（源 ${result.fps} fps，相邻两张相隔 ${(result.effectiveInterval / Math.max(1, result.fps)).toFixed(3)} 秒）。` +
      `接下来用 learn_view_frames 从 from:0 开始按顺序看完（每次 24 张 = 两张联系表，大约要看 ${Math.ceil(result.frames.length / 24)} 次）。`,
    sessionId: result.sessionId,
    kind: 'video',
    源: { 尺寸: `${result.width}×${result.height}`, 帧率: result.fps, 时长秒: result.durationSec, 总帧数: result.totalFrames, 有声音: result.hasAudio },
    抽帧: {
      张数: result.frames.length,
      请求间隔: result.requestedInterval,
      实际间隔: result.effectiveInterval,
      ...(result.effectiveInterval > result.requestedInterval ? { 说明: '帧数超过上限，间隔已等比放大；要更细就用 startSec/durationSec 只看一段' } : {})
    },
    镜头切点秒: result.cuts.slice(0, 120).map((cut) => Number(cut.toFixed(2))),
    ...(stats ? { 节奏: stats } : {}),
    联系表: `每张联系表 ${perSheet} 格`
  })
}

// ── 联系表 ──

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })
}

type ReadFrame = { index: number; frame: number; timeSec: number; mime: 'image/jpeg'; data: string }

/**
 * 把一批帧拼成一张带标注的联系表。
 *
 * 一张图十几格而不是一格一张：模型对「一张图里的相邻画面」的变化比较最敏感
 * （字幕弹出、镜头推进这些都靠前后对比才看得出来），而且图片按张计费，拼起来省得多。
 */
async function contactSheet(frames: ReadFrame[], cutAfter: Set<number>): Promise<AgentImagePart | null> {
  const images = await Promise.all(frames.map((item) => loadImage(`data:${item.mime};base64,${item.data}`)))
  const first = images.find(Boolean)
  if (!first) return null
  const portrait = first.naturalHeight > first.naturalWidth
  const cols = portrait ? 6 : 4
  const rows = Math.ceil(frames.length / cols)
  const maxWidth = 1600
  const cellW = Math.floor(maxWidth / cols)
  const cellH = Math.round((cellW * first.naturalHeight) / Math.max(1, first.naturalWidth))
  const label = 22
  const canvas = document.createElement('canvas')
  canvas.width = cellW * cols
  canvas.height = (cellH + label) * rows
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#111317'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.textBaseline = 'middle'
  ctx.font = '600 13px "Microsoft YaHei", sans-serif'
  frames.forEach((item, i) => {
    const x = (i % cols) * cellW
    const y = Math.floor(i / cols) * (cellH + label)
    const image = images[i]
    if (image) ctx.drawImage(image, x, y, cellW, cellH)
    const cut = cutAfter.has(item.index)
    ctx.fillStyle = cut ? '#7f1d1d' : '#1f2430'
    ctx.fillRect(x, y + cellH, cellW, label)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(`${cut ? '✂ ' : ''}#${item.index}  f${item.frame}  ${timecode(item.timeSec)}`, x + 6, y + cellH + label / 2)
    // 格子之间的分隔线，别让相邻两张糊成一张
    ctx.strokeStyle = '#000000'
    ctx.lineWidth = 2
    ctx.strokeRect(x + 1, y + 1, cellW - 2, cellH + label - 2)
  })
  const url = canvas.toDataURL('image/jpeg', 0.82)
  return { mime: 'image/jpeg', data: url.slice(url.indexOf(',') + 1) }
}

async function learnViewFrames(args: Record<string, unknown>): Promise<AgentToolResult> {
  const sessionId = typeof args.sessionId === 'string' ? args.sessionId.trim() : ''
  if (!sessionId) return reply({ ok: false, message: '要给 sessionId（learn_open 返回的）' })
  const detail = args.detail === true
  const from = Math.max(0, Math.round(num(args.from) ?? 0))
  const count = Math.max(1, Math.min(detail ? 4 : 48, Math.round(num(args.count) ?? (detail ? 2 : 24))))
  const read = await window.desktop.learnReadFrames({ sessionId, from, count })
  if (!read.ok || !read.frames.length) return reply({ ok: false, message: read.message })
  const cached = sessions.get(sessionId)
  const cuts = cached?.cuts ?? read.cuts ?? []
  const total = cached?.frames.length ?? read.total ?? 0
  const frames = read.frames as ReadFrame[]
  // 「切点后第一张」：它的时间 ≥ 某个切点、而上一张 < 这个切点
  const cutAfter = new Set<number>()
  for (let i = 0; i < frames.length; i += 1) {
    const current = frames[i] as ReadFrame
    const previousTime = i > 0 ? (frames[i - 1] as ReadFrame).timeSec : current.timeSec - 1e-6 - (cached ? cached.effectiveInterval / Math.max(1, cached.fps) : 0.07)
    if (cuts.some((cut) => cut > previousTime && cut <= current.timeSec + 1e-6)) cutAfter.add(current.index)
  }
  const images: AgentImagePart[] = []
  if (detail) {
    for (const item of frames) images.push({ mime: item.mime, data: item.data })
  } else {
    for (let start = 0; start < frames.length; start += 12) {
      const sheet = await contactSheet(frames.slice(start, start + 12), cutAfter)
      if (sheet) images.push(sheet)
    }
  }
  if (!images.length) return reply({ ok: false, message: '联系表拼不出来（帧图片读不出来）' })
  const last = frames[frames.length - 1] as ReadFrame
  const next = last.index + 1
  const progress = readProgress.get(sessionId) ?? 0
  readProgress.set(sessionId, Math.max(progress, next))
  return {
    visionPrompt: detail
      ? '看清细节：字体气质、字重、描边 / 投影 / 底板、边角圆角、颜色色值，记下来。'
      : '请逐格记录：哪一格发生了剪切（✂）、字幕的样式与出现方式、包装元素的位置 / 配色 / 入场帧数、转场类型、镜头运动，带上序号或时间码。' +
      '**先把这一批的观察用文字写下来再读下一批** —— 读下一批时这批图会被移出上下文，只有你写下的笔记会留下。全部看完再汇总。',
    content: JSON.stringify({
      ok: true,
      message:
        `${detail ? '单张大图' : `${images.length} 张联系表`}：第 ${frames[0]?.index}–${last.index} 张（共 ${total} 张）。` +
        (cutAfter.size ? `带 ✂ 的是镜头切换后的第一张：#${[...cutAfter].join('、#')}。` : '这一批里没有镜头切换。') +
        (total && next < total ? `下一批从 from:${next} 开始。` : '已经看到最后一张了，可以汇总了。'),
      帧: frames.map((item) => ({ 序号: item.index, 源帧: item.frame, 时间: timecode(item.timeSec) }))
    }),
    images
  }
}

// ── 渲染一个动效 / 贴纸给模型对比 ──

function aspectSize(aspect: unknown): { width: number; height: number } {
  if (aspect === 'landscape') return { width: 1920, height: 1080 }
  if (aspect === 'portrait') return { width: 1080, height: 1920 }
  if (aspect === 'square') return { width: 1080, height: 1080 }
  const project = useEditor.getState().project
  return { width: project.width, height: project.height }
}

async function previewAsset(args: Record<string, unknown>): Promise<AgentToolResult> {
  const kind = args.kind === 'sticker' ? 'sticker' : 'motion'
  const id = typeof args.id === 'string' ? args.id.trim() : ''
  const def = kind === 'sticker' ? stickerAssetById(id) : motionAssetById(id)
  if (!def) return reply({ ok: false, message: `${kind === 'sticker' ? '贴纸' : '动效'} id「${id}」不存在` })
  const progresses = (Array.isArray(args.progresses) ? args.progresses : [0.08, 0.2, 0.5, 0.92])
    .map((item) => num(item))
    .filter((item): item is number => item !== undefined)
    .map((item) => Math.min(1, Math.max(0, item)))
    .slice(0, 6)
  if (!progresses.length) progresses.push(0.5)
  await fontsReady()
  const size = aspectSize(args.aspect)
  // 短边 360：看得清布局和字，又不会把上下文撑爆
  const scale = 360 / Math.max(1, Math.min(size.width, size.height))
  const w = Math.max(2, Math.round(size.width * scale))
  const h = Math.max(2, Math.round(size.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return reply({ ok: false, message: '画布不可用' })
  const video = args.background === 'video'
  const images: AgentImagePart[] = []
  for (const progress of progresses) {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.clearRect(0, 0, w, h)
    if (video) {
      // 模拟口播画面：灰调渐变 + 中间一个人像轮廓（和动效设计窗口的自检底图同一套）
      const g = ctx.createLinearGradient(0, 0, w, h)
      g.addColorStop(0, '#8a8f96')
      g.addColorStop(1, '#3b4048')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = 'rgba(232,196,170,0.55)'
      ctx.beginPath()
      ctx.ellipse(w * 0.5, h * 0.4, Math.min(w, h) * 0.13, Math.min(w, h) * 0.17, 0, 0, Math.PI * 2)
      ctx.fill()
    } else {
      const cell = Math.max(6, Math.round(Math.min(w, h) / 12))
      ctx.fillStyle = '#20232a'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#2b2f37'
      for (let y = 0; y < h; y += cell) {
        for (let x = 0; x < w; x += cell) {
          if ((((x / cell) | 0) + ((y / cell) | 0)) & 1) ctx.fillRect(x, y, cell, cell)
        }
      }
    }
    ctx.save()
    try {
      if (kind === 'sticker') drawStickerAsset(ctx, id, progress, w, h, undefined, 1)
      else drawMotionAsset(ctx, id, progress, w, h, undefined, undefined, 1)
    } finally {
      ctx.restore()
    }
    ctx.fillStyle = 'rgba(0,0,0,0.55)'
    ctx.fillRect(0, h - 18, 64, 18)
    ctx.fillStyle = '#ffffff'
    ctx.font = '12px sans-serif'
    ctx.textBaseline = 'middle'
    ctx.fillText(`p=${progress.toFixed(2)}`, 5, h - 9)
    const url = canvas.toDataURL('image/jpeg', 0.82)
    images.push({ mime: 'image/jpeg', data: url.slice(url.indexOf(',') + 1) })
  }
  return {
    visionPrompt: '这是你复刻出来的元件。和参考逐项对比：位置、大小比例、颜色、字重、入场到位的时机；不像就改了再看，像了就告诉用户。',
    content: JSON.stringify({
      ok: true,
      message:
        `「${def.name}」在进度 ${progresses.map((p) => p.toFixed(2)).join(' / ')} 的样子（左下角标了进度）。` +
        '和参考帧逐项对比：位置、大小比例、颜色、字重、入场到位的时机；不像就改了再看。',
      画幅: `${size.width}×${size.height}`
    }),
    images
  }
}

function openInMotionDesign(args: Record<string, unknown>): AgentToolResult {
  const id = typeof args.id === 'string' ? args.id.trim() : ''
  if (!id) return reply({ ok: false, message: '要给 id' })
  const info = customDocInfo(id)
  if (info?.category === 'effect') {
    return reply({ ok: false, message: '这是自定义效果（分屏 / 排版 / 花字），不在动效设计窗口里编辑；用 define_effect overwrite:true 改' })
  }
  const loaded = useMotionDesign.getState().loadSavedDoc(id)
  if (!loaded.ok) return reply({ ok: false, message: loaded.message })
  const opened = openWindow('motionDesign')
  return reply({
    ok: true,
    message: opened ? `已载入动效设计窗口：${loaded.message}` : `已载入，但窗口没能自动打开，请从菜单栏打开「动效设计」。${loaded.message}`
  })
}

async function learnSaveReport(args: Record<string, unknown>): Promise<AgentToolResult> {
  const title = (typeof args.title === 'string' ? args.title : '').trim().slice(0, 40) || '风格说明书'
  const report = typeof args.report === 'string' ? args.report : ''
  if (!report.trim()) return reply({ ok: false, message: 'report 是空的' })
  const scope: 'cache' | 'asset' = args.asAsset === true ? 'asset' : 'cache'
  // UTF-8 → base64（btoa 只认 Latin-1，中文要先编码成字节）
  const bytes = new TextEncoder().encode(report.startsWith('#') ? report : `# ${title}\n\n${report}`)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  const saved = await window.desktop.storageWriteFile({
    category: 'learning',
    scope,
    name: `${title.replace(/[\\/:*?"<>|]+/g, '_')}.md`,
    dataBase64: btoa(binary)
  })
  if (!saved.ok) return reply({ ok: false, message: saved.message || '保存失败' })
  useEditor.getState().setStatus(`风格说明书已保存：${saved.path}`)
  return reply({
    ok: true,
    message: `已保存「${title}」到${scope === 'asset' ? '资产目录「学习复刻」（所有工程可用）' : '工程缓存「学习复刻」'}：${saved.path}`,
    path: saved.path
  })
}

const LEARN_TOOL_NAMES = new Set(LEARN_TOOLS.map((tool) => tool.name))

async function runLearnTool(name: string, rawArgs: string, ctx?: { signal?: AbortSignal }): Promise<AgentToolResult> {
  if (!LEARN_TOOL_NAMES.has(name)) {
    /**
     * 只执行这个场景声明过的工具。
     *
     * 模型可能凭剪辑模式的记忆、或者用户话里的词调一个没给它的工具（delete_clip、auto_grade…）。
     * 直接转给剪辑那套执行的话，「先分析再动手」的学习模式就能不打招呼地改用户的时间线。
     */
    if (!LEARN_SHARED_TOOL_NAMES.includes(name)) {
      return reply({ ok: false, message: `学习复刻模式里没有「${name}」这个工具。要剪辑时间线，请让用户切回「剪辑」模式。` })
    }
    return runAgentTool(name, rawArgs)
  }
  let args: Record<string, unknown> = {}
  try {
    args = rawArgs ? (JSON.parse(rawArgs) as Record<string, unknown>) : {}
  } catch {
    return reply({ ok: false, message: '工具参数不是合法 JSON' })
  }
  try {
    if (name === 'learn_open') return await learnOpen(args, ctx?.signal)
    if (name === 'learn_view_frames') return await learnViewFrames(args)
    if (name === 'preview_asset') return await previewAsset(args)
    if (name === 'open_in_motion_design') return openInMotionDesign(args)
    return await learnSaveReport(args)
  } catch (error) {
    return reply({ ok: false, message: error instanceof Error ? error.message : String(error) })
  }
}

function learnSettingsPrompt(): string {
  const ai = useSettings.getState().ai
  return [
    '',
    '# 当前学习设置（设置 → AI 剪辑 → 学习复刻）',
    `- 每 ${ai.learnFrameInterval} 帧读 1 帧，最多 ${ai.learnMaxFrames} 帧，帧短边 ${ai.learnShortSide} 像素`,
    '- 用户想看得更细 / 更快，可以用 configure_settings 改 learnFrameInterval / learnMaxFrames / learnShortSide，或者 learn_open 临时传 interval'
  ].join('\n')
}

const SHARED_TOOLS: AgentToolDef[] = AGENT_TOOLS.filter((tool) => LEARN_SHARED_TOOL_NAMES.includes(tool.name))

/** 学习复刻场景（对话窗口切到「学习复刻」时用） */
export const LEARN_SCENE: AgentScene = {
  name: '学习复刻',
  systemMessages: () => [
    { role: 'system', content: LEARN_SYSTEM_PROMPT },
    { role: 'system', content: learnSettingsPrompt() },
    // 画像：复刻时要知道「用户自己的风格」才能判断哪些该学、哪些要改成他的样子（永远一条，条数不能变）
    { role: 'system', content: creatorProfilePrompt() }
  ],
  // 每轮会变的：学习进度 + 时间线快照。附在最后一条消息末尾，不挡在历史前面（见 AgentScene.tailContext）
  tailContext: () => `${activeSessionsPrompt()}\n<editor_state>\n${compactTimelineSnapshot()}\n</editor_state>`,
  tools: [...LEARN_TOOLS, ...SHARED_TOOLS],
  runTool: runLearnTool,
  // 各工具自己带更具体的追问语（联系表 / 大图 / 复刻预览），这里只是兜底
  visionPrompt: '核对这些画面：和要复刻的参考逐项对比，不像就改了再看。',
  usePlan: true,
  /**
   * 逐批读帧 + 复刻预览，一条参考片轻松二三十轮。learn_ 工具都算只读，
   * 「还在推进就自动延长」对这个场景基本不生效，所以起步值直接给高一点。
   */
  maxRounds: 40
}
