/** GSmotion 1.0–2.0. Same grammar for the SDK, package loader and embedded project scenes. */
import { z } from 'zod/v4'
import { gsStage, gsBindings, checkGsCamera, gsAtom } from './gsStage'
export * from './gsStage'

const n = (lo: number, hi: number) => z.number().min(lo).max(hi)
const text = (max: number) => z.string().min(1).max(max).regex(/\S/)
const key = z.string().regex(/^[a-z][a-z0-9_]{0,31}$/)
const unique = <T>(items: T[]) => new Set(items).size === items.length
const hex = z.string().regex(/^#[a-fA-F0-9]{6}$/)
const paint = z.union([hex, z.enum(['$accent', '$ink', '$paper', '$signal'])])
const unit = n(0, 1)
const version = z.string().regex(/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/)
export const gsManifest = z.strictObject({
  format: z.literal('GSmotion'), formatVersion: z.enum(['1.0.0','1.1.0','1.2.0','1.3.0','2.0.0']), type: z.literal('style'),
  id: z.string().max(80).regex(/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*){2,}$/),
  name: text(48), version, author: text(64), description: text(240),
  tags: z.array(text(24)).max(12), languages: z.array(text(16)).min(1).max(12),
  aspectRatios: z.array(z.enum(['16:9','9:16','1:1','4:5','5:4','4:3','3:4','3:2','2:3','21:9','2:1','1:2','16:10','10:16','9:19.5','2.39:1'])).min(1).max(16).refine(unique),
  entry: z.strictObject({
    rules: z.literal('AI/rules.json'), theme: z.literal('Design/theme.json'), scenes: z.literal('Scenes/scenes.json'),
    program:z.array(z.string().regex(/^(AI|Design|Drawing|Motion|Camera|Layout|Components|Scenes|Shaders|3D|Assets|Typography|Audio)\/[a-zA-Z][a-zA-Z0-9_-]{0,47}\.js$/)).min(1).max(24).refine(unique).optional()
  }),
  preview: z.strictObject({ cover: z.literal('Preview/cover.jpg'), video: z.literal('Preview/demo.webm') }).optional(),
  license: text(160), permissions: z.array(z.never()).max(0), dependencies: z.array(z.never()).max(0)
})

export const gsTheme = z.strictObject({
  accent: hex, ink: hex, paper: hex, signal: hex,
  captions: z.strictObject({ enabled: z.boolean(), color: paint, background: paint,
    opacity: unit, scale: n(0.5, 1.5), y: n(0.1, 0.94) })
})
const anim = z.strictObject({
  preset: z.enum(['fade','fadeUp','fadeDown','fadeLeft','fadeRight','slideUp','slideDown','slideLeft','slideRight',
    'pop','zoomIn','zoomOut','blurIn','drop','spin','flipX','wipeRight','wipeLeft','wipeUp','wipeDown','typewriter','draw']),
  dur: n(0.01, 1), at: unit.optional(), dist: n(0, 2).optional()
}).refine(a => (a.at ?? 0) + a.dur <= 1.0000001, 'at + dur 不能超过 1')
const common = {
  id: key, x: n(-1, 2), y: n(-1, 2), opacity: unit.optional(), rotate: n(-360, 360).optional(),
  glow: n(0, 0.06).optional(), enter: anim.optional(), exit: anim.optional()
}
const box = { w: n(0.0001, 2), h: n(0.0001, 2), fill: paint }
const stroke = { stroke: paint, strokeWidth: n(0.0001, 0.1) }
const layer = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('rect'), ...common, ...box, radius: n(0, 0.5).optional() }),
  z.strictObject({ type: z.literal('ellipse'), ...common, ...box }),
  z.strictObject({ type: z.literal('line'), ...common, w: n(-2, 2), h: n(-2, 2), ...stroke }),
  z.strictObject({ type: z.literal('polyline'), ...common, w: n(0.0001, 2), h: n(0.0001, 2),
    points: z.array(z.tuple([unit, unit])).min(2).max(64), ...stroke }),
  z.strictObject({ type: z.literal('text'), ...common, text: text(160), fill: paint,
    size: n(0.008, 0.5), maxWidth: n(0.02, 1), weight: n(100, 900).int().optional(),
    align: z.enum(['left','center','right']).optional(), letterSpacing: n(-0.1, 1).optional(),
    wrap: n(4, 80).int().optional() })
]).superRefine((l, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: 'custom', message })
  if (l.type === 'text' && /[{}]/.test(l.text.replace(/\{\{(cue|focus|index|ordinal|label)\}\}/g, ''))) issue('未知文字变量或花括号')
  if (l.type === 'line' && !l.w && !l.h) issue('线段长度为零')
  for (const a of [l.enter, l.exit]) {
    if (a?.preset === 'draw' && !['line', 'polyline'].includes(l.type)) issue('draw 仅限线条')
    if (a?.preset === 'typewriter' && l.type !== 'text') issue('typewriter 仅限文字')
  }
})
const layers = z.array(layer).min(1).max(24).refine(ls => unique(ls.map(l => l.id)), '图层 id 重复')
const sounds = z.array(z.strictObject({
  at: n(0, 5), sfx: z.enum(['click','pop','swipe','whoosh-soft','zoom','light-sweep']), gain: n(-40, 0),
  pan: n(-1, 1).optional(), pitch: n(-12, 12).optional()
})).max(4).optional()
export const gsScene = z.strictObject({ id: key, name: text(40), layers: layers.optional(), portrait: layers.optional(), sounds, stage: gsStage.optional() })
  .refine(s=>s.stage ? !s.layers&&!s.portrait&&!s.sounds : !!s.layers,'须在 stage 和传统图层中二选一')
