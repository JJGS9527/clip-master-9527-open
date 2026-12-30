import { clipEndFrame, getTimeline } from '@kb/project-schema'
import { MARKS, narration, scoreSpeech, type AudioRow, type Phrase, type Source, type Tone } from '../../../shared/explainerAudio'
import { musicStyleLabel } from '../../../shared/musicChannel'
import { sfxRoleLabel, type SfxRole } from '../../../shared/sfxChannel'
import { toolEditor as useEditor } from '../store'
import { useVoiceBank } from '../store/voiceBankStore'
import type { AgentToolResult } from './agentTools'
import { beginHistoryGroup, endHistoryGroup } from './history'
import { channelMusic, currentMusicChannel, isFavoriteMusic, type ChannelMusic } from './musicChannel'
import { currentSfxChannel, ensureChannelFiles, builtinRoleOf, channelRoleFiles } from './sfxChannel'
import { SFX_ASSETS } from './sfxCatalog'
import { parseSubtitleText } from './subtitleFile'
import { allVoiceEntries, defaultVoiceEntry } from './voiceBank'
import { clipSoundState } from './motionSound'

type Input = Record<string, unknown>
type Run = (name: string, args: string) => Promise<AgentToolResult>
export type Choice = { id: string; name: string; path?: string; synth?: boolean; db?: number; onset?: number; peak?: number }
type Line = AudioRow & { label: string; choices: Choice[]; skip?: string }
export type SoundPlan = {
  source: Source; tone: Tone; start: number; end: number; rows: Line[]; timeline: string; fps: number
  voices: Choice[]; speed: number; direction: string; pause: number; count: number
  channels: { music: string; sfx: string }
}
const string = (v: unknown) => typeof v === 'string' ? v.trim() : ''
const num = (v: unknown, fallback: number) => v === undefined ? fallback : typeof v === 'number' && Number.isFinite(v) ? v : NaN

function phrases(args: Input) {
  let list: Phrase[]
  if (Array.isArray(args.cues)) list=args.cues.map((c: Phrase) => ({
    start:num(c.start,NaN),end:num(c.end,NaN),text:string(c.text),mark:c.mark,hit:c.hit
  }))
  else if (string(args.srt)) list=parseSubtitleText(string(args.srt)).map(c=>({start:c.startMs/1000,end:c.endMs/1000,text:c.text}))
  else if (string(args.script)) {
    if (args.source!=='script') throw Error('未实测的文稿只用于试选，配音后再按实测句界排声音。')
    let time=0
    list=string(args.script).split(/(?<=[。！？?!])|\n/).map(t=>t.trim()).filter(Boolean).map(text=>{
      const start=time,end=start+Math.max(.7,text.length/5)
      time=end+.32
      return {text,start,end}
    })
  } else {
    const {project}=useEditor.getState(),tl=getTimeline(project)
    const tracks=new Set(tl.tracks.filter(t=>t.kind==='subtitle'&&!t.muted).map(t=>t.id))
    const names=new Map(project.assets.map(a=>[a.id,a.name]))
    list=tl.clips.filter(c=>tracks.has(c.trackId)&&c.subtitle).map(c=>({
      text:names.get(c.assetId)??'',start:c.startFrame/project.fps,end:clipEndFrame(c)/project.fps
    }))
  }
  const from=num(args.fromSec,0),to=num(args.toSec,Infinity)
  if (!(from>=0&&to>from)) throw Error('选区起止时间无效')
  const cues: Phrase[]=[]
  for(const c of list.sort((a,b)=>a.start-b.start)){
    if (!(c.start>=0 && c.end>c.start && Number.isSafeInteger(Math.round(c.end*1000)) && c.text) || c.mark!==undefined&&!MARKS.includes(c.mark) ||
        c.hit!==undefined&&(!Number.isFinite(c.hit)||c.hit<c.start||c.hit>=c.end)) throw Error('请检查句界、标记与重音时间')
    if(c.end<=from||c.start>=to)continue
    const last=cues[cues.length-1]
    if(last&&c.start===last.start){last.end=Math.max(last.end,Math.min(to,c.end));continue}
    const hit=c.hit!==undefined && c.hit>=from && c.hit<to ? c.hit : undefined
    cues.push({...c,hit,start:Math.max(c.start,from),end:Math.min(c.end,to)})
  }
  if (!cues.length) throw Error('此范围没有带时间的字幕。请先加字幕，或改用文稿试选。')
  return cues
}

