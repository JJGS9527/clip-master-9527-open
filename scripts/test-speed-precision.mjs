// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {buildSync} from 'esbuild'
const entry=fileURLToPath(new URL('../packages/composition-graph/src/speedCurve.ts',import.meta.url))
const mod={exports:{}}
const compiled=buildSync({entryPoints:[entry],bundle:true,platform:'node',format:'cjs',write:false})
new Function('module','exports','require',compiled.outputFiles[0].text)(mod,mod.exports,createRequire(import.meta.url))
const {speedExtraFrames,speedAt}=mod.exports
const tests=[]
for(const n of [420,18000]){
  for(const rate of [150/420,150/420+.0002,2.0003,2.0001,.0501,.0502,1,.9997]){
    const pts=[{t:0,v:rate},{t:1,v:rate}]
    const diff=speedExtraFrames(pts,n,n,0)+n-rate*n
    tests.push({n,rate,diff})
  }
  const pts=[{t:0,v:.5},{t:.62,v:3.5},{t:1,v:.77}]
  for(const variation of [0,.0002]){
    const curve=pts.map(p=>({...p,v:p.v+variation}))
    for(const smooth of [.4951,.4998]){
      const at=Math.ceil(n*.33)
      let truth=0
      for(let i=0;i<at;i++)truth+=speedAt(curve,(i+.5)/n,smooth)-1
      tests.push({n,smooth,variation,diff:speedExtraFrames(curve,at,n,smooth)-truth})
    }
  }
}
const errors=tests.filter(r=>Math.abs(r.diff)>1e-7)
console.log(JSON.stringify({total:tests.length,passed:tests.length-errors.length,worstError:Math.max(...tests.map(t=>Math.abs(t.diff))),tests}))
assert.equal(errors.length,0)
