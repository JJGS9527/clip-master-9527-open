// Offline regression. Loads the actual renderer, project schema and tool catalog without a UI,
// credentials, preview media or network. Fixture footage is virtual here; real exports use Electron.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { buildSync } from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const desktop = resolve(root, 'apps/desktop')
const base = resolve(desktop, 'src/renderer/src/lib')
const mod = { exports: {} }
const bundle = buildSync({
  write: false, bundle: true, platform: 'node', target: 'node22', format: 'cjs',
  define: { 'import.meta.url': JSON.stringify(pathToFileURL(resolve(base, 'craft/compose.ts')).href) },
  tsconfig: resolve(desktop, 'tsconfig.web.json'),
  stdin: { resolveDir: base, loader: 'ts', contents: [
    "export * from './craft/compose'",
    "export * from './craft/sceneContent'",
    "export * from './speechWords'",
    "export * from './kineticLayout'",
    "export {quoteParts,hasGsTerm} from './gsDirector'",
    "export {pickTemplates,stateGeom,talkCardFrameAt} from '../../../../../../packages/preview-engine/src/talkCardLayout'",
    "export {motionGeom,motionFrameAt} from '../../../../../../packages/preview-engine/src/motionTalkLayout'",
    "export {composedLines} from '../../../../../../packages/preview-engine/src/motionLib/filmLettering'",
    "export {placeAvatar, avatarBurst} from './avatarWindow'",
    "export {AVATAR_ORDER, avatarWindowFor} from './avatarOrder'",
    "export * from './craft/insert'",
    "export * from './craft/native'",
    "export * from './craft/director'",
    "export * from './craft/profiles'",
    "export * from './craft/recipe'",
    "export * from './craft/selection'",
    "export * from './pickedStyle'",
    "export * from './validatedParamPoints'",
    "export {BUILTIN_SKILLS, loadSkillPayload} from './agentSkills'",
    "export {AGENT_TOOLS} from '../../../shared/agentChat'",
    "export {ProjectSchema, getTimeline, createTrack} from '@kb/project-schema'",
    "export {assignMaterialSlots} from '@kb/composition-graph'",
    "export {motionAssetById,effectAssetById,stickerAssetById} from '@kb/preview-engine'"
  ].join('\n') }
})
new Function('module','exports','require', bundle.outputFiles[0].text)(mod,mod.exports,createRequire(import.meta.url))
const m = mod.exports

// 空位不能截断后面的绑定。打乱候选素材顺序，确认每个键读到指定片段。
{
  const keys = ['left', 'right', 'plate']
  const pick = id => ({clip:{id}})
  for (let mask = 0; mask < (1 << keys.length); mask++) {
    const selected = keys.filter((_, i) => mask & (1 << i))
    const stored = Object.fromEntries(selected.map(id => [id, 'kb-material:' + id]))
    const slots = m.assignMaterialSlots(keys, stored, [...selected].reverse().map(pick))
    assert.deepEqual([...slots].map(([k, p]) => [k, p.clip.id]), selected.map(k => [k, k]))
  }
  const mixed = m.assignMaterialSlots(keys, {plate:'kb-material:bg'}, [pick('bg'), pick('free')])
  assert.deepEqual([...mixed].map(([k, p]) => [k, p.clip.id]), [['left','free'], ['plate','bg']])
}
const defs = new Map(m.AGENT_TOOLS.map(t => [t.name,t]))
const skills = new Map(m.BUILTIN_SKILLS.map(t => [t.slug,t]))
assert.equal(skills.size, m.BUILTIN_SKILLS.length)
assert.equal(defs.size, m.AGENT_TOOLS.length)
assert.ok(defs.has('compose_skill_film'))