// 优先有明确风格标签、适合口播的纯音乐。未命中就留空，不以其他渠道替代。
function songs(tracks: ChannelMusic[], row: AudioRow) {
  const match: Record<string,RegExp> = {
    jazz:/爵士|放克|swing|funk|groove|jazz/i, warm:/温暖|钢琴|轻松|piano|warm|calm/i,
    news:/商务|资讯|脉冲|corporate|news/i, cinematic:/弦乐|奇幻|电影|strings|cinematic/i,
    lofi:/低保真|轻松|lo[ -]?fi|chill/i, suspense:/悬疑|紧张|神秘|suspense|tension/i,
    playful:/俏皮|轻快|诙谐|playful|quirky/i
  }
  return tracks.map(t=>{
    const text=[t.name,t.description,t.category].join(' ')
    if (/\b(vocals?|singer|rap|karaoke|lyrics|with voice)\b|主唱|演唱|带人声|人声版|尖叫|枪声|尖锐|刺耳|失真|恐怖|重金属/i.test(text)) return null
    if (row.role!=='cinematic' && /史诗激昂|重低音|好莱坞|震撼|爆发|epic|heavy bass|hard rock/i.test(text)) return null
    const style = t.styles.some(x=>x===row.role)
    if (!style&&!match[row.role]?.test(text)) return null
    const len = t.durationSec??0, need=row.end-row.start
    const score=(style?7:1)+(len>=need?3:len?-4:0)+(isFavoriteMusic(t.id)?6:0)
      +(/轻柔|轻松|舒缓|柔和|轻快|明快|缓慢|soft|light|smooth|piano|quiet|mellow/i.test(text)?3:0)
      +(/背景|衬底|配乐|旁白|纯音乐|background|instrumental/i.test(text)?3:0)
    const exact = match[row.role]?.test(t.category) || row.role==='suspense' && /轻悬疑|剧情暗线|侦探|推理/.test(text)
    return {id:t.id,name:t.name,path:t.path,score:score+(exact?6:0)}
  }).filter(t=>t!==null).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,5)
}

function effects(role: SfxRole) {
  if(currentSfxChannel()==='builtin')return SFX_ASSETS.filter(a=>builtinRoleOf(a)===role)
    .sort((a,b)=>Number(b.id===role)-Number(a.id===role)).slice(0,5).map(({id,name})=>({id,name,synth:true}))
  return channelRoleFiles(currentSfxChannel(),role,undefined,'').map(f=>{
    const text=f.name+' '+f.description
    const score=(/轻|短|单|一声|柔和|清脆|soft|light|short|subtle/i.test(text)?4:0)
      +(/轻点|一声|滑过|短促|弹出|硬币|清脆|soft|click/i.test(f.name)?3:0)
      -(/尖锐|爆炸|炸裂|警报|连续|循环|长音|尖叫|激烈|诡异|gun|loop|loud|alarm/i.test(text)?14:0)
    const exact:Partial<Record<SfxRole,RegExp>>={
      coin:/硬币落地|硬币抛接|coin/i,ding:/叮-|玻璃轻敲|清脆叮|chime/i,impact:/轻击|低沉|闷响|沉闷|低频|thud/i,
      pop:/弹出|啵|气泡|bubble/i,tick:/滴答|短点|tick/i,whoosh:/轻柔|轻扫|短转场|soft/i
    }
    return {id:f.id,name:f.name,path:f.path,score:score+(exact[role]?.test(f.name)?9:0)}
  }).filter(t=>t.score>=0).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,5)
}

// 只解码语义初选的少量文件。跨调用的文件时间戳和波形缓存由主进程管理。
async function levels(path: string, music: boolean) {
  try {
    const {rms,peaks,durationSec}=await window.desktop.getWaveformDetail(path,music?1800:160)
    if (!rms.length || !durationSec) return
    const top=Math.max(...rms), first=rms.findIndex(x=>x>=top*.18)
    const db=20*Math.log10(Math.max(.00001,Math.sqrt(rms.reduce((s,x)=>s+x*x,0)/rms.length)))
    return {db:Math.round(db*10)/10, onset:Math.round(durationSec*1000*first/rms.length)/1000,
      peak:Math.max(...peaks),length:durationSec}
  } catch { return }
}

async function listen(rows: Line[]) {
  const probes=new Map<string,Promise<Awaited<ReturnType<typeof levels>>>>()
  for (const row of rows) {
    if (!row.choices.length || row.skip) continue
    const music=row.type==='music'
    const evaluated=await Promise.all(row.choices.map(async(c,i)=>{
      if(!c.path)return {c,score:i}
      if(!probes.has(c.path))probes.set(c.path,levels(c.path,music))
      const x=await probes.get(c.path)
      if(!x)return {c,score:i+10}
      // 近乎静音、开头空白长于整个提示点的素材不能只靠名字选中。
      if (x.db < -58 || x.peak<.001 || x.onset>row.end-row.start-.04) return null
      const width=row.end-row.start
      const penalty=music ? Math.max(0,x.db+13)*.6+Math.min(x.onset,3)*.5 :
        Math.min(x.onset*30,8)+Math.max(0,x.length-width)*2+Math.max(0,x.db+11)*.45
      return {c:{...c,db:x.db,peak:x.peak,onset:x.onset},score:i+penalty}
    }))
    row.choices=evaluated.filter(x=>x!==null).sort((a,b)=>a.score-b.score).map(v=>v.c)
    if(!row.choices.length)row.skip='没有能在这一拍起声的候选'
  }
}