export const gsScenes = z.array(gsScene).min(1).max(32).refine(s => unique(s.map(v => v.id)), '场景 id 重复')
const iconShape = gsAtom.refine(x=>['oval','box','path','text'].includes(x.op) &&
  (x.op!=='path'||!x.fill||x.commands.at(-1)?.[0]==='Z'),'图案只允许文字和矢量图形，填色路径必须闭合')
export const gsAnalysis=z.strictObject({
  instruction:text(1900),
  fields:z.array(z.strictObject({name:key,values:z.array(text(32)).min(1).max(36).optional()})).min(1).max(24)
}).refine(a=>unique(a.fields.map(f=>f.name))&&a.fields.every(f=>!['constructor','prototype'].includes(f.name)),'分析字段必须唯一')
const director=z.strictObject({
  analysis:gsAnalysis.optional(),
  brief:text(600).optional(),
  atelier:z.strictObject({
    prompt:text(420).optional(),
    edge:paint.optional(),
    style:text(180).regex(/^[\p{L}\p{N} .,，、-]+$/u),
    cool:hex,shade:hex,outline:n(0,5),offset:n(0,8),
    travel:n(.35,1),maxNew:n(1,96).int()
  }).optional(),
  seconds:n(3,9),portraitY:n(.65,.72),maxHost:n(1,4).int(),
  catalog:z.array(z.strictObject({id:key,name:text(18),terms:z.array(text(20)).max(28),
    draw:z.array(iconShape).min(1).max(48),
    detail:z.array(iconShape).min(1).max(18).optional(),
    travel:z.tuple([n(-40,40),n(-40,40),n(-20,20)]).optional()
  })).max(96),
  templates:z.array(z.strictObject({scene:key,layout:z.enum(['tall','compact','wide']),
    kind:z.enum(['host','inset','solo','swap','pair','flow','scale']),base:n(.4,2.4)
  })).max(32)
}).superRefine((d,ctx)=>{
  if(!unique(d.catalog.map(c=>c.id))||!unique(d.templates.map(t=>t.layout+'_'+t.kind)))ctx.addIssue({code:'custom',message:'图案或版式重复'})
})
export const gsRules = z.strictObject({
  director:director.optional(),
  interval: n(0, 60), maxShots: n(1, 256).int(), minDuration: n(0.2, 3),
  rules: z.array(z.strictObject({
    id: key, scene: key, label: text(48), duration: n(0.2, 12),
    when: z.enum(['first','last','number','question','keywords','always']),
    keywords: z.array(text(40)).min(1).max(32).optional(),
    contextAll:z.array(text(48)).min(1).max(12).optional(),
    minShot:n(.2,12).optional(),
    limit: n(1, 256).int().optional()
  })).min(1).max(64)
}).superRefine((v, ctx) => {
  if (!unique(v.rules.map(r => r.id))) ctx.addIssue({ code: 'custom', message: '规则 id 重复' })
  v.rules.forEach((r, i) => {
    if ((r.when === 'keywords') !== !!r.keywords || r.duration < Math.max(v.minDuration,r.minShot??0)) {
      ctx.addIssue({ code: 'custom', path: ['rules', i], message: 'keywords 仅在关键词规则中必填，duration 须 ≥ minDuration' })
    }
  })
})
export const gsPackage = z.strictObject({ manifest: gsManifest, theme: gsTheme, rules: gsRules, scenes: gsScenes })
  .superRefine((p, ctx) => {
    const spatial=p.manifest.formatVersion!=='1.0.0'
    const d=p.rules.director
    if(!!d!==['1.2.0','1.3.0','2.0.0'].includes(p.manifest.formatVersion))ctx.addIssue({code:'custom',message:'1.2.0 及以上需要 director'})
    const programmable=p.manifest.formatVersion==='2.0.0'
    const invalid=(message:string)=>ctx.addIssue({code:'custom',message})
    if(programmable!==!!p.manifest.entry.program)invalid('2.0.0 需要且仅此版本支持 entry.program')
    if(!!d?.atelier!==(['1.3.0','2.0.0'].includes(p.manifest.formatVersion)))invalid('1.3 与 2.0 需要 director.atelier')
    if(programmable&&!d?.atelier?.prompt)invalid('独立包须指定绘图提示模板')
    if(!programmable&&d&&(d.analysis||d.catalog.length<2||!d.templates.length||d.brief||d.atelier?.prompt||d.atelier?.edge||(d.atelier&&d.atelier.outline<.6)))invalid('旧包的图案、模板或画笔不合规')
    if(d){
      for(const t of d.templates){
        const s=p.scenes.find(v=>v.id===t.scene)?.stage
        if(!s||!s.objects.some(o=>o.id==='primary')||!p.rules.rules.some(r=>r.scene===t.scene)||
          (t.kind==='host'?s.subject!=='cutout':s.subject!=='none')||
          (t.kind!=='inset'&&s.objects.some(o=>o.draw.some(a=>a.op==='media'))))
          ctx.addIssue({code:'custom',message:'模板缺少 primary、规则或人物层不正确 '+t.scene})
      }
      if(!programmable)for(const size of p.manifest.aspectRatios){
        const [w,h]=size.split(':').map(Number),layout=w/h<.65?'tall':w/h<1.22?'compact':'wide'
        if(!d.templates.some(t=>t.layout===layout&&t.kind==='solo'))ctx.addIssue({code:'custom',message:'画幅缺少纯动画 solo 模板 '+size})
      }
    }
    if (spatial!==p.scenes.some(s=>s.stage)) ctx.addIssue({code:'custom',message:'1.1.0 须含空间镜头，1.0.0 不允许 stage'})
    if(!spatial && p.rules.rules.some(r=>r.contextAll||r.minShot))ctx.addIssue({code:'custom',message:'上下文与最短镜头要求 1.1.0'})
    if(spatial && p.scenes.some(s=>[...s.layers??[],...s.portrait??[]].some(l=>[l.enter,l.exit].some(a=>a&&['flipX','spin','drop'].includes(a.preset))))) {
      ctx.addIssue({code:'custom',message:'空间包不使用翻转、旋入或砸落'})
    }
    for (const [i, rule] of p.rules.rules.entries()) {
      const stage=p.scenes.find(s=>s.id===rule.scene)?.stage
      if(stage)try{checkGsCamera(stage,rule.duration)}catch{ctx.addIssue({code:'custom',path:['rules','rules',i,'duration'],message:'运镜过急或时间无效'})}
      if (!p.scenes.some(s => s.id === rule.scene)) ctx.addIssue({ code: 'custom', path: ['rules','rules',i,'scene'], message: '场景不存在 ' + rule.scene })
    }
    for (const [i, scene] of p.scenes.entries()) {
      if (!p.rules.rules.some(r => r.scene === scene.id)) ctx.addIssue({ code: 'custom', path: ['scenes',i], message: '没有规则引用此场景' })
    }
  })