function clip(id, track, assetId = 'voice', length = 720, extra = {}) {
  return { id, trackId: track, assetId, startFrame: 0, inFrame: 0, outFrame: length, opacity: 1, volume: 1, hasVideo: true, hasAudio: true, ...extra }
}
function asset(id, kind = 'video') {
  return { id, name: id, path: 'fixture/' + id, kind, durationSec: 40, durationFrames: 1200,
    nativeFps: 60, width: 1920, height: 1080, hasAudio: kind !== 'image' }
}
const original = m.ProjectSchema.parse({
  version: 2, name: '测试', fps: 30, width: 1920, height: 1080, activeTimelineId: 'tl',
  assets: [{
    ...asset('voice'),
    transcript: { version: 1, provider: 'fixture', modelId: 'fixture', createdAt: 'now', words:
      ['雨滴为什么是圆的？', '先观察水面', '接着改变角度', '但形状发生变化', '两滴水合并', '最后恢复圆形'].map((word, i) =>
        ({ word, startMs: 4000 * i, endMs: 4000 * i + 3200 }))
    }
  }, {...asset('detail'), analysis: { version: 1, visual: {provider:'test',modelId:'test',frames:1,description:'两滴水合并，观察水面',keywords:['水面','水滴'],createdAt:'now'} }},
  asset('closeup'), asset('still', 'image'), asset('wide', 'image'), asset('song','audio')],
  timelines: [
    { id: 'tl', name: '原片', clips: [clip('host','V1')], tracks: [m.createTrack('subtitle','S1'),{...m.createTrack('mixed','V1'),id:'V1'}] },
    { id: 'tl2', name: '空白', clips: [], tracks: [] }
  ]
})
const tl = project => m.getTimeline(project)
const json = value => JSON.parse(JSON.stringify(value))
const run = (p, args) => {
  const frozen = JSON.stringify(p)
  const result = m.editFilm(p, args)
  assert.equal(JSON.stringify(p),frozen,'mutated input')
  return result
}
const ok = (p,args) => {
  const edit = run(p,args)
  assert.equal(edit.result.ok,true,JSON.stringify([args.skill,args.style,edit.result]).slice(0,650))
  return edit
}
const fail = (p,args) => {
  const edit = run(p,args)
  assert.equal(edit.result.ok,false,JSON.stringify([args.skill,args.style,edit.result]).slice(0,340))
  assert.equal(edit.project,undefined)
}
const cueArgs = {
  title:'雨滴', ending:'表面张力', byline:'实验记录',
  cues:[{atSec:4,text:'水面'},{atSec:12,text:'形状变化',purpose:'contrast'},{atSec:20,text:'恢复圆形'}],
  materials:[{assetId:'detail',atSec:4,fromSec:1,lengthSec:2.6},{assetId:'closeup',atSec:12,lengthSec:3}],
  list:[{label:'水面',assetId:'still'},{label:'雨滴',assetId:'wide'}],
  beats:Array.from({length:48},(_,i)=>i/2), musicId:'song'
}
const cases = []
for (const [hz, ready] of [[60000/1001,true],[59.94,true],[60,true],[59.7,false],[50,false],[30,false]]) {
  const test=json(original)
  for (const media of test.assets) media.nativeFps=hz
  const args={skill:'slowmo-vlog',style:'taiwan',...cueArgs}
  const prep=ok(test,args).result
  assert.equal(!prep.needsInput,ready,'slowmo '+hz)
  assert.equal(prep.shots.some(s=>s.material?.speed===0.5),ready)
}
const needs = (skill,style,extra={}) => ok(original,{skill,style,...extra}).result
assert.ok(needs('koubo-wanggan','surprise',{title:'谁会买这件衣服'}).missing.some(t=>t.includes('四角')))
assert.ok(!needs('koubo-wanggan','surprise',{title:'谁在买单'}).needsInput)
assert.ok(needs('koubo-packaging','lower').needsInput)
assert.ok(needs('koubo-wanggan','list-typer',{list:[{label:'一个绝对来不及在一秒钟看完的长名字'},{label:'细节'}]}).needsInput)

let full = 0, local = 0, utilities = 0, nativeContracts = 0, direct = 0
let focuses = 0
function proof(p,r) {
  const {tool,method,params} = r.signature
  const args = {...params}
  if (tool === 'apply_visual_edit') args.items = [{technique:r.option.hint}]
  const result = {ok:true, ...(method==='lookup'?{filmPackageName:r.option.name}:{})}
  if (tool === 'apply_visual_edit') result.结果 = [{ok:true,technique:r.option.hint,clipIds:['signature']}]
  const next = json(p)
  const aid = 'native-'+r.option.id
  const video = asset(aid)
  const source = clip('signature','native',aid,method==='template' || r.profile.form==='intro'?75:720,{hasAudio:false})
  next.assets.push(video)
  tl(next).tracks.unshift({...m.createTrack('video','V2'),id:'native'})
  tl(next).clips.push(source)
  if (method === 'template') {
    Object.assign(args,{params:{title:'实测'}})
    video.mgScene={id:'scene',name:'test',version:1}
    m.recordNative(p,p,tool,args,JSON.stringify({ok:true,sceneId:'scene',版本:1,模板:{name:params.template}}))
    return m.recordNative(p,next,'render_mg_scene',{sceneId:'scene'},JSON.stringify({ok:true,sceneId:'scene',版本:1,assetId:aid}))
  }
  const raw = JSON.stringify(result)
  assert.equal(m.recordNative(p,next,tool,{...args,dryRun:true},raw),next,'dryRun wrote evidence')
  assert.equal(m.recordNative(p,next,tool,{...args,mode:'remove'},raw),next,'remove wrote evidence')
  assert.equal(m.recordNative(p,next,tool,args,'{"ok":false}'),next,'failure wrote evidence')
  return m.recordNative(p,next,tool,args,raw)
}

