// SPDX-License-Identifier: GPL-3.0-only
// node scripts/test-inference-queue.cjs <report.json>
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const esbuild = require('esbuild')
const { setImmediate: tick } = require('node:timers/promises')
const root = path.resolve(__dirname, '..')
const bundle = esbuild.buildSync({
  stdin: { contents: "export * from './inferenceQueue';export * from './modelResources'", resolveDir: path.join(root,'apps/desktop/src/main') },
  format: 'cjs', bundle: true, platform:'node', write: false
}).outputFiles[0].text
const m = {}
new Function('module','require',bundle)(m,require)
const { InferenceQueue, resourceNeed, memorySample, gpuMemory } = m.exports
const sample = (ram=24576, free=11200) => ({at:Date.now(),ram:{total:32768,free:ram},gpus:free==null?[]:[{index:0,total:12288,free}]})
const job = (ramMiB, vramMiB, opts={}) => ({kind:'image',name:'test',ramMiB,vramMiB,...opts})
const hold = () => {
  let release
  const wait = new Promise(r=>{ release=r })
  return {release,run:()=>wait}
}
const results = {}
const check = async(name, test)=>{
  try {results[name]={...await test(),pass:true}}
  catch(e){results[name]={pass:false,error:String(e.stack)};console.error(name,e);process.exitCode=1}
}
const setup = (overrides={}) => new InferenceQueue({sample:async()=>sample(),intervalMs:100000,...overrides})
const n = (q,r,w) => {
  assert.equal(q.snapshot().running.length,r)
  assert.equal(q.snapshot().waiting.length,w)
}
const abort = p => assert.rejects(p,{name:'AbortError'})
;(async()=>{
  await check('device-telemetry', async()=>{
    assert.deepEqual(gpuMemory('0, 12345, 78\n1, 944, 945\n2, [N/A], 7\n3, 8192, 4000\n'),[{index:0,total:12345,free:78},{index:3,total:8192,free:4000}])
    const real = await memorySample()
    assert(real.ram.total>0 && real.ram.free<=real.ram.total)
    return real
  })
  await check('estimate',()=>{
    const w = resourceNeed('whisper',{model:'base'}), l=resourceNeed('whisper',{model:'large-v3-turbo'})
    assert(l.ramMiB>w.ramMiB && l.vramMiB>w.vramMiB)
    const tiny = resourceNeed('image',{model:'sd15',width:512,height:512})
    const big = resourceNeed('image',{model:'flux2-klein-4b',width:1536,height:1024})
    assert(big.vramMiB>tiny.vramMiB && big.ramMiB>tiny.ramMiB)
    assert.equal(resourceNeed('sherpa',{cpu:true}).vramMiB,0)
    return {small:w,turbo:l,tiny,big}
  })
  for (const [name,resources,a,b,parallel] of [
    ['free-ram-and-vram',sample(),[3900,3900],[2700,2000],true],
    ['vram-limit',sample(),[3300,7200],[1000,3400],false],
    ['ram-limit',sample(8900),[3600,1200],[2300,1000],false],
    ['unknown-gpu',sample(22000,null),[1700,1400],[1900,1100],false],
    ['unknown-gpu-cpu-bypass',sample(18000,null),[1230,1300],[1400,0],true],
    ['different-devices',{...sample(),gpus:[...sample().gpus,{index:1,total:8192,free:7600}]},[2500,7200],[3200,5300,{gpu:1}],true],
    ['invalid-device',sample(),[2400,1200,{gpu:1}],[2600,1300],false],
    ['exclusive',sample(),[1200,2000,{exclusiveGpu:true}],[900,1500],false],
    ['same-model-lock',sample(),[1200,1200,{locks:['asr']}],[900,1200,{locks:['asr']}],false]
  ]) await check(name,async()=>{
    const q=setup({sample:async()=>resources}),x=hold(),y=hold()
    const p=q.enqueue(job(...a),x.run),d=q.enqueue(job(...b),y.run)
    await tick(); n(q,parallel?2:1,parallel?0:1)
    const reason=q.snapshot().waiting[0]?.waitingFor
    x.release(1);assert.equal(await p,1)
    await tick();n(q,1,0)
    y.release(2);assert.equal(await d,2)
    n(q,0,0);return {parallel,reason}
  })
  await check('no-double-debit',async()=>{
    let curr=sample()
    const q=setup({sample:async()=>curr}),x=hold(),y=hold()
    const p=q.enqueue(job(6000,5000),x.run)
    await tick();curr=sample(18000,6100)
    const b=q.enqueue(job(2400,4600),y.run)
    await tick();n(q,2,0)
    x.release();y.release();await Promise.all([p,b])
  })
  await check('cancel-id-signal-key',async()=>{
    const q=setup({maxRunning:1}),x=hold(), live=new AbortController(), wait=new AbortController()
    const p=q.enqueue(job(2000,2200,{signal:live.signal}),x.run)
    let calls=0
    const enqueue=(opt)=>q.enqueue(job(2000,2100,opt),async()=>calls++)
    const a=abort(enqueue({key:'a'})),b=abort(enqueue({signal:wait.signal})),c=abort(enqueue({key:'c'}))
    await assert.rejects(enqueue({key:'a'}),/重复/)
    await tick();n(q,1,3)
    const s=q.snapshot()
    assert.equal(q.cancel(s.running[0].id),false)
    live.abort();n(q,1,3)
    assert(q.cancel(s.waiting[0].id));wait.abort();assert(q.cancelKey('c'))
    await Promise.all([a,b,c]);n(q,1,0);assert.equal(calls,0)
    x.release(7);assert.equal(await p,7);n(q,0,0)
    await abort(enqueue({signal:wait.signal}))
  })
  await check('fifo-bounded-bypass',async()=>{
    const q=setup(),x=hold(),y=hold()
    const events=[]
    const first=q.enqueue(job(2200,7800),x.run)
    const second=q.enqueue(job(2400,4400),()=>{events.push('big');return y.run()})
    const rest=Array.from({length:8},(_,i)=>q.enqueue(job(300,0),async()=>events.push(i)))
    await tick();n(q,1,6);assert.deepEqual(events,[0,1,2])
    x.release();await first;await tick();assert.equal(events.indexOf('big'),3)
    y.release();await Promise.all([second,...rest]);n(q,0,0)
    return {events}
  })
  await check('reclaim-and-resample',async()=>{
    let cleanup=0,calls=0
    const q=setup({sample:async()=>sample(23000,cleanup?10400:1100),reclaim:()=>{cleanup++}})
    const answer=await q.enqueue(job(4000,4600),async()=>{calls++;return 1})
    assert.equal(answer,1);assert.equal(cleanup,1);assert.equal(calls,1);n(q,0,0)
  })
  await check('persistent-pressure',async()=>{
    let starts=0
    const q=setup({sample:async()=>sample(2300,460),pressureLimitMs:0})
    await assert.rejects(q.enqueue(job(3000,1500),async()=>starts++),/资源不足/)
    assert.equal(starts,0);n(q,0,0)
  })
  await check('error-release',async()=>{
    const q=setup({maxRunning:1,changed:()=>{throw Error('window closed')}})
    const a=q.enqueue(job(2000,1300),()=>{throw Error('engine crash')})
    const b=q.enqueue(job(2100,1100),async()=>42)
    await assert.rejects(a,/engine crash/);assert.equal(await b,42);n(q,0,0)
    await assert.rejects(q.enqueue(job(NaN,1000),async()=>false),/无效/)
  })
  await check('shutdown',async()=>{
    const q=setup({maxRunning:1}), x=hold()
    const p=q.enqueue(job(1900,1600),x.run)
    const b=abort(q.enqueue(job(1300,900),async()=>assert.fail('started after close')))
    await tick();q.close();await b;n(q,1,0);x.release();await p;n(q,0,0)
    await abort(q.enqueue(job(1700,1100),async()=>{}))
  })
  const all=Object.values(results)
  results.summary = {total:all.length,passed:all.filter(v=>v.pass).length}
  console.log(results.summary,results['device-telemetry'])
  if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(results,null,2))
})().catch(e=>{console.error(e);process.exitCode=1})
