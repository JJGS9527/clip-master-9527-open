/**
 * 实验功能「方块人口播」（make_icecube_talk）：AI 对话里一句话出一条 Minecraft 方块角色口播视频。
 *
 * 1. 配音：本软件的 TTS（直接走 generate_voiceover，音色 / 引擎和平时配音一样选）；也可以 audioAssetId 用素材库里现成的配音；
 * 2. 时间戳：本软件的转写（generate_voiceover 顺手做的、按文案纠正过的词级时间；现成音频没有转写就 transcribeAsset 跑一次）；
 * 3. 主进程起 Python + 后台 Blender（Ice Cube 插件）：表演规划 → 搭场景 → 分段渲染 → 合成 MP4（见 main/iceCubeService.ts）；
 * 4. 成片导入素材库、放到画面轨（默认播放头，配音那条的起点对齐）—— 成片自带配音，原来那条配音静音免得双声。
 * 插件自带的 TTS / 转写 / 大模型一律不用。
 */
import { getTimeline } from '@kb/project-schema'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { completeAssets } from './completeAsset'
import { experimentalOffMessage, isExperimentalOn } from './experimental'
import { toolSignal } from './toolSignal'
import type { IceCubeRenderRequest, IceCubeWord } from '../../../shared/iceCube'

type Raw = Record<string, unknown>
export const ICE_CUBE_TOOL_NAMES: ReadonlySet<string> = new Set(['make_icecube_talk', 'icecube_status', 'install_icecube'])
export type IceCubeDeps = { runTool: (name: string, rawArgs: string) => Promise<AgentToolResult> }

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined)
const parse = (r: AgentToolResult): Raw => {
  try {
    return JSON.parse(r.content) as Raw
  } catch {
    return { ok: false, message: r.content }
  }
}
const pick = <T extends string>(v: unknown, list: readonly T[]): T | undefined => (list.includes(v as T) ? (v as T) : undefined)

let cancelId = ''
/** 停掉正在出的那一条（停止按钮 / AI 停止时调） */
export function cancelIceCubeRender(): void {
  if (cancelId) void window.desktop.iceCubeCancel(cancelId)
}

