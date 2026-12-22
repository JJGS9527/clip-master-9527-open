import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { LipWord, PhoneCue } from '../../../../../packages/preview-engine/src/lipData'

// 使用随本地 Kokoro 中英文语音库安装的 IPA 词典。保留多音素，不把一个词当一个嘴形。
const lexicons = new Map<string, Map<string, string[]>>()
function lookup(lib: string, token: string): string[] {
  const chinese = /\p{Script=Han}/u.test(token)
  const file = join(lib, 'sherpa-onnx-master', 'models', 'kokoro-multi-lang-v1_0', chinese ? 'lexicon-zh.txt' : 'lexicon-us-en.txt')
  let dict = lexicons.get(file)
  if (!dict) {
    dict = new Map()
    if (existsSync(file)) {
      for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
        const [word, ...parts] = line.trim().split(/\s+/)
        if (word && !dict.has(word)) dict.set(word, parts.filter(p => !/^[→↘↗↓↑ˌˈʰː]+$/.test(p)))
      }
    }
    lexicons.set(file, dict)
  }
  return dict.get(token) ?? []
}

export function phoneCues(lib: string, words: LipWord[]): PhoneCue[] {
  const cues: PhoneCue[] = []
  for (const word of words) {
    const parts = word.word.toLowerCase().match(/[a-z]+(?:'[a-z]+)?|\p{Script=Han}/gu) ?? []
    const span = (word.endMs - word.startMs) / Math.max(1, parts.length)
    if (!(span > 0)) continue
    parts.forEach((token, index) => {
      const phones = lookup(lib, token)
      // 转录只有词级时间，按元音、擦音和短辅音的相对时长分配，再与音量包络混合。
      const weights = phones.map(p => /[aeiouyəɨɐɑæɪʊʌɛɔɝɚ]/.test(p) ? 2.1 : /[sfʂʃzvm]/.test(p) ? 1.2 : 0.85)
      const unit = span / weights.reduce((a, b) => a + b, 0)
      let start = word.startMs + span * index
      phones.forEach((phone, i) => {
        const end = start + unit * weights[i]
        cues.push({ from: start / 1000, to: end / 1000, phone })
        start = end
      })
    })
  }
  return cues
}