for (const slug of [...Object.keys(m.films),...Object.keys(m.utilities)]) {
  const skill = skills.get(slug)
  assert.ok(skill,slug)
  assert.ok(skill.description.length <= 200,slug)
  const refs = skill.refs?.map(r => r.name) || []
  assert.equal(new Set(refs).size,refs.length,slug+' has duplicate refs')
  for (const opt of m.optionsOf(slug)) {
    const id = opt.id
    const key = slug+'/'+id
    const pick = scope => m.pickedStyleOf([{role:'user',content:m.selectionLine(slug,id,scope)+'\n正文'}],skill.id)
    const film = pick('film')
    assert.ok(film,key)
    if (m.utilities[slug]) {
      assert.equal(film.task.id,id,key)
      assert.ok(film.task.guidance.includes(opt.name))
      assert.equal(film.tool,null)
      cases.push({skill:slug,skillName:skill.name,style:id,name:opt.name,method:'utility',purpose:film.task.guidance})
      utilities++
      continue
    }
    assert.equal(film.craft.option.id,id,key)
    assert.equal(film.tool,'compose_skill_film')
    assert.equal(m.loadSkillPayload(slug,film.ref.name).references?.[0].content,film.ref.body)
    assert.ok(m.pickedStylePrompt(film).includes(id))
    full++
    const part = pick('single')
    assert.equal(part.craft.scope,'single')
    const sig = part.craft.signature
    cases.push({skill:slug,skillName:skill.name,style:id,name:opt.name,method:sig.method,tool:sig.tool,
      params:sig.params,form:film.craft.profile.form,acts:film.craft.profile.acts})
    assert.equal(sig.tool,part.tool)
    assert.ok(defs.has(sig.tool),key+' unknown tool '+sig.tool)
    assert.ok(m.loadSkillPayload(slug,part.ref.name).ok)
    local++
    const props = defs.get(sig.tool).parameters.properties
    for (const [prop,v] of Object.entries(sig.params)) {
      assert.ok(props[prop],key+' unknown option '+prop)
      if (props[prop].enum) assert.ok(props[prop].enum.includes(v),key+' bad enum '+prop+'='+v)
    }
    const args = { skill:slug,style:id }
    const plan = ok(original,args)
    assert.ok(!plan.project && plan.result.dryRun && plan.result.shots?.length >= 3,key)
    assert.equal(plan.result.shots[0].act,'open')
    assert.equal(plan.result.shots.at(-1).act,'close')
    assert.equal(plan.result.shots.at(-1).endSec,24)
    assert.ok(plan.result.shots.some(s => s.act==='body'))
    assert.ok(m.styleExportBlock(film,[],original))
    let input = original
    if (sig.method !== 'builtIn') {
      const nativeBrief = ok(original,{...args,...cueArgs}).result.nativePlan
      assert.equal(nativeBrief.tool,sig.tool,key+' missing native plan')
      assert.ok(['needsInput','draft'].includes(nativeBrief.state))
      for(const [prop,v] of Object.entries(json(nativeBrief.args))) {
        const meta = props[prop]
        assert.ok(meta,key+' unknown preview field '+prop)
        if(meta.enum) assert.ok(meta.enum.includes(v),key+' invalid preview '+prop+'='+v)
        if (meta.type==='array') assert.ok(Array.isArray(v),key+' expected array '+prop)
        else if(meta.type && meta.type!=='object') assert.equal(typeof v,meta.type,key+' type '+prop)
      }
      if(nativeBrief.state==='draft') for(const name of defs.get(sig.tool).parameters.required??[]) {
        assert.ok(nativeBrief.args[name]!=null,key+' needed '+name)
      }
      fail(original,{...args,mode:'apply'})
      input = proof(original,film.craft)
      assert.ok(tl(input).filmSources?.some(s => s.skill===slug && s.style===id),key+' no proof')
      nativeContracts++
    } else direct++
    if (slug==='vlog-edit' && id==='silent') {
      assert.ok(plan.result.needsInput)
      fail(original,{...args,...cueArgs,mode:'apply'})
      input=json(original)
      tl(input).clips[0].volume=0
    }
    const invoke = {...args,...(sig.method==='builtIn'?cueArgs:{}),mode:'apply'}
    const edit = ok(input,invoke)
    assert.ok(edit.project && edit.result.applied,key)
    const saved = m.ProjectSchema.parse(json(edit.project))
    assert.equal(m.styleExportBlock(film,[],saved),null,key)
    assert.equal(m.styleExportBlock(film,[],{...saved,activeTimelineId:'tl2'}) !== null,true,key)
    ok(saved,{...args,mode:'review'})
    assert.equal(ok(saved,invoke).result.reused,true,key)
    const oldIds = new Set(tl(input).clips.map(c=>c.id))
    for(const c of tl(saved).clips.filter(c=>!oldIds.has(c.id))) {
      assert.ok(c.startFrame>=0 && c.outFrame>c.inFrame && c.startFrame+c.outFrame-c.inFrame<=720,key)
      const p = c.effect || c.motion || c.sticker
      if(!p)continue
      const spec = c.effect ? m.effectAssetById(p.id) : c.motion ? m.motionAssetById(p.id) : m.stickerAssetById(p.id)
      assert.ok(spec,p.id)
      const params = spec.params ?? spec.ownParams ?? []
      for (const [k,v] of Object.entries(p.params ?? {})) {
        const def = params.find(q=>q.key===k)
        assert.ok(def,key+' '+p.id+' unknown '+k)
        if (def.type==='range') assert.ok(v>=def.min && v<=def.max,key+' '+p.id+' out of range '+k+'='+v)
        if (def.type==='select') assert.ok(def.options.some(q=>q.value===v),key+' '+p.id+' bad choice '+k+'='+v)
      }
      if (p.id==='cm-film-voice')focuses++
    }
    const removed = ok(saved,{...args,mode:'remove',runId:edit.result.runId})
    assert.deepEqual(tl(removed.project).clips,tl(input).clips)
    assert.equal(tl(removed.project).tracks.length,tl(input).tracks.length)
    assert.equal(removed.project.assets.length,input.assets.length)
    assert.ok(m.styleExportBlock(film,[],removed.project))
  }
}

