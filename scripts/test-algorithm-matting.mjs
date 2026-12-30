// SPDX-License-Identifier: GPL-3.0-only
// node scripts/test-algorithm-matting.mjs
// 用合成 RGBA 和已知的前景范围测试所有纯算法路径。无需下载或加载任何推理模型。
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = fileURLToPath(new URL('../', import.meta.url))
const { outputFiles } = await build({
  absWorkingDir: root,
  bundle: true,
  format: 'cjs',
  platform: 'node',
  packages: 'external',
  write: false,
  stdin: {
    resolveDir: root,
    contents: `
    export * from './apps/desktop/src/shared/matting'
    export * from './apps/desktop/src/main/matting/algorithm'
  `
  }
})
const module = { exports: {} }
const load = createRequire(new URL('../apps/desktop/package.json', import.meta.url))
const libs = []
function localOnly(name) {
  assert.equal(name, '@techstark/opencv-js', '像素算法不得引入其他运行库或推理后端')
  libs.push(name)
  return load(name)
}
Function('require', 'module', 'exports', outputFiles[0].text)(localOnly, module, module.exports)
const {
  AlgorithmMasker,
  checkHints,
  aiMattingPreferences,
  normalizeAlgorithm,
  resolveMattingRequest,
  algorithmParams,
  isMattingEffectId,
  matteSignature
} = module.exports
const modes = ['auto', 'portrait', 'color', 'grabcut', 'mog2', 'knn']
const defaults = aiMattingPreferences(() => null)
assert.equal(defaults.aiMethod, 'custom')
const algorithm = aiMattingPreferences(() =>
  JSON.stringify({ mattingMethod: 'algorithm', algorithmMatting: { mode: 'grabcut', stability: 0.77 } })
)
const fx = 'fx-algorithm-matte'
assert.ok(isMattingEffectId(fx))
for (const mode of modes) assert.equal(normalizeAlgorithm({ mode }).mode, mode)
assert.deepEqual(
  normalizeAlgorithm({ mode: 'wrong', keyColor: '#bad', tolerance: NaN, softness: null }),
  normalizeAlgorithm()
)
assert.equal(normalizeAlgorithm({ tolerance: -1 }).tolerance, 0)
assert.equal(normalizeAlgorithm({ stability: 10 }).stability, 1)
assert.equal(normalizeAlgorithm({ keyColor: '#14AA01' }).keyColor, '#14aa01')
const choices = {
  box: { x: 0.12, y: 0.12, w: 0.76, h: 0.76 },
  fg: [{ points: [[0.5, 0.45]] }],
  bg: [{ points: [[0.18, 0.27]] }]
}
for (const effectId of ['fx-auto-matte', 'fx-modnet', 'fx-birefnet', fx]) {
  const req = resolveMattingRequest({ effectId, hints: choices }, algorithm)
  assert.equal(req.aiMethod, 'algorithm')
  assert.equal(req.effectId, fx)
  assert.equal(req.algorithm.mode, 'grabcut')
  assert.deepEqual(resolveMattingRequest(req, defaults), req)
}
assert.equal(resolveMattingRequest({ effectId: fx, explicitModel: true }, defaults).aiMethod, 'algorithm')
assert.equal(resolveMattingRequest({ effectId: 'fx-modnet', explicitModel: true }, algorithm).aiMethod, 'modnet')
assert.equal(resolveMattingRequest({ effectId: 'fx-auto-matte', aiMethod: 'custom' }, algorithm).aiMethod, 'custom')
assert.notEqual(
  matteSignature('algorithm', 'adaptive', { mode: 'knn' }),
  matteSignature('algorithm', 'adaptive', { mode: 'mog2' })
)
assert.equal(matteSignature('algorithm', 'adaptive'), matteSignature('algorithm', 'precise'))
assert.throws(() => checkHints({ box: { x: 0.5, y: 0.2, w: 0.6, h: 0.1 } }))
assert.throws(() => checkHints({ fg: [{ points: [[1.01, 0.5]] }] }))
assert.throws(() => checkHints(algorithmParams(fx, { insetTop: 0.66, insetBottom: 0.74 }).hints))
const width = 144,
  height = 100,
  index = (x, y) => 4 * (y * width + x)
