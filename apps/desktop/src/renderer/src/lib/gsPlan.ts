import { clipEndFrame, createId, getTimeline, insertTrackOfKind, mapTimeline, syncTimelineTracks, gsStage, checkGsCamera,
  type Asset, type Clip, type GsLoaded, type GsPackage, type GsSnapshot, type Project } from '@kb/project-schema'
import { z } from 'zod/v4'
import { splitEnglishTranscriptToCues, splitTranscriptToCues } from './subtitleSplit'
import { wordsInClip, sourceMsToTimelineFrame } from './packaging'
import { cleanGsLayers, cleanGsObjects, cleanGsText } from './gsDecoration'
import { arrange, groupDirector, type Direction } from './gsDirector'

const options = z.strictObject({
  key: z.string().min(1), sourceClipId: z.string().min(1).optional(),
  dryRun: z.boolean().optional(), replace: z.boolean().optional(),
  captions: z.boolean().optional(), sounds: z.boolean().optional(),
  includeProgress:z.boolean().default(false),
  mode:z.enum(['auto','animation']).default('auto'),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  interval: z.number().min(0).max(60).optional(),
  slots: z.array(z.strictObject({slot:z.string().min(1),asset:z.string().min(1)})).max(12).optional(),
  picks: z.array(z.strictObject({
    cue: z.number().int().positive(), rule: z.string().min(1),
    duration:z.number().min(.2).max(12).optional(),
    stage:gsStage.optional(),
    events:z.array(z.strictObject({id:z.string().min(1),at:z.number().min(0).max(1)})).max(64).optional(),
    hand:z.strictObject({at:z.number().min(0).max(1),x:z.number().min(0).max(1),y:z.number().min(0).max(1),
      w:z.number().min(.01).max(1),h:z.number().min(.01).max(1)}).optional(),
    focus: z.string().trim().min(1).max(48).optional(), label: z.string().trim().min(1).max(48).optional()
  })).min(1).max(256).optional()
})
export type GsOptions = z.infer<typeof options>
type Cue = { start: number; end: number; text: string }
type Rule = GsPackage['rules']['rules'][number]
type Shot = Cue & { cue: number; rule: string; scene: string; focus: string; label: string }

// Bridge a change of framing with the same video at its actual timeline time. Keep the
// inset fixed on interior cuts, and stagger the two exposures to avoid two strong faces.
function bridgePortrait(stage:z.infer<typeof gsStage>,ratio:number,seconds:number,enter:boolean,exit:boolean) {
  if(!enter&&!exit)return
  const speaker=stage.objects.find(o=>o.id==='speaker')
  const media=speaker?.draw[0]
  if(!speaker||media?.op!=='media'||media.slot!=='presenter'||stage.objects.some(o=>o.id==='portrait_bridge'))return
  const edge=Math.min(.28,.4/seconds)
  const z=.12, scale=1-z*.48
  const key=(at:number,alpha:number,size=1)=>({at,alpha,scale:size,ease:'smooth' as const})
  const keys=[key(0,+enter,scale)]
  if(enter)keys.push(key(edge*.72,0,scale))
  if(exit)keys.push(key(1-edge*.72,0,scale))
  keys.push(key(1,+exit,scale))
  speaker.keys=[
    ...(enter?[key(0,0),key(edge*.45,0),key(edge,1)]:[key(0,1)]),
    ...(exit?[key(1-edge,1),key(1-edge*.45,0),key(1,0)]:[key(1,1)])
  ]
  // Fade the drawing into its own paper before the live face occupies the illustration area.
  const paper=stage.objects.find(o=>o.id==='paper')
  if(paper?.draw[0]?.op==='box'&&!stage.objects.some(o=>o.id==='paper_bridge')){
    const cover=[
      ...(enter?[key(0,1),key(edge*.55,1),key(edge,0)]:[key(0,0)]),
      ...(exit?[key(1-edge,0),key(1-edge*.55,1),key(1,1)]:[key(1,0)])
    ]
    stage.objects.push({id:'paper_bridge',name:'过渡纸色',x:.5,y:.5,z:.09,keys:cover,
      draw:[{...paper.draw[0],x:0,y:0,w:ratio*1000,h:1000,radius:0}]})
  }
  stage.objects.push({id:'portrait_bridge',name:'连续口播衔接',x:.5,y:.5,z,keys,
    draw:[{op:'media',x:0,y:0,w:ratio*1000,h:1000,slot:media.slot,start:media.start}]})
}

