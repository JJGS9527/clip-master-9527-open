// Real loopback socket, simulated editor and consent dialog. No desktop or credentials required.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {WebSocket} from 'ws'
import {createSession} from '../apps/desktop/src/main/mcp/editor/session.mjs'

async function until(condition) {
  const end = Date.now() + 5000
  while (!condition()) {
    if (Date.now() > end) assert.fail('panel state timed out')
    await wait(10)
  }
}
async function fixture(t) {
  const inputs = [], broadcasts = [], messages = []
  const state = {modal:false, enabled:true, ended:0, captures:0, frames:0}
  const webContents = Object.assign(new EventEmitter(), {
    isDestroyed:()=>false, isCrashed:()=>false, executeJavaScript:async()=>state.modal,
    focus:()=>{}, send:(key,value)=>broadcasts.push([key,value]), sendInputEvent:e=>inputs.push(e),
    capturePage:async()=>{
      state.captures++
      return {isEmpty:()=>false, getSize:()=>({width:800,height:600}), toJPEG:()=>Buffer.from('frame')}
    }
  })
  const win = Object.assign(new EventEmitter(),{
    webContents, isEnabled:()=>state.enabled, isDestroyed:()=>false, getContentSize:()=>[800,600]
  })
  const grant = code=>new Promise(resolve=>{ state.code=code; state.decide=resolve })
  const p = await createSession(win,{html:'panel',js:'void 0',css:'body{}'}, grant, ()=>{state.ended++})
  t.after(()=>p.stop())
  const url = p.status().panel_url
  assert.equal(new URL(url).hostname,'127.0.0.1')
  assert.equal(new URL(url).search,'')
  const connect = () => {
    const sock = new WebSocket(url.replace('http:','ws:')+'surface', 'clip-editor.v1', {origin:new URL(url).origin})
    sock.on('message',(data, binary)=>{
      if(binary) state.frames++
      else messages.push(JSON.parse(data.toString()))
    })
    sock.on('error',e=>{state.error=e})
    return obj=>sock.send(JSON.stringify(obj))
  }
  async function begin() {
    const send=connect()
    await until(()=>state.decide && messages.some(m=>m.compare===state.code))
    assert.match(state.code,/^\d{6}$/)
    assert.equal(p.status().panel_url,undefined)
    return send
  }
  return {state, webContents, inputs, broadcasts, messages, p, url, begin}
}
test('only static panel assets served, no frames or events sent before human consent', async t=>{
  const {p,url,begin,state,inputs,broadcasts}=await fixture(t)
  const html=await fetch(url)
  assert.equal(await html.text(),'panel')
  assert.equal(html.headers.get('cache-control'),'no-store')
  assert.equal((await fetch(url+'unknown')).status,404)
  const send=await begin()
  send({type:'mouseDown',x:0.5,y:0.5})
  await wait(60)
  assert.equal(p.status().connected,false)
  assert.equal(state.captures,0)
  assert.equal(inputs.length,0)
  state.decide(false)
  await until(()=>state.ended)
  assert.deepEqual(broadcasts,[])
  assert.equal(p.status().running,false)
  p.stop()
  assert.equal(state.ended,1)
})
test('first frame acknowledgement gates editing, blur releases held inputs, hidden panels idle', async t=>{
  const {state,p,begin,inputs,broadcasts,webContents}=await fixture(t)
  const send=await begin()
  state.decide(true)
  await until(()=>state.frames===1)
  assert.equal(p.status().displayed,false)
  send({type:'keyDown',key:'Space'})
  send({type:'ack'})
  await until(()=>p.status().displayed)
  send({type:'keyDown',key:'Enter'})
  send({type:'keyDown',key:'Home',mods:['ctrl']})
  send({type:'mouseDown',x:0.8,y:0})
  send({type:'mouseDown',x:0.8,y:0.5,button:2})
  send({type:'keyDown',key:'Right'})
  send({type:'mouseDown',x:0.5,y:0.5})
  send({type:'mouseMove',x:0.7,y:0.5,mods:['leftButtonDown','ctrl']})
  send({type:'blur'})
  send({type:'visible',value:false})
  await until(()=>!p.status().displayed)
  assert.deepEqual(inputs.map(v=>v.type),['keyDown','mouseDown','mouseMove','mouseUp','keyUp'])
  assert.deepEqual(inputs[2].modifiers,['leftButtonDown'])
  assert.equal(inputs[3].x,560)
  assert.equal(inputs[3].y,300)
  const at=state.captures
  await wait(300)
  assert.equal(state.captures,at)
  send({type:'visible',value:true})
  await until(()=>state.frames===2)
  webContents.emit('did-start-loading')
  assert.equal(state.ended,1)
  assert.deepEqual(broadcasts,[['mcp:panel-live',true],['mcp:panel-live',false]])
  assert.equal(p.status().connected,false)
  assert.equal(webContents.listenerCount('cursor-changed'),0)
})
test('dialog suspends the surface and requires a new presentation before input resumes',async t=>{
  const {state,p,begin,inputs,messages}=await fixture(t)
  const send=await begin()
  state.modal=true
  state.decide(true)
  await until(()=>messages.some(m=>m.paused))
  assert.equal(state.captures,0)
  assert.equal(p.status().displayed,false)
  send({type:'ack'})
  send({type:'keyDown',key:'Space'})
  state.modal=false
  await until(()=>state.frames===1)
  assert.equal(p.status().displayed,false)
  assert.equal(inputs.length,0)
  send({type:'ack'})
  await until(()=>p.status().displayed)
  state.enabled=false
  await until(()=>!p.status().displayed)
  send({type:'exit'})
  await until(()=>state.ended)
  assert.equal(state.error,undefined)
})