const a={skill:'koubo-packaging',style:'grade',mode:'apply',...cueArgs}
const first=ok(original,a)
const next=ok(first.project,{...a,replace:true})
assert.equal(tl(next.project).clips.length,tl(first.project).clips.length)
assert.equal(tl(next.project).filmEdits.length,1)
const locked=json(first.project)
tl(locked).tracks.find(t=>t.id===tl(locked).filmEdits[0].tracks[0]).locked=true
fail(locked,{...a,mode:'remove'})
fail(locked,{...a,replace:true})
const moved=json(first.project)
tl(moved).clips.at(-1).startFrame+=7
fail(moved,{...a,mode:'review'})
fail(original,{...a,clipId:'missing'})
fail(original,{...a,style:'missing'})
fail(original,{...a,mode:'remove'})
fail(original,{...a,materials:[{assetId:'missing'}]})
fail(original,{...a,materials:[{assetId:'detail',atSec:43}]})
fail(original,{...a,style:'lower',byline:undefined})
fail(original,{...a,mode:'apply',endSec:38})
fail(original,{...a,mode:'apply',startSec:24,endSec:24})
assert.ok(!ok(original,{...a,dryRun:true}).project)
assert.ok(!ok(first.project,{...a,mode:'remove',dryRun:true}).project)
assert.equal(m.recipeFor('constructor','anything'),undefined)
assert.equal(m.recipeFor('koubo-copy','write'),undefined)
const portrait={...original,width:1080,height:1920}
const vertical=ok(portrait,a)
assert.ok(tl(vertical.project).clips.some(c=>c.motion?.id==='cm-film-voice' && c.motion.params.py < 0.7))
const snipped=json(original)
const anchor=tl(snipped).clips[0]
anchor.startFrame=60
anchor.inFrame=120
anchor.outFrame=480
anchor.audio={speed:1.5,pitch:0,pan:0,fadeInFrames:0,fadeOutFrames:0}
snipped.assets[0].transcript.words[2].speaker='other'
const trimmed=ok(snipped,{skill:a.skill,style:'grade'}).result
assert.equal(trimmed.startSec,2)
assert.equal(trimmed.endSec,14)
const words=trimmed.shots.map(s=>s.quote).join('')
assert.ok(words.includes('水面') && !words.includes('雨滴') && !words.includes('接着改变角度'),words)
for(const invalid of [{},{points:[]},{points:[[0,1,'easeInOut']]},{points:[[1,1],[1.2,2]]},{points:[[0,'']]},{points:[[4,1],[200,0]]},{points:[[0,1]],pointsSec:[[1,0]]},{pointsSec:[{sec:.5,value:1,ease:'bogus'}]},{clear:true,points:[[0,1]]}]) {
  assert.equal(m.validatedParamPoints(invalid,30,60).ok,false,JSON.stringify(invalid))
}
assert.deepEqual(m.validatedParamPoints({clear:true},30,60),{ok:true,points:[]})
assert.deepEqual(m.validatedParamPoints({pointsSec:[[1.5,1,'easeOut'],[0,0]]},30,60).points,
  [{frame:0,value:0},{frame:45,value:1,ease:'easeOut'}])
