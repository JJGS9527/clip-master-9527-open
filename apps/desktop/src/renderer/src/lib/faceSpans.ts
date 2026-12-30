/**
 * 分段人脸取景（所有带小窗 / 主画面框的剪辑风格共用）。
 *
 * 不逐帧跟踪：主画面缩成小窗 / 装进框的每一段（换到这个版式到下一次换版式），在这一段自己的时间里
 * 抽 3 帧（25% / 50% / 75%）认人脸取平均，记到口播片段的 Clip.faceSpans（按素材秒）。
 * 引擎给效果的人脸框按当前素材时间取那一段（project-schema clipFaceAt），所以不管哪个风格、
 * 只要它按人脸取景（faceRect / faceWindow / 分屏人物格 / 人物窗…），都按这一段的人脸摆。
 *
 * - 风格工具知道自己哪里换版式：把换版式的时间点（cuts）传进来，一段一量；
 * - 没有显式切点的按整个窗口量一次（runAgentTool 落地后自动补，见 agentTools.ts）。
 */
import { clipEndFrame, faceSpansCover, type Asset, type Clip, type FaceSpan, type Project } from '@kb/project-schema'
import { handHostCuts } from '@kb/preview-engine'
import { toolEditor as useEditor } from '../store'
import { cvDetectFaces } from './cv/cvClient'

const r4 = (v: number): number => Math.round(v * 10000) / 10000
const assetOf = (project: Project, c: Clip): Asset | undefined => project.assets.find((a) => a.id === c.assetId)

/**
 * 只量一段：时间线上 [fromFrame, toFrame) 这一段里，片段在 25% / 50% / 75% 处各抽一帧认人脸，取平均位置。
 * 返回源画面 0–1 的框；三帧都没认到返回 null（调用方退回片段的人脸框）。
 */
export async function detectFaceInSpan(asset: Asset, clip: Clip, fromFrame: number, toFrame: number, fps: number): Promise<{ x: number; y: number; w: number; h: number } | null> {
  try {
    if (asset.kind !== 'video') return null
    const url = window.desktop.toMediaUrl(asset.path)
    const a = Math.max(fromFrame, clip.startFrame)
    const b = Math.min(toFrame, clipEndFrame(clip))
    if (b <= a) return null
    const boxes: Array<{ x: number; y: number; w: number; h: number }> = []
    for (const p of [0.25, 0.5, 0.75]) {
      const tl = a + (b - a) * p
      const faces = await cvDetectFaces(url, (clip.inFrame + (tl - clip.startFrame)) / fps).catch(() => [])
      const f = [...faces].filter((x) => x.score >= 0.6).sort((m, n) => n.w * n.h - m.w * m.h)[0]
      if (f) boxes.push(f)
    }
    if (!boxes.length) return null
    const avg = (k: 'x' | 'y' | 'w' | 'h'): number => r4(boxes.reduce((s, x) => s + x[k], 0) / boxes.length)
    return { x: avg('x'), y: avg('y'), w: avg('w'), h: avg('h') }
  } catch {
    return null
  }
}

/** 只在实际版式边界换取景。同一个长窗不能按固定秒数拆开，短窗也不并入相邻窗口。 */
function piecesOf(a: number, b: number, cuts: readonly number[]): Array<[number, number]> {
  const marks = [...new Set([a, ...cuts.filter(f => f > a && f < b), b])].sort((m,n) => m-n)
  return marks.slice(1).map((to,i) => [marks[i]!, to])
}

export type FaceSpanResult = { clips: number; spans: number; measured: number }

/**
 * 给口播片段量分段人脸框，写进 Clip.faceSpans（已经量过、覆盖了这段时间的片段不重量，force 时重量）。
 * clips：要量的口播片段；F0 / F1：只量这段时间线；cuts：换版式的时间线帧号；budget：最多量几段（每段 3 帧）。
 */
