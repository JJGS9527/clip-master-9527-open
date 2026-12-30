/**
 * 头像小窗主播（make_avatar_host，角色主播技能的「头像小窗」风格）：卡通角色在圆形 / 矩形小窗里说话，
 * 窗外三条声波线跟着声音扩散、小窗跟着说话抖动；嘴按逐字口型换帧，闭嘴时眨眼。
 *
 * 呈现三种：overlay 叠在内容上（角落小窗）/ embed 嵌进内容（内容缩进一个槽、小窗占旁边一栏，互不遮挡）/ center 全屏中间大窗。
 * 1. 配音：generate_voiceover（逐字时间 + 字幕），或 audioAssetId 用现成的配音；配音片段留在时间线上（小窗视频不带声）；
 * 2. 表演：hostPerformance 的口型（逐字）+ 响度 → avatarWindow.planAvatar；
 * 3. 渲染：avatarWindow 逐帧画，走角色主播同一套帧管道编码（overlay / embed 透明 WebM，center 不透明 MP4）；
 * 4. 落轨：放在配音同一时间、最上面的画面轨上方新开一条；embed 给下面的内容挂「变换」缩进槽里。
 */
import { clipEndFrame, getTimeline, type Asset, type AssetTranscript, type Clip } from '@kb/project-schema'
import { toolEditor as useEditor, playheadOf } from '../store'
import type { AgentToolResult } from './agentTools'
import { registerGsDesigns } from '@kb/preview-engine'
import { avatarAsset } from './avatarLayers'
import { completeAssets } from './completeAsset'
import { toolSignal } from './toolSignal'
import { analyzeVoice, decodeVoice, planHost, type HostWord } from './hostPerformance'
import { openEncoder, sendFrame, type Encoder } from './characterHostTools'
import { AVATAR_HOSTS, findAvatarHost, loadAvatarAtlas } from './avatarHosts'
import {
  AVATAR_CORNERS,
  AVATAR_SIDES,
  paintAvatarFrame,
  paintBackdrop,
  paintEmbedFrame,
  placeAvatar,
  planAvatar,
  type AvatarCorner,
  type AvatarLayout,
  type AvatarLook,
  type AvatarShape,
  type AvatarSide
} from './avatarWindow'

type Raw = Record<string, unknown>
export const AVATAR_HOST_TOOL_NAMES: ReadonlySet<string> = new Set(['make_avatar_host'])
export type AvatarHostDeps = { runTool: (name: string, rawArgs: string) => Promise<AgentToolResult> }

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined)
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v))
const hexOk = (v: string): string | null => (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? v : null)
const parse = (r: AgentToolResult): Raw => {
  try {
    return JSON.parse(r.content) as Raw
  } catch {
    return { ok: false, message: r.content }
  }
}

/** 提示词里的说法 → 小窗形状 / 呈现方式（AI 常直接写中文） */
function shapeOf(v: string): AvatarShape | null {
  if (!v) return 'circle'
  if (/^(circle|round|圆|圆形|圆窗|圆形小窗|圆头像)$/i.test(v)) return 'circle'
  if (/^(rect|rectangle|square|card|矩形|方形|方窗|矩形小窗|卡片)$/i.test(v)) return 'rect'
  return null
}
function layoutOf(v: string): AvatarLayout | null {
  if (!v) return 'overlay'
  if (/^(overlay|叠加|叠在上面|悬浮|角落)$/i.test(v)) return 'overlay'
  if (/^(embed|inline|嵌入|嵌在内容里|占位|分栏)$/i.test(v)) return 'embed'
  if (/^(center|fullscreen|全屏|居中|全屏中间)$/i.test(v)) return 'center'
  return null
}

const MAX_SEC = 15 * 60

