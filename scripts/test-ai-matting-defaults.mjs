// SPDX-License-Identifier: GPL-3.0-only
// 本机不需要模型即可执行。覆盖 AI 入口、参数、边缘、人物定位、运动判定。
// node scripts/test-ai-matting-defaults.mjs
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = fileURLToPath(new URL('../',import.meta.url))
const {outputFiles} = await build({
  absWorkingDir:root,
  stdin:{resolveDir:root,contents:`
    export * from './apps/desktop/src/shared/matting'
    export { personPrompt } from './apps/desktop/src/shared/samModel'
    export { faceDecode, followFace } from './apps/desktop/src/shared/faceDetect'
    export { refineAlpha } from './apps/desktop/src/main/mattingRefine'
    export { frameChange } from './apps/desktop/src/main/sam/samVideo'
  `},bundle:true,write:false,platform:'node',format:'cjs',packages:'external'
})
const module={exports:{}}
Function('require','module','exports',outputFiles[0].text)(createRequire(import.meta.url),module,module.exports)
const {aiMattingPreferences:pref,resolveMattingRequest:resolve,isMattingEffectId,frameChange,faceDecode,followFace,
  personPrompt,mattingRefineFromParams,refineAlpha}=module.exports
const defaults={aiMethod:'custom',customQuality:'adaptive'}
for(const raw of [null,'{}','bad','null','{"mattingMethod":"unsupported"}'])assert.deepEqual(pref(()=>raw),defaults)
assert.deepEqual(pref(()=>{throw Error('storage not available')}),defaults)
const stored=pref(()=>JSON.stringify({mattingMethod:'modnet',customMattingQuality:'precise'}))
assert.deepEqual(stored,{aiMethod:'modnet',customQuality:'precise'})
for(const effectId of ['fx-auto-matte','fx-modnet','fx-birefnet']){
  const req={effectId}
  assert.equal(isMattingEffectId(effectId),true)
  assert.equal(resolve(req).aiMethod,'custom')
  assert.equal(resolve(req).effectId,'fx-auto-matte')
  const changed=resolve(req,stored)
  assert.equal(changed.aiMethod,'modnet')
  assert.equal(changed.customQuality,'precise')
  assert.deepEqual(resolve(changed,defaults),changed)
  assert.equal(resolve({...req,hints:{fg:[{points:[[0.2,0.3]]}]}},stored).aiMethod,'custom')
  assert.equal(resolve({...req,aiMethod:'birefnet'},stored).effectId,'fx-birefnet')
  if(effectId!=='fx-auto-matte')assert.equal(resolve({...req,explicitModel:true},defaults).effectId,effectId)
  assert.deepEqual(req,{effectId})
}
assert.equal(isMattingEffectId('fx-brush-matte'),false)
assert.equal(mattingRefineFromParams({}),undefined)
assert.deepEqual(mattingRefineFromParams({feather:29,choke:-30,hardness:1.1}),{feather:20,choke:-10,hardness:1})
const pixels=new Uint8Array(24*24*4).fill(58)
for(let i=0;i<24*24;i++)pixels[i*4+3]=i%24<9?0:i%24<12?93:255
for(const option of [{choke:-3},{choke:3},{hardness:1},{feather:5}]){
  const copy=pixels.slice()
  refineAlpha(copy,24,24,option)
  assert(copy.some((x,i)=>i%4===3&&x!==pixels[i]))
  assert(copy.every((x,i)=>i%4===3||x===pixels[i]))
}
const a=new Uint8Array(96*96),b=a.slice()
assert.equal(frameChange(a,b).move,false)
for(let y=0;y<8;y++)b.fill(100,y*96,y*96+8)
assert.equal(frameChange(a,b).move,true)
assert.equal(frameChange(a,b).cut,false)
assert.equal(frameChange(a,b.fill(90)).cut,true)
const faces=[{x:.4,y:.25,w:.2,h:.2,score:.95},{x:.1,y:.3,w:.03,h:.04,score:.95}]
const hints=personPrompt(faces)
assert.equal(hints.points[0].x,.5)
assert(hints.points.every(p=>p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1))
const out={cls_8:{data:[1]},obj_8:{data:[1]},bbox_8:{data:[2,2,0,0]},kps_8:{data:[1.8,2,2.2,2,0,0,0,0,0,0]}}
assert.deepEqual(faceDecode(out,32,32,1,32,.63,12,true)[0].eyes,[.5,.5])
assert.equal(faceDecode(out,32,32,1,32)[0].eyes,undefined)
const one={x:0,y:0,w:12,h:16,score:.85},other={...one,x:150}
assert.equal(followFace([other,one],one),one)
assert.equal(followFace([other],one),null)
console.log('PASS 一致的全局偏好、请求快照、手工模型、选区、修边、运动/剪点和眼线')