export function gsSources(project: Project) {
  const tl = getTimeline(project)
  const assets = new Map(project.assets.map(a => [a.id,a]))
  const sources = tl.clips.filter(c => c.hasAudio && assets.get(c.assetId)?.transcript?.words.length)
    .map(c => ({ id: c.id, name: assets.get(c.assetId)!.name + ' · ' + (c.startFrame / project.fps).toFixed(2) + 's' }))
  if (tl.clips.some(c => !c.gsOrigin && assets.get(c.assetId)?.kind === 'subtitle')) {
    sources.push({ id: 'captions', name: '使用时间线已有字幕' })
  }
  return sources
}

function readCues(project: Project, source: string, preferSentences=false) {
  const tl = getTimeline(project), fps = project.fps
  const assets = new Map(project.assets.map(a => [a.id,a]))
  if (source === 'captions') {
    const cues = tl.clips.filter(c => !c.gsOrigin && assets.get(c.assetId)?.kind === 'subtitle')
      .map(c => ({ start: c.startFrame, end: clipEndFrame(c), text: assets.get(c.assetId)!.name.trim() }))
      .filter(c => c.text && c.end > c.start).sort((a,b) => a.start - b.start)
    if (cues.some((c,i) => i > 0 && c.start < cues[i-1].end)) throw Error('现有字幕互相重叠，请改选带转录的口播片段')
    return { cues, end: cues.at(-1)?.end ?? 0 }
  }
  const clip = tl.clips.find(c => c.id === source)!
  if ((clip.audio?.speed ?? 1) !== 1) throw Error('变速片段请先生成对时字幕并选用已有字幕')
  const transcript = assets.get(clip.assetId)!.transcript!
  const words = wordsInClip(transcript.words, clip, fps)
  const english = !words.some(w => /\p{Script=Han}/u.test(w.word)) && words.some(w => /[a-z]/i.test(w.word))
  const segments=preferSentences?transcript.segments?.filter(s=>s.startMs>=clip.inFrame*1000/fps-1&&s.endMs<=clip.outFrame*1000/fps+1):undefined
  const useSentences=segments?.length&&words.length&&segments[0].startMs<=words[0].startMs+150&&segments.at(-1)!.endMs>=words.at(-1)!.endMs-150&&
    segments.every((v,i)=>v.text.trim()&&v.text.length<=(english?42:20)&&v.endMs>v.startMs&&(!i||v.startMs>=segments[i-1].endMs))
  const list = useSentences?segments!:english ? splitEnglishTranscriptToCues(words, project.width > project.height ? 40 : 26)
    : splitTranscriptToCues(words, { maxChars: 11, minChars: 5 })
  const frame = (ms: number) => sourceMsToTimelineFrame(ms, clip.startFrame, clip.inFrame, fps)
  const end = clipEndFrame(clip)
  const cues = list.map((c,i) => ({
    text: c.text.trim(), start: frame(c.startMs),
    end: Math.min(end, list[i+1] ? frame(list[i+1].startMs) : end, Math.max(frame(c.startMs)+1, frame(c.endMs)))
  })).filter(c => c.text && c.end > c.start)
  return { cues, end }
}

/** Two balanced lines. Keep words intact and leave manual line breaks alone. */
function balance(text: string, threshold?: number) {
  if (!threshold || text.length <= threshold || text.includes('\n')) return text
  const spaces = Array.from(text.matchAll(/\s+/g), m => m.index!)
  const middle = Math.ceil(text.length/2)
  const i = spaces.sort((a,b) => Math.abs(a-middle)-Math.abs(b-middle))[0] ??
    (/\p{Script=Han}/u.test(text) ? [...text].slice(0, Math.ceil([...text].length/2)).join('').length : 0)
  return i ? text.slice(0,i).trimEnd() + '\n' + text.slice(i).trimStart() : text
}

function match(rule: Rule, line: string, index: number, total: number): string | undefined {
  switch (rule.when) {
    case 'first': return index === 0 ? line : undefined
    case 'last': return index === total - 1 ? line : undefined
    case 'number': return line.match(/[+-]?\d+(?:[,.]\d+)*(?:[%％万亿倍年元]|[kKmM])?/)?.[0]
    case 'question': return /[?？]/.test(line) ? line : undefined
    case 'keywords': {
      const lower = line.toLowerCase()
      for (const word of rule.keywords!) {
        const i = lower.indexOf(word.toLowerCase())
        if (i >= 0) return line.slice(i, i + word.length)
      }
      return undefined
    }
    case 'always': return line
  }
}