function occupied(r: AudioRow, fps: number) {
  const tl=getTimeline(useEditor.getState().project)
  const ids=new Set(tl.tracks.filter(t=>t.role===r.type).map(t=>t.id))
  const a=Math.round(r.start*fps),b=Math.round(r.end*fps)
  if (tl.clips.some(c=>ids.has(c.trackId)&&c.startFrame<b&&clipEndFrame(c)>a))return '该时段已有同类声音'
  if (r.type==='sfx' && tl.clips.some(c=>Math.abs(c.startFrame-a)<fps*.25 && (c.sticker||c.motion) &&
      ['on','pending'].includes(clipSoundState(c))))return '附近的动效已有声音'
  return ''
}

export async function soundPlan(args: Input): Promise<SoundPlan> {
  const source=(args.source??'mixed') as Source, tone=(args.tone??'natural') as Tone
  if (!['dry','mixed','script'].includes(source)||!['natural','playful','serious'].includes(tone))throw Error('请检查音源类型和讲解语气')
  const music=num(args.musicVolume,.115),sfx=num(args.sfxVolume,.29)
  if (![music,sfx].every(v=>v>=0&&v<=1))throw Error('音量应在 0 至 1 之间')
  const {project}=useEditor.getState(),tl=getTimeline(project)
  const cues=phrases(args), lines=scoreSpeech(cues,source,tone,music,sfx)
  const channels={music:currentMusicChannel(),sfx:currentSfxChannel()}
  const {speed,pause,direction,tags}=narration(tone)
  if (!useVoiceBank.getState().builtin.length) await useVoiceBank.getState().loadBuiltin()
  const preferred=defaultVoiceEntry()?.code
  const ready=new Map<string,boolean>()
  const entries=allVoiceEntries()
  if (source!=='mixed') await Promise.all([...new Set(entries.map(v=>v.engine))].filter(e=>e!=='local').map(async engine=>{
    const r=await window.desktop.ttsReady(engine).catch(()=>null)
    ready.set(engine,!!r?.ready)
  }))
  const voices=entries.filter(v=>source!=='mixed'&&(v.engine==='local'||ready.get(v.engine)||v.code===preferred)).map(v=>({
    id:v.code,name:v.name,path:v.previewPath??v.refPath,
    score:(preferred===v.code?20:0)+(tags.test([v.name,...v.tags].join(' '))?10:0)+(v.origin==='builtin'?6:v.origin==='saved'?4:0)
  })).filter(v=>v.score>0).sort((a,b)=>b.score-a.score).slice(0,4)
  const listing=lines.some(r=>r.type==='music')&&channels.music!=='ai'?await channelMusic(channels.music):null
  if (lines.some(r=>r.type==='sfx')) await ensureChannelFiles(channels.sfx)
  if (getTimeline(useEditor.getState().project).id!==tl.id) throw Error('时间线已切换，请重新分析')
  const history=new Map<string,Choice[]>(),runs=new Map<string,number>()
  const rows:Line[]=lines.map(r=>{
    const label=r.type==='music'?musicStyleLabel(r.role):r.type==='sfx'?sfxRoleLabel(r.role as SfxRole):r.role
    if(r.type==='quiet')return {...r,label,choices:[]}
    const tag=r.type+'/'+r.role+(r.type==='music'?'/'+Math.ceil(r.end-r.start):'')
    if(!history.has(tag))history.set(tag,r.type==='sfx'?effects(r.role as SfxRole):
      listing?songs(listing.tracks,r):[{id:'ai:'+r.role,name:'本地编曲 · '+label}])
    const pool=history.get(tag)!
    const k=(runs.get(r.role)??0)%Math.max(1,Math.min(3,pool.length))
    if (r.role!=='tick')runs.set(r.role,k+1)
    const choices=[...pool.slice(k),...pool.slice(0,k)]
    const skip=occupied(r,project.fps)||(!pool.length?'当前渠道没有匹配素材':'')
    return {...r,label,choices,skip}
  })
  if(source==='dry') await listen(rows)
  if (getTimeline(useEditor.getState().project).id!==tl.id || currentMusicChannel()!==channels.music || currentSfxChannel()!==channels.sfx) {
    throw Error('分析时切换了时间线或声音渠道，请重新分析')
  }
  return {source,tone,channels,rows,voices,speed,pause,direction,timeline:tl.id,fps:project.fps,
    count:cues.length,start:cues[0].start,end:Math.max(...cues.map(c=>c.end))}
}

