import { z } from 'zod/v4'

// All programs are data. There is no URL, file path, script or raw shader in this grammar.
const num = (min: number, max: number) => z.number().min(min).max(max)
const u = num(0,1), c = num(-4000,4000)
const id = z.string().regex(/^[a-z][a-z0-9_]{0,31}$/)
const color = z.union([z.string().regex(/^#[a-fA-F0-9]{6}$/),z.enum(['$ink','$paper','$signal','$accent'])])
const ease = z.union([z.enum(['smooth','out','linear','spring']), z.tuple([u,num(-.5,1.5),u,num(-.5,1.5)])])
const key = z.strictObject({
  at: z.union([u,id]), x: c.optional(), y: c.optional(), scale: num(.01,5).optional(),
  alpha: u.optional(), angle: num(-35,35).optional(), reveal: u.optional(),
  depth: num(-.65,.65).optional(), via: z.tuple([c,c,c,c]).optional(), ease: ease.optional()
})
const keys = z.array(key).min(1).max(64)
const event = z.strictObject({ id, at:u, sound:z.strictObject({
  sfx: z.enum(['click','pop','swipe','whoosh-soft','zoom','light-sweep']),
  gain:num(-40,0), pan:num(-1,1).optional(), pitch:num(-12,12).optional()
}).optional() })
const offset = { x:c, y:c }
const dims = { w:num(1,4000), h:num(1,4000) }
const cmd = z.union([z.tuple([z.literal('M'),c,c]),z.tuple([z.literal('L'),c,c]),
  z.tuple([z.literal('Q'),c,c,c,c]),z.tuple([z.literal('C'),c,c,c,c,c,c]),z.tuple([z.literal('Z')])])
const vertex = z.tuple([num(-1,1),num(-1,1),num(-1,1)])
const idx = num(0,127).int()
const ink = {fill:color.optional(), stroke:color.optional(), width:num(.1,100).optional()}
export const gsAtom = z.discriminatedUnion('op', [
  z.strictObject({op:z.literal('text'), ...offset, text:z.string().min(1).max(160),
    size:num(5,750), maxWidth:num(10,3400), fill:color, weight:num(100,900).int().optional(),
    font:z.enum(['sans','serif','impact','mono']).optional(), outline:num(0,24).optional()}),
  z.strictObject({op:z.literal('box'), ...offset,...dims,...ink,radius:num(0,2000).optional()}),
  z.strictObject({op:z.literal('oval'), ...offset,...dims,...ink}),
  z.strictObject({op:z.literal('path'), ...offset,...ink, commands:z.array(cmd).min(2).max(256)}),
  z.strictObject({op:z.literal('media'), ...offset,...dims,slot:id,radius:num(0,2000).optional(),start:num(0,86400).optional(),
    crop:z.tuple([u,u,num(.01,1),num(.01,1)]).optional()}),
  z.strictObject({op:z.literal('mesh'), ...offset,size:num(1,1400), vertices:z.array(vertex).min(3).max(128),
    triangles:z.array(z.tuple([idx,idx,idx,color])).min(1).max(256), yaw:num(-30,30), pitch:num(-30,30),swing:num(-25,25)}),
  z.strictObject({op:z.literal('field'), ...offset,...dims, low:color, high:color, grain:u,
    waves:z.array(z.tuple([num(-100,100),num(-100,100),num(-50,50),num(-10,10)])).min(1).max(6)})
]).superRefine((a,ctx)=>{
  const fail=(message:string)=>ctx.addIssue({code:'custom',message})
  if(a.op==='media'&&a.crop&&(a.crop[0]+a.crop[2]>1.0001||a.crop[1]+a.crop[3]>1.0001))fail('视频窗裁切越界')
  if(a.op==='mesh' && a.triangles.some(([i,j,k])=>Math.max(i,j,k)>=a.vertices.length || new Set([i,j,k]).size!==3)) fail('三角面索引无效')
  if(a.op==='path' && a.commands[0][0]!=='M') fail('路径须以 M 开始')
  if((a.op==='box'||a.op==='oval'||a.op==='path')&& ((!a.fill&&!a.stroke)||!!a.stroke!==!!a.width)) fail('须有填色或有宽度的描边')
  if(a.op==='text' && /[{}]/.test(a.text.replace(/\{\{(cue|focus|index|ordinal|label)\}\}/g,''))) fail('文字变量无效')
})
const obj = z.strictObject({
  id, name:z.string().trim().min(1).max(32), x:num(-1,2), y:num(-1,2), z:num(-.8,.8),
  anchor:z.enum(['face','hand']).optional(), keys, draw:z.array(gsAtom).min(1).max(48)
})
export const gsStage = z.strictObject({
  subject:z.enum(['none','source','cutout']), events:z.array(event).max(64),
  matteWindow:z.tuple([u,u,num(.001,.25)]).optional(),
  camera:z.array(z.strictObject({at:z.union([u,id]), x:num(-300,300), y:num(-200,200),
    push:num(0,.4), roll:num(-5,5).optional(), ease:ease.optional()})).min(2).max(64).optional(),
  objects:z.array(obj).min(1).max(48)
}).superRefine((s,ctx)=>{
  const fail=(message:string)=>ctx.addIssue({code:'custom',message})
  const times = new Map(s.events.map(e=>[e.id,e.at]))
  if(times.size!==s.events.length || new Set(s.objects.map(o=>o.id)).size!==s.objects.length) fail('事件或对象 id 重复')
  if(s.events.filter(e=>e.sound).length>8)fail('每镜最多 8 个声音事件')
  for(const list of [s.camera,...s.objects.map(o=>o.keys)]){
    let last = -1
    for(const k of list??[]){
      const at = typeof k.at==='string'?times.get(k.at):k.at
      if(at===undefined || at<=last){fail('关键帧须引用已定义事件，时间严格递增');break}
      last=at
    }
  }
  if(s.subject==='none'&&s.objects.some(o=>o.anchor))fail('人物锚点需要视频')
  if(s.subject!=='cutout'&&s.objects.some(o=>o.z<0))fail('人物背后的图层需要 cutout')
  if(s.matteWindow&&(s.subject!=='cutout'||s.matteWindow[1]-s.matteWindow[0]<2*s.matteWindow[2]))fail('透明层范围或羽化无效')
  if(s.camera && s.subject!=='none'){
    const neutral=(k:NonNullable<typeof s.camera>[number])=>!k.push&&!k.x&&!k.y&&!k.roll
    if (!neutral(s.camera[0])||!neutral(s.camera.at(-1)!))fail('真人镜头首末须回到原位')
  }
  const ops=s.objects.flatMap(o=>o.draw)
  if(ops.length>256||ops.filter(a=>a.op==='field').length>3||ops.filter(a=>a.op==='media').length>12||ops.filter(a=>a.op==='mesh').length>12)fail('超过单镜绘制预算')
  if(JSON.stringify(s).length>80000)fail('单镜最多 80000 个 JSON 字符')
})
const track=z.array(z.tuple([u,num(-1,2),num(-1,2)])).min(1).max(400)
const asset=z.string().min(1).max(160)
export const gsBindings=z.strictObject({source:asset.optional(), matte:asset.optional(), inSec:num(0,1e7),
  duration:num(.001,12.1),face:track.optional(),hand:track.optional(),slots:z.array(z.strictObject({slot:id,asset})).max(12)})
export type GsStage=z.infer<typeof gsStage>
export type GsBindings=z.infer<typeof gsBindings>

/** Evaluated against actual shot length, including a shortened last cue or an AI retime. */
export function checkGsCamera(stage:GsStage,duration:number){
  if(!stage.camera||stage.subject==='none')return
  let last=stage.camera[0]
  const at=(key:typeof last)=>typeof key.at==='number'?key.at:stage.events.find(e=>e.id===key.at)!.at
  for(const key of stage.camera.slice(1)){
    const seconds=(at(key)-at(last))*duration
    if(Math.abs(last.push-key.push)>.52*seconds||Math.hypot(key.x-last.x,key.y-last.y)>400*seconds||
      Math.abs((key.roll??0)-(last.roll??0))>9*seconds)throw Error('运镜过急，请延长镜头或减小位移、推近和倾角')
    last=key
  }
}
