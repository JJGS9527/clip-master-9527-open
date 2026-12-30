// SPDX-License-Identifier: GPL-3.0-only
// Read only the public declarative registries. A live MCP snapshot is kept separately.
const fs=require('node:fs'),path=require('node:path'),mk=require('node:module').createRequire
const source=path.resolve(__dirname,'..'),desktop=path.join(source,'apps/desktop'),dest=path.join(source,'docs'),reg={}
fs.mkdirSync(dest,{recursive:true})
const {buildSync}=mk(path.join(source,'package.json'))('esbuild')
const dump=(key,items)=>{reg[key]=items}
function data(file,mode='full'){
 const absolute=path.join(source,file)
 let text=fs.readFileSync(absolute,'utf8')
 // Several registries import the same media helpers. Reuse Node's single package instance.
 const base={external:['mediabunny'],define:{'import.meta.url':JSON.stringify(require('node:url').pathToFileURL(absolute).href)},write:false,bundle:true,platform:'node',target:'node22',format:'cjs',tsconfig:path.join(desktop,'tsconfig.web.json'),logLevel:'silent'}
 if(mode==='trim')text=text.replace(/^import [^\n]+\n/,'').split('export function experimentalDefault')[0]
 if(mode==='panels')text=text.slice(text.indexOf('export const PANELS'),text.indexOf('export const DOCK'))
 let result=buildSync({...base,...(mode==='full'?{entryPoints:[absolute]}:{stdin:{contents:text,loader:'ts',resolveDir:path.dirname(absolute)}})})
 const mod={exports:{}}
 new Function('module','exports','require','__dirname','__filename',result.outputFiles[0].text)(mod,mod.exports,mk(absolute),path.dirname(absolute),absolute)
 return mod.exports
}
const r='apps/desktop/src/renderer/src/',s='apps/desktop/src/shared/'
for(const [label,file,key,mode] of [['panels',r+'layout/flexLayout.ts','PANEL_TITLES','panels'],['experimental',r+'lib/experimental.ts','EXPERIMENTAL_FEATURES','trim'],['commands',r+'lib/shortcuts/commands.ts','COMMANDS'],['categories',r+'lib/shortcuts/commands.ts','CATEGORIES'],['skills',r+'lib/agentSkills.ts','BUILTIN_SKILLS'],['tools',s+'agentChat.ts','AGENT_TOOLS'],['tts',s+'tts.ts','TTS_ENGINES'],['asr',s+'asr.ts','CLOUD_ASR_KINDS']]) {
 dump(label,data(file,mode)[key])
}

