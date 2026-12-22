// node scripts/test-piano-video.mjs
// 在内存中画出有标准答案的卷帘，只代替解码器。实际标定、扫描和时间换算都走桌面端代码。
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../apps/desktop/src/main/pianoVideo/', import.meta.url))
const bundle = await build({
  stdin: {
    contents: `
      export * from './pvCalibrate'
      export * from './pvScan'
      export * from './pvAudio'
      export * from './pvRepeated'
      export * from './pvRefine'
      export * from './pvSustain'
      export { buildSong, carryHands, HAND_COLORS } from '../../renderer/src/lib/pianoVideo'
      export { writeMidi, readMidi } from '../../renderer/src/lib/music/midi'
    `,
    resolveDir: root,
    loader: 'ts'
  },
  platform: 'node',
  format: 'esm',
  bundle: true,
  write: false,
  plugins: [{
    name: 'piano-video-fixture',
    setup(builder) {
      builder.onResolve({ filter: /\/(pvMedia|samFrames)$/ }, a => ({ path: a.path, namespace: 'fixture' }))
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
        contents: `
          export const PV_SAMPLE_RATE = 22050
          export const grabFrame = async (_, fixture, sec) => fixture.rgb(fixture.index(sec))
          export const openFrames = request => request.file.open(request)
        `
      }))
    }
  }]
})
const { calibrateVideo, scanVideo, rollToSec, averageSpeed, analyzeNotes, bestLag, refineWithAudio, findRepeatedAttacks, estimateSustain, alignmentAnchors, alignedTime, openingAttack, buildSong, carryHands, HAND_COLORS, writeMidi, readMidi } =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

const width = 832
const height = 470
const hit = 239
const speed = 137
const duration = 12
const events = [
  [57, 0, 0.42], [61, 0.125, 0.18],
  [52, 1.70, 0.38], [59, 1.70, 0.38], [64, 1.70, 0.38],
  [71, 2.25, 0.20], [76, 2.27, 0.21], [79, 2.29, 0.22],
  [78, 2.75, 0.09], [78, 2.94, 0.08], [78, 3.14, 0.12],
  [28, 3.55, 0.45], [54, 3.56, 0.25], [66, 3.58, 0.25],
  [47, 4.01, 0.2], [84, 4.04, 0.2], [82, 4.65, 0.23], [95, 5.10, 0.25],
  [35, 5.70, 3.52], [47, 5.71, 3.54], [62, 5.73, 3.28], [66, 5.75, 3.46], [69, 5.77, 3.43]
]
const keys = new Map()
let whites = 0
for (let m = 21; m <= 108; m++) {
  const black = [1, 3, 6, 8, 10].includes(m % 12)
  keys.set(m, { black, x: 16 * whites + (black ? 0 : 8) })
  if (!black) whites++
}

function fixture(fps, options = {}) {
  const { score = events, color = [235, 26, 159], hiddenKeys = [], overlays, alternate, distinguish } = options
  const index = sec => Math.round(sec * fps)
  const time = i => (i + (i % 3 === 1 ? 0.12 : 0)) / fps
  function rgb(i) {
    const t = time(i)
    const data = Buffer.alloc(width * height * 3, 5)
    const rect = (x, y, w, h, color) => {
      const ink = Buffer.from(color)
      for (let j = Math.max(0, Math.round(y)); j < Math.min(height, Math.round(y + h)); j++) {
        const p = (width * j + x) * 3
        data.fill(ink, p, p + w * 3)
      }
    }
    if (t > 9.9) {
      // 片尾换成大块亮蓝背景，不应再输出任何音。
      rect(245, 0, 300, height, [18, 106, 235])
      return data
    }
    rect(0, hit, width, 100, [168, 170, 180])
    for (const [m, key] of keys) {
      if (key.black) rect(key.x - 5, hit, 10, 74, [14, 14, 14])
      // 靠近判定线的反光遮住一个黑键，右侧还有一条与黑键同宽的黑边。
      if (m === 82 && !options.cleanKeys) rect(key.x - 6, hit, 12, 38, [182, 190, 210])
    }
    for (const m of hiddenKeys) rect(keys.get(m).x - 6, hit, 12, 74, [185, 185, 185])
    rect(width - 10, hit, 10, 100, [0, 0, 0])
    for (const [i, [m, start, length]] of score.entries()) {
      const key = keys.get(m)
      const hw = key.black ? 5 : 7
      const y = hit + (t - start - length) * speed
      if (y >= hit) continue
      const h = Math.min(length * speed, hit - y)
      const ink = distinguish && key.black ? [18, 151, 248] : alternate && i % 2 ? [230, 190, 25] : color
      rect(key.x - hw, y, hw * 2, h, ink)
    }
    // 固定的闪光粒子和穿过长音的渐变暗部，不能锁死滚动速度。
    for (let j = 0; j < 32; j++) rect(175 + 11 * j, 32 + (j * 29 + (i % 2)) % 157, 2, 3, [24, 120, 242])
    rect(0, 17 + i % 2, width, 3, [9, 9, 12])
    if (overlays) {
      rect(74, 0, 16, hit, [230, 70, 70])
      rect(470, 7, 160, 52, [239, 66, 80])
      rect(110, 132, 540, 5, [220, 220, 220])
    }
    return data
  }
  return {
    index, rgb,
    open({ crop, width: w, height: h }) {
      assert.equal(w, width)
      let i = 0
      return {
        async next() {
          if (i >= duration * fps) return null
          const frame = rgb(i).subarray(crop.y * width * 3, (crop.y + h) * width * 3)
          return { time: time(i++), rgb: frame }
        },
        close() {}
      }
    }
  }
}

