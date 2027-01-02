// 用 node --test scripts/test-dashan-voice.cjs 验证随包音色，不调用语音模型、网络或用户设置。
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { buildSync } = require('esbuild')
const dir = path.resolve(__dirname, '../apps/desktop')
const bank = path.join(dir, 'resources/mg/voices')
const { outputFiles } = buildSync({
  stdin: {
    resolveDir: path.join(dir, 'src'), loader: 'ts',
    contents: [
      'export * from "./shared/dashanVoice"',
      'export { builtinVoiceEntry,findVoiceEntry,searchVoiceEntries } from "./shared/voiceBank"',
      'export { dashanColorCost, dashanDrift, polishDashanPcm } from "./main/dashanPitch"'
    ].join('\n')
  },
  bundle: true, platform: 'node', format: 'cjs', write: false
})
const api = { exports: {} }
require('node:vm').runInThisContext('(function(module,require){' + outputFiles[0].text + '\n})')(api, require)
const { DASHAN_ID, DASHAN_NAME, DASHAN_MODEL, DASHAN_CODE, DASHAN_SAMPLE, DASHAN_HZ,
  isDashanName, isDashanModel, dashanModelChoice, dashanDrift, dashanColorCost, polishDashanPcm,
  builtinVoiceEntry, findVoiceEntry, searchVoiceEntries } = api.exports
const catalog = JSON.parse(fs.readFileSync(path.join(bank, 'catalog.json'), 'utf8'))
const voices = catalog.voices.filter(v => v.id === DASHAN_ID)
const entries = catalog.voices.map(v => builtinVoiceEntry({ ...v, path: path.join(bank, v.file) }))

test('猪大山引用一份完整的本地 24 kHz 单声道合成原声，试听和合成使用同一份', () => {
  assert.equal(voices.length, 1)
  const v = voices[0]
  assert.equal(v.name, '猪大山')
  assert.equal(v.model, DASHAN_MODEL)
  assert.equal(v.file, DASHAN_SAMPLE)
  assert.ok(v.text.trim().length > 10)
  assert.ok(v.tags.includes('合成音色'))
  const wav = fs.readFileSync(path.join(bank, v.file))
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE')
  const fmt = wav.indexOf('fmt ') + 8
  const data = wav.indexOf('data') + 8
  assert.ok(fmt >= 20 && data > fmt)
  assert.equal(wav.readUInt16LE(fmt + 2), 1)
  assert.equal(wav.readUInt32LE(fmt + 4), 24000)
  const bytes = wav.readUInt32LE(data - 4)
  assert.ok(data + bytes <= wav.length)
  const seconds = bytes / wav.readUInt32LE(fmt + 8)
  assert.ok(seconds > 8 && seconds < 9)
  const { entry } = findVoiceEntry(entries, DASHAN_CODE)
  assert.equal(entry.previewPath, entry.refPath)
  assert.equal(entry.refText, v.text)
  assert.equal(entry.engine, 'local')
  assert.equal(entry.kind, 'reference')
})

test('可按中文名和音色编号选中，查找不将普通音色识别为角色', () => {
  for (const key of ['猪大山', 'b-zhu-dashan', ' B-ZHU-DASHAN ']) {
    assert.equal(findVoiceEntry(entries, key).entry?.code, 'b-zhu-dashan')
    assert.ok(isDashanName(key))
  }
  assert.ok(isDashanName(DASHAN_ID))
  assert.ok(!isDashanName('猪大山2') && !isDashanName('b-ryan') && !isDashanName(''))
  assert.deepEqual(searchVoiceEntries(entries, DASHAN_NAME + ' 动画角色').map(v => v.code), [DASHAN_CODE])
  assert.equal(findVoiceEntry(entries, 'b-alaska-narrator').entry?.model, 'voxcpm2')
})

test('模型不存在时不替换到另一种声音，基础版优先于其量化版本', () => {
  const other = ['voxcpm2', 'qwen3-tts-0.6b', 'qwen3-tts-1.7b-customvoice', 'qwen3-tts-1.7b-voicedesign']
  assert.ok(!other.some(isDashanModel))
  assert.equal(dashanModelChoice(other), undefined)
  const q8 = 'qwen3-tts-1.7b-q8_0'
  assert.equal(dashanModelChoice([...other, q8]), q8)
  assert.equal(dashanModelChoice([q8, DASHAN_MODEL]), DASHAN_MODEL)
})

test('短语、无声和没有可靠音高的样本不被强行变调', () => {
  const blank = new Float32Array(24000)
  assert.equal(dashanColorCost(blank), 0)
  for (const hz of [0, 88, 146, 153, NaN, Infinity, 270]) {
    assert.equal(polishDashanPcm(blank, hz).pcm, blank)
  }
  const short = Float32Array.from({ length: 9000 }, (_, i) => Math.sin(2 * Math.PI * i * 155 / 24000))
  assert.equal(polishDashanPcm(short, 155).pcm, short)
  assert.equal(dashanDrift({ hz: DASHAN_HZ, spread: 1 }), 0)
  assert.ok(dashanDrift({ hz: 193, spread: 1 }) > 0)
  assert.equal(dashanDrift({ hz: 161, spread: 1 }, true), 0)
})

test('整体音区向目标靠近，原始缓存、静音边界和时长不改变', () => {
  const rate = 24000
  for (const hz of [134, 161]) {
    const source = Float32Array.from({ length: rate * 2 }, (_, i) => {
      if (i < 2400 || i > 45599) return 0
      const a = 2 * Math.PI * i * hz / rate
      return 0.48 * Math.sin(a) + 0.12 * Math.sin(2 * a)
    })
    const before = source.slice()
    const result = polishDashanPcm(source, hz)
    assert.deepEqual(source, before)
    assert.equal(result.pcm.length, before.length)
    assert.ok(result.groups > 0 && Math.abs(result.semitones) <= 1.8)
    assert.ok(result.pcm.every(Number.isFinite))
    assert.ok(result.pcm.slice(0, 1200).every(x => !x) && result.pcm.slice(-1200).every(x => !x))
    let count = 0
    for (let i = 12000; i < 36000; i++) if (result.pcm[i] <= 0 && result.pcm[i+1] > 0) count++
    assert.ok(Math.abs(count - DASHAN_HZ) < Math.abs(hz - DASHAN_HZ), [hz, count])
  }
})

test('检查常见剪辑多音字，忽略正确读法、同音转写和无关语境', () => {
  assert.equal(new Set(api.exports.DASHAN_SEEDS).size, 4)
  const risk = api.exports.dashanReadingMismatch
  const phrase = '我只想调箱子的颜色结果整张脸都变了'
  assert.ok(risk(phrase, '还有' + phrase.replace('调', '叼')))
  assert.ok(risk('调亮这一层', '掉亮这一层'))
  assert.ok(risk('把声音调小一点', '把声音吊小一点'))
  assert.ok(risk('先重播画面', '先中播画面'))
  assert.ok(risk('延长两帧', '延涨两帧'))
  assert.ok(!risk(phrase, phrase) && !risk(phrase, ''))
  assert.ok(!risk('调色先看猪大山', '调色先看朱大山'))
  assert.ok(!risk('语调高一些', '语掉高一些'))
  assert.ok(!risk('音调到这里变低', '音掉到这里变低'))
  assert.ok(!risk('这张图里猫叼走了一条鱼', '这张图里猫调走了一条鱼'))
  assert.ok(!risk('调用模型', '掉用模型'))
  assert.ok(!risk('重要的片段', '众要的片段'))
  assert.ok(!risk('长大以后', '涨大以后'))
})
