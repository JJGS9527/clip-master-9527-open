// No UI or network. Feed real decoder output as well as torn diagnostics.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
const path=fileURLToPath(new URL('../apps/desktop/src/main/frameTimeIndex.ts',import.meta.url))
const out=await build({entryPoints:[path],bundle:true,platform:'node',format:'esm',write:false})
const {frameTimeIndex,frameTimeAt}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'))
const message=(i,t)=>'[Parsed_showinfo_1 @ 000002D0C] n:   '+i+' pts:   '+i*860+' pts_time:'+t+' duration:   512 fmt:yuv420p'
const source=[message(0,'0'),message(1,'8e-2'),'truncated showinfo line',message(3,'0.2379'),'frame=    3 fps=0.0',message(4,'.320'),message(4,'.320'),message(5,'0.4068')].join('\r\n')
for(const n of [1,5,58,120,5000]){
 const sink=frameTimeIndex()
 for(let i=0;i<source.length;i+=n)sink.push(source.slice(i,i+n))
 const stamps=sink.finish()
 assert.deepEqual([...stamps],[[0,0],[1,.08],[3,.2379],[4,.32],[5,.4068]])
 assert.equal(frameTimeAt(stamps,2,25,2,0),(.08+.2379)/2)
 assert.equal(frameTimeAt(stamps,5,25,2,0),.4068)
 assert.equal(frameTimeAt(new Map(),9,25,2,38),56/25)
}
if(process.argv[2]){
 const raw=spawnSync('ffmpeg',['-hide_banner','-nostats','-i',process.argv[2],'-an','-vf','select=not(mod(n\\,2)),showinfo,scale=240:-2','-vsync','0','-f','null','-'],{encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024})
 assert.equal(raw.status,0,raw.stderr.slice(-280))
 const frames=spawnSync('ffprobe',['-v','error','-select_streams','v:0','-show_frames','-show_entries','frame=best_effort_timestamp_time','-of','json',process.argv[2]],{encoding:'utf8',windowsHide:true,maxBuffer:16*1024*1024})
 assert.equal(frames.status,0)
 const t=JSON.parse(frames.stdout).frames.filter((_,i)=>i%2===0).map(v=>+v.best_effort_timestamp_time)
 assert.ok(t.length>10)
 for(const width of [37,1024,32768]){
   const index=frameTimeIndex()
   for(let i=0;i<raw.stderr.length;i+=width)index.push(raw.stderr.slice(i,i+width))
   const stamps=index.finish()
   assert.equal(stamps.size,t.length,'sequence size')
   assert.ok(t.every((v,i)=>Math.abs(stamps.get(i)-v)<.0005),'presentation timestamps')
 }
 console.log('PASS decoded sequence matches ffprobe at all',t.length,'sampled frames for three stderr chunk sizes')
}
console.log('PASS joined, split, repeated and missing showinfo records, CRLF and non-integral timestamps')