const hooks = { log() {}, isCancelled: () => false, onProgress() {}, onFrame() {} }
for (const fps of [24, 60]) {
  const clip = fixture(fps)
  const cal = await calibrateVideo('', clip, { width, height, duration, fps, frameCount: duration * fps, hasAudio: false }, hooks)
  assert.equal(cal.blackKeys, 36)
  assert.equal(cal.lanes.length, 88)
  assert.ok(Math.abs(cal.whiteWidth - 16) < 0.2)
  assert.ok(Math.abs(cal.scrollPerFrame * fps - speed) < 20, '多帧初速 ' + cal.scrollPerFrame)
  const scan = await scanVideo('', clip, cal, hooks)
  assert.equal(scan.frameTimes.length, fps * duration)
  assert.ok(scan.hidden > 1.8 * fps)
  const measured = averageSpeed(scan.scroll, scan.frameTimes)
  const at = y => rollToSec(y, scan.scroll, scan.frameTimes, measured)
  const got = scan.notes.map(n => [n.midi, at(n.rollStart), at(n.rollEnd)])
  const byKey = (a, b) => a[0] - b[0] || a[1] - b[1]
  const expected = events.slice().sort(byKey)
  got.sort(byKey)
  assert.deepEqual(got.map(n => n[0]), expected.map(n => n[0]))
  for (const [i, [m, start, end]] of got.entries()) {
    const [, ref, len] = expected[i]
    assert.ok(Math.abs(start - ref) < 0.045, '起音 ' + [m, start, ref])
    assert.ok(Math.abs(end - ref - len) < 0.045, '收音 ' + [m, end, ref + len])
  }
  console.log('PASS', fps, 'fps', got.length, '音，反光、黑边、密集和弦、同键连击、长音、片尾和非均匀帧时间')
}

