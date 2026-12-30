import { clipDurationFrames, type Clip } from '@kb/project-schema'
import { shiftParamTracks } from '@kb/composition-graph'

type Row = { at: number; label: string; field: string; row: number }
const formats = new Set(['beats','shots','words','layouts','clicks','front','back','heads','cards','moods','looks',
  'overlays','moves','marks','poses','titles','plan','marginArt','readingInsets','notes','kits','infoWindows','cardsJson',
  'storyScript','posterScript','lectureScript'])
const timed = /^(\s*(?:\d+(?:\.\d+)?|\.\d+)(?:[@#]\S+)*\s+)(.+?)\s*$/
const isObject = (value: unknown): value is Record<string,unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)

function summary(value: unknown): string {
  if (!isObject(value)) return String(value)
  return ['shot','scene','mode','kind','text','title','word','lead','head','tail','black','orange','label','name','note']
    .map(k=>value[k]).filter(v=>typeof v==='string' && v.trim()).join(' · ') || '分镜'
}

function decode(raw:string, field:string) {
  // Native split layouts use a versioned plan, with original seconds retained
  // for speaker framing, media bindings and transitions across two clips.
  if(field==='plan'&&raw.trim().startsWith('{')){
    let plan:unknown
    try{plan=JSON.parse(raw)}catch{return []}
    if(!isObject(plan))return []
    const src=plan
    const name=['s','ph','g','c'].find(k=>Array.isArray(src[k]))
    if(!name)return []
    const list=src[name] as unknown[]
    return list.flatMap((value,row)=>{
      const at=Array.isArray(value)?value[0]:isObject(value)?value.t:undefined
      if(typeof at!=='number'||!Number.isFinite(at))return []
      const label=Array.isArray(value)?String(value[2]??'字幕'):isObject(value)?String(value.tx??value.lb??value.k??value.ar??'版式'):summary(value)
      return [{at,field,row,label,value:Array.isArray(value)?String(value[2]??''):value,write:(v:unknown)=>
        JSON.stringify({...src,[name]:list.map((orig,i)=>i!==row?orig:Array.isArray(orig)?[orig[0],orig[1],v]:v)})}]
    })
  }
  if (raw.trim().startsWith('[')) {
    let rows: unknown
    try { rows = JSON.parse(raw) } catch { return [] }
    if (!Array.isArray(rows)) return []
    return rows.flatMap((obj,row) => {
      if (!isObject(obj)) return []
      // Subtitle-driven kits store times in milliseconds. The first card is
      // already active at frame zero, even when the first word starts later.
      const at = field === 'cardsJson' && typeof obj.startMs === 'number'
        ? row === 0 ? 0 : obj.startMs / 1000
        : obj.at ?? obj.start ?? obj.t0 ?? obj.t
      if (typeof at !== 'number' || !Number.isFinite(at)) return []
      return [{ at, field, row, label:summary(obj), value:obj, write:(v: unknown) => JSON.stringify(rows.map((r,i)=>i===row?v:r)) }]
    })
  }
  const separator = field==='kits' || (!raw.includes('|') && raw.includes('\n')) ? '\n' : '|'
  const rows = raw.split(separator)
  return rows.flatMap((line,row) => {
    const m = (field==='kits' ? /^(\s*\d+(?:\.\d+)?\|)(.+)$/ : timed).exec(line)
    if (!m) return []
    const at = parseFloat(m[1])
    let value:unknown = m[2]
    if (m[2].startsWith('{')) {
      try { value=JSON.parse(m[2]) } catch { return [] }
    }
    const write = (v:unknown) => rows.map((r,i)=>i===row?m[1]+(typeof v==='string'?v:JSON.stringify(v)):r).join(separator)
    return [{at,field,row,label:summary(value),value,write}]
  })
}

export function scheduleRows(clip:Clip):Row[] {
  if (!clip.effect || clip.element || !/^fx-(?:eb\d|er\d|e\d|split-)/.test(clip.effect.id)) return []
  const params = clip.effect.params ?? {}
  const script = params.storyMode ? 'storyScript' : params.lectureMode ? 'lectureScript' : params.posterMode ? 'posterScript' : ''
  const events:Row[]=[]
  for (const [field,raw] of Object.entries(params)) {
    if (!formats.has(field) || typeof raw!=='string' || !raw) continue
    if (field.endsWith('Script') && script!==field || field==='beats' && script) continue
    // When a kit sequence exists it owns the card switches. A cue in
    // cardsJson alone must never split that sequence into a phantom shot.
    if (field === 'cardsJson' && typeof params.kits === 'string' && params.kits.trim()) continue
    events.push(...decode(raw,field))
  }
  return events.sort((a,b)=>a.at-b.at)
}

/** The rendered shot retains neighbouring layout, motion and source slots for seamless transitions.
 * Expose the selected row's own fields in the inspector so an edit never spills into another shot. */
export function shotFields(clip:Clip) {
  const {field,row} = clip.element ?? {}
  if (clip.element?.part && typeof clip.motion?.params?.plan==='string') {
    const part=clip.element.part
    try {
      const plan=JSON.parse(clip.motion.params.plan)
      const item=part.startsWith('line') ? plan.lines[row!] : part.startsWith('item') ? plan.beats.flatMap((beat:{show:unknown[]})=>beat.show)[row!] :
        part==='hero' ? plan.hero : part==='tag' ? plan.beats[row!] : plan
      const keys=part.startsWith('line')?['text']:part.startsWith('item')?['text','sub','big','color']:part==='hero'?['name','shirt','pants','skin','hatColor']:
        part==='tag'?['subject']:part==='title'?['title','badge']:part==='badge'?['badge']:[]
      return keys.filter(key=>typeof item?.[key]==='string').map(key=>({key,value:String(item[key]),field:'plan',
        write:(v:string)=>{item[key]=v;return JSON.stringify(plan)}}))
    } catch { return [] }
  }
  if (clip.element?.part && clip.motion && field && row !== undefined) {
    const part=clip.element.part
    const raw=clip.motion.params?.[field]
    if(typeof raw!=='string')return []
    if (field==='items' && part.startsWith('row')) {
      const items=raw.split(/\s*[|\n]\s*/).filter(Boolean)
      return items[row]===undefined?[]:[{key:'text',value:items[row],field,
        write:(v:string)=>items.map((text,i)=>i===row?v || ' ':text).join('|')}]
    }
    if(field==='track') {
      try {
        const plan=JSON.parse(raw)
        const item=part.startsWith('key')?plan.keys?.[row]:part.startsWith('badge')?plan.steps?.[row]:
          part.startsWith('hl')?plan.hl?.[row]:part.startsWith('drag')?plan.drag?.[row]:null
        const key=part.startsWith('key')?'1':part.startsWith('badge')?'title':'label'
        if(item && typeof item[key]==='string')return [{key:'text',value:item[key],field,write:(v:string)=>{
          item[key]=v
          return JSON.stringify(plan)
        }}]
      } catch { return [] }
    }
  }
  const raw = field && clip.effect?.params?.[field]
  if (!field || row===undefined || typeof raw!=='string') return []
  const entry = decode(raw,field).find(r=>r.row===row)
  if (!entry) return []
  const obj = entry.value
  if (!isObject(obj)) return [{ key:'内容', value:String(obj), field, write:(v:string)=>entry.write(v) }]
  return Object.entries(obj).flatMap(([key,value])=>{
    if (typeof value==='string') return [{key, value, field, write:(v:string)=>entry.write({...obj,[key]:v})}]
    if (!Array.isArray(value) || !value.every(v=>typeof v==='string') || key==='ids') return []
    return value.map((v,i)=>({key:key+' '+(i+1),value:String(v),field,write:(text:string)=>entry.write({...obj,[key]:value.map((s,j)=>i===j?text:s)})}))
  })
}

export function sliceElement(clip:Clip, start:number, end:number, label:string, info:Partial<NonNullable<Clip['element']>>={}): Clip {
  const totalFrames = clipDurationFrames(clip)
  const markers = clip.markers?.filter(m=>m.frame>=start && m.frame<end).map(m=>({...m,frame:m.frame-start}))
  return { ...clip, startFrame:clip.startFrame+start, inFrame:start, outFrame:end,
    element:{...info, label:label.slice(0,128),totalFrames,sampleRange:[start,end]}, markers,
    paramTracks:shiftParamTracks(clip.paramTracks,start,end-start),
    transitionIn:start===0?clip.transitionIn:undefined, transitionOut:end===totalFrames?clip.transitionOut:undefined }
}

export function shotSlices(clip:Clip, fps:number): Clip[] {
  const events=scheduleRows(clip)
  const total=clipDurationFrames(clip)
  const cuts=new Map<number,Row>()
  // Match the frame-centre clock in fxWgKit.timeOf. A leading-edge split
  // lets the last frame pick up controls and text belonging to the next shot.
  const centre = /^fx-(?:eb3-|e19-s\d+$|e21-s\d+$|er2-s[34]$)/.test(clip.effect?.id ?? '')
  for (const event of events) {
    const f=Math.max(0,Math.ceil(event.at*fps-(centre ? .5 : 0)-.000001))
    if (f<total) cuts.set(f,event)
  }
  if (!cuts.size || (cuts.size===1 && cuts.has(0))) return []
  const starts=[...new Set([0,...cuts.keys()])]
  return starts.map((from,i)=>{
    const entry=cuts.get(from)
    return sliceElement(clip,from,starts[i+1]??total,entry?.label || '开场',
      entry?{field:entry.field,row:entry.row}:{})
  })
}
