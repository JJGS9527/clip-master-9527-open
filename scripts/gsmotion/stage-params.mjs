import {buildSync} from 'esbuild'
import {writeFileSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {createRequire} from 'node:module'
const root=fileURLToPath(new URL('../../',import.meta.url)),require=createRequire(import.meta.url)
const task=join(root,'../临时文件/GSmotion-清爽入场')
const src=join(root,'docs/GSmotion-1.1/真话印社')
const theme=JSON.parse(readFileSync(join(src,'Design/theme.json')))
const scenes=JSON.parse(readFileSync(join(src,'Scenes/scenes.json'),'utf8').replace(/\$(accent|ink|paper|signal)/g,(_,k)=>theme[k]))
function check(){
 const blank=()=>{const c=document.createElement('canvas');c.width=336;c.height=189;return c.getContext('2d',{willReadFrequently:true})}
 const ctx=blank(),base=blank(),mask=blank()
 base.fillStyle='#555';base.fillRect(0,0,336,189)
 mask.fillRect(104,122,127,67);mask.fillRect(144,38,54,140)
 const pic=c=>({image:c.canvas,width:336,height:189})
 setLivePictures(new Map([['id:source',pic(base)],['id:matte',pic(mask)]]))
 return scenes.map(({id,stage})=>{
  const asset=stageAsset('id','test',180,stage,{source:'s',matte:'m',inSec:0,duration:6,face:[[0,.5,.43]],slots:[]})
  const values=Object.fromEntries(asset.ownParams.map(a=>[a.key,a.default]))
  for(const key in values)if(typeof values[key]==='string'&&values[key].includes('{{'))values[key]='30% Aa'
  const render=(p,v)=>{
   ctx.clearRect(0,0,336,189);ctx.save();asset.draw(ctx,p,336,189,v);ctx.restore()
   return new Uint32Array(ctx.getImageData(0,0,336,189).data.buffer)
  }
  const times=[.14,.21,.37,.5,.64,.76,.9,.06,.42,.81]
  const ref=times.map(p=>render(p,values))
  const dead=[]
  const conditional=[]
  for(const a of asset.ownParams){
    const cond=a.key==='maskSoft'&&values.maskLeft===0&&values.maskRight===0
    const baseValues=cond?{...values,maskLeft:.33}:values
    const before=cond?times.map(p=>render(p,baseValues)):ref
    if(cond)conditional.push(a.key)
    const vs=a.type==='range'?[a.min,a.max]:a.type==='text'?['AB']:a.type==='select'?['serif','mono']:['#12FFFF']
    if(!vs.some(v=>times.some((p,j)=>{
       const img=render(p,{...baseValues,[a.key]:v})
       return img.some((x,i)=>x!==before[j][i])
    })))dead.push(a.key)
  }
  return {id,checked:asset.ownParams.length,conditional,dead}
 })
}
writeFileSync(join(task,'stage-params.html'),'<html><script src="stage-params.js"></script></html>')
buildSync({stdin:{contents:`import {stageAsset} from './packages/preview-engine/src/gsStage'
import {setLivePictures} from './packages/preview-engine/src/motionImages'
const scenes=${JSON.stringify(scenes)}
window.check=${check.toString()}`,resolveDir:root},platform:'browser',bundle:true,outfile:join(task,'stage-params.js')})
const r=spawnSync(require('electron'),[join(root,'scripts/gsmotion/stage-params.cjs'),'--user-data-dir='+join(task,'stage-params-profile')],{windowsHide:true,stdio:'inherit'})
process.exitCode=r.status??2
