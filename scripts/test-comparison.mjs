// SPDX-License-Identifier: GPL-3.0-only
// 执行实际的编排与一键测评流程。用内存对象替代磁盘采集、模型、配音及导出设备。
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const app = join(repo,'apps/desktop')
const lib = join(app,'src/renderer/src/lib')
const mock = {
  '../store': 'export const useEditor = test.editor',
  './aiEvalProgress': 'export const aiEvalCancelled=()=>test.cancelled, useAiEvalProgress={getState:()=>test.progress}',
  './evalAssets': 'export const EVAL_ASPECTS={"9:16":[1080,1920]}, loadEval=async()=>test.data, autoCollect=async()=>({evalDir:"example"})',
  './mediaPlacement': 'export const importPath=async p=>test.asset(p)',
  './history': 'export const beginHistoryGroup=()=>test.groups++, endHistoryGroup=()=>test.groups--',
  './agentTools': 'export const runAgentTool=(tool,args)=>test.call(tool,JSON.parse(args))',
  './experimental': 'export const experimentalOffMessage=()=>"off", isExperimentalOn=()=>true'
}
const compiled = await build({
  stdin:{contents:"export * from './evalComparison'; export * from './aiEvalOneClick'; export {createEmptyProject,getTimeline} from '@kb/project-schema'", resolveDir:lib},
  bundle:true, platform:'node', write:false, format:'cjs', tsconfig:join(app,'tsconfig.web.json'),
  plugins:[{ name:'isolated-test', setup(b) {
    b.onResolve({filter:/./},({path,importer})=> {
      if (Object.hasOwn(mock,path) && /(?:evalComparison|aiEvalOneClick)\.ts$/.test(importer)) return {path,namespace:'fixture'}
    })
    b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:mock[path]}))
  }}]
})
const state = {
  setProjectAspect(w,h) { this.project.width = w; this.project.height = h },
  addSubtitleClip(item) { test.subtitles.push(item); return {ok:true} },
  setPlayhead(frame) { test.playhead = frame }
}
const test = {
  editor: { getState:()=>state, setState:patch=>Object.assign(state,patch) },
  progress: { begin(){}, setPhase(){}, note:s=>test.notes.push(s), finish:(s,ok)=>test.finished={s,ok} },
  asset(id) {
    if (id === 'missing') return '没有可用素材'
    const a={id,kind:id==='narration'?'audio':'video',durationFrames:({first:120,second:84,rec1:150,rec2:60,narration:72})[id],hasAudio:true}
    state.project.assets.push(a)
    return a
  },
  async call(tool,args) {
    test.calls.push([tool,args])
    if (tool === 'generate_voiceover') return {content:JSON.stringify({ok:true,assetId:test.asset('narration').id})}
    assert.equal(tool,'export_video')
    assert(args.name, '自动导出必须给新时间线起名')
    if (test.failExport) throw Error('导出模拟失败')
    return {content:JSON.stringify({ok:true,outputs:['demo.mp4']})}
  }
}
const mod={exports:{}}
new Function('module','exports','require','test',compiled.outputFiles[0].text)(mod,mod.exports,createRequire(import.meta.url),test)
const {createEmptyProject,getTimeline,assembleComparison,runAiEvalOneClick}=mod.exports
const reset = () => {
  state.project=createEmptyProject('test',24,640,360)
  Object.assign(test,{cancelled:false,failExport:false,notes:[],calls:[],groups:0,subtitles:[],finished:null,data:{
    source:{path:''},contestants:[
      {model:'甲',time:'5s',result:'first',editorRec:'rec1'},
      {model:'缺席',time:'—',result:'missing'},
      {model:'乙',time:'7s',result:'second',clientRec:'rec2'}
    ]
  }})
}
const task={models:['甲','乙'],prompt:'',aspect:'9:16',client:'test',timeoutMin:2,source:'source',exportAfter:true,recordAudio:false}
reset()
await runAiEvalOneClick(task)
assert.equal(test.finished.ok,true, test.finished.s)
assert.deepEqual(test.calls.map(t=>t[0]), ['export_video'])
assert.equal(test.notes.length,1)
assert.equal(test.groups,0)
assert.deepEqual([state.project.width,state.project.height],[1080,1920])
const clips=getTimeline(state.project).clips
assert.deepEqual(clips.map(c=>[c.assetId,c.startFrame,c.outFrame,c.volume]),[
  ['rec1',0,72,0], ['first',72,120,1], ['rec2',192,60,0], ['second',252,84,1]
])
assert.deepEqual(test.subtitles.map(c=>c.startFrame),[0,192])
assert.match(test.subtitles[1].text,/乙.*7s/)
await assert.rejects(assembleComparison('example','9:16'), /空白/)
reset()
await runAiEvalOneClick({...task,voice:'local',exportAfter:false})
assert.deepEqual(test.calls.map(t=>t[0]),['generate_voiceover','generate_voiceover'])
assert.equal(getTimeline(state.project).clips.filter(c=>c.assetId==='narration').length,1)
assert.equal(test.notes.length,2)
reset()
test.data.contestants=[{model:'丙',result:'first',time:'—'}]
await assembleComparison('example','current')
assert.deepEqual([test.subtitles[0].text,getTimeline(state.project).clips.length],['丙',1])
reset()
test.cancelled=true
await assert.rejects(assembleComparison('example','9:16'),/停止/)
assert.equal(getTimeline(state.project).clips.length,0)
reset()
test.failExport=true
await runAiEvalOneClick(task)
assert.equal(test.finished.ok,false)
assert.match(test.finished.s,/导出模拟失败/)
console.log('PASS 测评编排、原声、画幅、测评字幕、缺失素材、配音回退、空白工程检查、停止和导出失败反馈')

