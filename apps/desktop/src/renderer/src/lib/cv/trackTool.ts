/**
 * track_effect：让 AI 也能跑跟踪（给人脸打码、跟住招牌 / 屏幕、自定义抠像跟着人走）。
 *
 * 走的是界面上点按钮的同一套流程（trackJobs.ts）：播放头放到参考帧 → 识别人脸 / 定区域 →
 * （自定义抠像先智能分割）→ 跟踪 → 汇报帧数和跟丢的帧。结果写进效果参数，预览和导出都按它画。
 */
import { TRACK_IDS, decodeTrack, parseRotoRef, quadValid, strParam, trackStats, type Quad } from '@kb/preview-engine'
import { clipDurationFrames } from '@kb/project-schema'
import { toolEditor as useEditor } from '../../store'
import type { AgentToolResult } from '../agentTools'
import { assertTrackInput, detectFacesHere, effectValuesOf, pickFace, resolveTrackTarget, runSmartMatte, setRegionAt, startTracking, trackStatusOf } from './trackJobs'
import { ensureSamStatus } from './samClient'

type Raw = Record<string, unknown>

export const TRACK_TOOL_NAMES: ReadonlySet<string> = new Set(['track_effect'])

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const sleep = (ms: number): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, ms))

const TRACKERS = new Set(['perspective', 'affine', 'similarity', 'translation', 'face'])
const APPLY = new Set(['mosaic', 'blur', 'image', 'color', 'spotlight', 'keep', 'cut', 'none'])

