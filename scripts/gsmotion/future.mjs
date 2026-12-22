/** Rebuild the editable source of the first package. No code is shipped in a .GSmotion file. */
import { mkdirSync, writeFileSync, copyFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../docs/GSmotion-1.0/未来科技/', import.meta.url))
const save = (rel, obj) => {
  mkdirSync(dirname(join(root, rel)), {recursive:true})
  writeFileSync(join(root, rel), typeof obj === 'string' ? obj : JSON.stringify(obj,null,2) + '\n')
}
const preview = process.argv.includes('--preview') || existsSync(join(root,'Preview/demo.webm'))
if (process.argv.includes('--preview')) {
  const assets = join(root, '../../../../素材/技能预览')
  mkdirSync(join(root, 'Preview'), { recursive:true })
  for (const [file, ext] of [['cover','jpg'],['demo','webm']]) {
    copyFileSync(join(assets, 'koubo-gsmotion--future.' + ext), join(root, 'Preview',file + '.' + ext))
  }
}
save('manifest.json',{
  format:'GSmotion',formatVersion:'1.0.0',type:'style',id:'com.jianjigaoshou.tech.future',
  name:'未来科技',version:'1.0.0',author:'剪辑高手 · 风格实验室',
  description:'把口播重点编成动态数据卡、分类标记和聚焦提示。', tags:['知识口播','数字','科技','商业'],
  languages:['zh-CN','en'],aspectRatios:['16:9','9:16','4:5','1:1'],
  entry:{rules:'AI/rules.json',theme:'Design/theme.json',scenes:'Scenes/scenes.json'},
  ...(preview ? {preview:{cover:'Preview/cover.jpg',video:'Preview/demo.webm'}}:{}),
  license:'见 License/license.txt，示例预览素材仅供内部验收。',permissions:[],dependencies:[]
})
save('Design/theme.json',{accent:'#57F4DB',ink:'#071625',paper:'#F5FAFC',signal:'#DBFF65',
  captions:{enabled:true,color:'$paper',background:'$ink',opacity:0.89,scale:0.82,y:0.885}})
const rule = (id,scene,label,when,duration,keywords,limit) => ({id,scene,label,when,duration,keywords,limit})
save('AI/rules.json',{interval:0.08,maxShots:96,minDuration:0.5,rules:[
  rule('opening','launch','KEY IDEA','first',1.73,undefined,1),
  rule('metric','metric','DATA','number',2.2),
  rule('ask','probe','QUESTION','question',2.5),
  rule('niche','target','MARKET','keywords',1.12,['niche','市场','赛道','定位']),
  rule('category','tag','CATEGORY','keywords',0.72,['athletic wear','street wear','religious wear','品类','类别','系列','种类']),
  rule('audience','target','AUDIENCE','keywords',1.94,['specific person','consumer','customer','audience','用户','受众','客户','消费者','人群']),
  rule('technology','tag','TECH','keywords',1.95,['model','compute','robot','algorithm','software','AI','模型','算力','智能','算法','软件','数据']),
  rule('conclusion','summary','TAKEAWAY','keywords',2.05,['matters','does not matter','in short','结论','关键','最后','总结','因此']),
  rule('outro','summary','RECAP','last',2.6,undefined,1),
  rule('context','note','NOTE','always',1.76)
]})
const ink='$ink', mint='$accent', paper='$paper', lime='$signal'
const anim=(preset,at=0,dur=.19,dist)=>({preset,at,dur,dist})
const at=(preset,delay=0,dur=.19)=>({enter:anim(preset,delay,dur,.03),exit:{preset:'fade',dur:.1}})
const rect=(id,x,y,w,h,fill,extra={})=>({id,type:'rect',x,y,w,h,fill,...at('wipeRight'),...extra})
const txt=(id,text,x,y,size,maxWidth,fill=paper,extra={})=>({id,type:'text',text,x,y,size,maxWidth,fill,align:'left',weight:700,...at('fadeUp',.08),...extra})
const dot=(id,x,y,d,fill,extra={})=>({id,type:'ellipse',x,y,w:d,h:d*16/9,fill,...at('pop'),...extra})
const wire=(id,x,y,w,h,points,stroke=mint,extra={})=>({id,type:'polyline',x,y,w,h,points,stroke,strokeWidth:.003,...at('draw',.08,.32),...extra})
const sound=(sfx,gain=-17,pitch=0)=>[{sfx,gain,pitch,at:0.04}]
const badge=(y)=>[
  rect('badge',.081,y,.053,.041,mint,{radius:.005}),
  txt('num','{{index}}',.081,y,.026,.047,ink,{align:'center',weight:900}),
  txt('label','{{label}}',.12,y,.026,.164,mint,{letterSpacing:.1})
]
const tag = [
  rect('rail',.5,.735,.387,.103,ink,{radius:.012,opacity:.96}),
  rect('tab',.346,.735,.075,.101,lime,{radius:.01}),
  txt('no','{{ordinal}}',.346,.735,.048,.053,ink,{align:'center',weight:900}),
  txt('term','{{focus}}',.403,.733,.054,.264,paper,{...at('fadeLeft',.07,.17)}),
  rect('mark',.681,.735,.003,.051,mint,{...at('fade',.14)}),
  rect('marktwo',.674,.735,.0015,.051,mint,{...at('fade',.08)})
]
const launch = [
  rect('body',.193,.559,.308,.354,ink,{opacity:.94,radius:.018,...at('fadeUp')}),
  rect('top',.193,.384,.283,.0035,mint,{glow:.009}),
  ...badge(.448),
  txt('head','{{cue}}',.193,.565,.048,.274,paper,{align:'center',weight:800,wrap:15,...at('fadeUp',.12,.27)}),
  rect('rule',.194,.653,.275,.002,paper,{opacity:.23}),
  ...Array.from({length:8},(_,i)=>rect('pulse'+i,.059+i*.012,.688,.006,[.012,.019,.033,.022,.014,.026,.017,.01][i],i===2?lime:mint,{...at('pop',.12+.045*i,.21)})),
  wire('arrow',.308,.687,.03,.025,[[0,.5],[1,.5],[.71,0],[1,.5],[.71,1]],lime)
]
const target = [
  rect('body',.81,.573,.294,.282,ink,{opacity:.94,radius:.018,...at('fadeLeft')}),
  ...[0,1,2].map(i=>dot('ring'+i,.726,.561,.092-i*.026,i%2?ink:mint,{opacity:i===0?.25:.95,...at('zoomIn',i*.04,.3)})),
  dot('inner',.726,.561,.034,ink),dot('core',.726,.561,.011,lime,{glow:.012,...at('pop',.22)}),
  rect('v',.726,.561,.001,.206,mint,{opacity:.5}),rect('h',.726,.561,.114,.002,mint,{opacity:.5}),
  txt('tag','{{label}}',.796,.497,.025,.142,mint,{letterSpacing:.08}),
  txt('focus','{{focus}}',.796,.572,.047,.143,paper,{weight:800,...at('fadeLeft',.16)}),
  wire('pin',.861,.659,.132,.026,[[0,.5],[.74,.5],[.81,0],[1,0]],mint),
  dot('point',.927,.646,.006,lime)
]
const metric = [
  rect('body',.182,.535,.278,.364,ink,{radius:.012,opacity:.96}),
  ...badge(.412),
  txt('stat','{{focus}}',.055,.543,.089,.25,lime,{weight:900,...at('zoomIn',.08,.22)}),
  txt('source','{{cue}}',.057,.659,.031,.243,paper,{...at('fade',.14)}),
  rect('line',.312,.527,.002,.27,mint)
]
const probe = [
  rect('bar',.5,.704,.674,.148,ink,{radius:.014}),
  dot('disc',.205,.704,.061,lime),
  txt('question','?',.205,.702,.068,.046,ink,{align:'center',weight:900}),
  txt('words','{{cue}}',.256,.702,.052,.552,paper),
  wire('bracket',.831,.704,.023,.146,[[0,0],[1,0],[1,1],[0,1]],mint)
]
const summary = [
  rect('body',.5,.697,.656,.145,mint,{radius:.008}),
  rect('cut',.207,.697,.068,.145,ink),
  wire('check',.207,.697,.035,.05,[[0,.47],[.37,1],[1,0]],lime,{strokeWidth:.007}),
  txt('quote','{{cue}}',.532,.696,.04,.55,ink,{align:'center',weight:800,wrap:26})
]
const note = [
  rect('body',.197,.595,.308,.203,ink,{opacity:.92,radius:.011}),
  rect('tick',.044,.595,.004,.159,lime),
  txt('label','{{label}}  /  {{index}}',.063,.547,.025,.26,mint,{letterSpacing:.095}),
  txt('words','{{cue}}',.062,.623,.037,.268,paper,{wrap:20})
]
function scene(id,name,layers,sounds) {
  // Vertical composition gets a dedicated top strip to keep the centre of the portrait clear.
  const item = layers.find(l=>l.type==='text'&&['head','term','focus','stat','words','quote'].includes(l.id))
  const strip = [
    rect('panel',.5,.171,.886,.152,ink,{radius:.025,opacity:.94}),
    rect('tick',.084,.17,.008,.11,id==='metric'?lime:mint),
    txt('label','{{index}}   /   {{label}}',.13,.134,.03,.73,mint,{letterSpacing:.08}),
    txt('headline',item.text,.13,.192,id==='metric'?.087:.059,.766,id==='metric'?lime:paper,{weight:800}),
    wire('pin',.87,.137,.046,.016,[[0,0],[.5,1],[1,0]],lime,{strokeWidth:.005})
  ]
  const portrait = ({
    launch:[...strip,...Array.from({length:6},(_,i)=>rect('pulse'+i,.71+i*.02,.134,.009,[.01,.017,.023,.014,.01,.017][i],i===2?lime:mint,{...at('pop',.08+.035*i)}))],
    target:[rect('body',.5,.17,.83,.139,ink,{radius:.023,opacity:.94}),
      ...[.128,.11,.076,.06,.025].map((w,i)=>rect('ring'+i,.207,.17,w,w*.675,[mint,ink,mint,ink,lime][i],{radius:.08,...at('zoomIn',i*.032)})),
      txt('label','{{label}}',.326,.139,.028,.53,mint,{letterSpacing:.09}),
      txt('focus','{{focus}}',.326,.189,.057,.544,paper,{weight:800})],
    tag:[rect('label',.5,.161,.763,.091,ink,{radius:.01}),
      rect('tab',.195,.161,.151,.091,lime,{radius:.01}),txt('num','{{ordinal}}',.195,.161,.065,.125,ink,{align:'center'}),
      txt('term','{{focus}}',.302,.161,.058,.547,paper,{...at('fadeLeft',.07)})],
    metric:[...strip.slice(0,4), ...Array.from({length:5},(_,i)=>rect('hash'+i,.77+i*.023,.13,.008,.018,i===4?lime:mint,{...at('fade',.1+i*.036)}))],
    probe:[rect('bar',.5,.165,.872,.119,ink,{radius:.02}),txt('ask','?',.154,.164,.094,.09,lime,{align:'center',weight:900,...at('pop')}),
      txt('words','{{cue}}',.24,.165,.05,.646,paper,{wrap:20}),
      wire('bracket',.922,.165,.025,.119,[[0,0],[1,0],[1,1],[0,1]],mint)],
    summary:[rect('body',.5,.172,.882,.11,mint,{radius:.014}),rect('cut',.14,.172,.16,.11,ink),
      wire('check',.139,.172,.074,.037,[[0,.47],[.37,1],[1,0]],lime,{strokeWidth:.009}),
      txt('quote','{{cue}}',.575,.172,.047,.655,ink,{align:'center',weight:800,wrap:20})],
    note:strip
  })[id]
  return {id,name,layers,portrait,sounds}
}
save('Scenes/scenes.json',[
  scene('launch','起始信号',launch,sound('whoosh-soft')),
  scene('target','目标定位',target,sound('click',-16,3)),
  scene('tag','分类标签',tag,sound('click',-20,6)),
  scene('metric','数字读数',metric,sound('pop',-17)),
  scene('probe','问题聚焦',probe,sound('swipe',-18)),
  scene('summary','结论标记',summary,sound('click')),
  scene('note','侧边注解',note)
])
save('README.md','# 未来科技\n\n选择带逐词转录的口播片段，或直接使用已有字幕。先预演编排。可以调整主色、镜头间隔、音效和字幕。竖屏启用顶部信息带，横屏采用左右交替的侧卡和居中短标签。长句可用 picks 选取短关键词。复用本例时更换包 id 和版本，删除旧的预览及 preview 声明后重新生成。\n')
save('AI/director.md','# 导演说明\n\n开场交代核心，数字只展示原文。品类用短促的荧光标签，市场与人群用靶心定位。优先保留中间的表情和手势，下方留给同步字幕。普通分句保留呼吸。避免伪造曲线、图表或百分比。每个镜头都可以从原话追溯到对应分句。\n')
save('License/license.txt','原创布局、配色与编排规则用于剪辑高手风格包开发示例。预览所用第三方口播原片与原声权利归原权利人，仅供本地功能验收。对外分发前请替换为已获授权的样片并核对许可。\n')
