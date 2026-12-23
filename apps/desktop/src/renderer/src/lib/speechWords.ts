/** Whitespace in ASR word arrays is optional. Keep Chinese continuous, but never turn
 * separate English words into one technical identifier. Retain apostrophes and decimals. */
export function joinSpeech(tokens: readonly string[]): string {
  let text = '', prev = ''
  const initials = tokens.filter(s => /^[a-z]$/i.test(s.trim())).length
  const spelled = initials > 2 && initials > tokens.length * 0.8
  for (const part of tokens) {
    const s = part.trim()
    if (!s) continue
    const letter = /\p{Script=Latin}/u.test(s)
    const boundary = (/[a-z0-9,.!?:;%”’)]$/i.test(prev) && /^[a-z]/i.test(s)) ||
      (/[a-z]$/i.test(prev) && /^\d/.test(s) && prev.length > 1)
    const suffix = /^(?:n['’]t|th|st|nd|rd|kg|km|mm|cm|GB|MB|KHz)$/i.test(s) && /\d$/.test(prev)
    const join = spelled || suffix || /^n['’]t$/i.test(s) ||
      (/^[.,]$/.test(prev) && /\d[.,]$/.test(text) && /^\d/.test(s))
    const gap = boundary && !join && (letter || /[a-z]$/i.test(prev))
    text += (gap ? ' ' : '') + s
    prev = s
  }
  return text.trim()
}

/** Mark word boundaries for the multilingual splitter. No synthetic extension of speech time. */
export function spaceSpeech<T extends { word: string }>(tokens: T[]): T[] {
  if (!tokens.some(w => /[a-z]{2}/i.test(w.word))) return tokens
  return tokens.map((t, i) => {
    if (!i || /^\s/.test(t.word)) return t
    const prev = tokens[i - 1].word
    if (/\s$/.test(prev)) return t
    const separated = joinSpeech([prev, t.word]) === prev.trim() + ' ' + t.word.trim()
    return separated ? { ...t, word: ' ' + t.word } : t
  })
}