// 横线挡住一部分下落条、反光长期遮住相邻黑键、持续彩色标志叠在画面上。
// 用固定时刻和标准答案核对，不以识别出的总数替代逐个音的检查。
const clusters = [
  [60, 0.8, .45], [61, .93, .16], [62, .84, .38], [62, 1.67, .49], [63, 1.71, .46], [64, 1.75, .43],
  [64, 2.56, .51], [65, 2.58, .49], [66, 2.7, .20], [67, 2.58, .42], [68, 3.43, .31],
  [69, 3.44, .31], [70, 3.45, .32], [71, 3.52, .2], [72, 3.7, .17]
]
const touching = Array.from({ length: 20 }, (_, i) => [i < 10 ? 65 : 73, 1.68 + .121 * i, .121])
const tests = [
  ['键盘顶边跨过采样横带', { cleanKeys: true }],
  ['两根相邻黑键受遮挡', { hiddenKeys: [49, 51] }],
  ['遮挡、横向亮线和固定标志', { hiddenKeys: [37, 78], overlays: true }],
  ['低亮度音块', { color: [136, 15, 92] }],
  ['低饱和度音块', { color: [208, 185, 150] }],
  ['白色音块', { color: [219, 219, 219] }],
  ['相邻黑白键重叠', { score: clusters.concat(events.slice(13)), distinguish: true }],
  ['黑键在最上方', { score: clusters.slice().sort((a, b) => Number(keys.get(a[0]).black) - Number(keys.get(b[0]).black)).concat(events.slice(13)), distinguish: true }],
  ['只有两侧白键', { score: clusters.filter(n => !keys.get(n[0]).black).concat(events.slice(13)) }],
  ['零间隔异色连击', { score: touching.concat(events.slice(14)), alternate: true }]
]
for (const [title, opts] of tests) {
  const fps = 30
  const clip = fixture(fps, opts)
  const cal = await calibrateVideo('', clip, { width, height, duration, fps, frameCount: duration * fps, hasAudio: false }, hooks)
  assert.equal(cal.lanes.length, 88, title)
  assert.ok(Math.abs(cal.hitY - hit) < 3, title)
  assert.ok(cal.keyRow > cal.hitY && cal.keyRow < hit + 74, title + ' 黑键采样行')
  if (opts.overlays) assert.ok(cal.fixedColors?.length)
  if (opts.hiddenKeys) assert.ok(cal.warnings.some(w => w.includes('补齐')))
  if (opts.color) assert.ok(cal.brightness < 160 || cal.saturation < 35)
  const scan = await scanVideo('', clip, cal, hooks)
  assert.ok(scan.hidden > 1.8 * fps && scan.hidden < 2.3 * fps, title + ' 片尾遮挡帧数')
  const measured = averageSpeed(scan.scroll, scan.frameTimes)
  assert.ok(Math.abs(measured - speed) < 3, title + ' 速度 ' + measured)
  const at = y => rollToSec(y, scan.scroll, scan.frameTimes, measured)
  const expected = (opts.score ?? events).slice()
  for (const note of scan.notes) {
    const i = expected.findIndex(([m, t, len]) =>
      m === note.midi && Math.abs(t - at(note.rollStart)) < .035 && Math.abs(t + len - at(note.rollEnd)) < .035)
    assert.ok(i >= 0, title + ' 误报或时值偏差 ' + [note.midi, at(note.rollStart), at(note.rollEnd)])
    expected.splice(i, 1)
  }
  assert.deepEqual(expected, [], title + ' 漏音')
  console.log('PASS', title, scan.notes.length, '音')
}

// 两端都没有露全，不能假设画面边缘就是 A0 和 C8。裁剪后中央的白键和升降音仍应对应原来的键位。
const inset = 96
const cropWidth = width - inset * 2
const source = fixture(30)
const cropped = {
  index: source.index,
  rgb(i) {
    const original = source.rgb(i)
    const rgb = Buffer.alloc(cropWidth * height * 3)
    for (let y = 0; y < height; y++) {
      const start = (y * width + inset) * 3
      original.copy(rgb, y * cropWidth * 3, start, start + cropWidth * 3)
    }
    return rgb
  }
}
const partial = await calibrateVideo('', cropped, { width: cropWidth, height, duration, fps: 30, frameCount: 30 * duration, hasAudio: false }, hooks)
assert.ok(partial.blackKeys < 36 && partial.blackKeys > 20 && partial.warnings.length > 0)
for (const [midi, key] of keys) {
  if (key.x < inset + 16 || key.x >= width - inset - 16) continue
  const lane = partial.lanes.find(l => l.midi === midi)
  assert.ok(lane && lane.black === key.black && Math.abs(lane.cx - (key.x - inset)) < 1.5, '部分键盘 ' + midi)
}
console.log('PASS 不完整键盘的黑白键分组和位置')

// 音画延迟从 55ms 缓慢增至 105ms。整段用同一偏移会使首尾错开数帧。
const env = new Float32Array(50000).fill(1)
const onsets = []
const lag = time => 0.055 + time / 1800
for (let i = 1; i < 300; i++) {
  const t = 0.3 * i + 0.01 * (i % 7)
  onsets.push(t)
  const p = Math.round((t + lag(t)) / 0.002)
  for (let j = -5; j <= 5; j++) env[p + j] += 12 - Math.abs(j) * 2
}
const envelope = { env, t0: 0, dt: 0.002 }
const anchors = alignmentAnchors(envelope, onsets, 0.08)
assert.ok(anchors.length >= 6)
for (const time of onsets) assert.ok(Math.abs(alignedTime(time, 0.08, anchors) - time - lag(time)) < 0.009)
assert.deepEqual(alignmentAnchors(envelope, onsets.slice(0, 20), 0.08), [])
assert.deepEqual(alignmentAnchors({ ...envelope, env: env.fill(1) }, onsets, 0.08), [])
console.log('PASS 局部音画漂移、短片和无峰值回退')

