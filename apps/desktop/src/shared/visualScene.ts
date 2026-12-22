/** JSON only. Times are seconds relative to the graphic, positions are fractions of the viewport. */
export const ENGINES = ['skia','svg','python','manim','motion-canvas','webgpu','three','shader','rive','d3'] as const
export type Engine=typeof ENGINES[number]
export const MODELS=['orbit','pendulum','waves','flow','chart','particles','globe','volcano','rive','geometry'] as const
export type Model=typeof MODELS[number]
export const COMPATIBLE:Record<Model,Engine[]>={
  orbit:['skia','svg','python','motion-canvas','manim'],pendulum:['python','skia','svg','motion-canvas','manim'],
  waves:['manim','svg','python','skia','motion-canvas'],flow:['motion-canvas','svg','skia','python','manim'],
  chart:['d3','svg','skia','python','motion-canvas','manim'],particles:['webgpu','svg','skia','python'],
  globe:['three'],volcano:['shader','svg','python','skia','motion-canvas','manim'],rive:['rive'],
  geometry:['svg','motion-canvas','skia','python','manim']
}
export const DEFAULT_MODEL:Record<Engine,Model>={skia:'orbit',svg:'geometry',python:'pendulum',manim:'waves','motion-canvas':'flow',webgpu:'particles',three:'globe',shader:'volcano',rive:'rive',d3:'chart'}
export type Point=[number,number]
export type ElementSpec={
  type:'disc'|'box'|'line'|'polygon'; points:Point[];to?:Point[];path?:Point[];begin?:number;end?:number;color:string;size:number;opacity:number
}
export type VisualInput={
  engine?:Engine|'auto';model?:Model;text?:string;title?:string;labels?:string[];values?:number[];items?:ElementSpec[]
  paper?:string;ink?:string;accent?:string;secondary?:string;speed?:number;scale?:number;count?:number
  angle?:number;cx?:number;cy?:number;stroke?:number;fontSize?:number;font?:string;opacity?:number;fade?:number
  direction?:number;amplitude?:number;phase?:number;riveFile?:string;artboard?:string;animation?:string
  strict?:boolean;transparent?:boolean;seconds?:number;width?:number;height?:number;fps?:number
}
export type Scene=Required<VisualInput>&{model:Model;engine:Engine;frames:number}
export type NativeDrawing={shapes?:unknown[];job:string;frame?:number;scene?:Scene;tiles?:Uint8Array[];prompts?:string[];program?:string;action:'match'|'program'|'open'|'close'|'frame'|'probe'|'rive'|'save';path?:string;actual?:string}
export type DrawingResult={ok:boolean;available?:boolean;scores?:number[][];message?:string;data?:Uint8Array;engines?:string[];path?:string}
const bounded=(x:unknown,d:number,min:number,max:number)=>typeof x==='number'&&Number.isFinite(x)?Math.min(max,Math.max(min,x)):d
const color=(x:unknown,d:string)=>typeof x==='string'&&/^#[a-f0-9]{6}$/i.test(x)?x:d
const clean=(v:unknown,n:number)=>typeof v==='string'?v.replace(/[\u0000-\u001f]/g,'').trim().slice(0,n):''
export function inferModel(text:string):Model|undefined{
  if(/地球自转|地轴|经纬线|昼夜交替|地球仪/.test(text))return 'globe'
  if(/火山喷发|岩浆上升|岩浆喷出/.test(text))return 'volcano'
  if(/单摆|摆长|钟摆/.test(text))return 'pendulum'
  if(/正弦|简谐波|横波|波峰|波谷/.test(text))return 'waves'
  if(/公转|行星轨道|绕日/.test(text))return 'orbit'
  if(/粒子扩散|布朗运动|扩散过程/.test(text))return 'particles'
  return undefined
}
export function normalizeScene(input:VisualInput):Scene{
  if(!input||typeof input!=='object')throw Error('请提供绘图参数')
  const requested=input.engine==='auto'?undefined:input.engine
  if(requested!==undefined&&!ENGINES.includes(requested))throw Error('未登记的绘制引擎')
  const model=input.model??(requested?DEFAULT_MODEL[requested]:input.riveFile?'rive':input.values?.length?'chart':input.items?.length?'geometry':inferModel(input.text||'')??'flow')
  if(!MODELS.includes(model))throw Error('未登记的图解类型')
  const engine=requested??COMPATIBLE[model][0]
  if(!COMPATIBLE[model].includes(engine))throw Error(engine+' 不支持 '+model+'，可用 '+COMPATIBLE[model].join(' / '))
  const width=Math.round(bounded(input.width,1080,128,3840)/2)*2,height=Math.round(bounded(input.height,1080,128,3840)/2)*2
  if(width*height>8294400)throw Error('单帧超过 4K 像素数')
  const fps=bounded(input.fps,30,1,120),frames=Math.round(bounded(input.seconds,5,1/fps,60)*fps)
  const paper=color(input.paper,'#F3EFE7'),ink=color(input.ink,'#272F38'),accent=color(input.accent,'#C45B3C'),secondary=color(input.secondary,'#287C81')
  const labels=Array.isArray(input.labels)?input.labels.slice(0,12).map(x=>clean(x,32)):[]
  const values=Array.isArray(input.values)?input.values.slice(0,12):[]
  if(model==='chart'&&(!values.length||values.some(v=>typeof v!=='number'||!Number.isFinite(v)||v<0||v>1e12)||!values.some(v=>v>0)))throw Error('图表需提供原文中可核实的非负数据，至少一项大于零')
  if(model==='chart'&&labels.length&&values.length!==labels.length)throw Error('图表标签与数值个数不同')
  if(model==='flow'&&labels.length<2)throw Error('请提供至少两个流程节点 labels')
  const point=(p:Point):Point=>[bounded(p?.[0],.5,-1,2),bounded(p?.[1],.5,-1,2)]
  const items:ElementSpec[]=Array.isArray(input.items)?input.items.slice(0,128).map(item=>{
    if(!item||!['disc','box','line','polygon'].includes(item.type)||!Array.isArray(item.points)||item.points.length<(item.type==='polygon'?3:item.type==='line'?2:1))throw Error('图元或顶点数量无效')
    const points=item.points.slice(0,128).map(point)
    const to=Array.isArray(item.to)?item.to.slice(0,128).map(point):undefined
    if(to&&to.length!==points.length)throw Error('起止顶点数量必须一致')
    const path=Array.isArray(item.path)?item.path.slice(0,128).map(point):undefined
    const begin=bounded(item.begin,0,0,1),end=bounded(item.end,1,0,1)
    if(begin>=end||path&&path.length<2)throw Error('图元运动时段或路径无效')
    return {type:item.type,points,to,path,begin,end,color:color(item.color,accent),size:bounded(item.size,.04,.001,.48),opacity:bounded(item.opacity,1,0,1)}
  }):[]
  if(model==='geometry'&&!items.length)throw Error('请为 geometry 提供 items 图元')
  if(model==='rive'&&!input.riveFile)throw Error('请选择本地 .riv 文件')
  return {model,engine,width,height,fps,frames,seconds:frames/fps,paper,ink,accent,secondary,labels,values,items,
    text:clean(input.text,300),title:clean(input.title,45),speed:bounded(input.speed,1,.05,8),scale:bounded(input.scale,1,.1,3),
    count:Math.round(bounded(input.count,model==='particles'?240:3,1,model==='particles'?1200:16)),
    angle:bounded(input.angle,0,-360,360),cx:bounded(input.cx,.5,0,1),cy:bounded(input.cy,.5,0,1),stroke:bounded(input.stroke,1,.2,6),
    fontSize:bounded(input.fontSize,.052,.012,.16),font:clean(input.font,64)||'Microsoft YaHei',opacity:bounded(input.opacity,1,0,1),fade:bounded(input.fade,.16,0,3),
    direction:input.direction===-1?-1:1,amplitude:bounded(input.amplitude,.65,.05,1.5),phase:bounded(input.phase,0,-10,10),
    riveFile:clean(input.riveFile,1024),artboard:clean(input.artboard,100),animation:clean(input.animation,100),
    strict:input.strict===true,transparent:input.transparent===true}
}
export const visualToolDef={
 name:'make_visual_scene',
 description:'绘制可复现的 MG 片段并导入当前工程。engine:auto 按内容选引擎，严格模式失败会明确报错。先 mode:catalog 看能力和示例。可选 place 放到时间线。无需编写或执行外部脚本。',
 parameters:{type:'object',properties:{
   mode:{type:'string',enum:['catalog','render','preview']},engine:{type:'string',enum:['auto',...ENGINES]},model:{type:'string',enum:MODELS},
   ...Object.fromEntries(['paper','ink','accent','secondary','text','title','font','riveFile','artboard','animation'].map(k=>[k,{type:'string'}])),
   ...Object.fromEntries(['width','height','seconds','fps','speed','scale','cx','cy','angle','stroke','count','fontSize','amplitude','direction','phase','fade','opacity','startSec','frame'].map(k=>[k,{type:'number'}])),
   ...Object.fromEntries(['strict','transparent','place'].map(k=>[k,{type:'boolean'}])),
   labels:{type:'array',items:{type:'string'}},values:{type:'array',items:{type:'number'}},items:{type:'array',items:{type:'object'},description:'归一化图元 type=disc/box/line/polygon，points、to 为坐标对数组，可选 path 为逐点平移向量数组，begin 和 end 是 0 到 1 的运动起止进度，另有 size、color、opacity'}
 }}
}