export function gsInput(project: Project, loaded: GsLoaded, raw: unknown, selected?: string | null) {
  const o = options.parse(raw), { rules, manifest } = loaded.data
  if (o.key !== loaded.key) throw Error('风格版本不一致')
  const tl = getTimeline(project), fps = project.fps
  const ratio = project.width / project.height
  if (!manifest.aspectRatios.some(r => {
    const [w,h] = r.split(':').map(Number)
    return Math.abs(ratio / (w/h) - 1) < 0.01
  })) throw Error('当前画幅不匹配，支持 ' + manifest.aspectRatios.join('、'))
  const sources = gsSources(project)
  if (!sources.length) throw Error('请先将口播放到时间线并完成转录，或添加时间线字幕')
  const source = o.sourceClipId ?? sources.find(s => s.id === selected)?.id ?? (sources.length === 1 ? sources[0].id : '')
  if (!sources.some(s => s.id === source)) throw Error('请指定 sourceClipId ' + JSON.stringify(sources.slice(0, 20)))
  const { cues, end } = readCues(project, source, !!rules.director&&!o.picks)
  if (!cues.length || cues.length > 4096) throw Error('有效分句须为 1–4096 条，请检查转录或分段处理')
  if (cues.some(c => c.text.length > 512)) throw Error('单条字幕超过 512 个字符，请拆成短句后重试')
  const host = tl.clips.find(c=>c.id===source)
  const movie=host?.hasVideo?project.assets.find(a=>a.id===host.assetId&&a.kind==='video'):undefined
  return {o,tl,fps,ratio,source,cues,end,host,movie}
}