// 片段从已经按住的音截入。原声比画面稍晚，同一时刻开始发声的另一个音可以单独找回。
const rate = 22050
const pcm = Float32Array.from({ length: rate }, (_, i) => {
  const t = i / rate
  return 0.35 * Math.sin(2 * Math.PI * 220 * t) + (t < 0.1 ? 0 : 0.4 * Math.sin(2 * Math.PI * 523.251 * t))
})
const attack = { env: new Float32Array(100), t0: 0, dt: 0.01 }
attack.env[10] = 1
assert.equal(openingAttack(pcm, attack, 57, 0.15), 0)
assert.equal(openingAttack(pcm, attack, 72, 0.15), 0.1)
assert.equal(openingAttack(pcm, attack, 72, 0.08), 0)
assert.equal(openingAttack(new Float32Array(0), attack, 72, 0.15), 0)
console.log('PASS 切入已按住的键、片头新起音、窗口边界与静音')

// 独立的起音脉冲。大量候选是零时仍能估计偏移，只有一个峰或完全静音时不得采用。
const sparse = { env: new Float32Array(12000), t0: 0, dt: 0.002 }
const irregular = [1, 1.86, 3.28, 4.11, 5.74, 7.48, 8.3, 10.4, 13.36, 15.54]
for (const time of irregular) sparse.env[Math.round((time + .124) * 500)] = 1
assert.equal(bestLag(sparse, irregular).lag, .124)
sparse.env.fill(0)
sparse.env[562] = 1
assert.equal(bestLag(sparse, irregular).sharpness, 0)
const emptyAudio = new Float32Array(3 * rate)
const testVisual = irregular.map((t, id) => ({
  midi: 60, velocity: 80, conf: 1, id, rollStart: id + 1, rollEnd: id + 2, start: t / 6, end: t / 6 + .1
}))
const info = { used: false, offsetSec: 0 }
assert.equal(refineWithAudio(testVisual, {}, emptyAudio, [], [], 100, info, () => false, () => {}), testVisual)
assert.ok(!info.used && !info.offsetSec)
assert.throws(() => refineWithAudio(testVisual, {}, emptyAudio, [], [], 100, info, () => true, () => {}), /已取消/)
const blank = analyzeNotes(emptyAudio, testVisual, () => false)
assert.equal(blank.measured, 0)
assert.ok(blank.velocities.every(v => v === 80))
// 上面的短数值信号用于核对窗口边界。第二次落键已经超出音轨，
// 既有的第一个触键测量应仍然存在，不读到末端外，也不能把静音当成力度极弱的音。
const ending = analyzeNotes(pcm, [{ midi: 72, start: .91, end: 1 }, { midi: 72, start: 1.02, end: 1.15 }], () => false)
assert.equal(ending.measured, 1)
console.log('PASS 稀疏起音、孤立杂音、静音回退、频谱取消和尾音测量')