// Re-check provenance after editing, project round trips and possible partial native calls.
const asReview = {skill:a.skill,style:a.style,mode:'review'}
for(const mutate of [
  (p,c)=>{c.startFrame++}, (p,c)=>{c.opacity=0}, (p,c)=>{c.assetId='detail'},
  (p,c)=>{c.outFrame-=5}, (p,c)=>{c.inFrame=5}, (p,c)=>{c.hasAudio=false},
  (p,c)=>{p.assets=p.assets.filter(v=>v.id!==c.assetId)},
  (p,c)=>{tl(p).tracks.find(t=>t.id===c.trackId).muted=true},
  (p,c)=>{tl(p).clips.find(k=>k.hasAudio&&!k.hasVideo).volume=0}
]){
  const p=json(first.project)
  mutate(p,tl(p).clips.find(k=>k.id==='host'))
  fail(p,asReview)
  const selection={craft:m.recipeFor(a.skill,a.style)}
  assert.ok(m.styleExportBlock(selection,[],p))
  assert.ok(m.styleExportBlock(selection,[],p))
}
// Blank time can hide under a continuous grade or caption. Existing B-roll on a
// different video lane fills a gap even if its audio is muted or FX are hidden.
const gap = json(original)
const gt = tl(gap)
gt.clips[0].outFrame = 240
gt.clips.push(clip('host2','V1','voice',720,{startFrame:420,inFrame:420}))
const simple = {skill:a.skill,style:a.style,mode:'apply',autoMaterials:false,title:'实验',ending:'观察',clipId:undefined}
const missing = run(gap,simple)
assert.ok(!missing.project && missing.result.issues.some(m => m.includes('8.00–14.00')),JSON.stringify(missing.result))
gt.tracks.push({...m.createTrack('video','V2'),id:'V2',muted:true,fxHidden:true})
gt.clips.push(clip('cutaway','V2','detail',180,{startFrame:240,hasAudio:false}))
const fixed=ok(gap,simple)
const broken=json(fixed.project)
tl(broken).clips.find(c=>c.id==='cutaway').hidden=true
fail(broken,asReview)
assert.ok(m.styleExportBlock({craft:m.recipeFor(a.skill,a.style)},[],broken))
const shortGap=json(gap)
tl(shortGap).clips[2].outFrame-=8
ok(shortGap,simple)
const solo=json(fixed.project)
tl(solo).tracks[0].solo=true
ok(solo,asReview)
tl(solo).tracks.find(t=>t.id==='V1').solo=true
fail(solo,asReview)
const mutedVideo=json(original)
tl(mutedVideo).tracks.find(t=>t.id==='V1').muted=true
const mutedEdit=ok(mutedVideo,simple)
ok(mutedEdit.project,asReview)
const audioBed=json(original)
tl(audioBed).clips=[clip('speech','V1','song',720,{hasVideo:false})]
fail(audioBed,simple)
tl(audioBed).tracks.push({...m.createTrack('video','V2'),id:'V2'})
tl(audioBed).clips.push(clip('shot','V2','detail',720,{hasAudio:false}))
ok(audioBed,{...simple,clipId:'speech'})
// Default add_subtitle creates a caption asset without clip.subtitle overrides.
const chatting = json(original)
const cap = clip('cue',tl(chatting).tracks.find(t=>t.kind==='subtitle').id,'cap',90,{hasAudio:false})
const capAsset = {...asset('cap','subtitle'),name:'衣服给谁穿',hasAudio:false}
tl(chatting).tracks.unshift({...m.createTrack('video','V2'),id:'V2'})
const still = clip('reply','V2','still',35,{startFrame:100,hasAudio:false})
chatting.assets.push(capAsset)
tl(chatting).clips.push(cap,still)
const dialogue = () => ok(chatting,{skill:'koubo-wechat-chat',style:'light',...cueArgs}).result.nativePlan
assert.equal(dialogue().state,'draft')
cap.hidden=true
assert.equal(dialogue().state,'needsInput')
cap.hidden=false
capAsset.name='   '
assert.equal(dialogue().state,'needsInput')
capAsset.name='衣服给谁穿'
still.opacity=0
assert.equal(dialogue().state,'needsInput')
still.opacity=1
still.startFrame=800
assert.equal(dialogue().state,'needsInput')
still.startFrame=100
assert.equal(dialogue().state,'draft')
// The same selection must give the correct subject and background slots.
const opener = (skill,style,extra={}) => ok(original,{skill,style,...cueArgs,...extra}).result.nativePlan
const visual = opener('koubo-visual-edit','pip',{
  materials:[{assetId:'detail',atSec:4,lengthSec:1.2},{assetId:'closeup',atSec:12,lengthSec:3.3}]
})
assert.equal(visual.state,'draft')
assert.equal(visual.args.items.length,1)
assert.equal(visual.args.items[0].startSec,12)
assert.ok(visual.warnings.some(w=>w.includes('短镜头')))
const tooShort=opener('koubo-visual-edit','pip',{materials:[{assetId:'detail',atSec:4,lengthSec:1}]})
assert.equal(tooShort.state,'needsInput')
const reel = opener('koubo-reel-style','scrapbook')
const reelImages = reel.args.shots.flatMap(s=>s.items).filter(i=>i.kind==='sticker')
assert.deepEqual(reelImages.map(x=>reel.args.assets[x.asset]), ['detail','closeup'])
assert.equal(m.joinSpeech(['Don',"'t",'ask']),"Don't ask")
const rapid=[
  {text:"Don't",at:0,end:0.04,phrase:0,emph:1},
  {text:'ask',at:0.04,end:0.35,phrase:0,emph:2},
  {text:'again',at:0.35,end:0.72,phrase:0,emph:0}
]
const grouped=m.groupFastWords(rapid,0.16)
assert.equal(grouped[0].text,"Don't ask")
assert.equal(grouped[0].at,rapid[0].at)
assert.equal(grouped[0].emph,2)
assert.equal(grouped.at(-1).end,rapid.at(-1).end)
const other=m.groupFastWords([rapid[0],{...rapid[1],phrase:1}],0.16)
assert.equal(other.length,2)
const checking={plan:s=>s,layoutReport:s=>s.units.length>1?[{word:0,block:true}]:[]}
assert.equal(m.fitKineticLayout(checking,{},rapid,720,1280,false).units.length,3)
assert.equal(m.fitKineticLayout(checking,{},rapid,720,1280,true).blocks.length,0)
assert.equal(m.fitKineticLayout(checking,{},other,720,1280,true).blocks.length,1)
assert.equal(rapid[0].end,0.04)
// Exercise the renderer itself, including the z-camera and the actual word boxes.
// The same inputs must keep their order and framing after saving the fitted words.
const kineticWindow = {}
const engineCode = readFileSync(resolve(desktop, 'resources/mg/kit/kinetic.js'), 'utf8')
new Function('window', 'document', 'Image', 'MG', engineCode)(kineticWindow, undefined, undefined, undefined)
const kinetic = kineticWindow.MGKinetic
const fastTalk = [
  ['Your product', 0.067], ['is everything', 0.4], ['You need', 1.133],
  ['to make', 1.367], ['something', 1.667], ["that's", 2.133], ['going', 2.5],
  ['to sell', 2.833], ['in your', 3.233], ['niche', 3.533]
].map(([text, at], i, a) => ({ text, at, end: a[i + 1]?.[1] ?? 4.033, emph: i === 1 ? 2 : 1, phrase: 0 }))
for (const [width, height] of [[1280, 720], [720, 1280]]) {
  for (const style of ['fisheye', 'tunnel']) {
    const spec = { style, width, height, seed: 34496 }
    const fitted = m.fitKineticLayout(kinetic, spec, fastTalk, width, height, true)
    assert.deepEqual(fitted.blocks, [], style + ' landed with an overlap or crop')
    assert.equal(m.joinSpeech(fitted.units.map(w => w.text)), m.joinSpeech(fastTalk.map(w => w.text)))
    const saved = kinetic.plan({ ...spec, units: JSON.parse(JSON.stringify(fitted.units)) })
    assert.deepEqual(kinetic.layoutReport(saved).filter(x => x.block), [])
    if (style === 'tunnel') {
      assert.deepEqual(saved.keys.map(k => k.word), saved.words.map(w => w.i))
      assert.ok(saved.keys.every((k, i, a) => !a[i + 1] || k.at + k.dur <= a[i + 1].at))
    }
  }
}
// A new top-level production is intentional for the ball series. A user
// switching tabs mid-call must still never attribute one timeline to another.
const newParent = json(original)
const parent = { ...json(tl(original)), id:'ball-a', name:'课堂', clips:[clip('scene-shot','V1','detail',225)] }
newParent.timelines.push(parent)
newParent.activeTimelineId=parent.id
const gain=JSON.stringify({ok:true,timelineId:parent.id})
const ballTool='make_glasses_ball_style1'
for (const [args, result] of [[{},'{"ok":true}'],[{},'{"ok":true,"timelineId":"tl"}'],[{dryRun:true},gain]]) {
  assert.equal(m.recordNative(original,newParent,ballTool,args,result),newParent)
}
const attached=m.recordNative(original,newParent,ballTool,{},gain)
assert.equal(tl(attached).filmSources.length,1)
assert.equal(tl(attached).filmSources[0].clips[0].id,'scene-shot')
assert.deepEqual(tl(original).filmSources,attached.timelines[0].filmSources)
const nest={...newParent,activeTimelineId:'tl2'}
const nested=m.recordNative(original,nest,ballTool,{},gain)
assert.equal(nested.activeTimelineId,'tl2')
assert.equal(nested.timelines.find(t=>t.id===parent.id).filmSources.length,1)
assert.equal(m.recordNative(original,newParent,'make_book_intro',{},gain),newParent)
const madeBall=ok(attached,{skill:'glasses-ball',style:'style1',title:'老师来了',ending:'再试一次'}).result
assert.equal(madeBall.nativePlan.state,'placed')
assert.equal(madeBall.shots.at(-1).endSec,7.5)
const two=json(original)
tl(two).clips=[clip('a','V1','voice',210),clip('b','V1','voice',510,{startFrame:210,inFrame:210,outFrame:720})]
const matteAsk=style=>ok(two,{...cueArgs,skill:'koubo-matte-preroll',style}).result.nativePlan
assert.equal(matteAsk('out').args.clipId,'a')
assert.equal(matteAsk('out').args.atSec,7)
assert.equal(matteAsk('hard').args.clipId,'b')
assert.equal(matteAsk('window').args.shape,'roundrect')
assert.equal(matteAsk('window').args.box.length,4)
tl(two).clips[1].startFrame+=12
assert.equal(matteAsk('out').state,'needsInput')
const match=needs('koubo-matte-preroll','lock',cueArgs).nativePlan
assert.deepEqual(match.args.switchSec,[4,12])
assert.equal(m.hasGsTerm('friends are afraid','AI'),false)
assert.equal(m.hasGsTerm('剪辑 AI 工具','ai'),true)
assert.equal(m.hasGsTerm('AI剪辑风格','ai'),true)
assert.equal(m.hasGsTerm('找一张图片','图片'),true)
assert.deepEqual(m.quoteParts('Your product is everything. In other words…'),
  {headline:'Your product',focus:'is everything',tail:''})