export async function measureFaceSpans(
  timelineId: string,
  clips: readonly Clip[],
  o: { F0?: number; F1?: number; cuts?: readonly number[]; budget?: number; force?: boolean } = {}
): Promise<FaceSpanResult> {
  const project = useEditor.getState().project
  const fps = Math.max(1, project.fps)
  let budget = o.budget ?? 80
  const res: FaceSpanResult = { clips: 0, spans: 0, measured: 0 }
  for (const clip of clips) {
    const asset = assetOf(project, clip)
    // 不是真人的角色（带 body）按整只取景，不量
    if (!asset || asset.kind !== 'video' || clip.face?.body) continue
    const a = Math.max(o.F0 ?? clip.startFrame, clip.startFrame)
    const b = Math.min(o.F1 ?? clipEndFrame(clip), clipEndFrame(clip))
    if (b <= a) continue
    const srcSec = (f: number): number => (clip.inFrame + (f - clip.startFrame)) / fps
    const measured = clip.faceSpans?.filter(s => s.sampleMode === 'mean3')
    const pieces = piecesOf(a, b, o.cuts ?? [])
    const fresh: FaceSpan[] = []
    for (const [s, e] of pieces) {
      // 只复用完整同段的平均框。不把若干旧短段拼成一段，也不拿整片平均值当小窗的平均值。
      if (!o.force && measured?.some(x => Math.abs(x.from-srcSec(s)) < .0001 && Math.abs(x.to-srcSec(e)) < .0001)) continue
      if (budget <= 0) break
      budget -= 1
      res.spans += 1
      const f = await detectFaceInSpan(asset, clip, s, e, fps)
      if (!f) continue
      res.measured += 1
      fresh.push({ from: r4(srcSec(s)), to: r4(srcSec(e)), headMeasured: true, sampleMode: 'mean3', ...f })
    }
    if (!fresh.length) continue
    // 新量的段替换掉旧段里和它重叠的部分，其余旧段留着（片段别处的时间）
    const current = useEditor.getState().project.timelines.find(t => t.id === timelineId)?.clips.find(c => c.id === clip.id)
    if (!current || current.assetId !== clip.assetId || current.face?.body || current.inFrame !== clip.inFrame ||
        current.startFrame !== clip.startFrame || current.outFrame !== clip.outFrame) continue
    let keep = current.faceSpans ?? []
    for (const part of fresh) {
      const next = keep.flatMap(old => {
        if (old.to <= part.from || old.from >= part.to) return [old]
        return [...(old.from < part.from ? [{ ...old, to: part.from }] : []), ...(old.to > part.to ? [{ ...old, from: part.to }] : [])]
      })
      if (next.length < 400) keep = [...next, part]
    }
    const faceSpans = [...keep].sort((m,n) => m.from - n.from)
    const avg = (k: 'x' | 'y' | 'w' | 'h'): number => r4(fresh.reduce((s, x) => s + x[k], 0) / fresh.length)
    useEditor.getState().patchClip(clip.id, { faceSpans, ...(current.face ? {} : { face: { x: avg('x'), y: avg('y'), w: avg('w'), h: avg('h') } }) }, timelineId)
    res.clips += 1
  }
  return res
}

/**
 * 时间线 [F0, F1) 里被效果条盖住的口播画面（视频片段）补量分段人脸框：
 * 整片版式优先用版式切点。已有同一版式的三帧平均框时不重复测量。
 */