async function makeTalk(args: Raw, deps: IceCubeDeps): Promise<AgentToolResult> {
  const status = await window.desktop.iceCubeStatus()
  if (!status.ok) return fail(`方块人口播还不能用：${status.message}`, { 检查: status })
  const state = useEditor.getState()
  const fps = Math.max(1, state.project.fps)
  const W = state.project.width
  const H = state.project.height
  const text = str(args.text)
  let audioAssetId = str(args.audioAssetId)
  let voiceClipId = ''
  let words: IceCubeWord[] = []
  let voiceNote = ''
  // 1. 配音 + 2. 时间戳
  if (!audioAssetId) {
    if (!text) return fail('给 text（配音文案），或者 audioAssetId（素材库里现成的配音）')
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
  const asset = useEditor.getState().project.assets.find((a) => a.id === audioAssetId)
  if (!asset) return fail(`素材库里没有音频「${audioAssetId}」`)
  words = (asset.transcript?.words ?? []).map((w) => ({ word: w.word, startMs: w.startMs, endMs: w.endMs }))
  if (!words.length) {
    const tr = await window.desktop.transcribeAsset({ assetId: asset.id, filePath: asset.path, force: false })
    if (!tr.ok || !tr.transcript?.words?.length) return fail(`配音的转写没做成（拿不到口型时间）：${tr.message}`)
    useEditor.getState().patchAssetTranscript(asset.id, tr.transcript)
    words = tr.transcript.words.map((w) => ({ word: w.word, startMs: w.startMs, endMs: w.endMs }))
  }
  const script = text || words.map((w) => w.word).join('')
  // 3. 出片
  const orientation = pick(args.orientation, ['landscape', 'portrait', 'square'] as const) ?? (H > W * 1.1 ? 'portrait' : Math.abs(H - W) < W * 0.1 ? 'square' : 'landscape')
  const id = `icecube-${Date.now()}`
  cancelId = id
  const req: IceCubeRenderRequest = {
    id,
    audioPath: asset.path,
    text: script,
    words,
    orientation,
    resolution: [W, H].every((v) => v >= 64) ? [W, H] : undefined,
    fps,
    gender: pick(args.gender, ['male', 'female'] as const),
    posture: pick(args.posture, ['stand', 'sit'] as const),
    camera: pick(args.camera, ['fixed', 'calm', 'dynamic', 'vlog'] as const),
    shot: str(args.shot) || undefined,
    framing: (() => {
      const f = { zoom: num(args.zoom), offsetX: num(args.offsetX), offsetY: num(args.offsetY), tilt: num(args.tilt) }
      return Object.values(f).some((v) => v !== undefined) ? f : undefined
    })(),
    transparent: args.transparent === true,
    mouthScale: num(args.mouth),
    skin: str(args.skin) || undefined,
    bgColor: str(args.bgColor) || undefined,
    bgColor2: str(args.bgColor2) || undefined,
    engine: pick(args.engine3d, ['BLENDER_EEVEE', 'CYCLES', 'BLENDER_WORKBENCH'] as const),
    samples: num(args.samples),
    look: (() => {
      const l = { viewTransform: str(args.viewTransform) || undefined, exposure: num(args.exposure), light: num(args.light) }
      return Object.values(l).some((v) => v !== undefined) ? l : undefined
    })(),
    name: str(args.name) || undefined
  }
  const stop = window.desktop.onIceCubeProgress((p) => {
    if (p.id === id) useEditor.getState().setStatus(`方块人口播：${p.message}（${Math.round(p.percent * 100)}%）`)
  })
  // 对话里点「停止」：把后台的 Python / Blender 整棵进程树停掉（主进程 killTree），不用等它渲完
  const signal = toolSignal()
  const onAbort = (): void => void window.desktop.iceCubeCancel(id)
  signal?.addEventListener('abort', onAbort, { once: true })
  let res
  try {
    res = await window.desktop.iceCubeRender(req)
  } finally {
    signal?.removeEventListener('abort', onAbort)
    stop()
    cancelId = ''
  }
  if (!res.ok || !res.path) return fail(res.cancelled ? '出片已取消' : res.message, { 配音素材: audioAssetId })
  // 4. 成片入库、落轨（和配音起点对齐）；成片自带声音，原配音那条静音
  const voiceClip = voiceClipId ? getTimeline(useEditor.getState().project).clips.find((c) => c.id === voiceClipId) : undefined
  const startSec = voiceClip ? voiceClip.startFrame / fps : num(args.startSec)
  const raw = await window.desktop.importMediaPaths([res.path], fps)
  const imported = await completeAssets(raw.assets, fps)
  if (!imported.length) return fail(`成片出好了但导入失败：${raw.errors[0] ?? res.path}`, { 成片: res.path })
  const videoAsset = { ...imported[0], synthesized: 'video' as const }
  useEditor.getState().addAssets([videoAsset])
  const placed = parse(
    await deps.runTool(
      'place_asset',
      JSON.stringify({ assetId: videoAsset.id, ...(startSec !== undefined ? { mode: 'at', startSec } : { mode: 'playhead' }), ...(str(args.trackId) ? { trackId: str(args.trackId) } : {}) })
    )
  )
  if (voiceClip) useEditor.getState().setClipVolume(voiceClip.id, 0)
  useEditor.getState().setStatus(`方块人口播出好了：${res.message}`)
  return json({
    ok: placed.ok !== false,
    message: `方块人口播出好了（${res.message}，用时 ${Math.round((res.ms ?? 0) / 1000)} 秒）${placed.ok === false ? `，但放上时间线失败：${String(placed.message ?? '')}` : '，已放上时间线'}`,
    成片: res.path,
    片段: placed.clipId,
    配音: { 素材: audioAssetId, ...(voiceNote ? { 用的模型: voiceNote } : {}), 说明: voiceClip ? '原配音那条已静音（成片里自带同一段配音），字幕照常对齐' : '用的是现成音频' },
    表演: res.plan,
    画面: `${orientation}，${req.resolution?.join('×') ?? '1080p'}，${fps} fps，运镜 ${req.camera ?? 'fixed'}${req.shot ? `，景别 ${req.shot}` : ''}${req.transparent ? '，透明背景（VP9 WebM，叠在下面的画面上）' : ''}`,
    抓帧: { timesSec: [0.5, (res.durationSec ?? 2) / 2, Math.max(0.5, (res.durationSec ?? 2) - 0.5)].map((x) => Number(((startSec ?? 0) + x).toFixed(2))), 看什么: '方块角色在画面里、嘴在跟着说话动、有表情和手势、声音和口型对得上' },
    怎么改: '再调一次 make_icecube_talk（换 camera / shot / zoom / offsetX / offsetY / tilt / mouth / gender / posture / bgColor / skin / transparent；角色太亮 / 太暗调 exposure / light / viewTransform）；同一段配音重出传 audioAssetId，不用再配一遍'
  })
}

/** agentTools 分派进来：不是这组工具返回 null */
export async function runIceCubeTool(name: string, args: Raw, deps: IceCubeDeps): Promise<AgentToolResult | null> {
  if (!ICE_CUBE_TOOL_NAMES.has(name)) return null
  if (!isExperimentalOn('iceCube')) return fail(`${experimentalOffMessage('iceCube')}。告诉用户怎么打开，别的工具替代不了它`)
  try {
    if (name === 'icecube_status') {
      const s = await window.desktop.iceCubeStatus()
      return json({
        ...s,
        说明: s.ok
          ? s.addonDir
            ? '都齐了，可以 make_icecube_talk'
            : '可以 make_icecube_talk：插件还没装进 Blender，出片前会自动装（也可以先 install_icecube）'
          : '缺的东西告诉用户怎么装；装好再查一次'
      })
    }
    if (name === 'install_icecube') {
      useEditor.getState().setStatus('方块人口播：正在把 Ice Cube 插件装进 Blender…')
      const r = await window.desktop.iceCubeInstall(args.force === true)
      useEditor.getState().setStatus(r.message)
      return json(r)
    }
    return await makeTalk(args, deps)
  } catch (error) {
    return fail(`方块人口播出错：${error instanceof Error ? error.message : String(error)}`)
  }
}
