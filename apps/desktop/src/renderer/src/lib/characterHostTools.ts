/**
 * 角色主播（make_character_talk）：用软件里的水果角色（3D合成）或方块人（内置方块模型）代替真人出镜，
 * 按配音做成一条口播视频 —— 之后它就和真人拍的口播素材一样：剪辑风格拿它当主画面包装。
 *
 * 1. 配音：本软件的 TTS（直接走 generate_voiceover，音色 / 引擎和平时配音一样选，顺手出逐字时间和字幕）；也可以 audioAssetId 用现成的配音；
 * 2. 表演：按配音的响度 / 逐字时间对口型，按每句内容配表情和手势（hostPerformance.ts）；
 * 3. 渲染：渲染进程逐帧画（hostActors.ts），像素走帧管道交给主进程 ffmpeg 编码，配音混进去（main/characterHostService.ts）：
 *    - 默认一次出两份：带背景（影棚渐变 / 指定的背景图）的 MP4 当口播主画面，同一批帧的透明 WebM 挂在主画面素材的 matte 上
 *      —— 风格要抠像时直接用透明版（presetMatte.ts），不跑人像模型（人像模型认不出水果 / 方块人）；
 *    - transparent:true 只出透明版（叠在自己的画面上用）。
 * 4. 入库、落轨：成片放在配音原来的位置，原来那条配音片段删掉（成片里自带同一段配音，逐字时间也抄到成片素材上 ——
 *    时间线上只留一份「会说话」的素材，风格工具找口播主画面、按原话对时间都认它）；脸的位置写进 clip.face。
 */
import { getTimeline, type Asset, type AssetTranscript } from '@kb/project-schema'
import { hostLayers } from './hostLayers'
import { toolEditor as useEditor, playheadOf } from '../store'
import type { AgentToolResult } from './agentTools'
import { completeAssets } from './completeAsset'
import { toolSignal } from './toolSignal'
import { storybookActor, STORY_ACTIONS, type StoryAction } from './storybookActor'
import { createHostActor, type HostActor, type HostBox } from './hostActors'
import { HOST_EMOTIONS, HOST_GESTURES, analyzeVoice, decodeVoice, planHost, planSummary, type HostEmotion, type HostGesture, type HostWord } from './hostPerformance'
import { loadSkin } from '../blockActor/skin'
import {
  CHARACTER_HOSTS,
  CHARACTER_HOST_LABELS,
  CHARACTER_HOST_MOODS,
  CHARACTER_HOST_SHOTS,
  isStorybookHost,
  type CharacterHostId,
  type CharacterHostMood,
  type CharacterHostShot,
  type HostEncodeInfo
} from '../../../shared/characterHost'

type Raw = Record<string, unknown>
export const CHARACTER_HOST_TOOL_NAMES: ReadonlySet<string> = new Set(['make_character_talk'])
export type CharacterHostDeps = { runTool: (name: string, rawArgs: string) => Promise<AgentToolResult> }

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined)
const pick = <T extends string>(v: unknown, list: readonly T[]): T | undefined => (list.includes(v as T) ? (v as T) : undefined)
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v))
const parse = (r: AgentToolResult): Raw => {
  try {
    return JSON.parse(r.content) as Raw
  } catch {
    return { ok: false, message: r.content }
  }
}
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** 角色名的别名（AI 常写中文 / 简写） */
const ALIAS: Record<string, CharacterHostId> = {
  草帽绘本主播: 'storybook-guide',
  贝雷帽绘本主播: 'storybook-girl',
  绘本女生: 'storybook-girl',
  橘子: 'orange',
  橙子: 'orange',
  苹果: 'apple',
  草莓: 'strawberry',
  西红柿: 'tomato',
  番茄: 'tomato',
  香蕉: 'banana',
  火龙果: 'dragonfruit',
  block: 'block-female',
  方块人: 'block-female',
  方块人女生: 'block-female',
  方块人男生: 'block-male',
  female: 'block-female',
  male: 'block-male'
}

