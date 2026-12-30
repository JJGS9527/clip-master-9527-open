// SPDX-License-Identifier: GPL-3.0-only
// Exercise the collection and rewrite used by the main and renderer processes.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
const workspace=path.resolve(process.argv[2])
const folder=fs.mkdtempSync(path.join(workspace,'collect-'))
const code=await build({stdin:{contents:"export * from './apps/desktop/src/main/projectMedia.ts';export * from './apps/desktop/src/shared/projectMediaPaths.ts'",resolveDir:process.cwd()},write:false,platform:'node',bundle:true,format:'esm'})
const {collectProjectMedia,projectFileRefs,rewriteMediaPaths}=await import('data:text/javascript;base64,'+Buffer.from(code.outputFiles[0].contents).toString('base64'))
const roots={targetCacheRoot:path.join(folder,'new','缓存'),unsavedCacheRoot:path.join(folder,'current','缓存','未保存工程'),
  cacheFolders:['深度图','抠像','定格'],webMediaRoot:path.join(folder,'web'),legacyRoots:[],keepRoots:[]}
const media=(root,category,name,tag)=>{
  const dir=path.join(folder,root,'缓存','未保存工程',category)
  fs.mkdirSync(dir,{recursive:true})
  const file=path.join(dir,name)
  const data=Buffer.alloc(700000,8)
  data[data.length-2]=tag
  fs.writeFileSync(file,data)
  return file
}
const first=media('one','深度图','depth-test.png',1)
const second=media('two','深度图','depth-test.png',2)
const face=media('current','抠像','face-1.kbface',3)
const mask=media('current','抠像','mask.kbroto',4)
const make=(file)=>({assets:[{path:'kb-effect:fx-split-grow'}],timelines:[{clips:[{effect:{id:'fx-split-grow',params:{
  plan:JSON.stringify({v:1,ph:[{m:file,t:0,g:1}],c:['abc']}),mesh:JSON.stringify([{v:1,f:face,a:'id'}]),roto:JSON.stringify({v:1,f:mask}),
  text:'constructor',text2:'toString',caption:JSON.stringify({f:face}),other:'unrelated body'}}}]}]})
const original=make(first)
const secondOriginal=make(second)
const snapshot=JSON.stringify(original)
assert.equal(rewriteMediaPaths(original,{unrelated:'change'}),original)
const [a,b,c]=await Promise.all([collectProjectMedia(original,roots),collectProjectMedia(secondOriginal,roots),collectProjectMedia(original,roots)])
for(const out of [a,b,c]){
  assert.deepEqual(out.missing,[])
  assert.deepEqual(out.failed,[])
  assert.equal(out.copied+out.reused,3)
  const result=out.project.timelines[0].clips[0].effect.params
  assert.equal(result.text,'constructor')
  assert.equal(result.text2,'toString')
  assert.equal(result.caption,JSON.stringify({f:face}))
  assert.equal(JSON.parse(result.mesh)[0].f,out.moved[face])
  assert.equal(JSON.parse(result.roto).f,out.moved[mask])
}
assert.notEqual(a.moved[first],b.moved[second])
assert.equal(a.moved[first],c.moved[first])
assert.equal(fs.readFileSync(a.moved[first]).at(-2),1)
assert.equal(fs.readFileSync(b.moved[second]).at(-2),2)
assert.equal(JSON.stringify(original),snapshot)
assert.equal((await collectProjectMedia(original,roots)).reused,3)
assert.equal((await collectProjectMedia(a.project,roots)).project,a.project)
const cardFile=media('three','深度图','画格,局部.png',5)
const cardProject={assets:[],timelines:[{clips:['fx-eb7d-film-strip','fx-eb7d-ai-image-grid'].map(id=>({
  effect:{id,params:{images:[cardFile,second,first,cardFile].join(', ')}}}))}]}
assert.deepEqual(projectFileRefs(cardProject),[cardFile,second,first])
const collected=await collectProjectMedia(cardProject,roots)
assert.deepEqual(collected.missing,[])
assert.deepEqual(collected.failed,[])
assert.equal(collected.copied+collected.reused,3)
assert.deepEqual(projectFileRefs(collected.project),[cardFile,second,first].map(name=>collected.moved[name]))
for(const clip of collected.project.timelines[0].clips){
  assert.deepEqual(clip.effect.params.images.split('|'),[cardFile,second,first,cardFile].map(name=>collected.moved[name]))
}
assert.equal((await collectProjectMedia(collected.project,roots)).project,collected.project)
for(const name of ['one','two','current','three'])fs.renameSync(path.join(folder,name),path.join(folder,name+'-off'))
for(const ref of projectFileRefs(a.project).filter(f=>path.isAbsolute(f)))assert.ok(fs.existsSync(ref))
assert.equal((await collectProjectMedia(original,roots)).missing.length,3)
assert.equal(fs.readdirSync(roots.targetCacheRoot,{recursive:true}).filter(f=>f.endsWith('.part')).length,0)
const result={pass:true,pictureLists:2,orderedPictures:8,parallelSaves:3,sameNameDifferentBytes:true,allNestedPathsCopied:true,originalsOffline:true,missingDetected:3,temporaryFilesLeft:0}
fs.writeFileSync(path.join(folder,'checks.json'),JSON.stringify(result,null,2))
console.log(folder,result)
