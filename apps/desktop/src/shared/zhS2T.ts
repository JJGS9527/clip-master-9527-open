/**
 * 简体 → 繁体（只换一对一的字），给粤语配音用。
 *
 * 2026-12-01 实测（群主音色，「跟住，将节奏收紧，最后加埋字幕同音乐」，SenseVoice 粤语转写核对，报告 _tmp_moves/multilang-tts/report.md）：
 * VoxCPM2 念简体稿 6 个种子里 2 个一字不差，其余念成「褶奏」「音约」「芝幕」；同一句写成繁体 6 个种子全部一字不差。
 * OmniVoice 简体 9 次只有 1 次全对，繁体 6 次里 3 次全对。模型的粤语多半是拿繁体（港粤）语料学的。
 *
 * 表从 zhT2S 反推（那份是 OpenCC 的繁 → 简）：一个简体字只对应一个繁体字才换；对应好几个的（发 → 發 / 髮、干 → 乾 / 幹）不换，
 * 简体字本身也是正体字的（家、同、教、后、只…，Big5 里有）不换，免得换成「傢」「衕」这种异体。只改送给模型的字，字幕和质检比字用的还是原文。
 */
import { toSimplified } from './zhT2S'

let map: Map<string, string> | null = null

/** Big5 里有的字（正体字）：解一遍 Big5 全部双字节码位 */
function big5Chars(): Set<string> {
  const set = new Set<string>()
  try {
    const dec = new TextDecoder('big5')
    for (let a = 0x81; a <= 0xfe; a += 1)
      for (let b = 0x40; b <= 0xfe; b += 1) {
        if (b > 0x7e && b < 0xa1) continue
        const ch = dec.decode(new Uint8Array([a, b]))
        if (ch.length === 1 || ch.codePointAt(0)! > 0xffff) set.add(ch)
      }
  } catch {
    // 没有 Big5 解码器：返回空集，下面就不换（宁可不换，也别换成异体）
  }
  return set
}

function build(): Map<string, string> {
  const big5 = big5Chars()
  if (!big5.size) return new Map()
  const many = new Map<string, string[]>()
  const ranges: Array<[number, number]> = [
    [0x3400, 0x4dbf],
    [0x4e00, 0x9fff],
    [0xf900, 0xfaff]
  ]
  for (const [a, b] of ranges) {
    for (let c = a; c <= b; c += 1) {
      const t = String.fromCodePoint(c)
      const s = toSimplified(t)
      if (s === t) continue
      const list = many.get(s) ?? []
      list.push(t)
      many.set(s, list)
    }
  }
  const out = new Map<string, string>()
  for (const [s, list] of many) if (list.length === 1 && !big5.has(s) && big5.has(list[0] as string)) out.set(s, list[0] as string)
  return out
}

/** 粤语稿送给模型前换成繁体（一对一的字才换，其它原样） */
export function toTraditionalForCantonese(text: string): string {
  if (!map) map = build()
  let out = ''
  for (const ch of text) out += map.get(ch) ?? ch
  return out
}