const q=m.quoteParts('旧衣服为什么会起球？')
assert.equal(q.headline+q.focus+q.tail,'旧衣服为什么会起球')
const glass = opener('koubo-glass','gl-star')
assert.equal(glass.state,'needsInput')
assert.ok(glass.missing.some(t=>t.includes('personIds')))
const withPortrait = opener('koubo-glass','gl-star',{personIds:['still']})
assert.equal(withPortrait.state,'draft')
assert.deepEqual(withPortrait.args.person,{asset:'still'})
assert.equal(opener('koubo-glass','gl-star',{personIds:['song']}).state,'needsInput')
const flip = opener('koubo-porcelain','pc-flip',{personIds:['still','wide']})
assert.equal(flip.state,'draft')
assert.deepEqual(flip.args.person,['still','wide'])
assert.equal(opener('koubo-porcelain','pc-flip',{personIds:['still','still']}).state,'needsInput')
assert.equal(opener('koubo-porcelain','pc-flip').state,'needsInput')
const before = tl(first.project)
const movedClips = new Set(before.clips.map(c=>c.id))
const lead = m.shiftFilmEdits(before,0,60,movedClips)
const shifted = json(first.project)
tl(shifted).filmEdits=lead
for(const clip of tl(shifted).clips)clip.startFrame+=60
ok(shifted,asReview)
assert.equal(lead[0].shots[0].frame,60)
assert.equal(m.shiftFilmEdits(before,1,60,movedClips)[0],before.filmEdits[0])
assert.equal(m.shiftFilmEdits(before,0,60,new Set())[0],before.filmEdits[0])
assert.equal(m.scenePlacementResult({ok:true},{ok:false,message:'轨道已锁定'}).ok,false)
assert.equal(m.scenePlacementResult({ok:true},{ok:true,clipId:'placed'}).ok,true)
const listArgs={...a,skill:'koubo-wanggan',style:'list-typer',
  list:[{label:'水珠',note:'Drops',assetId:'still'},{label:'雨后',note:'After rain',assetId:'wide'}]}
