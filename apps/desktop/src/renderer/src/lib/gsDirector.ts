import type {GsPackage,GsStage} from '@kb/project-schema'
import {cleanGsText} from './gsDecoration'
import {illustrate,type ArtMap} from './gsPrint'
import {composeDrawing} from './gsComposeDrawing'

type Director=NonNullable<GsPackage['rules']['director']>
type Cue={text:string;start:number;end:number}
type Decision=Awaited<ReturnType<typeof window.desktop.gsDirect>>['shots'][number]
export type Direction={sequence?:import('./gsProgram').ProgramFrame[];model:string;decisions:Decision[];warning?:string;art?:ArtMap}
let recent:{input:string;result:Direction}|undefined
export async function askDirector(lines:string[],d:Director,digest:string,progress?:(s:string)=>void,program=false):Promise<Direction>{
  const input=JSON.stringify([digest,lines,program])
  if(recent?.input===input)return recent.result
  const decisions:Decision[]=[]
  const choices=d.catalog.map(c=>c.name)
  let model='rules'
  try{
    for(let i=0;i<lines.length;i+=10){
      progress?.('正在构思镜头 '+(i+1)+' / '+lines.length)
      const part=await window.desktop.gsDirect({lines:lines.slice(i,i+10).map(v=>v.slice(0,320)),choices,analysis:d.analysis,context:d.analysis?(lines.slice(0,2).join(' ').slice(0,100)+' '+lines.slice(Math.max(0,i-2),i+10).join(' ').slice(0,210)):lines.slice(Math.max(0,i-2),i).join(' ').slice(-320),
        brief:d.brief,create:!!d.atelier,topic:decisions[0]?.concept?.subject})
      if(part.model==='rules'&&!part.shots.length){
        if(program)throw Error('此风格包的编排程序需要本机对话模型。请先选择模型，或用 picks 指定镜头。')
        return {model:'rules',decisions:[],warning:'没有可用的本机对话模型。本次使用风格包原生镜头、匹配的插画和同期原话排版，未生成专属插画。'}
      }
      decisions.push(...part.shots)
      model=part.model
    }
    const result={model,decisions,...(!program&&d.atelier?await illustrate(decisions,d,progress):{})}
    recent={input,result}
    return result
  }catch(e){
    if(program||d.atelier)throw Error('即时绘制没有完成，未写入时间线。请检查本机对话与绘图模型。'+String(e).slice(0,260))
    return {model:'rules',decisions:[],warning:'本机模型不可用，已按包内规则编排。'+String(e).slice(0,240)}
  }
}

// Split at word-timed caption boundaries where possible. Long pauses still get an opaque stage in animation mode.
export function groupDirector(cues:Cue[],start:number,end:number,fps:number,seconds:number,limit:number){
  const cuts:number[]=[start],target=Math.round(seconds*fps)
  while(end-cuts.at(-1)!>target*1.31){
    const at=cuts.at(-1)!
    const opts=cues.filter(c=>c.start>=at+target*.67&&c.start<=at+target*1.29)
    const score=(c:Cue)=>Math.abs(c.start-at-target)-(/^(但|为什么|可|换|再|如果|然而|后来|最后|于是|所以|那么|but |why |then )/i.test(c.text)?target*.17:0)
    const cut=opts.sort((a,b)=>score(a)-score(b))[0]?.start??at+target
    cuts.push(cut)
    if(cuts.length>limit)throw Error('超过包内最大镜头数，请分段编排')
  }
  return cuts.map((a,i)=>{
    const b=cuts[i+1]??end
    const inShot=cues.filter(c=>c.start>=a&&c.start<b)
    const first=inShot[0]??cues.filter(c=>c.start<=a).at(-1)??cues[0]
    return {cue:cues.indexOf(first)+1,start:a,end:b,text:inShot.map(c=>c.text).join(' ').trim()||first.text}
  })
}
function plain(v:string,src:string,def:string){
  const t=cleanGsText(v.replace(/[{}<>\n\r]/g,' ').replace(/^[\s，。、？！：…]+|[，。、：…\s]+$/g,'').trim())
  const chars=[...t.replace(/[^\p{L}\p{N}]/gu,'')]
  if(!t||!chars.length||chars.filter(c=>src.toLowerCase().includes(c.toLowerCase())).length<chars.length*.5||
    [...t.matchAll(/\d+(?:[.]\d+)?/g)].some(m=>!src.includes(m[0])))return def
  return [...t].slice(0,/\p{Script=Han}/u.test(t)?11:28).join('')
}
/** Match whole Latin terms ("AI" is not part of "afraid"). Chinese terms
 * do not require a space between adjacent words. */
