/**
 * AI 工具 `smart_pause_cut`：「AI 剪气口」给对话里的 AI 用（界面入口是片段右键「AI 剪气口…」，算法在 smartPauseCut.ts）。
 *
 * 先不带 apply 调一次拿清单（不改时间线），再 apply:true 剪掉默认勾的（或 include 指定的序号）。
 * apply 用的是上一次同一片段、同一组选项分析出来的清单：AI 判断每次可能有出入，重新分析会让序号对不上。
 */
import type { AgentToolResult } from './agentTools'
import {
  adjustPause, samePauseTarget, analyzeSmartPauses,
  applySmartPauses,
  loadSmartPauseOptions,
  normalizeSmartPauseOptions,
  savedSecOf,
  type SmartPauseAnalysis,
  type SmartPauseOptions
} from './smartPauseCut'
import { toolSession } from './toolSession'
import { toolSignal } from './toolSignal'
import { formatTimecode } from './time'
import { toolEditor as useEditor } from '../store'

export const SMART_PAUSE_TOOL_NAMES = new Set(['smart_pause_cut'])

type Raw = Record<string, unknown>
const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })

const last = new Map<string, { options: SmartPauseOptions; analysis: SmartPauseAnalysis }>()
function reject(message: string) { return json({ ok:false, message }) }

export async function runSmartPauseTool(name:string,args:Raw):Promise<AgentToolResult|null> {
  if (name!=='smart_pause_cut') return null
  const state=useEditor.getState()
  const session=toolSession()
  const scope=session?.sessionId || (session?.external?'external':'local')
  const timelineId=typeof args.timelineId==='string' ? args.timelineId.trim() : session?.timelineId ?? state.project.activeTimelineId
  const timeline=state.project.timelines.find(t=>t.id===timelineId)
  if (!timeline) return reject('指定时间线不存在')
  const clipId=typeof args.clipId==='string' && args.clipId.trim() ? args.clipId.trim()
    : timelineId===state.project.activeTimelineId?state.selectedClipId:null
  const clip=timeline.clips.find(c=>c.id===clipId)
  if (!clip || !clipId) return reject('请在目标时间线中选中人声片段或指定 clipId')
  const key=JSON.stringify([scope,timelineId,clipId])
  const applying=args.apply===true
  const previous=last.get(key)
  const requestedId=typeof args.analysisId==='string' ? args.analysisId : undefined
  const reuse=(applying || !!requestedId) && args.reanalyze!==true
  if (reuse && (!previous || (requestedId && previous.analysis.analysisId!==requestedId))) {
    return reject('本对话没有对应的有效分析，请先在目标时间线上分析并核对清单')
  }
  const base=reuse && previous ? previous.options : loadSmartPauseOptions()
  const keys=Object.keys(base) as Array<keyof SmartPauseOptions>
  const options=normalizeSmartPauseOptions({...base,...Object.fromEntries(keys.filter(k=>args[k]!==undefined).map(k=>[k,args[k]]))})
  if (reuse && JSON.stringify(options)!==JSON.stringify(base)) return reject('剪气口设置已改变，请先重新分析')
  if (args.reanalyze && (requestedId || args.include || args.adjustments)) return reject('重新分析后序号可能改变，请分两步执行')
  if (!reuse) last.delete(key)
  const signal=toolSignal()
  const result=reuse && previous ? previous.analysis : await analyzeSmartPauses(clipId,options,
    text=>{if(useEditor.getState().project.activeTimelineId===timelineId)useEditor.getState().setStatus(text)},timelineId,signal)
  if (signal?.aborted) return reject('已停止分析')
  if (!result.ok) return json({ok:false,message:result.message,说明:result.notes})
  const {target,analysisId,used}=result
  if (!target || !samePauseTarget(target)) {
    last.delete(key)
    return reject('上次分析后片段、工程或转写已改变，请重新分析')
  }
  const meta={timelineId,clipId,analysisId}
  if (!result.items.length) {
    last.delete(key)
    return json({...meta,ok:true,fluent:true,removedSec:0,cuts:0,message:result.message,正常换气:result.natural,说明:result.notes})
  }
  if (!reuse) {
    while(last.size>=32)last.delete(last.keys().next().value!)
    last.set(key,{options,analysis:result})
  }
  if(args.include!==undefined && !Array.isArray(args.include))return reject('include 应是清单序号的数组')
  const include=Array.isArray(args.include) ? new Set(args.include.map(Number)) : undefined
  const ids=new Set(result.items.map(i=>i.id))
  if (include && [...include].some(id=>!ids.has(id)))return reject('清单中没有这个序号，未执行剪切')
  const lengths=new Map<number,number>()
  if(args.adjustments!==undefined && !Array.isArray(args.adjustments))return reject('adjustments 需要按清单逐项指定')
  for(const adj of Array.isArray(args.adjustments)?args.adjustments:[]) {
    const id=Number(adj?.id),frames=Number(adj?.keepFrames)
    const item=result.items.find(i=>i.id===id)
    if (!item || !item.originalFrames || !Number.isInteger(frames) || frames<0 || frames>item.originalFrames) return reject('请指定有效的停顿序号和要保留的帧数')
    lengths.set(id,frames)
  }
  const fps=state.project.fps
  const items=result.items.map(i=>{
    const item=lengths.has(i.id)?adjustPause(i,lengths.get(i.id)!,fps):i
    return {...item,checked:(include?include.has(i.id):i.checked) && item.endMs>item.startMs}
  })
  const at=(ms:number)=>formatTimecode(clip.startFrame+Math.max(0,Math.round(ms*fps/1000)-clip.inFrame),fps)
  if (applying) {
    const applied=await applySmartPauses(clipId,items,target)
    if(applied.ok)last.delete(key)
    return json({...meta,...applied,下一步:applied.cuts?'切点已变，请读取最新时间线后继续':undefined})
  }
  const start=Math.max(0,Math.floor(Number(args.offset)||0))
  const part=items.slice(start,start+100)
  return json({...meta,ok:true,message:result.message,used,options,说明:result.notes,
    默认勾选省秒:Number(savedSecOf(items,clipId,timelineId).toFixed(3)),total:items.length,
    nextOffset:start+part.length<items.length?start+part.length:undefined,
    清单:part.map(i=>({
      序号:i.id,时间:at(i.spanMs?.from??i.startMs),类型:i.kind==='pause'?'停顿':i.kind==='filler'?'语气词':'重说',
      默认勾:i.checked,处理:i.action,风险:i.risk==='high'?'请试听后决定':undefined,
      保留帧:i.keepFrames,原声范围毫秒:[Math.round(i.startMs),Math.round(i.endMs)],
      原话:[i.before,i.text||'…',i.after].join(' '),理由:i.reason
    })),
    用法:'使用同一 timelineId、clipId 和 analysisId。offset 翻页，apply:true 应用，include 指定序号，adjustments 逐条指定保留帧数。'})
}
