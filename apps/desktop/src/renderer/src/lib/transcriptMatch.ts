

const spoken = (s: string): string => s.replace(/\[[^\]]*\]/g, '').replace(/[（(][^）)]{0,8}[）)]/g, '')

export const norm = (s: string): string => spoken(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

export type Word = { word: string; startMs: number; endMs: number }

export type Index = { flat: string; owner: number[]; words: Word[] }

export function indexWords(words: Word[]): Index {
  let flat = ''
  const owner: number[] = []
  words.forEach((w, i) => {
    const n = norm(w.word)
    flat += n
    for (let k = 0; k < n.length; k += 1) owner.push(i)
  })
  return { flat, owner, words }
}

export function locate(ix: Index, key: string, from: number): number {
  if (!key) return -1
  for (const n of [10, 5, 3]) {
    const k = key.slice(0, Math.min(n, key.length))
    const at = ix.flat.indexOf(k, from)
    if (at >= 0) return at
  }
  return -1
}