const lsEdit=ok(original,listArgs)
const lp=tl(lsEdit.project).clips.find(c=>c.effect?.id==='fx-list-typer').effect.params
assert.equal(lp.notes,'Drops|After rain')
assert.equal(lp.img,'fixture/still')
assert.equal(lp.img2,'fixture/wide')
assert.ok(lp.photoRows)
fail(original,{...listArgs,list:[{label:'未拆，清单'},{label:'第二行'}]})
const partial=json(original)
partial.assets.push(asset('evidence'))
tl(partial).tracks.unshift({...m.createTrack('video','示例'),id:'evidence-track'})
tl(partial).clips.push(clip('shot','evidence-track','evidence',80,{hasAudio:false}))
const marks={items:[{technique:'broll'},{technique:'split'}]}
const partialRaw=JSON.stringify({ok:true,结果:[
  {technique:'broll',ok:true,clipIds:['shot']},{technique:'split',ok:false}
]})
const matched=m.recordNative(original,partial,'apply_visual_edit',marks,partialRaw)
assert.deepEqual(tl(matched).filmSources.map(x=>x.style),['broll'])
assert.deepEqual(tl(matched).filmSources[0].clips,[{id:'shot',assetId:'evidence'}])
assert.equal(m.recordNative(original,partial,'apply_visual_edit',marks,JSON.stringify({ok:true})),partial)
const wrong={...partial,activeTimelineId:'tl2'}
assert.equal(m.recordNative(original,wrong,'apply_visual_edit',marks,partialRaw),wrong)
const message=JSON.stringify({ok:true,sceneId:'test-id',版本:1,模板:{name:'fin-count-up',contentReady:false}})
m.recordNative(original,original,'write_mg_scene',{template:'fin-count-up',params:{label:'换个标题'}},message)
assert.equal(m.recordNative(original,partial,'render_mg_scene',{sceneId:'test-id'},
  JSON.stringify({ok:true,assetId:'evidence',sceneId:'test-id',版本:1})),partial)
