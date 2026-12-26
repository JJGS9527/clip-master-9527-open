// node --test scripts/test-publish-recovery.mjs。传输层故障注入，不接触真实客户端。
import test from 'node:test'
import assert from 'node:assert/strict'
import {useConnection} from '../apps/desktop/src/main/autoPublish/desktopConnection.ts'

const binding = 'desktop/creator/10/20'
const lost = () => Object.assign(Error('读取抖音窗口超时'), {disconnected:true})
const signal = () => new AbortController().signal

function harness(fault) {
  let seq = 0
  const log = []
  const connect = () => {
    const i = ++seq
    let closed = false
    return {
      async call(op, node, text, key) {
        assert(!closed)
        log.push([i, op, key])
        if (op === 'rebind') assert.equal(key,binding)
        const result = fault(i, op, node)
        return result ?? {binding, url:'https://creator.douyin.com/creator-micro/content/manage',
          nodes:[{index:0,name:'测试',kind:'Button'}]}
      },
      close() {closed = true}
    }
  }
  return {log, connect, count: op => log.filter(x => x[1] === op).length}
}

test('超时后新进程只读原窗口，不接受旧控件，不能重放写入', async () => {
  let calls = 0
  const t = harness((i, op) => { if (op === 'scan' && ++calls === 2) throw lost() })
  const notices=[]
  await useConnection(t.connect,signal(),async ui => {
    ui.onRecovery(x=>notices.push(x))
    await ui.act('attach')
    const before = await ui.scan()
    const after = await ui.scan()
    await assert.rejects(ui.act('click',before.nodes[0]), /重新定位/)
    await ui.act('click',after.nodes[0])
  })
  assert.equal(notices.length,1)
  assert.deepEqual(t.log.map(x=>x[1]),['attach','scan','scan','rebind','scan','click'])
})
test('点击返回丢失后不重放命令，下一次读取只重连', async () => {
  const t = harness((i,op) => { if(op === 'click') throw lost() })
  await useConnection(t.connect,signal(),async ui=>{
    await ui.act('attach')
    const n = (await ui.scan()).nodes[0]
    await assert.rejects(ui.act('click',n), e=>e.disconnected && e.dispatched)
    await assert.rejects(ui.act('click',n),/重新定位/)
    await ui.scan()
  })
  assert.equal(t.count('click'),1)
  assert.equal(t.count('rebind'),1)
})
test('拒绝绑定另一 PID 或另一窗口', async () => {
  for (const mode of ['rebind','scan']) {
    const t = harness((i,op)=>{
      if(i===1 && op==='scan') throw lost()
      if(i===2 && op===mode) return {binding:'desktop/creator/91/22'}
    })
    await assert.rejects(useConnection(t.connect,signal(),async ui=>{
      await ui.act('attach')
      await ui.scan()
    }),/工作窗口已变化|窗口与任务不一致/)
    assert.equal(t.count('attach'),1)
    assert.equal(t.count('click'),0)
  }
})
test('断线重试次数有上限，中止信号立即打断退避', async () => {
  for (const cancelled of [true,false]) {
    const ctl = new AbortController()
    const t = harness((i,op)=>{ if(op==='scan') throw lost() })
    await assert.rejects(useConnection(t.connect,ctl.signal,async ui=>{
      ui.onRecovery(()=>{ if(cancelled) ctl.abort() })
      await ui.act('attach')
      await ui.scan()
    }),cancelled ? /abort/i : /超时/)
    assert.equal(t.count('rebind'),cancelled?0:2)
    assert.equal(t.count('attach'),1)
  }
})
