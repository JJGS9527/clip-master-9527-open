// SPDX-License-Identifier: GPL-3.0-only
// Exercise actual Three.js transforms across the Euler singularity and
// compare random access with sequential and reverse playback, without WebGL.
import * as THREE from 'three'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { timelineObjects } from '../apps/desktop/resources/mg/kit/intro3d-objects.js'
const dir=path.resolve(process.argv[2])
fs.mkdirSync(dir,{recursive:true})
const points=[0,.125,.3,.5,.515,.8,.95,1,1.18,1.45,1.8,2,2.35]
const cases={}
for(const axis of ['y','x','z']){
  for(const sequence of [points,points.slice().reverse(),[1.18,.3,.5,.95,.125,.515,2.35,1,0]]){
    const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(40,16/9,.1,100),leaf=new THREE.Group()
    scene.add(camera,leaf)
    leaf.rotation.order=axis==='x'?'YXZ':axis==='z'?'XZY':'XYZ'
    const fam={scene,camera,update(t){leaf.rotation[axis]=Math.PI*t}}
    const rt=timelineObjects(fam,null,{enabled:true,uniforms:{}},{P:{}},null)
    const frame=t=>{
      fam.update(t)
      const basis=new THREE.Vector3()
      basis[axis]=1
      const ideal=new THREE.Quaternion().setFromAxisAngle(basis,t*Math.PI)
      const index=rt.objects.find(o=>o.kind==='group').key
      const edits={keys:[index,'camera','finish'],items:[{key:index,time:t,turn:11},{key:'camera',time:t},{key:'finish',time:t}]}
      const rendered=ideal.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),11*Math.PI/180))
      let during
      rt.paint(t,edits,()=>{during=leaf.quaternion.angleTo(rendered)})
      const after=leaf.quaternion.angleTo(ideal)
      const expected=[0,0,0]
      expected[axis==='x'?0:axis==='y'?1:2]=Math.PI*t
      const axes=leaf.rotation.toArray().slice(0,3)
      const delta=Math.max(...axes.map((x,i)=>Math.abs(x-expected[i])))
      return {t,during,after,delta,axes,pass:during<1e-6&&after<1e-6&&delta<1e-6}
    }
    const samples=sequence.map(frame)
    const id=axis+'-'+Object.keys(cases).length
    cases[id]={pass:samples.every(r=>r.pass),samples}
  }
}
cases.summary={total:Object.keys(cases).length,passed:Object.values(cases).filter(r=>r.pass).length}
fs.writeFileSync(path.join(dir,'tests.json'),JSON.stringify(cases,null,2))
console.log(cases.summary)
assert.equal(cases.summary.total,cases.summary.passed)