export async function ensureHostFaceSpans(timelineId: string, F0: number, F1: number, budget = 60): Promise<FaceSpanResult> {
  const project = useEditor.getState().project
  const tl = project.timelines.find((t) => t.id === timelineId)
  if (!tl) return { clips: 0, spans: 0, measured: 0 }
  const kindOf = (c: Clip): string | undefined => assetOf(project, c)?.kind
  const effects = tl.clips.filter((c) => kindOf(c) === 'effect' && c.startFrame < F1 && clipEndFrame(c) > F0)
  if (!effects.length) return { clips: 0, spans: 0, measured: 0 }
  // A muted insert identified by its exact native @ cue on the upper
  // track is media for the deck, not a second narrator. Never skip a
  // host under that deck, a manually framed face, or unrelated layers.
  const rank=new Map((tl.tracks??[]).map((t,i)=>[t.id,i] as const))
  const inserted=new Set<string>()
  for(const e of effects) {
    if(!/^fx-eb1-s(?:[4-9]|[12]\d|3[0-3]|33-depth)$/.test(e.effect?.id??''))continue
    const at=rank.get(e.trackId)
    if(at===undefined||at<1)continue
    const track=tl.tracks[at-1]
    if(!track)continue
    const rows=String(e.effect?.params?.beats??'').split('|')
    for(const row of rows){
      const hit=/^\s*(\d+(?:\.\d+)?)\s+(?:mat|pair)\s+@/.exec(row)
      if(hit)inserted.add(track.id+'@'+(e.startFrame+Math.round(Number(hit[1])*project.fps)))
    }
  }
  const hosts = tl.clips.filter(c => {
    const asset = assetOf(project,c)
    if (!c.hasVideo || asset?.kind !== 'video' || c.face?.body || c.startFrame >= F1 || clipEndFrame(c) <= F0) return false
    if(!c.face&&!c.faceSpans?.length&&(!c.hasAudio||c.volume===0)&&inserted.has(c.trackId+'@'+c.startFrame))return false
    // 本工具刚烘焙的无声图解是素材窗内容，解码它们只会耗尽主讲人的抽帧预算。
    if (!c.face && !c.hasAudio && /[\\/]AI视频[\\/](?:绘图_[a-z]+_[a-f0-9]{8}|图解_\d+_\w+_\d+|视觉_\d+_[a-f0-9]{8})\.(?:mp4|mov|webm)$/i.test(asset.path)) return false
    return effects.some(e => e.startFrame < clipEndFrame(c) && clipEndFrame(e) > c.startFrame)
  })
  // 底板控制取景。章节字、卡片、贴纸、同一小窗连续换素材都不触发重取景。
  const layouts = effects.filter(e => e.effect?.id === 'fx-er2-s6' || typeof e.effect?.params?.kits === 'string' ||
    typeof e.effect?.params?.beats === 'string' ||
    /(^|[|\n])\s*\d+(?:\.\d+)?\s+L\s+/i.test(String(e.effect?.params?.plan ?? '')))
  const fixedWindows = effects.filter(e => /^fx-(?:eb[1237]-|er[12]-|e2[st]-|e10h-|e15-|e17-|e19-|wg-|split-|tk-|sy-|reel-)/.test(e.effect?.id ?? ''))
  // 相邻、没有脚本参数的独立人物格也有真实边界，不能被旁边整片效果或旧长段吞掉。
  const independent = fixedWindows.filter(e => !layouts.some(l => l !== e &&
    l.startFrame <= e.startFrame && clipEndFrame(l) >= clipEndFrame(e)))
  const windows = [...new Set([...layouts, ...independent])]
  if (!windows.length) windows.push(...effects)
  // 同一段案情内换背景、文书或演算，不改变主讲窗的取景。只有同轨相接且同版式才合并。
  const caseStart=new Set<number>()
  const caseEnd=new Set<number>()
  const caseWindow=(id:string|undefined)=>id?.match(/^fx-e17-(lens|journal-(?:ink|optic|press))-/)?.[1]
  const lens=windows.filter(e=>caseWindow(e.effect?.id)).sort((a,b)=>a.startFrame-b.startFrame)
  const joined=new Set<string>()
  for(let i=1;i<lens.length;i++){
    const a=lens[i-1]!, b=lens[i]!
    if(a.trackId!==b.trackId || clipEndFrame(a)!==b.startFrame)continue
    if ((a.effect?.id.endsWith('-talk')) !== (b.effect?.id.endsWith('-talk')))continue
    if(a.effect?.params?.hostSide!==b.effect?.params?.hostSide)continue
    if(caseWindow(a.effect?.id)!==caseWindow(b.effect?.id)) continue
    if (a.effect?.id.startsWith('fx-e17-journal-') && ['zoom','windowSize'].some(k=>a.effect?.params?.[k]!==b.effect?.params?.[k])) continue
    joined.add(a.id+'-out')
    joined.add(b.id+'-in')
  }
  const cuts = windows.flatMap(e => {
    if(caseWindow(e.effect?.id)){
      if(!joined.has(e.id+'-in'))caseStart.add(e.startFrame)
      if(!joined.has(e.id+'-out'))caseEnd.add(clipEndFrame(e))
      return []
    }
    const points = [e.startFrame, clipEndFrame(e)]
    const add = (sec: number) => {
      const frame = e.startFrame - e.inFrame + Math.round(sec * project.fps)
      if (frame > e.startFrame && frame < clipEndFrame(e)) points.push(frame)
    }
    const params = e.effect?.params ?? {}
    if (e.effect?.id === 'fx-er2-s6') {
      handHostCuts(params, e.outFrame / project.fps).forEach(add)
      return points
    }
    if (typeof params.kits === 'string' && params.kits.trim()) {
      let prev = ''
      for (const row of params.kits.split(/[;\n]/)) {
        const [time, lay] = row.split('|').map(x => x.trim())
        const state = lay || String(params.layout ?? 'side-r')
        if (state !== prev && time) add(Number(time))
        prev = state
      }
      return points
    }
    const beats = e.effect?.params?.beats
    if (typeof beats === 'string') {
      const compact = /^[\d\s.,]+$/.test(beats)
      let previous = ''
      for (const part of beats.split(compact ? ',' : '|')) {
        let state = part.trim().match(/^[\d.]+\s*([a-z]+\d*)/i)?.[1]?.toLowerCase()
        const jsonRow = /^\s*[\d.]+\s+(\{.*\})\s*$/.exec(part)
        if (jsonRow) {
          try {
            const row = JSON.parse(jsonRow[1]!) as Record<string, unknown>
            const visual = row.visual as { mode?:string } | undefined
            // 同一版式上的标题、演示数据、关键词变化不改变人物取景。
            state = row.revision===2 && e.effect?.id?.startsWith('fx-e19-s') ? frameLayoutKey(row) : JSON.stringify([row.lay ?? row.layout ?? null,row.place ?? null,row.win ?? null,row.shot ?? null,visual?.mode ?? null,!!row.mat])
          } catch { continue }
        }
        // In a lower presenter split the demo and the comparison share one
        // measured camera. Changing the illustration must not recrop the face.
        if(e.effect?.id==='fx-eb1-s1' && params.splitReading===true && (state==='mat'||state==='pair'))
          state=/\bleft\b/.test(part)?'lowerLeft':'lowerRight'
        if (state && state === previous) continue
        add(Number.parseFloat(part.trim()))
        previous = state ?? ''
      }
    }
    const plan = e.effect?.params?.plan
    if (typeof plan === 'string') for (const part of plan.split(/[|\n]/)) {
      const change = /^\s*(\d+(?:\.\d+)?)\s+L\s+/i.exec(part)
      if (change) add(Number(change[1]))
    }
    return points
  })
  // 按完整窗口来量。仅仅在窗口中途叠了一条装饰时，不能只重量那一小段。
  cuts.push(...caseStart,...caseEnd)
  const start = Math.min(...windows.map(e => e.startFrame))
  const end = Math.max(...windows.map(clipEndFrame))
  // 原声主讲人优先，防止无声素材和素材轨占完测量预算。
  hosts.sort((a,b) => Number(b.hasAudio || !!b.face) - Number(a.hasAudio || !!a.face))
  const remaining = hosts.filter(c => {
    const spans = c.faceSpans?.filter(x => x.sampleMode === 'mean3')
    const src = (f: number) => (c.inFrame + f - c.startFrame) / project.fps
    const a = Math.max(start,c.startFrame), b = Math.min(end,clipEndFrame(c))
    if (b <= a) return false
    if (!faceSpansCover(spans,src(a),src(b))) return true
    // makeStyle 按 layout 量好的结果优先，补量不能按字幕等效果的时刻把它打散。
    if (!layouts.length && !fixedWindows.length) return false
    return piecesOf(a,b,cuts).some(([s,e]) => !spans?.some(x =>
      Math.abs(x.from-src(s)) < .0001 && Math.abs(x.to-src(e)) < .0001))
  })
  return measureFaceSpans(timelineId, remaining, { F0:start, F1:end, cuts, budget })
}

// 兼容已存工程里的分屏、群像与场景布局。只用窗口几何决定人物是否需要重新取景。
function frameLayoutKey(row: Record<string, unknown>): string {
  const v = row.visual as { layout?: string; side?: string; mode?: string; inputs?: unknown[] } | undefined
  if (v?.layout === 'split') return 'split-' + v.side
  if (v?.mode === 'cast') return 'cast-' + (v.inputs?.length ?? 0)
  return row.shot ? 'scene-' + String(row.shot) : 'single'
}