// 只在内存中传入已知频率的数值信号，测试频谱判别和拆音后的卷帘坐标，不写音频文件。
// 画面第 4 个音块覆盖了两次触键。其余音块和一段错配五个半音的音轨作为对照。
{
  const signal = new Float32Array(rate * 5)
  const times = [0.25, 0.53, 0.9, 1.24, 1.44, 1.88, 2.23, 2.7, 2.94, 3.34, 3.73, 4.2]
  const pitches = [60, 64, 61, 67, 67, 73, 65, 62, 69, 61, 60, 74]
  const delay = 0.096
  const fps = 60
  const frames = Array.from({ length: 5 * fps }, (_, i) => i / fps)
  const scroll = frames.map(t => t * 300)
  const visual = []
  for (const [i, t] of times.entries()) {
    const midi = pitches[i]
    const phase = 2 * Math.PI * 440 * 2 ** ((midi - 69) / 12) / rate
    const offset = Math.round((t + delay) * rate)
    for (let s = 0; s < rate * .14; s++) {
      const x = s * phase
      signal[offset + s] = (Math.sin(x) + .45 * Math.sin(2 * x) + .25 * Math.sin(3 * x)) * Math.exp(-s / 790) * .38
    }
    if (i === 4) continue
    const end = t + (i === 3 ? .34 : .14)
    visual.push({ id: i + 1, start: t, end, rollStart: Math.round(t * 300), rollEnd: Math.round(end * 300), midi, velocity: 80, conf: 1 })
  }
  const refine = (input, info) => refineWithAudio(input, { height: 720, blackKeys: 36, octaveShift: 0 },
    signal, scroll, frames, 300, info, () => false, () => {})
  const stats = { used: false }
  const copy = structuredClone(visual)
  const recovered = refine(visual, stats)
  assert.ok(stats.used && stats.repeatedAttacks === 1)
  assert.equal(new Set(recovered.map(n => n.id)).size, times.length)
  assert.deepEqual(visual, copy)
  assert.deepEqual(recovered.map(n => n.midi), pitches)
  for (const [i, n] of recovered.entries()) {
    assert.ok(Math.abs(n.start - times[i] - delay) < 0.025)
    assert.ok(Math.abs(n.rollStart / 300 - times[i]) < 0.025)
  }
  assert.equal(recovered[3].end, recovered[4].start)
  assert.equal(recovered[3].rollEnd, recovered[4].rollStart)
  const incorrect = visual.map(n => ({ ...n, midi: n.midi + 5 }))
  const mismatch = { used: false }
  assert.equal(refine(incorrect, mismatch), incorrect)
  assert.equal(mismatch.used, false)
  assert.deepEqual(incorrect.map(n => n.velocity), visual.map(n => n.velocity))
  console.log('PASS 音轨拆分同色连击、坐标同步、独立编号和错配音轨回退')
}

// 在固定的输入频谱上独立控制起音包络，检查同键连奏中的弱峰、回声与长音，
// 不把音频测试数据写入任何乐曲。时间均在 5 ms 的分析网格上。
{
  const envelope = { env: new Float32Array(1100), t0: 0, dt: 0.005 }
  const put = (t, v) => { envelope.env[Math.round(t / envelope.dt)] = v }
  const keys = Array.from({ length: 9 }, (_, i) => ({ start: 0.2 + i * .42, end: .52 + i * .42, midi: 69 }))
  for (const { start } of keys) put(start, 1)
  const held = Float32Array.from({ length: rate * 5 }, (_, i) => {
    const p = 2 * Math.PI * 440 * i / rate
    return .13 * Math.sin(p) + .07 * Math.sin(2 * p)
  })
  const test = (notes = keys) => findRepeatedAttacks(held, envelope, notes, () => false)
  assert.deepEqual(test(), [])
  const target = keys[3].start + .145
  put(target, .24)
  assert.deepEqual(test().map(h => [h.index, Math.round(h.time * 1000)]), [[3, Math.round(target * 1000)]])
  const isolated = keys.map((n, j) => j === 2 || j === 4 ? { ...n, midi: 72 } : n)
  assert.deepEqual(test(isolated), [])
  put(target + .05, .9)
  const prominent = test()
  assert.equal(prominent.length, 1)
  assert.ok(Math.abs(prominent[0].time - target - .05) < .001)
  assert.deepEqual(findRepeatedAttacks(held, envelope, keys, () => true), [])
  // 长音中间有两倍间隔，但没有实测触键或重新振动，必须保留。
  const start = keys[8].start
  const block = keys.map((n, i) => i === 8 ? { ...n, end: start + 1.13 } : n)
  for (const i of [1, 2, 4, 5, 6]) put(start + i * .15, .65)
  const split = test(block).filter(n => n.index === 8)
  assert.deepEqual(split.map(n => Math.round((n.time - start) * 1000)), [150, 300, 600, 750, 900])
  console.log('PASS 短连击、邻键干扰、较强起音附近的回声、平稳长音和中断')
}

