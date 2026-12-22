/**
 * 音色键：「库 id|bank:program」。
 *
 * 曲子里的轨道、AI 编曲工具、音色做的音效都用它指定音色。放在一个不依赖 store 的小模块里，
 * 曲子模型（song.ts）和 MIDI 读写才能在 Node 里直接跑自检。
 */
export function presetKey(bankId: string, bank: number, program: number): string {
  return `${bankId}|${bank}:${program}`
}

export function parsePresetKey(key: string): { bankId: string; bank: number; program: number } | null {
  const m = /^(.*)\|(\d+):(\d+)$/.exec(key)
  if (!m) return null
  return { bankId: m[1], bank: Number(m[2]), program: Number(m[3]) }
}