/** 每个角色配的影棚背景（上 → 下的渐变，选和角色颜色互补的浅色，角色跳得出来） */
const BACKDROP: Record<CharacterHostId, [string, string]> = {
  'storybook-guide': ['#FCF3DD', '#E3C989'],
  'storybook-girl': ['#FFF5DD', '#C9D4B0'],
  orange: ['#eef6ff', '#b9d8fb'],
  apple: ['#effaf1', '#bce6c6'],
  strawberry: ['#f5f1ff', '#d3c6fb'],
  tomato: ['#fffaea', '#fbe2a0'],
  banana: ['#f2eeff', '#c7b6fa'],
  dragonfruit: ['#ebfbf5', '#a6e9d5'],
  'block-female': ['#eef6ff', '#a8cff8'],
  'block-male': ['#fff6ec', '#fbd3a4']
}

const MAX_SEC = 15 * 60

let running = ''
/** 停掉正在出的那一条（对话里点停止时 toolSignal 也会停它） */
export function cancelCharacterHost(): void {
  if (running) void window.desktop.characterHostCancel(running)
}

function hexOk(v: string): string | null {
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? v : null
}

async function imageOf(asset: Asset | undefined): Promise<HTMLImageElement | null> {
  if (!asset?.path || asset.kind !== 'image') return null
  const img = new Image()
  img.decoding = 'async'
  img.src = window.desktop.toMediaUrl(asset.path)
  try {
    await img.decode()
    return img
  } catch {
    return null
  }
}

/** 影棚背景：上下渐变 + 角色身后一团柔光 + 四角压暗；给了背景图就铺背景图（铺满裁边）再压一点暗角 */
function paintBackdrop(ctx: CanvasRenderingContext2D, W: number, H: number, colors: [string, string], light: { x: number; y: number }, image: HTMLImageElement | null): void {
  if (image) {
    const s = Math.max(W / image.naturalWidth, H / image.naturalHeight)
    const w = image.naturalWidth * s
    const h = image.naturalHeight * s
    ctx.drawImage(image, (W - w) / 2, (H - h) / 2, w, h)
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, colors[0])
    g.addColorStop(1, colors[1])
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    const r = Math.max(W, H) * 0.62
    const glow = ctx.createRadialGradient(light.x * W, light.y * H, 0, light.x * W, light.y * H, r)
    glow.addColorStop(0, 'rgba(255,255,255,0.55)')
    glow.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, W, H)
  }
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.6)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(1, 'rgba(20,24,40,0.16)')
  ctx.fillStyle = v
  ctx.fillRect(0, 0, W, H)
}