/** 最上面一条画面轨的上方新开一条，返回新轨 id（小窗压在所有画面之上，字幕轨仍在它上面） */
function newTopVideoTrack(): string {
  const st = useEditor.getState()
  const tl = getTimeline(st.project)
  // 轨道表从上往下排（下标 0 在最上面）：第一条画面轨（video / mixed）就是最上面那条
  const top = tl.tracks.find((t) => t.kind === 'video' || t.kind === 'mixed') ?? tl.tracks.find((t) => t.kind !== 'audio')
  if (!top) return ''
  const before = new Set(tl.tracks.map((t) => t.id))
  st.insertTrackBeside(top.id, 'above')
  const after = getTimeline(useEditor.getState().project).tracks
  return after.find((t) => !before.has(t.id))?.id ?? ''
}

/** embed：这段时间里被小窗挤开的内容（画面 / 图片片段） */
function contentClips(from: number, to: number, exclude: Set<string>): Clip[] {
  const st = useEditor.getState()
  const tl = getTimeline(st.project)
  const audioTracks = new Set(tl.tracks.filter((t) => t.kind === 'audio').map((t) => t.id))
  return tl.clips.filter((c) => {
    if (exclude.has(c.id) || audioTracks.has(c.trackId) || !c.hasVideo) return false
    if (c.effect || c.motion || c.sticker || c.subtitle) return false
    const a = st.project.assets.find((x) => x.id === c.assetId)
    if (!a || (a.kind !== 'video' && a.kind !== 'image')) return false
    return c.startFrame < to && clipEndFrame(c) > from
  })
}