function sample({ left = 48, top = 19, w = 48, h = 62, background = [0, 230, 0], foreground = [235, 55, 41] } = {}) {
  const rgba = new Uint8Array(width * height * 4)
  const expected = new Uint8Array(width * height)
  for (let y = 0, p = 0; y < height; y++)
    for (let x = 0; x < width; x++, p += 4) {
      const inside = x >= left && x < left + w && y >= top && y < top + h
      expected[p >> 2] = +inside
      const color = inside ? foreground : background
      for (let c = 0; c < 3; c++) rgba[p + c] = color[c]
      rgba[p + 3] = 255
    }
  return { rgba, expected }
}
function iou({ rgba, expected }) {
  let union = 0,
    intersection = 0
  for (let i = 0; i < expected.length; i++) {
    const fg = rgba[4 * i + 3] > 127
    if (fg || expected[i]) union++
    if (fg && expected[i]) intersection++
  }
  return union ? intersection / union : 1
}
const summary = {}
async function run(mode, fn, hints, still = false, opts = {}) {
  const engine = new AlgorithmMasker(width, height, { ...opts, mode }, hints, !!hints)
  try {
    await engine.prepare(still)
    return await fn(engine)
  } finally {
    engine.close()
  }
}
for (const mode of ['auto', 'color']) {
  await run(mode, engine => {
    const frame = sample()
    const out = engine.apply(frame.rgba)
    assert.equal(out.method, 'color')
    summary[mode] = iou(frame)
    assert.equal(summary[mode], 1)
    const cut = sample({ background: [243, 244, 247] })
    const result = engine.apply(cut.rgba)
    assert.equal(result.cuts, 1)
    if (mode === 'auto') assert.ok(iou(cut) > 0.998)
  })
}
await run('portrait', engine => {
  const frame = sample({ background: [25, 66, 71] })
  const out = engine.apply(frame.rgba)
  assert.equal(out.method, 'region')
  assert.ok(out.share > 0.1 && out.share < 0.65)
  assert.ok(frame.rgba[index(72, 46) + 3] === 255 && frame.rgba[3] === 0)
  summary.portrait = out.share
})
for (const edge of ['insetLeft', 'insetTop', 'insetRight', 'insetBottom']) {
  const { hints } = algorithmParams(fx, { [edge]: 0.5 })
  await run(
    'color',
    engine => {
      const frame = sample()
      const { share } = engine.apply(frame.rgba)
      assert.ok(share > 0.09 && share < 0.115, edge)
    },
    hints
  )
}
await run('color', engine => {
  const frame = sample()
  const hole = index(76, 44) + 3
  frame.rgba[hole] = 0
  frame.rgba[hole + 4] = 127
  engine.apply(frame.rgba)
  assert.equal(frame.rgba[hole], 0)
  assert.equal(frame.rgba[hole + 4], 127)
  assert.throws(() => engine.apply(new Uint8Array(8)))
})
await run(
  'color',
  engine => {
    const frame = sample({ background: [0, 0, 229] })
    engine.apply(frame.rgba)
    assert.equal(iou(frame), 1)
  },
  undefined,
  false,
  { keyColor: '#0000ff' }
)
assert.equal(libs.length, 0, '内置方法不能加载 OpenCV')
for (const mode of ['knn', 'mog2']) {
  await assert.rejects(
    run(mode, () => {}, undefined, true),
    /单张图/
  )
  await run(mode, engine => {
    const first = sample({ w: 0 })
    assert.equal(engine.apply(first.rgba).share, 0)
    let sum = 0
    for (let i = 0; i < 45; i++) {
      const frame = sample({ left: 8 + 2 * i, w: 26 })
      const out = engine.apply(frame.rgba)
      assert.equal(out.method, mode)
      sum += iou(frame)
    }
    summary[mode] = sum / 45
    assert.ok(summary[mode] > 0.985, mode + ' 运动遮罩错误')
    const cut = sample({ w: 0, background: [190, 152, 241] })
    const result = engine.apply(cut.rgba)
    assert.equal(result.cuts, 1)
    assert.equal(result.share, 0, '切镜后的空景必须透明')
  })
  if (mode === 'knn') assert.equal(libs.length, 0)
}
await run(
  'grabcut',
  engine => {
    let mean = 0
    for (let i = 0; i < 22; i++) {
      const f = sample({ left: 39 + i, background: [14, 93, 130] })
      assert.equal(engine.apply(f.rgba).method, 'grabcut')
      mean += iou(f)
      assert.equal(f.rgba[index(72, 45) + 3], 255)
      assert.equal(f.rgba[index(26, 27) + 3], 0)
    }
    summary.grabcut = mean / 22
    assert.ok(summary.grabcut > 0.96, '图割对简单主体漏抠')
  },
  choices
)
await run(
  'grabcut',
  engine => {
    const f = sample({ background: [5, 130, 75] })
    engine.apply(f.rgba)
    assert.ok(iou(f) > 0.96)
  },
  choices,
  true
)
assert.deepEqual(Object.keys(summary).sort(), [...modes].sort())
console.log('PASS 六种无模型分离方式、选区、透明度、运动、切镜、全局与单次设置')
console.log(JSON.stringify(summary))
