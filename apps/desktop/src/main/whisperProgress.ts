/** Whisper 的 stderr 百分比和 stdout 分句时间交错。按实际音频进度推进，预留结果校正时间。 */
export function whisperProgress(durationMs: number, update: (percent: number) => void) {
  let last = 8
  return (line: string) => {
    const progress = /^\s*(?:whisper\S*:\s*)?progress\s*=\s*(\d{1,3})%\s*$/i.exec(line)
    const segment = /^\s*\[\d+:\d\d:\d\d[.,]\d{3}\s+-->\s+(\d+):(\d\d):(\d\d)[.,](\d{3})\]/.exec(line)
    let fraction: number
    if (progress) fraction = Number(progress[1]) / 100
    else if (segment && durationMs > 0) {
      fraction = (((Number(segment[1]) * 60 + Number(segment[2])) * 60 + Number(segment[3])) * 1000 + Number(segment[4])) / durationMs
    } else return
    if (fraction > 1.01) return
    const next = Math.min(96, 8 + Math.floor(88 * fraction))
    if (next <= last) return
    last = next
    update(next)
  }
}

/** 两个流的半行不能拼到一起。把 GPU 初始化状态与最后 400 行诊断日志分开保存。 */
export function whisperLog(onLine: (line: string) => void) {
  const tail: string[] = []
  let usedGpu = false
  const emit = (line: string) => {
    if (!line.trim()) return
    if (/^\s*(?:whisper\S*:\s*)?use gpu\s*=\s*1\b/i.test(line)) usedGpu = true
    tail.push(line)
    if (tail.length > 400) tail.shift()
    onLine(line)
  }
  function stream() {
    let rest = ''
    return (part: string) => {
      const lines = (rest + part).split(/[\r\n]+/)
      rest = (lines.pop() ?? '').slice(-16384)
      for (const line of lines) emit(line)
    }
  }
  const stdout = stream(), stderr = stream()
  return {
    stdout, stderr, tail,
    finish() {
      stdout('\n')
      stderr('\n')
      return usedGpu
    }
  }
}
