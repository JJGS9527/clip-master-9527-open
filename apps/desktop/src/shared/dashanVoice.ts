/** 从用户确认的合成角色原声校准。不可将角色名当厂商的 voice-id。 */
export const DASHAN_ID = 'zhu-dashan'
export const DASHAN_CODE = 'b-zhu-dashan'
export const DASHAN_NAME = '猪大山'
export const DASHAN_MODEL = 'qwen3-tts-1.7b'
export const DASHAN_SAMPLE = 'qwen3-zhu-dashan.wav'
export const DASHAN_HINT = '猪大山需要本地 Qwen3-TTS 1.7B Base。请在 API 配置 → audio.cpp 安装该模型，原声可以先试听。'
export const DASHAN_SEEDS = [457, 812, 1441, 2468] as const
export const DASHAN_OPTIONS = { temperature: '0.55', subtalker_temperature: '0.69', max_tokens: '470' } as const
export const DASHAN_MAX_CHARS = 54
export const DASHAN_HZ = 146
export const isDashanModel = (model: string): boolean => /^qwen3-tts-1\.7b(?:[-_]q\d[\w.-]*)?$/i.test(model)
export const isDashanName = (value: string): boolean =>
  [DASHAN_NAME, DASHAN_ID, DASHAN_CODE].includes(value.trim().toLowerCase())
export function dashanModelChoice(installed: string[]): string | undefined {
  return installed.find(s => s.toLowerCase() === DASHAN_MODEL) ?? installed.find(isDashanModel)
}

/**
 * 普通话长句偶尔只有一个多音字念错，整体相似度仍很高。
 * 仅在剪辑常用词义明确、该字附近也能对齐时触发重听。输入为 normalizeForMatch 的结果。
 * 不改原文或字幕，不把整句中的同音转写当作读错。
 */
export function dashanReadingMismatch(text: string, heard: string): boolean {
  if (!heard || !text || text === heard) return false
  for (let i = 0; i < text.length; i++) {
    const before = text.slice(0, i)
    const after = text.slice(i + 1)
    let suspects = ''
    if (text[i] === '调') {
      // 语调、色调等读 diào。作为操作，如调音量、调某一层的颜色，读 tiáo。
      if (/[语色基情曲调论步腔格主音声]$/.test(before) && !before.endsWith('声音')) continue
      if (/^(?:整|节|大|小|亮|暗|高|低|快|慢|好|回|到|成|一下|一调|色|音量|参数|.{0,7}(?:曝光|亮度|颜色|大小|位置|速度|音量|饱和度|对比度|透明度))/.test(after)) {
        suspects = '叼刁雕貂吊掉钓'
      }
    } else if (text[i] === '重' && /^(?:做|播|录|试|置|写|来|画|放|剪|复)/.test(after)) {
      suspects = '中众钟仲种'
    } else if (text[i] === '长' && (/(?:时|伸|延|拉|加)$/.test(before) || /^(?:度|短|宽比|镜头)/.test(after))) {
      suspects = '涨掌张章帐'
    }
    if (!suspects) continue
    // 前后各取最多两个字，容许句首有识别插字。匹配不清楚时保留常规转写评分。
    const left = before.slice(-2)
    const right = after.slice(0, 2)
    if (left.length + right.length < 2 || heard.includes(left + text[i] + right)) continue
    if (Array.from(suspects).some(char => heard.includes(left + char + right))) return true
  }
  return false
}