export function hasGsTerm(input:string,term:string){
  const text=input.toLowerCase(), key=term.trim().toLowerCase()
  if(!key)return false
  for(let i=text.indexOf(key);i>=0;i=text.indexOf(key,i+1)){
    if(/^[a-z0-9]/.test(key)&&/[a-z0-9]/.test(text[i-1]??''))continue
    if(/[a-z0-9]$/.test(key)&&/[a-z0-9]/.test(text[i+key.length]??''))continue
    return true
  }
  return false
}

/** Keep the words of one sentence in order across the three existing text
 * slots. Use native text colors and motion. A short sentence can omit a slot. */
export function quoteParts(value:string) {
  const clean=cleanGsText(value.replace(/[{}<>|]/gu,' ')).trim()
  const sentences=clean.split(/[,，。！？!?；;\n]|(?<!\d)\.|\.(?!\d)/u).map(v=>v.trim()).filter(Boolean)
  const first=sentences.find(v=>v.length>3)??sentences[0]??clean
  const han=/\p{Script=Han}/u.test(first)
  const words=han?Array.from(first):first.split(/\s+/u)
  const parts=words.slice(0,han?21:10)
  const join=(a:string[])=>a.join(han?'':' ').trim()
  // For dense ASR, stop at a whole word instead of truncating in its middle.
  const take=(n:number)=>{
    const a=parts.splice(0,n)
    while(a.length>1&&join(a).length>(han?10:23))parts.unshift(a.pop()!)
    return join(a)
  }
  const limit=han?7:3
  const headline=parts.length>1?take(Math.min(limit,Math.floor(parts.length/2))):''
  const focus=take(parts.length<=limit?parts.length:Math.min(limit,Math.ceil(parts.length/2)))
  const tail=take(limit)
  return {headline,focus,tail}
}
export function arrange(pack:GsPackage,cuts:ReturnType<typeof groupDirector>,ratio:number,hostRatio:number,
    mode:'auto'|'animation',direction?:Direction){
  const d=pack.rules.director!,lib=d.catalog
  const layout=ratio<.65?'tall':ratio<1.22?'compact':'wide'
  const templates=d.templates.filter(t=>t.layout===layout)
  const find=(kind:string)=>templates.find(t=>t.kind===kind)
  let hosts=0,last='',prior=-1,absent=0
  return cuts.map((cut,i)=>{
    const pick=direction?.decisions[i],input=cut.text.toLowerCase()
    const matches=lib.map((a,index)=>({index,weight:a.terms.reduce((v,t)=>v+(hasGsTerm(input,t)?t.length:0),0)}))
      .filter(p=>p.weight>0).sort((a,b)=>b.weight-a.weight)
    const offline = !pick && direction?.model === 'rules'
    const copy = offline && !matches.length ? quoteParts(cut.text) : undefined
    const quote = copy?.focus ?? ''
    const primary=lib[pick?.art??-1]?pick!.art:matches[0]?.index??(i*7)%lib.length
    const second=lib[pick?.next??-1]&&pick!.next!==primary?pick!.next:
      matches.find(p=>p.index!==primary)?.index??((primary+1+i%(lib.length-1))%lib.length)
    const phrases=cut.text.split(offline ? /[,，。！？!?;；\n]|\.(?:\s|$)/u : /[\s，。！？!?]+/u).map(v=>v.trim()).filter(Boolean)
    const short=(v:string)=>{
      if(offline && /^[a-z0-9]/i.test(v) && v.length>22) {
        return v.slice(0,23).replace(/\s+\S*$/u,'').trim().slice(0,22)
      }
      return [...v].slice(0,/\p{Script=Han}/u.test(v)?8:22).join('')
    }
    const concept=pick?.concept
    const complete=phrases.filter(p=>p.length>=3&&p.length<=12).sort((a,b)=>Math.abs(a.length-6)-Math.abs(b.length-6))
    const title=plain(pick?.headline||'',cut.text,concept?complete[0]||concept.subject:short(phrases[0]||cut.text))
    const secondPhrase=plain(pick?.detail||'',cut.text,concept?complete.find(s=>s!==title)||concept.prop||concept.subject:short(phrases.at(-1)||title))
    const detail=secondPhrase===title?short(phrases.find(v=>!title.includes(v)&&v.length>=4)??secondPhrase):secondPhrase
    const solo=!!(mode==='animation'||!hostRatio)
    const face=!solo&&(i===0||absent>=3||(hosts<d.maxHost&&(pick?.presenter??(i%3!==2))&&
      (!hosts||/[?？]|为什么|怎么|可是|如果|你觉得/.test(input))))
    const kind=face&&ratio<.65&&Math.abs(hostRatio/ratio-1)<.06&&find('host')?'host':'inset'
    const actions=['flow','swap','scale','pair','solo'] as const
    let action=pick?.action??actions[i%actions.length]
    if(action===last||prior===primary&&action==='solo')action=actions.find((a,k)=>a!==last&&k>=i%4)??'swap'
    const split=!!(d.atelier&&concept&&!solo&&layout==='tall'&&(!face||kind==='inset'))
    const single = offline && matches.length < 2
    const temp=(split&&find('inset'))||(face&&find(kind))||(single&&find('solo'))||find(action)||find('solo')!
    const isHost=temp.kind==='host'||temp.kind==='inset'
    hosts=isHost&&!split?hosts+1:0;absent=isHost&&!split?0:absent+1;prior=primary;last=temp.kind
    const rule=pack.rules.rules.find(r=>r.scene===temp.scene)!
    const stage=structuredClone(pack.scenes.find(s=>s.id===temp.scene)!.stage!)
    const fit=Math.min(1.12,ratio/temp.base)
    const scale=ratio>=1.22?fit:Math.min(1,fit)
    const attrs={primary:lib[primary],secondary:lib[second]}
    const lead=stage.objects.find(o=>o.id==='lead')?.draw.find(a=>a.op==='text')
    const textFill=lead?.op==='text'&&lead.fill==='$ink'?'$ink':'$accent'
    const objects:GsStage['objects']=[]
    for(const o of stage.objects){
      // Keep native typography, movement and rendering. Use a word on the
      // existing animated plane only when there is no matching illustration.
      if (o.id === 'secondary' && single) continue
      if (copy && ((!copy.tail && ['meaning','tag'].includes(o.id)) || (!copy.headline && o.id==='lead'))) continue
      const icon = !quote && (o.id==='primary'||o.id==='secondary') ? attrs[o.id] : undefined
      if (o.id === 'primary' && quote) {
        o.name='原话重点'
        o.draw=[{op:'text',text:quote,x:0,y:0,size:68,maxWidth:284,fill:textFill,weight:900,font:'sans'}]
      }
      if(icon){
        o.draw=structuredClone(icon.draw)
        o.name=icon.name
      }
      if(o.id==='speaker'){
        const a=o.draw[0]
        if(a.op==='media'){
          const maxW=a.w*ratio/temp.base
          a.w=Math.min(maxW,a.h*hostRatio);a.h=a.w/hostRatio
        }
      }
      if(!['paper','speaker','wash'].includes(o.id))for(const k of o.keys){
        k.scale=Math.max(.01,Math.min(5,(k.scale??1)*scale))
        k.x=(k.x??0)*scale;k.y=(k.y??0)*scale
        if(k.via)k.via=k.via.map(v=>v*scale) as typeof k.via
      }
      objects.push(o)
      if(icon?.detail){
        const [dx,dy,da]=icon.travel??[0,-6,4]
        objects.push({...o,id:o.id+'_detail',name:icon.name+' · 活动部件',draw:structuredClone(icon.detail),
          keys:o.keys.map((k,j)=>{
            const v=j===0||j===o.keys.length-1?0:j%2?1:-1
            return {...k,x:(k.x??0)+v*dx*(k.scale??1),y:(k.y??0)+v*dy*(k.scale??1),
              angle:Math.max(-35,Math.min(35,(k.angle??0)+v*da))}
          })})
      }
    }
    stage.objects=objects
    if(d.atelier&&concept&&direction?.art){
      const created=composeDrawing(stage,concept,d.atelier,direction.art,ratio,temp.kind,i,secondPhrase.length)
      return {shot:{...cut,rule:rule.id,scene:temp.scene,label:secondPhrase===title?(concept.prop||concept.subject):secondPhrase,
        focus:title,art:concept.subject,secondary:created.secondary,action:isHost?temp.kind:concept.staging,
        invention:created.report},stage}
    }
    return {shot:{...cut,rule:rule.id,scene:temp.scene,label:copy?.tail ?? detail,focus:copy?.headline ?? title,art:quote || lib[primary].name,
      secondary:single?'':lib[second].name,action:temp.kind},stage}
  })
}