export function planGs(project: Project, loaded: GsLoaded, raw: unknown, selected?: string | null, direction?:Direction) {
  const {o,tl,fps,ratio,source,cues,end,host,movie}=gsInput(project,loaded,raw,selected)
  const {theme,rules,manifest,scenes}=loaded.data
  const interval = Math.round((o.interval ?? rules.interval) * fps)
  const shots: Shot[] = [], counts = new Map<string,number>()
  const picks = new Map(o.picks?.map(p => [p.cue, p]))
  if (o.picks && (picks.size !== o.picks.length || o.picks.some(p => p.cue > cues.length || !rules.rules.some(r => r.id === p.rule)))) {
    throw Error('picks 的 cue 须唯一且存在，rule 须引用包内规则')
  }
  const director=rules.director&&!o.picks?rules.director:undefined
  if(o.mode==='animation'&&!director)throw Error('全演示模式需要带自动编排的 1.2 风格包，且不接受手动 picks')
  const program=!!loaded.program&&!!director
  if(program&&!direction?.sequence)throw Error('请先运行包内编排程序')
  const arranged=program?direction!.sequence:director?arrange(loaded.data,groupDirector(cues,host?.startFrame??0,end,fps,director.seconds,rules.maxShots),
    ratio,movie?(movie.width||project.width)/(movie.height||project.height):0,o.mode,direction):undefined
  if(arranged)shots.push(...arranged.map(a=>a.shot))
  else for (const [i,c] of cues.entries()) {
    const pick = picks.get(i+1)
    if (o.picks && !pick) continue
    if (shots.length >= rules.maxShots || (shots.length && c.start < shots.at(-1)!.end + interval)) continue
    for (const r of rules.rules) {
      if (pick && pick.rule !== r.id) continue
      const count = counts.get(r.id) ?? 0
      if (r.limit && count >= r.limit) continue
      const hit = match(r, c.text, i, cues.length)
      if (!pick && !hit) continue
      const stop = Math.min(end, c.start + Math.round((pick?.duration??r.duration) * fps))
      if (stop - c.start < Math.max(1, Math.round(Math.max(rules.minDuration,r.minShot??0) * fps))) continue
      if(!pick&&r.contextAll){
        const context=cues.slice(i,i+32).filter(v=>v.start<stop).map(v=>v.text).join(' ').toLowerCase()
        if(!r.contextAll.every(word=>context.includes(word.toLowerCase())))continue
      }
      shots.push({ ...c, cue: i+1, end: stop, rule: r.id, scene: r.scene, label: pick?.label ?? r.label, focus: pick?.focus ?? hit ?? c.text })
      counts.set(r.id, count + 1)
      break
    }
  }
  if (o.picks && shots.length !== o.picks.length) throw Error('指定镜头超出规则上限、片尾不足、时间重叠或间隔过短')
  const old = tl.clips.filter(c => c.gsOrigin?.source === source && c.gsOrigin.key.split('@')[0] === manifest.id)
  const previous = new Set(old.map(c => c.id))
  const oldTracks = new Set(old.map(c => c.trackId))
  const locked = tl.tracks.some(t => oldTracks.has(t.id) && t.locked)
  const assets = new Map(project.assets.map(a => [a.id, a]))
  const otherCaptions = tl.clips.some(c => !previous.has(c.id) && assets.get(c.assetId)?.kind === 'subtitle' &&
    c.startFrame < end && clipEndFrame(c) > cues[0].start)
  const captions = (o.captions ?? theme.captions.enabled) && source !== 'captions' && !otherCaptions
  const slots = new Map(o.slots?.map(s=>[s.slot,s.asset]))
  if(slots.size!==(o.slots?.length??0)) throw Error('素材槽不能重复')
  if(arranged&&movie)slots.set('presenter',movie.id)
  const planned=shots.flatMap((s,i)=>{
    const scene=scenes.find(v=>v.id===s.scene)!
    const input=arranged?.[i].stage??picks.get(s.cue)?.stage??scene.stage
    if(arranged&&input&&host)for(const g of input.objects)for(const d of g.draw)if(d.op==='media'&&d.slot==='presenter'){
      d.start=(s.start-host.startFrame+host.inFrame)/fps
    }
    const objects=input?cleanGsObjects(input.objects,o.includeProgress):undefined
    const layers=input?undefined:cleanGsLayers((ratio<1&&scene.portrait?scene.portrait:scene.layers!),o.includeProgress)
    if(!objects?.length&&!layers?.length)return []
    return [{shot:s,stage:input&&objects?{...input,objects}:undefined,layers}]
  })
  if(program&&planned.length!==shots.length)throw Error('镜头清理后为空，已停止编排')
  shots.splice(0,shots.length,...planned.map(p=>p.shot))
  const stages=shots.map((s,i)=>{
    const pick=picks.get(s.cue)
    if(pick?.stage&&manifest.formatVersion==='1.0.0')throw Error('AI 重绘空间镜头需要 1.1.0 以上风格包')
    const original=planned[i].stage
    if(!original){
      if(pick?.events||pick?.hand) throw Error('普通场景不能指定空间事件或手势')
      return
    }
    if(original.subject!=='none'&&(!host?.hasVideo||assets.get(host.assetId)?.kind!=='video')) throw Error('此镜头需要选用带转录的原视频')
    const times=new Map(pick?.events?.map(e=>[e.id,e.at]))
    if(times.size!==(pick?.events?.length??0)||[...times.keys()].some(k=>!original.events.some(e=>e.id===k)))throw Error('事件名重复或不存在')
    if(!program&&arranged&&direction?.art&&ratio<.65&&original.subject==='none'&&host){
      const prev=planned[i-1],next=planned[i+1]
      bridgePortrait(original,ratio,(s.end-s.start)/fps,
        !!prev?.stage&&prev.stage.subject!=='none'&&prev.shot.end===s.start,
        !!next?.stage&&next.stage.subject!=='none'&&next.shot.start===s.end)
    }
    const stage=gsStage.parse({...original,events:original.events.map(e=>({...e,at:times.get(e.id)??e.at,sound:o.sounds===false?undefined:e.sound}))})
    if(arranged&&!program&&s.end-s.start<fps*1.6)delete stage.camera
    checkGsCamera(stage,(s.end-s.start)/fps)
    const required=[...new Set(stage.objects.flatMap(g=>g.draw.flatMap(a=>a.op==='media'?[a.slot]:[])))]
    const needsHand=stage.objects.some(g=>g.anchor==='hand')
    if(pick?.hand&&!needsHand)throw Error('本镜头没有手部锚点')
    const missing=required.filter(k=>!['video','image'].includes(assets.get(slots.get(k)??'')?.kind??''))
    if(!o.dryRun && missing.length) throw Error('请为素材槽指定工程图片或视频 '+missing.join('、'))
    if(!o.dryRun && needsHand&&!pick?.hand)throw Error('请用 picks.hand 指定手势跟踪参考帧和区域')
    return {stage,required,missing,needsHand,hand:pick?.hand,frameFace:direction?.sequence?.[i].frameFace}
  })
  const spatial=stages.flatMap((a,i)=>a?[{cue:shots[i].cue,subject:a.stage.subject,slots:a.required,missing:a.missing,needsHand:a.needsHand,
    events:a.stage.events.map(({id,at})=>({id,at,frame:shots[i].start+Math.round(at*(shots[i].end-shots[i].start))}))}]:[])
  const drawings=direction?.art?[...direction.art.values()].map(a=>({name:a.name,origin:a.origin,paths:a.draw.length})):undefined
  const report = { key: loaded.key, source, fps, shots,
    ...(program?{program:manifest.entry.program,intents:direction?.decisions.map(v=>v.record??v),illustrations:[...direction!.art!.values()].map(({draw,...record})=>({...record,paths:draw.length}))}:{}), spatial, drawings, includeProgress:o.includeProgress, cueCount: cues.length, captions: captions ? cues.length : 0,
    mode:director?o.mode:undefined,model:direction?.model,warning:direction?.warning,
    existing: old.length, locked, otherCaptions, cues: cues.slice(0, 128), rules: rules.rules }
  if (o.dryRun) return { report }
  if (locked) throw Error('旧风格片段所在轨道已锁定，未修改工程')
  if (old.length && !o.replace) throw Error('当前口播已应用该风格，重新编排会替换原有风格片段，请明确选择替换')
  if (!shots.length) throw Error('没有命中可用的动效镜头，请检查规则、素材长度或指定 picks')
  const retained = tl.clips.filter(c => !previous.has(c.id))
  let tracks = tl.tracks.filter(t => !oldTracks.has(t.id) || retained.some(c => c.trackId === t.id))
  const lane = (kind: 'video'|'subtitle') => {
    const added = insertTrackOfKind(tracks, kind)
    tracks = added.tracks
    return added.track.id
  }
  const motionLane = lane('video'), captionLane = captions ? lane('subtitle') : ''
  const added: Asset[] = [], clips: Clip[] = []
  const palette: Record<string,string> = { $accent: o.accent ?? theme.accent, $paper: theme.paper, $ink: theme.ink, $signal: theme.signal }
  const color = (v: string) => palette[v] ?? v
  const base = (c: Cue, trackId: string, assetId: string, rule: string): Clip => ({
    id: createId('clip'), assetId, trackId, startFrame: c.start, inFrame: 0, outFrame: c.end - c.start,
    hasVideo: true, hasAudio: false, opacity: 1, volume: 1, gsOrigin: { source, rule, key: loaded.key, digest: loaded.digest }
  })
  const defs = new Map<string,{ id: string; asset: Asset; snapshot: GsSnapshot }>()
  const ordinals = new Map<string,number>()
  for (const [i,s] of shots.entries()) {
    const ordinal = (ordinals.get(s.rule) ?? 0) + 1
    ordinals.set(s.rule, ordinal)
    const vars: Record<string,string> = { cue: s.text, focus: s.focus, label: cleanGsText(s.label), index: String(i+1).padStart(2,'0'), ordinal: String(ordinal).padStart(2,'0') }
    const spec=stages[i]
    if(spec){
      const stage=spec.stage
      const params:Record<string,string>={}
      for(const g of stage.objects)g.draw.forEach((a,j)=>{
        if(a.op==='text'&&a.text.includes('{{'))params['o_'+g.id+'_'+j+'_text']=a.text.replace(/\{\{(\w+)\}\}/g,(_,k:string)=>vars[k])
        if('fill' in a&&a.fill)a.fill=color(a.fill)
        if('stroke' in a&&a.stroke)a.stroke=color(a.stroke)
        if(a.op==='field'){a.low=color(a.low);a.high=color(a.high)}
        if(a.op==='mesh')for(const face of a.triangles)face[3]=color(face[3])
      })
      const id='gs1-'+crypto.randomUUID(), durationFrames=s.end-s.start
      const bindings={source:stage.subject==='none'?undefined:host!.assetId,
        inSec:stage.subject==='none'?0:(s.start-host!.startFrame+host!.inFrame)/fps,
        duration:durationFrames/fps,slots:spec.required.map(slot=>({slot,asset:slots.get(slot)!}))}
      const asset:Asset={id:createId('asset'),name:manifest.name+' · '+scenes.find(d=>d.id===s.scene)!.name,kind:'motion',
        path:'kb-motion:'+id,durationFrames,durationSec:durationFrames/fps,hasAudio:false,gsDesign:JSON.stringify({stage,bindings})}
      added.push(asset)
      clips.push({...base(s,motionLane,asset.id,s.rule),motion:{id,durationFrames,params}})
      continue
    }
    let def = defs.get(s.scene)
    if (!def) {
      const scene = scenes.find(d => d.id === s.scene)!
      const layers = planned[i].layers!.map(l =>
        'fill' in l ? { ...l, fill: color(l.fill) } : { ...l, stroke: color(l.stroke) })
      const snapshot = { layers, sounds: o.sounds === false ? undefined : scene.sounds }
      const id = 'gs1-' + crypto.randomUUID(), durationFrames = s.end - s.start
      const asset: Asset = { id: createId('asset'), name: manifest.name + ' · ' + scene.name, kind: 'motion',
        path: 'kb-motion:' + id, durationFrames, durationSec: durationFrames / fps, hasAudio: false, gsDesign: JSON.stringify(snapshot) }
      added.push(asset)
      def = { id, asset, snapshot }
      defs.set(s.scene, def)
    }
    const params: Record<string,string> = {}
    for (const l of def.snapshot.layers!) if (l.type === 'text') {
      params['m_' + l.id + '_text'] = balance(l.text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k]), l.wrap)
    }
    clips.push({ ...base(s, motionLane, def.asset.id, s.rule), motion: { id: def.id, durationFrames: s.end-s.start, params } })
  }
  if (captions) for (const c of cues) {
    const id = createId('asset'), durationFrames = c.end - c.start
    const chars=[...c.text].reduce((n,ch)=>n+(/[\x00-\x7F]/.test(ch)?.57:1),0)
    const custom=direction?.sequence?.find(item=>item.shot.start<=c.start&&item.shot.end>c.start)?.caption
    const baseScale=custom?.scale??Math.min(theme.captions.scale,ratio*1.34)
    const budget=Math.max(9,Math.floor((custom?.maxWidth??.79)*ratio/(.046*baseScale)))
    const wrap=!!rules.director&&chars>budget*1.22
    const subtitle=wrap?balance(c.text,Math.min(budget,c.text.length-1)):c.text
    const split=rules.director?.atelier&&ratio<.65&&planned.some(p=>p.shot.start<=c.start&&p.shot.end>c.start&&p.stage?.objects.some(o=>o.id==='speaker'))
    added.push({ id, kind: 'subtitle', path: 'kb-caption:' + createId('cap'), name: subtitle,
      durationFrames, durationSec: durationFrames / fps, hasAudio: false })
    const cap = theme.captions
    clips.push({ ...base(c, captionLane, id, 'caption'), subtitle: { id: 'caption', params: custom?{...custom,scale:wrap?baseScale:Math.min(baseScale,custom.maxWidth*ratio/(.046*Math.max(1,chars))),outSec:0}:{
      style: 'card', color: color(cap.color), bgColor: color(cap.background), bgOpacity: cap.opacity, bgRadius: 0.24,
      bgPad: 0.44, shadowBlur: 0, strokeWidth: 0, scale: cap.scale, y: cap.y, maxWidth: 0.86, weight: 600,
      ...(rules.director?{style:'outline',strokeColor:theme.ink,strokeWidth:.17,shadowBlur:.11,shadowY:.065,
        y:split?.526:ratio<.65?rules.director.portraitY:cap.y,scale:wrap?baseScale:Math.min(baseScale,.79*ratio/(.046*Math.max(1,chars))),weight:800,maxWidth:.874,outSec:0}: {})
    } } })
  }
  const unused = new Set(old.map(c => c.assetId))
  for (const timeline of project.timelines) for (const c of timeline.id === tl.id ? retained : timeline.clips) unused.delete(c.assetId)
  const next = mapTimeline({ ...project, assets: [...project.assets.filter(a => !unused.has(a.id)), ...added] }, tl.id,
    t => syncTimelineTracks({ ...t, tracks, clips: [...retained, ...clips] }))
  return { project: next, report, first: clips[0], motionClips:clips.slice(0,shots.length), stages }
}