async function makeAvatarHost(args: Raw, deps: AvatarHostDeps): Promise<AgentToolResult> {
  const def = findAvatarHost(str(args.character))
  if (!def) return fail(`character 只能是 ${AVATAR_HOSTS.map((h) => `${h.id}（${h.label}）`).join(' / ')}`)
  const shape = shapeOf(str(args.window))
  if (!shape) return fail('window 只能是 circle（圆形小窗）/ rect（矩形小窗）')
  const layout = layoutOf(str(args.layout))
  if (!layout) return fail('layout 只能是 overlay（叠在内容上）/ embed（嵌进内容、各占一块）/ center（全屏中间）')
  const corner = (AVATAR_CORNERS as readonly string[]).includes(str(args.corner)) ? (str(args.corner) as AvatarCorner) : undefined
  const side = (AVATAR_SIDES as readonly string[]).includes(str(args.side)) ? (str(args.side) as AvatarSide) : undefined
  const state0 = useEditor.getState()
  const fps = Math.max(1, Math.round(state0.project.fps))
  const W = Math.round(state0.project.width / 2) * 2
  const H = Math.round(state0.project.height / 2) * 2
  if (W < 64 || H < 64) return fail(`工程画幅不对（${W}×${H}）：先 set_project_format`)
  const text = str(args.text)
  let audioAssetId = str(args.audioAssetId)
  let voiceClipId = ''
  let voiceNote = ''
  // 1. 配音
  if (!audioAssetId) {
    if (!text) return fail('给 text（口播文案），或者 audioAssetId（素材库里现成的配音）')
    const vo = parse(
      await deps.runTool(
        'generate_voiceover',
        JSON.stringify({
          text,
          ...(str(args.engine) ? { engine: str(args.engine) } : {}),
          ...(str(args.model) ? { model: str(args.model) } : {}),
          ...(str(args.voice) ? { voice: str(args.voice) } : {}),
          ...(num(args.speed) !== undefined ? { speed: num(args.speed) } : {}),
          ...(str(args.emotion) ? { emotion: str(args.emotion) } : {}),
          ...(str(args.instruct) ? { instruct: str(args.instruct) } : {}),
          align: true,
          subtitles: args.subtitles !== false,
          trackId: 'auto',
          ...(num(args.startSec) !== undefined ? { startFrame: Math.round((num(args.startSec) as number) * fps) } : {})
        })
      )
    )
    if (vo.ok === false) return fail(`配音没做成：${String(vo.message ?? '')}`, { 配音: vo })
    audioAssetId = str(vo.assetId)
    voiceClipId = str(vo.clipId)
    voiceNote = String(vo.用的模型 ?? '')
  }
  const audio = useEditor.getState().project.assets.find((a) => a.id === audioAssetId)
  if (!audio?.path) return fail(`素材库里没有音频「${audioAssetId}」`)
  if (audio.kind !== 'audio' && audio.kind !== 'video') return fail(`「${audio.name}」不是声音素材`)
  let transcript: AssetTranscript | undefined = audio.transcript?.words?.length ? audio.transcript : undefined
  if (!transcript) {
    useEditor.getState().setStatus('头像小窗：转写配音（要逐字时间对口型）…')
    const tr = await window.desktop.transcribeAsset({ assetId: audio.id, filePath: audio.path, force: false })
    if (tr.ok && tr.transcript?.words?.length) {
      useEditor.getState().patchAssetTranscript(audio.id, tr.transcript)
      transcript = tr.transcript
    }
  }
  const words: HostWord[] = (transcript?.words ?? []).map((w) => ({ word: w.word, startMs: w.startMs, endMs: w.endMs }))
  // 2. 声音 → 口型 / 响度
  useEditor.getState().setStatus('头像小窗：分析配音…')
  let decoded
  try {
    decoded = await decodeVoice(audio.path)
  } catch (error) {
    return fail(`配音读不出来：${error instanceof Error ? error.message : String(error)}`)
  }
  if (decoded.durationSec > MAX_SEC) return fail(`配音太长（${Math.round(decoded.durationSec)} 秒）：一条最多 ${MAX_SEC / 60} 分钟，分几段做`)
  const frames = Math.max(1, Math.ceil(decoded.durationSec * fps))
  const voice = analyzeVoice(decoded.pcm, decoded.sampleRate, fps, frames)
  const plan = planHost({ words, script: text || words.map((w) => w.word).join(''), voice, fps, frames, cue: { mood: 'cheerful', gestures: 'none', explicit: [] } })
  const perf = planAvatar(def, plan.mouthOpen, voice.level, fps, clamp(num(args.mouth) ?? 1, 0.4, 1.8))
  // 3. 版式 + 外观
  const place = placeAvatar(W, H, shape, layout, { corner, side, size: num(args.size) })
  const look: AvatarLook = {
    colors: {
      bg1: hexOk(str(args.bgColor)) ?? def.colors.bg1,
      bg2: hexOk(str(args.bgColor2)) ?? hexOk(str(args.bgColor)) ?? def.colors.bg2,
      ring: hexOk(str(args.ringColor)) ?? def.colors.ring,
      wave: hexOk(str(args.waveColor)) ?? def.colors.wave,
      backdrop1: hexOk(str(args.backdropColor)) ?? def.colors.backdrop1,
      backdrop2: hexOk(str(args.backdropColor2)) ?? hexOk(str(args.backdropColor)) ?? def.colors.backdrop2
    },
    waves: args.waves === false || args.waves === 'none' ? 'none' : args.waves === 'left' ? 'left' : args.waves === 'right' ? 'right' : 'auto',
    shake: clamp(num(args.shake) ?? 1, 0, 2),
    ringWidth: clamp(num(args.ringWidth) ?? 0.028, 0, 0.08),
    mirror: args.mirror === true || args.mirror === 'on' ? 'on' : args.mirror === false || args.mirror === 'off' ? 'off' : 'auto'
  }
  let atlas: HTMLImageElement
  try {
    atlas = await loadAvatarAtlas(def)
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error))
  }
  // 版式底：center 整屏底色，embed 挖空内容槽的底
  let base: HTMLCanvasElement | null = null
  if (layout !== 'overlay') {
    base = document.createElement('canvas')
    base.width = W
    base.height = H
    const bctx = base.getContext('2d') as CanvasRenderingContext2D
    if (layout === 'center') paintBackdrop(bctx, W, H, look.colors)
    else if (place.slot) paintEmbedFrame(bctx, W, H, look.colors, place.slot)
  }
  // 4. 编码（小窗视频不带声：配音片段留在时间线上，字幕照常对齐）
  const opaque = place.opaque
  const name = (str(args.name) || `${def.label}-${shape === 'circle' ? '圆窗' : '方窗'}-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}`).slice(0, 50)
  let enc: Encoder
  try {
    enc = await openEncoder(!opaque, W, H, fps, '', name)
  } catch (error) {
    return fail(`编码起不来：${error instanceof Error ? error.message : String(error)}`)
  }
  const signal = toolSignal()
  const started = performance.now()
  let pending: Promise<unknown> = Promise.resolve()
  let sent = 0
  // 只渲配音片段在时间线上用到的那一段（片段裁过的话）
  const tl0 = getTimeline(useEditor.getState().project)
  const voiceClip0 = voiceClipId ? tl0.clips.find((c) => c.id === voiceClipId) : tl0.clips.find((c) => c.assetId === audio.id)
  const f0 = clamp(voiceClip0?.inFrame ?? 0, 0, frames - 1)
  const f1 = clamp(voiceClip0 ? voiceClip0.outFrame : frames, f0 + 1, frames)
  try {
    for (let f = f0; f < f1; f += 1) {
      if (signal?.aborted) throw new Error('已停止')
      // 上一帧的像素送完了才能动画布
      if ((await pending) === false) throw new Error('编码器断开了')
      const ctx = enc.ctx
      ctx.clearRect(0, 0, W, H)
      if (base) ctx.drawImage(base, 0, 0)
      paintAvatarFrame(ctx, { def, atlas, place, look, cell: perf.cell[f] ?? 0, level: perf.level[f] ?? 0, t: f / fps })
      pending = sendFrame(enc)
      sent += 1
      if (f % 30 === 0) useEditor.getState().setStatus(`头像小窗：渲染 ${f - f0}/${f1 - f0} 帧（${Math.round(((f - f0) / (f1 - f0)) * 100)}%）`)
    }
    if ((await pending) === false) throw new Error('编码器断开了')
  } catch (error) {
    void window.desktop.compositeFramePipeClose(enc.info.jobId)
    await window.desktop.characterHostCancel(enc.info.jobId)
    const message = error instanceof Error ? error.message : String(error)
    return fail(message === '已停止' ? '已停止，没出片' : `渲染失败：${message}`)
  }
  void window.desktop.compositeFramePipeClose(enc.info.jobId)
  const done = await window.desktop.characterHostFinish(enc.info.jobId, sent)
  if (!done.ok || !done.path) return fail(`编码没成：${done.message}`)
  const renderMs = Math.round(performance.now() - started)
  // 5. 入库、落轨
  const raw = await window.desktop.importMediaPaths([done.path], fps)
  const imported = await completeAssets(raw.assets, fps)
  const asset0 = imported[0]
  if (!asset0) return fail(`成片出好了但导入失败：${raw.errors[0] ?? done.path}`, { 成片: done.path })
  const asset: Asset = { ...asset0, synthesized: 'video', ...(opaque ? {} : { alpha: true }) }
  const stage=avatarAsset(name,{id:def.id,look,layout,shape,position:{corner,side,size:num(args.size)},fps,offset:f0},perf,f1)
  useEditor.getState().addAssets(stage?[asset,stage]:[asset])
  if(stage)registerGsDesigns(useEditor.getState().project)
  const st = useEditor.getState()
  const tl = getTimeline(st.project)
  const voiceClip = voiceClipId ? tl.clips.find((c) => c.id === voiceClipId) : tl.clips.find((c) => c.assetId === audio.id)
  const startFrame = voiceClip ? voiceClip.startFrame : Math.round((num(args.startSec) ?? playheadOf(st) / fps) * fps)
  const endFrame = startFrame + sent
  // embed：先给内容挂「变换」缩进槽里（变换挂在内容正上方那条轨上，小窗再开在它们上面）
  const shrunk: string[] = []
  if (layout === 'embed' && place.transform) {
    for (const c of contentClips(startFrame, endFrame, new Set())) {
      const from = Math.max(startFrame, c.startFrame)
      const to = Math.min(endFrame, clipEndFrame(c))
      const r = parse(
        await deps.runTool(
          'add_effect',
          JSON.stringify({
            effectId: 'fx-transform',
            clipId: c.id,
            startOffsetSeconds: (from - c.startFrame) / fps,
            durationSeconds: (to - from) / fps,
            params: { scale: Number(place.transform.scale.toFixed(4)), x: Number(place.transform.x.toFixed(4)), y: Number(place.transform.y.toFixed(4)) }
          })
        )
      )
      if (r.ok !== false) shrunk.push(c.id)
    }
  }
  const trackId = newTopVideoTrack()
  if (!trackId) return fail('没有画面轨可以放小窗', { 素材: asset.id })
  const before = new Set(getTimeline(useEditor.getState().project).clips.map((c) => c.id))
  useEditor.getState().addAssetToTrack(stage?.id??asset.id, trackId, startFrame, undefined, { durationFrames: endFrame - startFrame })
  const clip = getTimeline(useEditor.getState().project).clips.find((c) => !before.has(c.id))
  if (!clip) return fail('小窗视频放不上时间线', { 素材: asset.id })
  useEditor.getState().setStatus(`头像小窗出好了：${def.label}，${(sent / fps).toFixed(1)} 秒`)
  const dur = (endFrame - startFrame) / fps
  const t0 = startFrame / fps
  return json({
    ok: true,
    message: `${def.label}的${shape === 'circle' ? '圆形' : '矩形'}小窗出好了（${dur.toFixed(1)} 秒，${layout === 'overlay' ? '叠在内容上' : layout === 'embed' ? '嵌进内容' : '全屏中间'}，渲染 + 编码 ${Math.round(renderMs / 1000)} 秒），已放上时间线`,
    片段: clip.id,
    素材: stage?.id??asset.id,
    预渲染素材: asset.id,
    独立图层: stage?.nativeScene?.nodes.map(n=>n.name)??[],
    角色: def.label,
    小窗: { 形状: shape === 'circle' ? '圆形' : '矩形', 呈现: layout, 位置: { x: Math.round(place.win.cx - place.win.w / 2), y: Math.round(place.win.cy - place.win.h / 2), w: Math.round(place.win.w), h: Math.round(place.win.h) } },
    ...(layout === 'embed'
      ? {
        内容: shrunk.length
          ? `下面 ${shrunk.length} 段画面挂了「变换」缩进槽里（缩放 ${place.transform?.scale.toFixed(3)}），和小窗各占一块`
          : '这段时间下面没有画面，内容槽是空的：先放内容（B-roll / 录屏 / 图片）再出，或者改 overlay / center'
      }
      : {}),
    配音: { 素材: audio.id, ...(voiceClip ? { 片段: voiceClip.id } : {}), ...(voiceNote ? { 用的模型: voiceNote } : {}), 说明: '配音片段留在时间线上（小窗视频不带声），字幕照常对齐' },
    抓帧: { timesSec: [0.6, dur / 2, Math.max(0.6, dur - 0.6)].map((x) => Number((t0 + x).toFixed(2))), 看什么: '小窗位置对不对、角色看向内容那边、嘴跟着说话动、窗外的声音符号在角色朝向那侧、嵌入时内容和小窗不重叠' },
    怎么改: '再调一次 make_avatar_host（同一段配音传 audioAssetId）：window circle / rect，layout overlay / embed / center，corner（overlay 角落）/ side（embed 让哪边），size，bgColor / bgColor2 / ringColor / waveColor / backdropColor，waves auto / left / right / none，mirror auto / on / off，shake 0–2，mouth。先删掉这次的小窗片段（embed 还要删内容上的「变换」）'
  })
}

/** agentTools 分派进来：不是这组工具返回 null */
export async function runAvatarHostTool(name: string, args: Raw, deps: AvatarHostDeps): Promise<AgentToolResult | null> {
  if (!AVATAR_HOST_TOOL_NAMES.has(name)) return null
  try {
    return await makeAvatarHost(args, deps)
  } catch (error) {
    return fail(`头像小窗出错：${error instanceof Error ? error.message : String(error)}`)
  }
}