/** 脚下的软影子（只画在带背景的那份上：透明版要拿去抠像，不能带一团黑） */
function paintShadow(ctx: CanvasRenderingContext2D, W: number, H: number, feet: { x: number; y: number; w: number } | null): void {
  if (!feet) return
  const cx = feet.x * W
  const cy = feet.y * H
  const rx = Math.max(8, feet.w * W * 0.62)
  const ry = rx * 0.16
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(1, ry / rx)
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx)
  g.addColorStop(0, 'rgba(10,14,30,0.34)')
  g.addColorStop(1, 'rgba(10,14,30,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(0, 0, rx, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export type Encoder = { info: Extract<HostEncodeInfo, { ok: true }>; piped: boolean; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }

/** 开一路编码（头像小窗主播 avatarHostTools.ts 也用这一套） */
export async function openEncoder(alpha: boolean, W: number, H: number, fps: number, audioPath: string, name: string): Promise<Encoder> {
  const info = await window.desktop.characterHostBegin({ width: W, height: H, fps, alpha, audioPath, name })
  if (!info.ok) throw new Error(info.message)
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
  let piped = false
  if (info.framePipe) piped = await window.desktop.compositeFramePipeOpen(info.jobId, info.framePipe, info.frameBytes)
  if (piped) piped = window.desktop.compositeFramePipeCanReadCanvas(info.jobId, canvas)
  return { info, piped, canvas, ctx }
}

/** 量角色范围用的小画布（长边 160） */
function probeCanvas(W: number, H: number): CanvasRenderingContext2D {
  const c = document.createElement('canvas')
  const k = 160 / Math.max(W, H)
  c.width = Math.max(8, Math.round(W * k))
  c.height = Math.max(8, Math.round(H * k))
  return c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
}

/** 一帧里角色的轮廓：小画布每一行角色最左 / 最右的那一格（-1 = 这一行没有角色） */
type HostProfile = { pw: number; ph: number; left: Int16Array; right: Int16Array }

/** 透明版这一帧里角色占的范围（0..1；缩小了量，透明度超过一成多算角色）+ 每一行的左右轮廓 */
function alphaBounds(src: HTMLCanvasElement, probe: CanvasRenderingContext2D): { box: HostBox; profile: HostProfile } | null {
  const pw = probe.canvas.width
  const ph = probe.canvas.height
  probe.clearRect(0, 0, pw, ph)
  probe.drawImage(src, 0, 0, pw, ph)
  const d = probe.getImageData(0, 0, pw, ph).data
  const left = new Int16Array(ph).fill(-1)
  const right = new Int16Array(ph).fill(-1)
  let x0 = pw
  let y0 = ph
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < ph; y += 1) {
    const row = y * pw * 4
    for (let x = 0; x < pw; x += 1) {
      if ((d[row + x * 4 + 3] ?? 0) < 32) continue
      if (left[y] === -1) left[y] = x
      right[y] = x
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  if (x1 < 0) return null
  return { box: { x: x0 / pw, y: y0 / ph, w: (x1 + 1 - x0) / pw, h: (y1 + 1 - y0) / ph }, profile: { pw, ph, left, right } }
}

/** 各次量到的范围：四条边各取中位数 */
function typicalBounds(list: HostBox[]): HostBox | null {
  if (!list.length) return null
  const med = (v: number[]): number => {
    const s = [...v].sort((a, b) => a - b)
    return s[Math.floor(s.length / 2)] as number
  }
  const x0 = med(list.map((b) => b.x))
  const y0 = med(list.map((b) => b.y))
  const x1 = med(list.map((b) => b.x + b.w))
  const y1 = med(list.map((b) => b.y + b.h))
  const r3 = (v: number): number => Math.round(v * 1000) / 1000
  return x1 - x0 > 0.02 && y1 - y0 > 0.02 ? { x: r3(x0), y: r3(y0), w: r3(x1 - x0), h: r3(y1 - y0) } : null
}

/** 轮廓分几条横条（人像窗口按它看整只装不装得进圆 / 椭圆：垂在下角的手、圆圆的头顶各在哪） */
const BODY_ROWS = 16

/**
 * 整只的轮廓：body 范围从上到下分 BODY_ROWS 条，每条里角色最左 / 最右（源画面 0..1）。
 * 每一行取各帧的中位数（挥手、举手只占一小段时间，不算进去）；一半以上的帧这一行都没有角色就当空的。
 */
function typicalRows(list: HostProfile[], body: HostBox): Array<[number, number] | null> | null {
  const p0 = list[0]
  if (!p0 || list.some((p) => p.pw !== p0.pw || p.ph !== p0.ph)) return null
  const { pw, ph } = p0
  const med = (v: number[]): number => {
    const s = [...v].sort((a, b) => a - b)
    return s[Math.floor(s.length / 2)] as number
  }
  const lineL = new Float64Array(ph).fill(-1)
  const lineR = new Float64Array(ph).fill(-1)
  for (let y = 0; y < ph; y += 1) {
    const ls: number[] = []
    const rs: number[] = []
    for (const p of list) {
      const l = p.left[y] ?? -1
      if (l < 0) continue
      ls.push(l)
      rs.push(p.right[y] ?? l)
    }
    if (ls.length * 2 < list.length) continue
    lineL[y] = med(ls) / pw
    lineR[y] = (med(rs) + 1) / pw
  }
  const r3 = (v: number): number => Math.round(v * 1000) / 1000
  const rows: Array<[number, number] | null> = []
  for (let i = 0; i < BODY_ROWS; i += 1) {
    const a = Math.max(0, Math.floor((body.y + (body.h * i) / BODY_ROWS) * ph))
    const b = Math.min(ph, Math.max(a + 1, Math.ceil((body.y + (body.h * (i + 1)) / BODY_ROWS) * ph)))
    let l = Infinity
    let r = -Infinity
    for (let y = a; y < b; y += 1) {
      const ly = lineL[y] ?? -1
      if (ly < 0) continue
      l = Math.min(l, ly)
      r = Math.max(r, lineR[y] ?? ly)
    }
    // 夹在整只的范围里（中位数的轮廓偶尔比四边的中位数宽一格）
    rows.push(l <= r ? [r3(Math.max(body.x, l)), r3(Math.min(body.x + body.w, r))] : null)
  }
  return rows.some(Boolean) ? rows : null
}

export function sendFrame(enc: Encoder): Promise<boolean> {
  if (enc.piped) return window.desktop.compositeFramePipeWriteCanvas(enc.info.jobId, enc.canvas)
  const data = enc.ctx.getImageData(0, 0, enc.canvas.width, enc.canvas.height).data
  return window.desktop.characterHostFrame(enc.info.jobId, new Uint8Array(data.buffer, data.byteOffset, data.byteLength))
}

async function makeTalk(args: Raw, deps: CharacterHostDeps): Promise<AgentToolResult> {
  const rawChar = str(args.character)
  const character = pick(rawChar, CHARACTER_HOSTS) ?? ALIAS[rawChar] ?? (rawChar ? undefined : 'orange')
  if (!character) return fail(`character 只能是 ${CHARACTER_HOSTS.join(' / ')}（${CHARACTER_HOSTS.map((c) => CHARACTER_HOST_LABELS[c]).join('、')}）`)
  const shot: CharacterHostShot = pick(args.shot, CHARACTER_HOST_SHOTS) ?? 'upper'
  const mood: CharacterHostMood = pick(args.mood, CHARACTER_HOST_MOODS) ?? 'cheerful'
  const gestures = pick(args.gestures, ['auto', 'few', 'none'] as const) ?? 'auto'
  const storybook = isStorybookHost(character)
  const transparent = args.transparent === true || (storybook && args.transparent !== false)
  const bodyActions: StoryAction[] = []
  for (const cue of Array.isArray(args.cues) ? args.cues : []) {
    if (!cue?.action) continue
    const action = pick(cue.action, STORY_ACTIONS)
    const sec = num(cue.sec), holdSec = num(cue.holdSec) ?? 1.8
    if (!storybook || !action || sec === undefined || !Number.isFinite(sec) || sec < 0 || !Number.isFinite(holdSec) || holdSec <= 0)
      return fail('全身动作需要绘本主播、walk 或 turn、非负起点及正的持续秒数')
    bodyActions.push({ sec, action, holdSec })
  }
  bodyActions.sort((a, b) => b.sec - a.sec)
  const state0 = useEditor.getState()
  const fps = Math.max(1, Math.round(state0.project.fps))
  const W = Math.round(state0.project.width / 2) * 2
  const H = Math.round(state0.project.height / 2) * 2
  if (W < 64 || H < 64) return fail(`工程画幅不对（${W}×${H}）：先 set_project_format`)
  const text = str(args.text)
  let audioAssetId = str(args.audioAssetId)
  let voiceClipId = ''
  let voiceNote = ''
  // 1. 配音（顺手出逐字时间和字幕）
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
    useEditor.getState().setStatus('角色主播：转写配音（要逐字时间对口型）…')
    const tr = await window.desktop.transcribeAsset({ assetId: audio.id, filePath: audio.path, force: false })
    if (tr.ok && tr.transcript?.words?.length) {
      useEditor.getState().patchAssetTranscript(audio.id, tr.transcript)
      transcript = tr.transcript
    }
  }
  const words: HostWord[] = (transcript?.words ?? []).map((w) => ({ word: w.word, startMs: w.startMs, endMs: w.endMs }))
  const script = text || words.map((w) => w.word).join('')
  // 2. 声音 → 表演
  useEditor.getState().setStatus('角色主播：分析配音、排表演…')
  let decoded
  try {
    decoded = await decodeVoice(audio.path)
  } catch (error) {
    return fail(`配音读不出来：${error instanceof Error ? error.message : String(error)}`)
  }
  if (decoded.durationSec > MAX_SEC) return fail(`配音太长（${Math.round(decoded.durationSec)} 秒）：一条最多 ${MAX_SEC / 60} 分钟，分几段做`)
  const frames = Math.max(1, Math.ceil(decoded.durationSec * fps))
  const voice = analyzeVoice(decoded.pcm, decoded.sampleRate, fps, frames)
  const explicit = (Array.isArray(args.cues) ? args.cues : [])
    .map((c) => (c && typeof c === 'object' ? (c as Raw) : {}))
    .map((c) => ({ sec: num(c.sec) ?? NaN, emotion: pick(c.emotion, HOST_EMOTIONS) as HostEmotion | undefined, gesture: pick(c.gesture, HOST_GESTURES) as HostGesture | undefined, holdSec: num(c.holdSec) }))
    .filter((c) => Number.isFinite(c.sec) && (c.emotion || c.gesture))
  const plan = planHost({ words, script, voice, fps, frames, cue: { mood, gestures, explicit } })
  // 3. 角色 + 背景
  let skin: HTMLCanvasElement | null = null
  const skinAsset = str(args.skinAssetId) ? useEditor.getState().project.assets.find((a) => a.id === str(args.skinAssetId)) : undefined
  if (skinAsset?.path && character.startsWith('block-')) {
    try {
      const blob = await (await fetch(window.desktop.toMediaUrl(skinAsset.path))).blob()
      const url = await new Promise<string>((resolve, reject) => {
        const r = new FileReader()
        r.onload = () => resolve(String(r.result))
        r.onerror = () => reject(r.error)
        r.readAsDataURL(blob)
      })
      skin = await loadSkin(url)
    } catch {
      skin = null
    }
  }
  const mouth = clamp(num(args.mouth) ?? 1, 0.4, 1.8)
  const offsetX = clamp(num(args.offsetX) ?? (args.position === 'left' ? -0.22 : args.position === 'right' ? 0.22 : 0), -0.35, 0.35)
  let actor: HostActor
  try {
    const opts = { width: W, height: H, shot, offsetX, mouth, plan, skin }
    actor = storybook ? await storybookActor(character, opts, bodyActions) : createHostActor(character, opts)
  } catch (error) {
    return fail(`角色素材或渲染初始化失败：${error instanceof Error ? error.message : String(error)}`)
  }
  const bgColors: [string, string] = [hexOk(str(args.bgColor)) ?? BACKDROP[character][0], hexOk(str(args.bgColor2)) ?? hexOk(str(args.bgColor)) ?? BACKDROP[character][1]]
  const bgImage = await imageOf(str(args.bgAssetId) ? useEditor.getState().project.assets.find((a) => a.id === str(args.bgAssetId)) : undefined)
  const backdrop = document.createElement('canvas')
  backdrop.width = W
  backdrop.height = H
  const face = actor.face
  paintBackdrop(backdrop.getContext('2d') as CanvasRenderingContext2D, W, H, bgColors, { x: face.x + face.w / 2, y: face.y + face.h * 0.7 }, bgImage)
  paintShadow(backdrop.getContext('2d') as CanvasRenderingContext2D, W, H, actor.feet)
  // 4. 编码（两份同时编：带背景的 + 透明的；transparent 只要透明的）
  const name = (str(args.name) || `${CHARACTER_HOST_LABELS[character]}口播-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}`).slice(0, 50)
  const encoders: Encoder[] = []
  const close = async (): Promise<void> => {
    for (const e of encoders) {
      void window.desktop.compositeFramePipeClose(e.info.jobId)
      await window.desktop.characterHostCancel(e.info.jobId)
    }
  }
  let alphaEnc: Encoder
  let opaqueEnc: Encoder | null = null
  try {
    alphaEnc = await openEncoder(true, W, H, fps, audio.path, transparent ? name : `${name}-透明版`)
    encoders.push(alphaEnc)
    if (!transparent) {
      opaqueEnc = await openEncoder(false, W, H, fps, audio.path, name)
      encoders.push(opaqueEnc)
    }
  } catch (error) {
    await close()
    actor.dispose()
    return fail(`编码起不来：${error instanceof Error ? error.message : String(error)}`)
  }
  running = alphaEnc.info.jobId
  const signal = toolSignal()
  const started = performance.now()
  let pending: Promise<unknown> = Promise.resolve()
  let sent = 0
  // 水果整只的范围：每隔几帧在透明版上量一次（方块人是真人比例的身子，照真人取景，不用量）
  const measureBody = !character.startsWith('block-')
  const bounds: HostBox[] = []
  const profiles: HostProfile[] = []
  const probe = measureBody ? probeCanvas(W, H) : null
  try {
    for (let f = 0; f < frames; f += 1) {
      if (signal?.aborted) throw new Error('已停止')
      // 角色画在透明版的画布上（3D 上下文丢了就等一下重画这一帧）
      let drawn = actor.draw(f, alphaEnc.ctx)
      for (let retry = 0; !drawn && retry < 20; retry += 1) {
        await sleep(300)
        drawn = actor.draw(f, alphaEnc.ctx)
      }
      if (!drawn) throw new Error('3D 渲染一直不可用（显卡上下文丢了），没渲完')
      if (probe && f % 4 === 0) {
        const b = alphaBounds(alphaEnc.canvas, probe)
        if (b) {
          bounds.push(b.box)
          profiles.push(b.profile)
        }
      }
      if (opaqueEnc) {
        opaqueEnc.ctx.drawImage(backdrop, 0, 0)
        opaqueEnc.ctx.drawImage(alphaEnc.canvas, 0, 0)
      }
      // 上一帧的像素送完了再送这一帧（像素是调用时同步读走的：送的时候下一帧已经可以画了）
      const ok = await pending
      if (ok === false) throw new Error('编码器断开了')
      pending = Promise.all(encoders.map((e) => sendFrame(e))).then((r) => r.every(Boolean))
      sent += 1
      if (f % 15 === 0) {
        const pct = Math.round((f / frames) * 100)
        const left = f > 30 ? Math.round((((performance.now() - started) / f) * (frames - f)) / 1000) : 0
        useEditor.getState().setStatus(`角色主播：渲染 ${f}/${frames} 帧（${pct}%${left ? `，还要约 ${left} 秒` : ''}）`)
      }
    }
    if ((await pending) === false) throw new Error('编码器断开了')
  } catch (error) {
    await close()
    actor.dispose()
    running = ''
    const message = error instanceof Error ? error.message : String(error)
    return fail(message === '已停止' ? '已停止，没出片' : `渲染失败：${message}`)
  }
  actor.dispose()
  useEditor.getState().setStatus('角色主播：编码收尾…')
  for (const e of encoders) void window.desktop.compositeFramePipeClose(e.info.jobId)
  const results = await Promise.all(encoders.map((e) => window.desktop.characterHostFinish(e.info.jobId, sent)))
  running = ''
  const bad = results.find((r) => !r.ok || !r.path)
  if (bad) return fail(`编码没成：${bad.message}`)
  const alphaPath = results[0]?.path as string
  const opaquePath = opaqueEnc ? (results[1]?.path as string) : ''
  const renderMs = Math.round(performance.now() - started)
  // 5. 入库
  const raw = await window.desktop.importMediaPaths(opaquePath ? [opaquePath, alphaPath] : [alphaPath], fps)
  const imported = await completeAssets(raw.assets, fps)
  const byPath = (p: string): Asset | undefined => imported.find((a) => a.path === p) ?? imported.find((a) => a.name && p.endsWith(a.name))
  const alphaAsset0 = byPath(alphaPath) ?? (opaquePath ? imported[1] : imported[0])
  const opaqueAsset0 = opaquePath ? (byPath(opaquePath) ?? imported[0]) : undefined
  if (!alphaAsset0 || (opaquePath && !opaqueAsset0)) return fail(`成片出好了但导入失败：${raw.errors[0] ?? alphaPath}`, { 成片: opaquePath || alphaPath })
  // 保留配音原片和其剪切、音量关键帧。角色放置成功后只关闭角色自己的重复音轨。
  const st = useEditor.getState()
  const tl = getTimeline(st.project)
  const voiceClip = voiceClipId ? tl.clips.find((c) => c.id === voiceClipId) : tl.clips.find((c) => c.assetId === audio.id && c.hasAudio && !c.hidden)
  const startSec = voiceClip ? voiceClip.startFrame / fps : (num(args.startSec) ?? playheadOf(st) / fps)
  const alphaAsset: Asset = {
    ...alphaAsset0,
    alpha: true,
    synthesized: 'video',
    ...(transcript ? { transcript } : {})
  }
  const hostAsset: Asset = transparent
    ? alphaAsset
    : { ...(opaqueAsset0 as Asset), synthesized: 'video', matte: { assetId: alphaAsset.id }, ...(transcript ? { transcript } : {}) }
  useEditor.getState().addAssets(transparent ? [alphaAsset] : [alphaAsset, hostAsset])
  const placed = parse(
    await deps.runTool('place_asset', JSON.stringify({ assetId: alphaAsset.id, mode: 'at', startSec, ...(str(args.trackId) ? { trackId: str(args.trackId) } : {}) }))
  )
  const clipId = str(placed.clipId)
  // 整只的范围取各次量的中位数（挥手、举手只占一小段时间，不算进去）
  const body0 = typicalBounds(bounds)
  const rows = body0 ? typicalRows(profiles, body0) : null
  const body = body0 ? { ...body0, ...(actor.sidesCut ? { clipped: true } : {}), ...(rows ? { rows } : {}) } : null
  /**
   * 水果的「脸框」写成整只（再往外留出举手、伸手的余量）：剪辑风格的人像小窗都按脸框取景（脸占窗口高度的四五成），
   * 按五官取景时窗口里只剩一张脸；按整只取景时，任何窗口里都是整只连手。方块人照真人取景（五官框）。
   */
  const frameBox = (() => {
    if (storybook || character.startsWith('block-') || !body) return { x: face.x, y: face.y, w: face.w, h: face.h }
    const padX = body.w * 0.22,
      padTop = body.h * 0.22,
      padBottom = body.h * 0.06
    const x0 = clamp(body.x - padX, 0, 1),
      y0 = clamp(body.y - padTop, 0, 1)
    return { x: x0, y: y0, w: clamp(body.x + body.w + padX, 0, 1) - x0, h: clamp(body.y + body.h + padBottom, 0, 1) - y0 }
  })()
  if (clipId) {
    const patch: Record<string, unknown> = { face: { ...frameBox, ...(body ? { body } : {}) } }
    if (voiceClip) patch.hasAudio = false
    if (voiceClip && voiceClip.inFrame < (alphaAsset.durationFrames ?? frames)) {
      patch.inFrame = voiceClip.inFrame
      patch.outFrame = Math.min(alphaAsset.durationFrames ?? frames, voiceClip.outFrame)
    }
    useEditor.getState().patchClip(clipId, patch)
  }
  let layers:string[]=[]
  if (clipId && placed.ok !== false) {
    if (!transparent) {
      const split=hostLayers(useEditor.getState().project,clipId,bgColors,
        {x:face.x+face.w/2,y:face.y+face.h*.7},actor.feet,bgImage?str(args.bgAssetId):undefined)
      layers=split.ids
      useEditor.setState({project:split.project})
    }
    if (!voiceClip) {
      useEditor.getState().selectClips([clipId])
      useEditor.getState().unlinkSelectedAudio()
    }
  }
  const audioClip=voiceClip??getTimeline(useEditor.getState().project).clips.find(c=>c.detachedFromClipId===clipId)
  useEditor.getState().setStatus(`角色主播出好了：${CHARACTER_HOST_LABELS[character]}，${(frames / fps).toFixed(1)} 秒`)
  const dur = frames / fps
  return json({
    ok: placed.ok !== false,
    message:
      `${CHARACTER_HOST_LABELS[character]}口播出好了（${dur.toFixed(1)} 秒，渲染 + 编码 ${Math.round(renderMs / 1000)} 秒）` +
      (placed.ok === false ? `，但放上时间线失败：${String(placed.message ?? '')}` : '，已放上时间线'),
    片段: clipId,
    素材: alphaAsset.id,
    背景片段: layers,
    配音片段: audioClip?.id,
    ...(transparent ? {} : { 透明版素材: alphaAsset.id, 带背景素材:hostAsset.id }),
    角色: CHARACTER_HOST_LABELS[character],
    画面: `${W}×${H}，${fps} fps，${storybook ? '全身序列帧' : !character.startsWith('block-') ? '全身（水果固定拍全身）' : shot === 'close' ? '特写' : shot === 'full' ? '全身' : '半身'}，${transparent ? '透明背景（VP9 WebM，叠在下面的画面上）' : bgImage ? '背景图' : '影棚渐变背景'}${offsetX ? `，往${offsetX < 0 ? '左' : '右'}挪 ${Math.round(Math.abs(offsetX) * 100)}%` : ''}`,
    人脸框: {
      x: +frameBox.x.toFixed(3),
      y: +frameBox.y.toFixed(3),
      w: +frameBox.w.toFixed(3),
      h: +frameBox.h.toFixed(3),
      ...(body ? { 整只: { x: body.x, y: body.y, w: body.w, h: body.h } } : {}),
      说明: body
        ? '已写进片段（clip.face）：水果的脸框就是整只（连举手、伸手的余量），任何剪辑风格的人像小窗都按它取景，窗口里看得见全身；「整只」是不带余量的范围（clip.face.body，带轮廓）'
        : '已写进片段（clip.face），按人脸取景的风格用它'
    },
    配音: {
      素材: audio.id,
      ...(voiceNote ? { 用的模型: voiceNote } : {}),
      说明: voiceClip ? '保留原配音片段，角色画面不重复发声' : audioClip ? '配音已单独放在音频轨' : '配音保存在角色视频中'
    },
    表演: { ...planSummary(plan), ...(storybook ? { 全身动作: bodyActions } : {}) },
    抓帧: { timesSec: [0.6, dur / 2, Math.max(0.6, dur - 0.6)].map((x) => Number((startSec + x).toFixed(2))), 看什么: '角色在画面里、嘴跟着说话一张一合、有表情和手势、声音和口型对得上' },
    下一步: transparent
      ? '透明背景：下面要垫画面（背景图 / 视频 / 风格的底）。要包装就把「片段」当 clipId 传给剪辑风格工具'
      : '角色、影棚背景和投影在独立轨道上：要包装就把「片段」当 clipId 传给剪辑风格工具（例如 make_talk_cards）；它自带逐字时间（不用再 transcribe_media）和现成透明版（抠像直接用，不跑人像模型）。别对它跑 auto_rough_cut（合成配音没有气口可剪）',
    怎么改: '再调一次 make_character_talk：换 character / shot / mood / gestures / position / offsetX / mouth / transparent。背景和灯光可直接调对应程序图层，或用 cues 点名第几秒做什么；同一段配音重出传 audioAssetId（不用再配一遍）'
  })
}

/** agentTools 分派进来：不是这组工具返回 null */
export async function runCharacterHostTool(name: string, args: Raw, deps: CharacterHostDeps): Promise<AgentToolResult | null> {
  if (!CHARACTER_HOST_TOOL_NAMES.has(name)) return null
  try {
    return await makeTalk(args, deps)
  } catch (error) {
    running = ''
    return fail(`角色主播出错：${error instanceof Error ? error.message : String(error)}`)
  }
}
