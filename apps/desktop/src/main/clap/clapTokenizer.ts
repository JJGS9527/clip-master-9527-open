/**
 * CLAP 文字端（RoBERTa）的分词：byte-level BPE，纯函数，不碰 Node / Electron，推理线程和对齐脚本共用。
 *
 * 和 transformers 的 RobertaTokenizer（add_prefix_space = false）一样：GPT-2 的预切分正则 → 每段按 UTF-8 字节映射到可见字符
 * （bytes_to_unicode）→ 按 merges.txt 的优先级合并 → 查 vocab.json；前后加 <s>(0) / </s>(2)，最长 77 个（CLAP 训练时的长度）。
 * 不做补齐：文字模型没有 attention_mask 输入，补齐会改变向量（推理线程按长度分组跑）。对齐脚本 _tmp_moves/work/sfx-ai/clap-parity.mjs 和 Python 逐条比过。
 */
export const CLAP_BOS = 0
export const CLAP_PAD = 1
export const CLAP_EOS = 2
export const CLAP_UNK = 3
export const CLAP_MAX_TOKENS = 77

const PRETOKENIZE = /'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu

function bytesToUnicode(): string[] {
  const bs: number[] = []
  for (let i = 33; i <= 126; i += 1) bs.push(i)
  for (let i = 161; i <= 172; i += 1) bs.push(i)
  for (let i = 174; i <= 255; i += 1) bs.push(i)
  const cs = bs.slice()
  let n = 0
  for (let b = 0; b < 256; b += 1) {
    if (!bs.includes(b)) {
      bs.push(b)
      cs.push(256 + n)
      n += 1
    }
  }
  const table: string[] = new Array(256)
  for (let i = 0; i < bs.length; i += 1) table[bs[i]] = String.fromCharCode(cs[i])
  return table
}

export type ClapTokenizer = {
  encode(text: string): number[]
}

export function createClapTokenizer(vocabJson: string, mergesTxt: string): ClapTokenizer {
  const vocab = JSON.parse(vocabJson) as Record<string, number>
  const ranks = new Map<string, number>()
  let rank = 0
  for (const line of mergesTxt.split(/\r?\n/)) {
    if (!line || line.startsWith('#version')) continue
    const parts = line.split(' ')
    if (parts.length !== 2) continue
    ranks.set(`${parts[0]} ${parts[1]}`, rank)
    rank += 1
  }
  const byteMap = bytesToUnicode()
  const encoder = new TextEncoder()
  const cache = new Map<string, number[]>()

  const bpe = (token: string): string[] => {
    let word = Array.from(token)
    if (word.length < 2) return word
    for (;;) {
      let best = -1
      let bestRank = Infinity
      for (let i = 0; i < word.length - 1; i += 1) {
        const r = ranks.get(`${word[i]} ${word[i + 1]}`)
        if (r !== undefined && r < bestRank) {
          bestRank = r
          best = i
        }
      }
      if (best < 0) break
      const first = word[best]
      const second = word[best + 1]
      const next: string[] = []
      for (let i = 0; i < word.length; ) {
        if (i < word.length - 1 && word[i] === first && word[i + 1] === second) {
          next.push(first + second)
          i += 2
        } else {
          next.push(word[i])
          i += 1
        }
      }
      word = next
      if (word.length === 1) break
    }
    return word
  }

  const encodePiece = (piece: string): number[] => {
    const hit = cache.get(piece)
    if (hit) return hit
    let mapped = ''
    for (const b of encoder.encode(piece)) mapped += byteMap[b]
    const ids = bpe(mapped).map((t) => vocab[t] ?? CLAP_UNK)
    if (cache.size < 50000) cache.set(piece, ids)
    return ids
  }

  const encode = (text: string): number[] => {
    const ids: number[] = [CLAP_BOS]
    for (const m of text.matchAll(PRETOKENIZE)) ids.push(...encodePiece(m[0]))
    if (ids.length > CLAP_MAX_TOKENS - 1) ids.length = CLAP_MAX_TOKENS - 1
    ids.push(CLAP_EOS)
    return ids
  }

  return { encode }
}