const a=data('packages/preview-engine/src/index.ts')
const rows=[],pool=[],look=new Map()
function field(def) {
  const key=JSON.stringify(def)
  if (!look.has(key)) {look.set(key,pool.length);pool.push(def)}
  return look.get(key)
}
const row=(kind,group,name,id,detail='',params=[],link='')=>{
  if(!name||!id)throw Error('Missing catalog label '+id)
  rows.push([kind,group,name,id,detail,params.map(field),link])
}
const labels=arr=>Object.fromEntries(arr.map(v=>[v.id,v.label]))
const basic={key:'抠像',crop:'裁剪与变形',color:'调色',filter:'滤镜',style:'风格化',mask:'遮罩',eb3:'多层版式'}
const sets=[
 ['MOTION','动效','选中画面后加到动效轨。拖动两端调整时长，在属性面板改文字、位移、缩放和素材。'],
 ['EFFECT','视频效果','叠到目标画面上方，在播放头覆盖的时段调节。检查作用层和预览，再决定是否延长。'],
 ['STICKER','贴纸','放在需要强调的位置。选中贴纸片段，调整大小、颜色和时长。'],
 ['TRANSITION','转场','作用在相邻画面交接处。把播放头放到切点，检查两边可用的素材长度。']
]
const faceUsage=JSON.parse(fs.readFileSync(path.join(dest,'reference','face-usage.json'),'utf8'))
const guides={MOTION:'motion',EFFECT:'effects',STICKER:'stickers',TRANSITION:'effects'}
for (const [prefix,label,note] of sets){
  const cats={...basic,...labels(a[prefix+'_CATEGORIES'])}
  for (const item of a[prefix+'_ASSETS']) {
    const params=prefix==='MOTION'?a.motionControls(item):item.params
    const group=cats[item.category]||item.category
    const isFace=item.category==='face'
    const link=isFace?'reference/face.md':'guide.md#'+guides[prefix]
    if(isFace&&!faceUsage[item.id])throw Error('Missing face usage: '+item.id)
    const usage=isFace?faceUsage[item.id]:item.note
    row(label,group,item.name,item.id,usage||note,params,link)
  }
}
for(const p of a.SUBTITLE_ANIM_PRESETS)row('字幕动画','字幕',p.label,p.id,'在字幕面板选择进场或出场动画。选中目标字幕轨，先试一小段再批量套用。',[],'guide.md#subtitles')
const cats=labels(reg.categories)
for(const c of reg.commands)row('快捷键',cats[c.category],c.label,c.id,'默认 '+(c.defaults.join(' / ')||'未绑定')+' · '+(c.hint||c.scope),[],'reference/shortcuts.md')
for(const s of reg.skills)row('通用技能','对话',s.name,s.slug,s.description,[],'skills.md')
for(const e of reg.experimental)row('实验功能',e.hidden?'已隐藏':(e.offByDefault?'需手动开启':'开发环境可用'),e.label,e.id,(e.hidden?'当前界面已隐藏。':'')+e.desc,[],'experiments.md')
for(const e of reg.tts){
  const disabled=e.kind==='unsupported', local=e.id==='local'
  const tag=local?'本地引擎':disabled?'预留入口':'云端接口'
  row('TTS',tag,e.label,e.id,e.note||('默认模型 '+e.model+(local?'。需要 audio.cpp 和所选模型。':'。需要自行配置相应服务。')),[],'reference/voice.md')
  if(!disabled)for (const m of e.models||[]) {
    const note=e.modelNotes?.[m.id]||'进入 TTS 面板，选择对应引擎和模型。可用参数以当前模型支持情况为准。'
    row('TTS',e.label,m.name||m.id,m.id,note,[],'reference/voice.md')
  }
}
for(const [id,title] of Object.entries(reg.panels)){
  const info=JSON.parse(fs.readFileSync(path.join(dest,'reference','panels.json'),'utf8'))[id]
  if(!info)throw Error('No panel guide for '+id)
  row('窗口',info[0],title,id,info[1],[],'guide.md#'+id.toLowerCase())
}
const tools=JSON.parse(fs.readFileSync(path.join(dest,'reference','mcp-index.json'),'utf8'))
for(const t of tools)row('MCP',t.group,t.name,t.name,t.description,t.params,'reference/mcp.md')
const counts={}
for(const r of rows)counts[r[0]]=(counts[r[0]]||0)+1
const version=JSON.parse(fs.readFileSync(path.join(source,'package.json'),'utf8')).version
const content='// Generated by npm run docs:catalog\nwindow.ClipMasterCatalog='+JSON.stringify({version,counts,rows,pool}).replaceAll('<','\\u003c')+'\n'
const file=path.join(dest,'catalog-data.js')
const page = path.join(dest, 'catalog.html')
if (fs.existsSync(page)) {
  const old = fs.readFileSync(page, 'utf8')
  const updated = old.replace(/搜索 [0-9,]+ 条记录/g, '搜索 ' + rows.length.toLocaleString('en-US') + ' 条记录')
  if (old !== updated) {
    if (process.argv.includes('--check')) throw Error('目录页需要更新，请先运行 npm run docs:catalog')
    fs.writeFileSync(page, updated)
  }
}
if (process.argv.includes('--check')) {
  if (fs.readFileSync(file,'utf8')!==content)throw Error('目录与注册表不一致，请先运行 npm run docs:catalog')
} else fs.writeFileSync(file,content)
console.log('目录',counts,'条目',rows.length,'去重参数定义',pool.length)

