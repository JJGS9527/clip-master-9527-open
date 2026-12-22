import type { BallCuePlan, BallCueReport } from '../shared/ballCuePlan'

// Four stereo 48 kHz float buffers: narration, foley, score, transition.
const rate = 48000
const win = 5760
const db = (gain: number) => 20 * Math.log10(Math.max(1e-6, gain))
const amp = (level: number) => 10 ** (level / 20)
const clamp = (x: number, a: number, b: number) => Math.min(b,Math.max(a,x))
const round = (x: number) => Number(x.toFixed(2))
type Filter = [number, number, number, number, number]

// Causal filters so isolated transients never start before their animation.
function filter(x: Float32Array,[b0,b1,b2,a1,a2]: Filter) {
  const out = new Float32Array(x.length)
  let z1=0,z2=0
  for(let i=0;i<x.length;i++){
    const v=x[i], y=b0*v+z1
    z1=b1*v-a1*y+z2
    z2=b2*v-a2*y
    out[i]=y
  }
  return out
}
function phoneBand(x:Float32Array) {
  // Third order Butterworth high/low cuts. A small-speaker proxy, not a device profile.
  for (const lowpass of [false,true]) {
    const w=Math.tan(Math.PI*(lowpass?6400:350)/rate)
    const s=lowpass?1:-1, t=(lowpass?w:1)/(1+w), k=1/(1+w+w*w), b=k*(lowpass?w*w:1)
    x=filter(x,[t,s*t,0,(w-1)/(w+1),0])
    x=filter(x,[b,2*s*b,b,2*(w*w-1)*k,(1-w+w*w)*k])
  }
  return x
}
function weight(x:Float32Array) {
  return filter(filter(x,[1.53512486,-2.69169619,1.19839281,-1.69065929,.73248077]),
    [1,-2,1,-1.99004745,.99007225])
}
function measure(x:Float32Array) {
  const mono=new Float32Array(x.length/2)
  for(let i=0;i<mono.length;i++)mono[i]=.5*(x[2*i]+x[2*i+1])
  return [weight(mono),weight(phoneBand(mono))]
}
function level(x:Float32Array,i:number,n=win) {
  const end=Math.min(x.length,i+n)
  let e=0
  for(let j=i;j<end;j++)e+=x[j]*x[j]
  return db(Math.sqrt(e/Math.max(1,end-i)))
}
function reference(x:Float32Array) {
  const values:number[]=[]
  for(let i=0;i+win<=x.length;i+=960)values.push(level(x,i))
  values.sort((a,b)=>a-b)
  const max=values.at(-1)??-120
  if(max < -62)return null
  const active=values.filter(v=>v>max-21)
  return active[Math.floor(active.length/2)]
}
// Millisecond cosine shoulders; overlapping cues share the stronger envelope.
function envelope(curve:Float32Array,start:number,end:number,value:number,fadeIn=18,fadeOut=48) {
  const a=fadeIn*48, b=fadeOut*48
  for(let i=Math.max(0,start-a);i<Math.min(curve.length,end+b);i++){
    const u=i<start?(start-i)/a:i>end?(i-end)/b:0
    curve[i]=Math.max(curve[i],value*(.5+.5*Math.cos(Math.PI*u)))
  }
}
function soft(x:number,knee:number,top:number) {
  const v=Math.abs(x)
  return v<=knee?x:Math.sign(x)*(knee+(top-knee)*Math.tanh((v-knee)/(top-knee)))
}
function sum(tracks:Float32Array[],gains:number[]) {
  const out=new Float32Array(tracks[0].length)
  tracks.forEach((track,k)=>{
    for(let i=0;i<out.length;i++)out[i]+=track[i]*gains[k]
  })
  return out
}
export function mixBallCues(tracks:Float32Array[],plan:BallCuePlan,speed=1,manual:number[]=[]):BallCueReport {
  if(tracks.length!==4 || !tracks[0].length || tracks[0].length%2 || tracks.some(t=>t.length!==tracks[0].length) ||
    !Number.isFinite(speed) || speed<.8 || speed>1.25) throw Error('听辨检查需要等长的四条 48 kHz 双声道分轨及有效速度。')
  const [voice,fx,music,tip]=tracks
  const gains=tracks.map((_,i)=>manual[i]??1)
  if(gains.some(g=>!Number.isFinite(g)||g<0||g>2))throw Error('分轨音量应在 0 至 2 之间')
  const [speech,phoneSpeech]=measure(voice)
  const [action,phoneAction]=measure(fx)
  const [bed]=measure(music)
  const ref=reference(speech),phoneRef=reference(phoneSpeech)
  const result:BallCueReport={voiceDb:ref===null?null:round(ref),phoneVoiceDb:phoneRef===null?null:round(phoneRef),headroomDb:0,warnings:[],events:[]}
  const warnings=result.warnings
  const sample=(frame:number)=>Math.round(frame*1600/speed)
  const size=voice.length/2
  const isQuiz=plan.kind==='listen'||plan.kind==='contrast'
  if(ref===null || !gains[0]) warnings.push('没有有效配音，保留原始拟音力度，只检查落点与遮挡。')
  if(!gains[1])warnings.push('拟音轨被手动静音，听辨题无法作答。')
  const points=plan.frames.map((frame,index)=>{
    const i=sample(frame)
    const len=Math.min(win,sample(plan.frames[index+1]??Infinity)-i,size-i)
    if(i<0||len<=0)throw Error('声音落点超出片长')
    const f=level(action,i,len),p=level(phoneAction,i,len)
    const talking=ref!==null && gains[0]>0 && level(speech,i,plan.kind==='dialogue'?len+4320:len)>ref-13
    if(talking && isQuiz)warnings.push('第'+frame+'帧有人声与听辨声重叠，请缩短或移开台词。')
    if(f< -66)warnings.push('第'+frame+'帧没有可辨拟音，请检查音源和时间，不自动补声。')
    return {frame,i,len,f,p,talking}
  })
  const normal=points.filter(q=>q.f>=-66&&!q.talking)
  // Use one correction for all weight choices, preserving their relative dynamics.
  const common=normal.length && ref!==null && phoneRef!==null?
    clamp(Math.max(...normal.map(q=>Math.max(ref+.7-q.f,phoneRef+.7-q.p))),0,7):0
  const boost=new Float32Array(size),presence=new Float32Array(size),duck=new Float32Array(size)
  const lower=new Float32Array(size),suppressTip=new Float32Array(size)
  for(const {i,len,f,p,talking} of points){
    if(f< -66 || !gains[1])continue
    const end=i+len
    if(talking){
      if(ref!==null && phoneRef!==null){
        const attenuation=clamp(Math.max(f-ref,p-phoneRef)+7,0,12)
        envelope(lower,i,end,attenuation,25,100)
        envelope(duck,i,end,3,24,90)
      }
      continue
    }
    if(plan.kind==='dialogue')continue
    const target=isQuiz?2.5:-1.4
    const voiced=ref!==null && phoneRef!==null && gains[0]>0
    let desired=0,edge=0
    if(voiced){
      // Lift the attack band preferentially when low bass vanishes on a phone.
      const loss=(phoneRef-p)-(ref-f)
      edge=clamp(loss*1.28,0,10)
      desired=clamp(ref+target-f,0,isQuiz?12:10)
      if(plan.kind==='contrast'){desired=common;edge=0}
      else if(loss>3 && !isQuiz)desired=clamp(desired+1,0,10)
    }
    if(manual[1]===undefined){
      envelope(boost,i,end,desired)
      envelope(presence,i,end,edge)
    }
    const delta=level(bed,i,len)-f
    envelope(duck,i,end,isQuiz?26:clamp(delta+5,0,5.5),36,85)
    if(isQuiz)envelope(suppressTip,i,end,24,26,60)
  }
  // Keep the silence test untouched even if a user supplies a custom frame list.
  for(const f of plan.silent){
    const start=sample(f)
    if(level(action,start)>-63)warnings.push('应静音的第'+f+'帧已有拟音，请先检查。')
    envelope(duck,start,start+win,26)
    envelope(suppressTip,start,start+win,24)
  }
  const prev=[0,0], lp=1-Math.exp(-2*Math.PI*470/rate)
  let highest=0
  for(let i=0;i<size;i++){
    const gain=amp(boost[i]-(manual[1]===undefined?lower[i]:0))
    const edge=amp(presence[i])-1
    const musicGain=manual[2]===undefined?amp(-duck[i]):1
    const tipGain=manual[3]===undefined?amp(-suppressTip[i]):1
    for(let c=0;c<2;c++){
      const j=i*2+c
      const x=fx[j]
      prev[c]+=lp*(x-prev[c])
      if(gain!==1||edge){
        const z=gain*(x+edge*(x-prev[c]))
        fx[j]=gain<=1&&!edge?z:soft(z,.45,.775)
      }
      music[j]*=musicGain
      tip[j]*=tipGain
      highest=Math.max(highest,Math.abs(voice[j]*gains[0]+fx[j]*gains[1]+music[j]*gains[2]+tip[j]*gains[3]))
    }
  }
  // Do not counteract user-specified gains. Leave a warning instead.
  if(highest>.84 && !manual.length){
    const scale=.84/highest
    result.headroomDb=round(db(scale))
    for(const t of tracks)for(let j=0;j<t.length;j++)t[j]*=scale
  }else if(highest>.89)warnings.push('手动倍率叠加后峰值过高，请降低音量再导出。')
  const [final,small]=measure(fx)
  const [mix,phoneMix]=measure(sum(tracks,gains))
  const baseShift=db(gains[1])-db(gains[0])-result.headroomDb
  for(const {i,len,f,p,talking,frame} of points){
    const after=level(final,i,len)+baseShift-(ref??0)
    const phoneAfter=level(small,i,len)+baseShift-(phoneRef??0)
    result.events.push({frame,before:round(f-(ref??0)),phoneBefore:round(p-(phoneRef??0)),
      after:round(after),phoneAfter:round(phoneAfter),speech:talking})
    if(isQuiz&&!talking&&ref!==null&&gains[0]&&Math.min(after,phoneAfter)<-.5)
      warnings.push('第'+frame+'帧听辨声仍弱，建议补录有清晰中频起音的拟音。')
    if(isQuiz&&!talking&&gains[1]&&level(phoneMix,i,len)<level(small,i,len)+db(gains[1])-3)
      warnings.push('第'+frame+'帧合成后疑似发生相位抵消，请复听。')
  }
  for(const frame of plan.silent)if(level(mix,sample(frame))>-50)
    warnings.push('第'+frame+'帧应静音，混音仍有可闻声音。')
  return result
}