export const gsSnapshot = z.strictObject({ layers: layers.optional(), sounds, stage: gsStage.optional(), bindings:gsBindings.optional() })
  .refine(s=>s.stage ? !s.layers&&!s.sounds&&!!s.bindings : !!s.layers&&!s.bindings)
export type GsPackage = z.infer<typeof gsPackage>
export type GsSnapshot = z.infer<typeof gsSnapshot>
export type GsManifest = GsPackage['manifest']
export type GsInfo = { key: string; manifest: GsManifest; digest: string }
export type GsLoaded = GsInfo & { data: GsPackage; program?:string; cover?: string; video?: string }

const positive=z.number().min(.01).max(2)
const programText=z.string().trim().min(1).max(48).regex(/^[^{}<>|\u0000-\u001f]+$/)
const programHex=z.string().regex(/^#[\da-fA-F]{6}$/)
export const gsProgramFrame=z.strictObject({
  scene:key,focus:programText,label:programText,action:programText,stage:gsStage,art:programText.optional(),secondary:programText.optional(),
  caption:z.strictObject({
    style:z.enum(['outline','card']),y:unit,scale:positive,maxWidth:unit.min(.3),
    weight:z.number().int().min(100).max(900),color:programHex,strokeColor:programHex,strokeWidth:unit,
    bgColor:programHex,bgOpacity:unit,bgRadius:unit,bgPad:positive,shadowBlur:unit,shadowY:unit
  }),
  frameFace:z.strictObject({object:key,height:z.number().min(1.4).max(6),center:unit.min(.25).max(.7)}).optional()
})