let applying=false
export async function applySound(plan: SoundPlan,picks: Map<string,string>,run: Run) {
  if(plan.source!=='dry')throw Error('只有确认过的干声可叠加。成品混音请保留，文稿请先配音。')
  if(applying)throw Error('讲解选声正在落轨，请等待结束')
  const chosen=plan.rows.filter(r=>picks.has(r.key)&&r.type!=='quiet')
  if(!chosen.length||chosen.length!==picks.size||chosen.some(r=>!r.choices.some(v=>v.id===picks.get(r.key))))throw Error('选择已失效，请重新分析并试听')
  const placed: {key:string;id:string;clipId:string}[]=[], skipped:string[]=[]
  const current=()=>{const {project}=useEditor.getState();return getTimeline(project).id===plan.timeline&&project.fps===plan.fps
    && plan.channels.music===currentMusicChannel()&&plan.channels.sfx===currentSfxChannel()}
  if(!current())throw Error('时间线、帧率或声音渠道已切换，请重新分析')
  applying=true
  beginHistoryGroup('讲解选声')
  try {
    for(const r of chosen) {
      if(!current()){skipped.push('时间线或渠道改变，停止后续放置');break}
      const blocked=occupied(r,plan.fps)
      if(blocked){skipped.push(r.key+' '+blocked);continue}
      const id=picks.get(r.key)!,music=r.type==='music'
      const item=r.choices.find(c=>c.id===id)!
      // 增益只往下收，避免响度较高的音乐和短促峰值掩住口播。
      const attenuation=item.db==null ? 1 : Math.min(1,10**(((music?-15:-14)-item.db)/20))
      const volume=Math.max(.05,Number((r.volume*attenuation).toFixed(3)))
      const params=music?{startSec:r.start,durationSec:r.end-r.start,style:r.role,volume,
        ...(plan.channels.music==='ai'?{method:'template'}:{track:id})}:
        {startSec:r.start,sfxId:id,maxSec:r.end-r.start,volume,variation:0}
      const before=new Set(getTimeline(useEditor.getState().project).clips.map(c=>c.id))
      const res=JSON.parse((await run(music?'add_music_bed':'add_sfx',JSON.stringify(params))).content)
      if(!current()){skipped.push('时间线已变，停止处理');break}
      const tl=getTimeline(useEditor.getState().project)
      const clip=tl.clips.find(c=>!before.has(c.id)&&(music?c.id===res.时间线?.clipId:c.assetId===res.assetId&&c.trackId===res.trackId))
      if(!res.ok||!clip){skipped.push(r.key+' '+(res.message??'未找到生成的片段'));continue}
      const frames=Math.min(clip.outFrame-clip.inFrame,Math.round(r.end*plan.fps)-clip.startFrame)
      if(frames<=0){useEditor.getState().deleteClip(clip.id);skipped.push(r.key+' 入点越界');continue}
      const fade=(t:number)=>Math.min(Math.floor(frames/3),Math.round(plan.fps*t))
      const requested=r.volume*attenuation
      const clipGain=music || !item.synth ? requested : (clip.volume??1)*requested/volume
      useEditor.getState().patchClip(clip.id,{outFrame:clip.inFrame+frames,volume:clipGain,
        audio:{speed:1,pitch:0,pan:0,...clip.audio,fadeInFrames:fade(music ? .32 : 0),fadeOutFrames:fade(music ? .64 : .06)}})
      placed.push({key:r.key,id,clipId:clip.id})
    }
  } catch (e) {skipped.push(String(e))}
  finally {endHistoryGroup();applying=false}
  return {ok:placed.length>0,placed,skipped,message:'已放置 '+placed.length+' 段'+(skipped.length?'，跳过 '+skipped.length+' 项。'+skipped[0]:'')}
}

export async function runExplainerAudio(args: Input,run: Run): Promise<AgentToolResult> {
  const json=(v:unknown)=>({content:JSON.stringify(v)})
  try{
    if(args.mode!=='plan'&&args.mode!=='apply')throw Error('请选择 plan 或 apply')
    const p=await soundPlan(args)
    if(args.mode==='apply'){
      if(!Array.isArray(args.picks))throw Error('请先 plan 试听，再明确选择 picks')
      return json(await applySound(p,new Map(args.picks.map(x=>[string(x.key),string(x.id)])),run))
    }
    const brief=(c:Choice)=>({id:c.id,name:c.name,rmsDbFS:c.db,onsetSec:c.onset})
    return json({ok:true,...p,voices:p.voices.map(brief),rows:p.rows.map(r=>({...r,choices:r.choices.slice(0,3).map(brief)}))})
  }catch(e){return json({ok:false,message:e instanceof Error?e.message:String(e)})}
}
