

export type EvalTimingData = {
  provider: string
  model: string
  params: string
  priceIn: string
  priceOut: string
  ctx: string
  rank: string
  time: string
  calls: string
  tokens: string
  cost: string
  asks: number
}

export function secondsLike(raw: string): number {
  const s = raw.trim()
  const hms = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(s)
  if (hms) return hms[3] ? +hms[1] * 3600 + +hms[2] * 60 + +hms[3] : +hms[1] * 60 + +hms[2]
  const h = /(\d+(?:\.\d+)?)\s*(?:小时|h)/i.exec(s)
  const m = /(\d+(?:\.\d+)?)\s*(?:分钟|分|min)/i.exec(s)
  const sec = /(\d+(?:\.\d+)?)\s*(?:秒|s)/i.exec(s)
  if (h || m || sec) return (h ? +h[1] * 3600 : 0) + (m ? +m[1] * 60 : 0) + (sec ? +sec[1] : 0)
  const n = Number.parseFloat(s)
  return Number.isFinite(n) ? n : Number.NaN
}

export function spokenDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '—'
  const s = Math.round(sec)
  if (s < 60) return `${s} 秒`
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = s % 60
  return `${h ? `${h} 小时 ` : ''}${m} 分${r ? ` ${r} 秒` : '钟'}`
}