assert.equal(m.joinSpeech(['Your','product','is','everything','.']),'Your product is everything.')
assert.equal(m.joinSpeech(['水','的','密度','。']),'水的密度。')
assert.equal(m.joinSpeech(['I',"'m",'here','.']),"I'm here.")
assert.equal(m.joinSpeech(['3','.','14']),'3.14')
const demoAssets=JSON.parse(readFileSync(resolve(desktop,'resources/mg/examples/index.json'),'utf8'))
let checkedTemplates=0
for(const key of ['koubo-mg-video','history-doc','finance-doc']){
  for(const opt of m.optionsOf(key)){
    const template=m.recipeFor(key,opt.id).signature.params.template
    const originalTemplate=demoAssets.find(item=>item.name===template)
    assert.ok(originalTemplate,'missing real template '+template)
    const fields=m.contentFields(template)
    assert.ok(fields?.length)
    for(const prop of fields) assert.ok(Object.hasOwn(originalTemplate.params,prop),template+' has no '+prop)
    const notes=m.checkSceneContent(template,originalTemplate.params,originalTemplate.params)
    assert.ok(notes.length>0,'sample must not pass as a real edit '+template)
    checkedTemplates++
  }
}
assert.equal(checkedTemplates,25)
const letters={measureText:t=>({width:Array.from(t).length})}
assert.deepEqual(m.composedLines(letters,'听听不同的声音',5),['听听','不同的声音'])
assert.deepEqual(m.composedLines(letters,'A test film',6),['A test','film'])
assert.deepEqual(m.composedLines(letters,'主标题\n第二行',5),['主标题','第二行'])
assert.ok(m.checkSceneContent('look-isometric',{},{title:'社区',cards:[{label:'小镇',value:1}]}).length)
assert.deepEqual(m.checkSceneContent('look-flat-vector',{},{title:'流向',steps:['吸水','输送','利用','散失']}),[])
assert.ok(m.checkSceneContent('look-hud',{},{target:'观测',storm:{eye:[310,21],track:[]},telemetry:[2],lockInfo:'路线'}).length)
assert.deepEqual(m.reusedExamples('look-bauhaus',{title:'构成',subtitle:'几何',note:'演示'},{title:'测试',subtitle:'演示',note:'演示'}),['note'])
const events={title:'进程',events:[{year:5,label:'初创'},{year:8,label:'发展'}]}
assert.deepEqual(m.checkSceneContent('diagram-timeline',{},events),[])
assert.ok(m.checkSceneContent('diagram-timeline',{},{...events,events:events.events.slice().reverse()}).length)
const chart={title:'样本',years:[2023,2024],unit:'组',series:{a:[1,2],b:[2,3]}}
assert.deepEqual(m.checkSceneContent('chart-bar-race',{},chart),[])
assert.ok(m.checkSceneContent('chart-bar-race',{},{...chart,years:[2024,2024]}).length)
assert.ok(m.checkSceneContent('chart-bar-race',{},{...chart,years:[2024,2023]}).length)
assert.ok(m.checkSceneContent('chart-bar-race',{},{...chart,years:[2020]}).length)
assert.ok(m.checkSceneContent('globe-flight',{},{title:'示例',from:{name:'a',lon:500,lat:20},to:{name:'b',lon:-70,lat:0}}).length)
for(const [W,H] of [[1080,1920],[720,1520],[1920,1080],[1080,1080]]){
  const v=W/H<.8
  const card=m.pickTemplates([{kind:'sentence',hostAspect:16/9,brief:true},
    {kind:'media',aspect:16/9},{kind:'media',aspect:16/9}],v?'portrait':'land',W,H,'fashion')
  assert.equal(card[1],card[2])
  if(v)assert.ok(!card[0].includes('tall'))
  const media=m.stateGeom(W,H,{k:'media',tp:card[1],tx:'产品'})
  const mt=m.motionGeom(W,H,{ly:'mix-l-br'})
  if(v) {
    assert.ok(media.a.y+media.a.h <= media.sub.y && media.sub.y+media.sub.h <= media.face.y)
    assert.ok(mt.slots[0].y+mt.slots[0].h<=mt.sub.y && mt.sub.y+mt.sub.h<=mt.host.y)
    assert.ok(media.b && media.b.x+media.b.w<media.face.x)
  }
  const frames={v:1,s:[{t:0,k:'media',tx:'对象',tp:card[1],ly:'mix-l-br',m:'a'},{t:3,k:'media',tx:'证据',tp:card[2],ly:'mix-l-br',m:'b'}]}
  for(const render of [m.motionFrameAt,m.talkCardFrameAt]){
    const p=render(W,H,frames,3.14,.48)
    assert.ok(p.mediaMix>0 && p.mediaMix<1,'missing crossfade at '+W+'x'+H)
  }
}
const hostRows = m.optionsOf('character-host')
const avatarRows = hostRows.filter(row => row.id.startsWith('avatar-'))
const media = resolve(base,'../assets/avatar-hosts')
const hosted = readdirSync(media,{withFileTypes:true}).filter(entry=>entry.isDirectory()).map(entry=>entry.name)
assert.equal(new Set(m.AVATAR_ORDER).size,m.AVATAR_ORDER.length)
assert.deepEqual(new Set(hosted),new Set(m.AVATAR_ORDER),'Every 2D host needs a dedicated preview')
assert.deepEqual(avatarRows.map(row=>row.id),m.AVATAR_ORDER.map(id=>'avatar-'+id))
assert.equal(m.AVATAR_ORDER[0],'cartoon-boy')
assert.equal(new Set(avatarRows.map(row=>row.name)).size,hosted.length)
for(const row of avatarRows){
 const id = row.id.slice(7)
 const source = JSON.parse(readFileSync(resolve(media,id,'meta.json'),'utf8'))
 assert.equal(source.id,id)
 assert.equal(row.name,source.label)
 assert.equal(row.desc,source.desc)
 assert.equal(row.hint,'make_avatar_host character: '+id)
 assert.equal(row.group,'二维头像主播')
 assert.ok(readFileSync(resolve(media,id,'atlas.png')).length>1024)
 const chosen=cases.find(q=>q.skill==='character-host'&&q.style===row.id)
 assert.equal(chosen.tool,'make_avatar_host')
 assert.equal(chosen.params.character,id)
 assert.equal(m.optionsOf('character-host').filter(item=>item.id===row.id).length,1)
}
// The sound marks have round ends. Check the stroke radius and the content slot, including peak levels.
for(const [W,H] of [[1280,720],[720,1280],[600,600],[540,1140],[375,664],[1920,810]]) {
 for(const shape of ['circle','rect'])for(const layout of ['center','embed','overlay']){
  for(const corner of ['bottom-left','bottom-right','top-left','top-right']){
   for(const size of [.08,.54,.7,.9])for(const side of [-1,1]){
    const place = m.placeAvatar(W,H,shape,layout,{size,corner,side: W>=H ? (corner.endsWith('left')?'left':'right') : (corner.startsWith('top')?'top':'bottom')})
    const s = place.slot
    for(const t of [0,.35,1.7,2.5,3.1])for(const level of [0,.5,1]){
     const { width, rays } = m.avatarBurst(W,H,place,side,level,t,2)
     assert.equal(rays.length,3)
     const r=width/2
     for(const ray of rays){
      const info=()=>JSON.stringify({W,H,shape,layout,corner,size,side,ray,r,t,level,s})
      assert.ok(Math.hypot(ray.endX-ray.x,ray.endY-ray.y)>0.5,info())
      for(const [x,y] of [[ray.x,ray.y],[ray.endX,ray.endY]]){
       assert.ok(x>r&&x<W-r&&y>r&&y<H-r,info())
       assert.ok(!s||x+r<s.x||x-r>s.x+s.w||y+r<s.y||y-r>s.y+s.h,info())
      }
     }
    }
   }
  }
 }
}
assert.deepEqual(m.optionsOf('koubo-gsmotion').map(option => option.id), ['bluepaper', 'lightlab', 'press', 'future'])
assert.equal(full,639+hosted.length)
assert.equal(local,full)
assert.equal(utilities,78)
assert.ok(focuses>0)
const report=process.argv.find(s => s.startsWith('--report='))?.slice(9)
if(report)writeFileSync(resolve(report),JSON.stringify({full,local,utilities,direct,nativeContracts,checkedTemplates,cases},null,2))
console.log(JSON.stringify({ok:true,skills:Object.keys(m.films).length,full,local,utilities,direct,nativeContracts,focuses,checkedTemplates}))
