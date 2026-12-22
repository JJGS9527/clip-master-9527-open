/** 时间均相对于最终配音文件，保持整数毫秒，避免多次累加造成尾段偏移。 */
export type VoiceWindow = {
  line: number
  text: string
  startMs: number
  endMs: number
  /** 有值时覆盖整篇音调，单位为半音。 */
  pitch?: number
}
export type VoiceTake = VoiceWindow & {
  speechStartMs: number
  speechEndMs: number
  tempo: number
  gainDb: number
}
export type VoiceTiming = { durationMs: number; takes: VoiceTake[] }
export type VoicePlan = {
  rows: VoiceWindow[]
  durationMs: number
  quietMs: number
  tips: string[]
}
export const TIMED_EXAMPLE = [
  '[0-2.4] 听声音，哪颗球最重？',
  '[2.4-7.2]',
  '[7.2-9.6] 你也选了二号？',
  '[9.6-13] 我只换了落地那一下的音效。',
  '[13-14.2]',
  '[14.2-17 +2] 等等，谁给我加的耳朵？'
].join('\n')

export const MAX_VOICE_TEMPO = 1.2
export function looksLikeVoiceWindows(text: string): boolean {
  return /^\s*[\[【]\s*\d+(?:\.\d+)?\s*[-–—~～至]\s*\d+(?:\.\d+)?(?:\s+[+-]\d+(?:\.\d+)?)?\s*[\]】]/mu.test(text)
}
const timeRow = /^[\[【]\s*(\d+(?:\.\d{1,3})?)\s*[-–—~～至]\s*(\d+(?:\.\d{1,3})?)(?:\s+([+-]\d+(?:\.\d)?))?\s*[\]】]\s*(.*)$/u

/** 文案提示只作估算。汉字按短片实测的常用起步语速，字母按词计，数字请先写出读法。 */
function estimateMs(text: string): number {
  const han = text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu)?.length ?? 0
  const words = text.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu, ' ').match(/\p{L}+/gu)?.length ?? 0
  const digits = text.match(/\d/g)?.length ?? 0
  const pauses = text.match(/[，、。！？；,.!?;…]/g)?.length ?? 0
  return (han + digits) * 200 + words * 370 + pauses * 120
}

export function draftVoiceWindows(input: string): string {
  let start = 0
  return input.replace(/\r/g, '').split(/\n+|(?<=[。！？!?])(?=[^”’」』。！？!?\n])/u)
    .map((s) => s.trim()).filter(Boolean).map((s) => {
      const end = start + Math.max(12, Math.ceil((estimateMs(s) + 280) / 100))
      const row = '[' + start / 10 + '-' + end / 10 + '] ' + s
      start = end + 2
      return row
    }).join('\n')
}

export function planVoice(input: string): { ok: true; plan: VoicePlan } | { ok: false; message: string } {
  const rows: VoiceWindow[] = []
  let durationMs = 0
  let occupied = 0
  const tips: string[] = []
  for (const [i, raw] of input.split(/\r?\n/).entries()) {
    if (!raw.trim()) continue
    const line = i + 1
    const match = timeRow.exec(raw.trim())
    const fail = (why: string) => ({ ok: false as const, message: '第 ' + line + ' 行' + why })
    if (!match) return fail('请写成「[0-2.4] 盯住红球！」，时间用秒，最多三位小数。')
    const startMs = Math.round(Number(match[1]) * 1000)
    const endMs = Math.round(Number(match[2]) * 1000)
    const pitch = match[3] === undefined ? undefined : Number(match[3])
    const text = match[4].trim()
    if (startMs >= endMs || !Number.isFinite(endMs)) return fail('的结束时间要晚于开始时间。')
    if (startMs < durationMs) return fail('与前一段重叠，起点至少为 ' + durationMs / 1000 + ' 秒。')
    if (endMs * 96 + 44 > 0xffffffff) return fail('超过单个 48 kHz WAV 的容量，请分段。')
    if (pitch !== undefined && (Math.abs(pitch) > 12 || !text)) return fail('音调只能用于有台词的行，范围为 -12 到 +12 半音。')
    if (text && !/[\p{L}\p{N}]/u.test(text)) return fail('没有可朗读的内容。要留白，请只写时间。')
    if (text && /[\[\]【】]|^[（(]|[（(][\u4e00-\u9fff]{1,6}[）)]/u.test(text)) return fail('时间后只写要读的台词。请移除括号标签，动作提示单独记，留白行不写字。')
    if (text) {
      const need = estimateMs(text)
      if (need > (endMs - startMs) * 1.12) tips.push('第 ' + line + ' 行预计需 ' + (need / 1000).toFixed(1) + ' 秒，建议删去铺垫或放宽时间。')
      if (/\d|[A-Z]{2,}/.test(text)) tips.push('第 ' + line + ' 行有数字或缩写，建议写出要念的读法。')
      occupied += endMs - startMs
    }
    rows.push({ line, startMs, endMs, text, ...(pitch === undefined ? {} : { pitch }) })
    durationMs = endMs
  }
  if (!occupied) return { ok: false, message: '至少写一句台词。空行只留出时间。' }
  return { ok: true, plan: { rows, durationMs, quietMs: durationMs - occupied, tips } }
}

export function voiceScriptText(plan: VoicePlan): string {
  return plan.rows.map((row) => row.text).filter(Boolean).join('\n')
}