const notes = events.map(([midi, start, len], id) => ({
  id, midi, start, end: start + len, hand: midi < 60 ? 'L' : 'R', velocity: 55 + id
}))
const song = buildSong(notes, '分轨往返')
const restored = readMidi(writeMidi(song), { bankId: 'builtin' })
assert.equal(restored.noteCount, notes.length)
assert.equal(restored.song.tracks.length, 2)
for (const [i, track] of restored.song.tracks.entries()) {
  const sourceTrack = song.tracks[i]
  assert.equal(track.name, sourceTrack.name)
  assert.equal(track.color, sourceTrack.color)
  assert.equal(track.color, track.name === '左手' ? HAND_COLORS.L : HAND_COLORS.R)
  assert.equal(track.notes.length, sourceTrack.notes.length)
  for (const [j, n] of track.notes.entries()) {
    const input = sourceTrack.notes[j]
    assert.equal(n.pitch, input.pitch)
    assert.equal(n.vel, input.vel)
    assert.ok(Math.abs(n.start - input.start) <= 0.00105)
    assert.ok(Math.abs(n.start + n.dur - input.start - input.dur) <= 0.00105)
  }
}
console.log('PASS 分轨 MIDI 往返保留左右手颜色、音高、力度和起止时间')

// 数值信号的末端已知。持续与短时两组同谱对照，还有一次完全静音的触键。
{
  const gates = Array.from({ length: 14 }, (_, i) => ({
    id: i, midi: i % 3 === 2 ? 64 : 60, start: .3 + i * .6, end: .45 + i * .6,
    rollStart: 30 + i * 60, rollEnd: 45 + i * 60, hand: 'R', conf: 1, velocity: 80
  }))
  const signal = length => {
    const data = new Float32Array(9 * rate)
    for (const n of gates) {
      if (n.id === 5) continue
      const t = Math.round(n.start * rate)
      const w = 2 * Math.PI * 440 * 2 ** ((n.midi - 69) / 12) / rate
      for (let i = 0; i < length * rate; i++) data[t + i] = .3 * Math.sin(i * w) + .2 * Math.sin(2 * i * w)
    }
    return data
  }
  const dry = signal(.15)
  const sustained = signal(.51)
  assert.ok(estimateSustain(dry, gates, 9, () => false).every(v => v === 0))
  assert.throws(() => estimateSustain(sustained, gates, 9, () => true), /已取消/)
  const ends = estimateSustain(sustained, gates, 8.55, () => false)
  assert.equal(ends[5], 0)
  assert.equal(ends[13], 8.55)
  const preview = { ...gates[13], id: 14, start: 9.1, end: 9.35 }
  const cropped = estimateSustain(sustained, [...gates, preview], 8.55, () => false)
  assert.equal(cropped[13], 8.55)
  assert.equal(cropped[14], 0)
  assert.ok(ends.every((e, i) => i === 5 || (e > gates[i].end + .15 && e <= gates[i].start + .571)))
  const enriched = gates.map((n, i) => ({ ...n, sustainEnd: ends[i] || undefined }))
  const before = writeMidi(buildSong(gates, '测试'))
  const selected = buildSong(enriched, '测试', true)
  assert.ok(selected.title.includes('估算延音'))
  assert.ok(selected.tracks[0].notes[0].dur > 0.6)
  assert.deepEqual(writeMidi(buildSong(enriched, '测试')), before)
  console.log('PASS 干声和静音回退、可选延音、音轨边界、取消检查和关闭后原谱逐字节还原')
}

// 开关音轨校时、调整判定线、整体八度修正时，在原画面位置核对手标。
// 新发现的音离旧标记 50ms，原来的音恰好对上，不能让新音先拿走标记。
{
  const prev = { cal: { hitY: 340, octaveShift: 0 }, scroll: [0, 125, 260], frameTimes: [0, 1, 2], pxPerSec: 130 }
  const curr = { ...prev, cal: { hitY: 375, octaveShift: 1 } }
  const old = [{ midi: 48, rollStart: 60, start: .64, hand: 'L' }, { midi: 48, rollStart: 100, start: .96, hand: 'R' }]
  const fresh = [89, 95, 135, 152].map(rollStart => ({ midi: 60, rollStart, start: rollStart / 125, hand: null }))
  assert.equal(carryHands(fresh, old, curr, prev), 2)
  assert.deepEqual(fresh.map(n => n.hand), [null, 'L', 'R', null])
  const restored = old.map(n => ({ ...n, hand: null }))
  assert.equal(carryHands(restored, fresh, prev, curr), 2)
  assert.deepEqual(restored, old)
  console.log('PASS 音轨校时与判定线变化后的手标沿用、八度匹配、快速连击不抢标记')
}
