// Exercise the same planner used by both the desktop editor and MCP, without launching Blender.
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {transformSync} = require('esbuild')
const file = join(__dirname, '../apps/desktop/src/shared/presenter.ts')
const compiled = transformSync(readFileSync(file, 'utf8'), {loader:'ts', format:'cjs', sourcefile:file})
const target = {}
new Function('module', compiled.code)(target)
const {presenterPlan: plan} = target.exports
const proof = {role:'proof', source:'实机录屏 00:11', frames:108, feature:'动效', keyword:'标题'}
const demo = {role:'step', example:true, feature:'案例', frames:12}
const product = shots => plan({title:'  演示  ', purpose:'showcase', shots})

test('product coverage counts frames, excludes examples and only counts sourced proofs', () => {
  const film = product([proof, demo, {...proof, feature:'实机', source:''}, {...demo,role:'proof',source:'示例'}])
  assert.deepEqual(film.coverage, {features:['动效','实机'], exampleFrames:24, examplePercent:10, proofShots:1})
  assert.equal(film.title,'演示')
  assert.equal(film.frames,240)
  assert.equal(film.checks.some(s=>s.includes('10%')),false)
  assert.ok(film.checks.some(s=>s.includes('补上实录')))
  assert.ok(product([{...proof,frames:107},demo]).checks.some(s=>s.includes('10%')))
  assert.ok(!plan({shots:[demo]}).checks.some(s=>s.includes('10%')))
})
test('numeric claims, missing sources and proofs are flagged independently', () => {
  const film = product([{feature:'预设', keyword:'303 款',frames:48}, {...demo,role:'proof',source:'例子'}])
  assert.equal(film.coverage.proofShots,0)
  assert.ok(film.checks.some(s=>s.includes('带数字')))
  assert.ok(film.checks.some(s=>s.includes('案例以外')))
  assert.ok(film.checks.some(s=>s.includes('三个不同功能')))
  const rich = product([proof, {...proof,feature:'贴纸'}, {...proof,feature:'TTS'},proof])
  assert.equal(rich.coverage.features.length,3)
  assert.deepEqual(rich.checks,[])
})
test('timing is contiguous, cues stay inside each shot and round-trip exactly', () => {
  const film = plan({shots:[{script:'AI剪辑',keyword:'AI',frames:24,walkAt:23},proof,{role:'playback'}]})
  assert.equal(film.shots[0].unitsPerSec,4)
  assert.equal(film.shots[0].walkAt,23)
  assert.equal(film.shots[2].view,'clear')
  let cursor = 0
  for (const item of film.shots) {
    assert.equal(item.start,cursor)
    for (const cue of item.cues) assert.ok(cue.frame>=cursor && cue.frame<cursor+item.frames)
    cursor+=item.frames
  }
  assert.equal(cursor,film.frames)
  assert.deepEqual(plan(JSON.parse(JSON.stringify(film))),film)
  assert.equal(plan({shots:[{frames:14400}]}).frames,14400)
  assert.throws(()=>plan({shots:[{frames:14400},demo]}))
})
test('reject unknown roles, invalid turn positions and out-of-range plan inputs', () => {
  for(const item of [{role:'toString'},{view:'other'},{example:'false'}, {title:'a\u0000b'}, {frames:11},{frames:24.5},{frames:14401},{view:'walk',walkAt:1},{walkAt:0},{walkAt:24,frames:24}]) {
    assert.throws(()=>product([item]))
  }
  for(const input of [{fps:30},{purpose:'unknown'},{schema:'bad'},{format:'portrait'},{shots:[]},{shots:Array(181).fill(demo)}]) {
    assert.throws(()=>plan({shots:[proof],...input}))
  }
})