async function trackEffect(args: Raw): Promise<AgentToolResult> {
  const clipId = typeof args.clipId === 'string' ? args.clipId.trim() : ''
  const state = useEditor.getState()
  const found = state.project.timelines.flatMap((timeline) => timeline.clips.map((clip) => ({ clip, timelineId: timeline.id }))).find((item) => item.clip.id === clipId)
  if (!found) return fail(`找不到片段「${clipId}」`)
  const effectId = found.clip.effect?.id ?? ''
  const locked=()=>useEditor.getState().project.timelines.find(t=>t.id===found.timelineId)?.tracks.find(t=>t.id===found.clip.trackId)?.locked
  if(locked())return fail('跟踪效果的轨道已锁定')
  if(trackStatusOf(clipId).busy)return fail('该片段正在计算，请等待当前任务结束')
  const matte = effectId === 'fx-brush-matte'
  if (!TRACK_IDS.has(effectId) && !matte) {
    return fail(`「${clipId}」不是跟踪类效果（是 ${effectId || '普通片段'}）`, {
      怎么办: '先 add_effect(effectId:"fx-face-track" 或 "fx-planar-track", clipId: 画面片段)，再拿返回的效果片段 id 调 track_effect'
    })
  }
  // 参考帧：效果片段内 atSec（默认 0.5 秒，片段太短取中点）
  if(args.tracker!==undefined && (typeof args.tracker!=='string'||!TRACKERS.has(args.tracker)))return fail('不支持这种跟踪方式')
  if(args.apply!==undefined && (matte||typeof args.apply!=='string'||!APPLY.has(args.apply)))return fail('该效果不支持指定的跟踪用途')
  if(args.mode!==undefined && (!matte||!['smart','brush'].includes(String(args.mode))))return fail('自定义抠像模式可选 smart 或 brush')
  if(!matte&&args.region!==undefined){
    const q=Array.isArray(args.region)?args.region:[]
    if(q.length!==8||q.some(x=>typeof x!=='number'||!Number.isFinite(x)||x<0||x>1)||!quadValid(q as Quad))return fail('region 需要 8 个 0 到 1 的坐标，四角不能折叠')
  }
  if(matte){
    for(const pts of [args.points,args.bgPoints])if(pts!==undefined && (!Array.isArray(pts) || pts.some(p=>!Array.isArray(p)||p.length!==2||
      p.some(x=>typeof x!=='number'||!Number.isFinite(x)||x<0||x>1))))return fail('选区点的格式应为 [[x,y],…]，坐标范围 0 到 1')
    if(args.box!==undefined){
      const b=Array.isArray(args.box)?args.box:[]
      if(b.length!==4 || b.some(x=>typeof x!=='number'||!Number.isFinite(x)||x<0||x>1) ||
        Math.abs(b[2]-b[0])<=.01 || Math.abs(b[3]-b[1])<=.01)return fail('选区矩形需要 4 个 0 到 1 的坐标，宽高均须大于 0.01')
    }
    if(args.mode==='brush' && (args.box!==undefined || args.face!==undefined))return fail('画笔跟踪请提供前景笔迹或 points')
  }
  const fps = Math.max(1, state.project.fps)
  const frames = Math.max(1, clipDurationFrames(found.clip))
  const local = Math.min(frames - 1, Math.max(0, Math.round((num(args.atSec) ?? Math.min(0.5, frames / fps / 2)) * fps)))
  if (state.project.activeTimelineId !== found.timelineId) {
    return fail('这个效果片段不在当前打开的时间线上，先切过去（activate_timeline）')
  }
  state.setPlaying(false)
  state.setPlayhead(found.clip.startFrame + local, found.timelineId)
  // 给预览引擎一点时间把这一帧画出来（记下这一帧画面的摆放，见 fxGeometryOf）
  await sleep(350)
  const current=useEditor.getState()
  if(current.projectEpoch!==state.projectEpoch || current.project.activeTimelineId!==found.timelineId ||
    current.project.timelines.find(t=>t.id===found.timelineId)?.clips.find(c=>c.id===clipId)!==found.clip || locked())return fail('跟踪目标已改变或锁定，请重试')
  const patch: Record<string, string> = {}
  if(matte&&typeof args.mode==='string')patch.mode=args.mode
  const tracker = typeof args.tracker === 'string' && TRACKERS.has(args.tracker) ? args.tracker : ''
  if (tracker) patch.tracker = tracker
  if (typeof args.apply === 'string' && APPLY.has(args.apply) && !matte) patch.apply = args.apply
  if (Object.keys(patch).length) useEditor.getState().setEffectParams(clipId, patch, '跟踪设置')
  const values = effectValuesOf(useEditor.getState().project.timelines.flatMap((t) => t.clips).find((c) => c.id === clipId) ?? found.clip)
  const faceMode = strParam(values, 'tracker', effectId === 'fx-face-track' ? 'face' : 'perspective') === 'face'
  const target = resolveTrackTarget(clipId)
  if ('error' in target) return fail(target.error)

  // 平面区域
  if (Array.isArray(args.region) && !matte) {
    setRegionAt(clipId, args.region as Quad, target.srcTime)
  }

  // 人脸：识别 → 选一张
  let faceNote: string | undefined
  const faceIndex = num(args.face)
  if ((faceMode && !matte) || (matte && faceIndex !== undefined)) {
    const faces = await detectFacesHere(clipId)
    if (!faces || !faces.length) {
      return fail(trackStatusOf(clipId).message ?? '这一帧没找到人脸', { 怎么办: '换一个 atSec（脸正一点、没被手挡住的那一秒）再试；或者改用平面跟踪 + region' })
    }
    const pick = faces[Math.min(faces.length - 1, Math.max(0, Math.round(faceIndex ?? 0)))]
    pickFace(clipId, pick)
    faceNote = `这一帧找到 ${faces.length} 张脸，用了第 ${faces.indexOf(pick) + 1} 张（占画面宽 ${Math.round(pick.w * 100)}%）`
  }

  // 自定义抠像：points / bgPoints / box 给了就在这一帧重新选主体（点 = 起止相同的一笔，和预览里点一下一样）
  if (matte && (Array.isArray(args.points) || Array.isArray(args.bgPoints) || Array.isArray(args.box))) {
    const toStrokes = (raw: unknown): string => {
      const list = (Array.isArray(raw) ? raw : [])
        .map((p) => (Array.isArray(p) ? p.map(Number) : []))
        .filter((p) => p.length >= 2 && p.every((v) => Number.isFinite(v)))
        .slice(0, 16)
        .map((p) => {
          const q: [number, number] = [Math.min(1, Math.max(0, p[0])), Math.min(1, Math.max(0, p[1]))]
          return { color: '#34d399', points: [q, q] }
        })
      return JSON.stringify(list)
    }
    const b = Array.isArray(args.box) ? args.box.map(Number) : []
    const boxOk = b.length === 4 && b.every((v) => Number.isFinite(v)) && Math.abs(b[2] - b[0]) > 0.01 && Math.abs(b[3] - b[1]) > 0.01
    const x0 = boxOk ? Math.max(0, Math.min(b[0], b[2])) : 0
    const y0 = boxOk ? Math.max(0, Math.min(b[1], b[3])) : 0
    useEditor.getState().setEffectParams(
      clipId,
      {
        mode: args.mode==='brush'?'brush':'smart',
        // Supplying only exclusion points refines the current selection.
        ...(args.points!==undefined || boxOk ? {strokes:toStrokes(args.points),useBox:boxOk} : {}),
        bgStrokes: toStrokes(args.bgPoints),
        smartMask:'',
        trackAsset:'',
        ...(boxOk
          ? {
            boxX: Number(x0.toFixed(4)),
            boxY: Number(y0.toFixed(4)),
            boxW: Number((Math.min(1, Math.max(b[0], b[2])) - x0).toFixed(4)),
            boxH: Number((Math.min(1, Math.max(b[1], b[3])) - y0).toFixed(4))
          }
          : {}),
        refTime: Number(target.srcTime.toFixed(4)),
        track: '',
        roto: ''
      },
      'AI 选择主体'
    )
  }

  // 自定义抠像：要先有遮罩（智能方式等分割完）。先确认模型装没装：签名要按实际用的分割器算
  if (matte) {
    const matteClip=useEditor.getState().project.timelines.find(t=>t.id===found.timelineId)?.clips.find(c=>c.id===clipId)
    if(!matteClip)return fail('这个片段已移除')
    if(strParam(effectValuesOf(matteClip),'mode','smart')==='smart'){
      const selection = resolveTrackTarget(clipId)
      if ('error' in selection) return fail(selection.error)
      try {
        await ensureSamStatus()
        assertTrackInput(selection, true)
        await runSmartMatte(clipId)
        assertTrackInput(selection, true)
      } catch (error) {
        return fail(error instanceof Error ? error.message : String(error))
      }
      if (trackStatusOf(clipId).error) return fail(trackStatusOf(clipId).message ?? '识别主体失败')
    }
    const now = useEditor.getState().project.timelines.flatMap((t) => t.clips).find((c) => c.id === clipId)
    const v = now ? effectValuesOf(now) : values
    const has = strParam(v, 'smartMask', '') || strParam(v, 'strokes', '[]').includes('points') || v.useBox === true
    if (!has) {
      return fail(trackStatusOf(clipId).error ? (trackStatusOf(clipId).message ?? '没认出主体') : '自定义抠像还没有遮罩：给 points（在主体上点一下）/ box，或者 face:0 识别人脸抠头像', {
        怎么办: '先 capture_preview 看清主体在画面哪里，再用 points 点在主体中间（人物点脸或胸口）'
      })
    }
  }

  if(useEditor.getState().projectEpoch!==state.projectEpoch || locked())return fail('工程已改变或轨道已锁定')
  if(trackStatusOf(clipId).busy)return fail('该片段仍在计算中')
  const prior=useEditor.getState().project.timelines.find(t=>t.id===found.timelineId)?.clips.find(c=>c.id===clipId)?.effect
  await startTracking(clipId)
  const status = trackStatusOf(clipId)
  if (status.error || status.busy) return fail(status.message ?? '跟踪没有完成')
  const after = useEditor.getState().project.timelines.flatMap((t) => t.clips).find((c) => c.id === clipId)
  if(!after || after.effect===prior || useEditor.getState().projectEpoch!==state.projectEpoch)return fail(status.message??'跟踪没有写入新结果')
  const roto = matte && after ? parseRotoRef(strParam(effectValuesOf(after), 'roto', '')) : null
  if (roto) {
    return json({
      ok: true,
      message: status.message,
      ...(faceNote ? { 人脸: faceNote } : {}),
      跟踪: {
        方式: '智能逐帧分割（SAM 2.1）',
        帧数: roto.n,
        主体不在画面的帧: roto.lost ?? 0,
        素材时间: `${roto.t0.toFixed(2)}s – ${roto.t1.toFixed(2)}s`
      },
      提示: '预览里拖播放头看一下边缘；多抠 / 少抠了就再调 track_effect 带 bgPoints / points 重新选，或者调 choke（收缩/扩展）、soften（羽化）参数'
    })
  }
  // 没装 SAM 的自定义抠像走的是 OpenCV 那套，下面照常汇报平面跟踪统计
  const data = after ? decodeTrack(strParam(effectValuesOf(after), 'track', '')) : null
  if (!data) return fail(status.message ?? '跟踪没有结果')
  const stats = trackStats(data)
  return json({
    ok: true,
    message: status.message,
    ...(faceNote ? { 人脸: faceNote } : {}),
    跟踪: {
      帧数: stats.frames,
      跟丢帧: stats.lost,
      素材时间: `${stats.startSec.toFixed(2)}s – ${stats.endSec.toFixed(2)}s`,
      方式: data.kind === 'face' ? '人脸' : data.model
    },
    提示:
      stats.lost > stats.frames * 0.15
        ? '跟丢的帧偏多（遮挡 / 出画 / 太糊）：换一个参考帧 atSec 重跟，或者把区域框在纹理更多的地方'
        : '预览里拖播放头看一下（青色框 = 跟上，橙色 = 那几帧沿用相邻帧）；要换打码方式改 apply 参数'
  })
}

export async function runTrackTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (name === 'track_effect') return trackEffect(args)
  return null
}
