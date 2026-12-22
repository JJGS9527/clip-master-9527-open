/**
 * 配音语种：配音窗口的「语言」下拉、AI 的 generate_voiceover(language)、主进程切句 / 质检 / 给模型传参都用这一份。
 *
 * 各本地模型支持哪些语种是 2026-11-30 用「群主」音色（8 秒中文参考）实测的（tmp-audit/tts-quality/xl-eval.py）：
 * - VoxCPM2：英 / 西 / 俄都念对，粤语也真念成粤语（SenseVoice 判为 yue）—— 唯一能念粤语的；
 * - CosyVoice3：英 / 西 / 俄最稳（跨语言模式；西语 12-01 复测不如 OmniVoice，见下），粤语念成普通话（instruct「请用广东话表达」也不行）；
 * - Qwen3-TTS：英 / 西对，俄语只念了第一句就停；没有粤语（模型里的语种表：中英德意葡西日韩法俄）；
 * - IndexTTS2：英语必崩、西语念乱、俄语念成乱码，只留中文。
 * - OmniVoice（k2-fsa，600+ 语种，1.3GB，11-30 加的）：英 / 西 / 俄 / 粤都对，粤语转写一字不差、SenseVoice 判为 yue，
 *   像不像 0.79–0.92，一句只要 6 秒（其它模型 10–40 秒）；
 * - MOSS-TTS Local 1.5（也试了）：英 / 西 / 俄对但一句 100 秒，粤语把参考原文念了出来，没收进来。
 * 日语 2026-12-01 实测（真实构建 ttsGenerate，同一段 5 句日语稿，Whisper ja 转写后转成平假名比，CAM++ 比像不像；
 *   报告 _tmp_moves/multilang-tts/report.md）：OmniVoice 假名错率 3.6%、像不像 0.889；Qwen3-TTS 4.5%、0.808；
 *   VoxCPM2 10.8%、0.836（最后一句念丢半截）；CosyVoice3 38.7%（跨语言模式念成乱的日语），不收。
 * 俄语不收 Qwen3-TTS：12-01 用新 audio.cpp 重测（CLI 8 个种子 + 软件里 6 次）都念完整段，「只念第一句」没再出现，
 *   但词错率 3–12%、像不像 0.71–0.80，比 CosyVoice3（3.1%、0.864）/ OmniVoice（3.1%、0.850）差，而且它是整段一次合成、不逐段核对。
 * 粤语按用户要求 VoxCPM2 排第一，OmniVoice 第二（实测也念得对）。
 * 西班牙语 2026-12-01 实测（同一份报告）：OmniVoice 词错率 2.6%、像不像 0.831、一段 11.4 秒；CosyVoice3 5.3%、0.851、15.5 秒。
 *   用户 12-01 定：西语改成 OmniVoice 排第一，CosyVoice3 第二，VoxCPM2、Qwen3-TTS 不变。
 */

export type TtsLanguageId = 'zh' | 'yue' | 'en' | 'es' | 'ru' | 'ja'

export type TtsLanguage = {
  id: TtsLanguageId
  name: string
  /** whisper 转写用的语种码（粤语 small 模型没有，用 zh） */
  whisper: string
  /** 汉字类（按字切句、按字比对）还是拼音文字（按词） */
  script: 'han' | 'latin' | 'cyrillic' | 'kana'
  /** 本地模型的推荐顺序（家族前缀）：自动挑模型时按这个顺序找本机装了的；不在表里的模型 = 不支持这个语种 */
  localModels: string[]
}

export const TTS_LANGUAGES: TtsLanguage[] = [
  { id: 'zh', name: '中文（普通话）', whisper: 'zh', script: 'han', localModels: ['voxcpm2', 'qwen3-tts', 'cosyvoice3', 'index-tts', 'omnivoice'] },
  { id: 'yue', name: '粤语', whisper: 'zh', script: 'han', localModels: ['voxcpm2', 'omnivoice'] },
  { id: 'en', name: '英语', whisper: 'en', script: 'latin', localModels: ['voxcpm2', 'omnivoice', 'cosyvoice3', 'qwen3-tts'] },
  { id: 'es', name: '西班牙语', whisper: 'es', script: 'latin', localModels: ['omnivoice', 'cosyvoice3', 'voxcpm2', 'qwen3-tts'] },
  { id: 'ru', name: '俄语', whisper: 'ru', script: 'cyrillic', localModels: ['cosyvoice3', 'omnivoice', 'voxcpm2'] },
  { id: 'ja', name: '日语', whisper: 'ja', script: 'kana', localModels: ['omnivoice', 'qwen3-tts', 'voxcpm2'] }
]

const ALIASES: Record<string, TtsLanguageId> = {
  zh: 'zh', 'zh-cn': 'zh', cn: 'zh', chinese: 'zh', mandarin: 'zh', 中文: 'zh', 普通话: 'zh', 汉语: 'zh', 国语: 'zh',
  yue: 'yue', 'zh-hk': 'yue', cantonese: 'yue', 粤语: 'yue', 广东话: 'yue', 白话: 'yue',
  en: 'en', 'en-us': 'en', 'en-gb': 'en', english: 'en', 英语: 'en', 英文: 'en',
  es: 'es', spanish: 'es', español: 'es', espanol: 'es', 西班牙语: 'es', 西语: 'es',
  ru: 'ru', russian: 'ru', русский: 'ru', 俄语: 'ru', 俄文: 'ru',
  ja: 'ja', jp: 'ja', japanese: 'ja', 日语: 'ja', 日文: 'ja'
}

/** 各种写法（en / English / 英语 / 广东话…）→ 语种 id；认不出或 auto → undefined */
export function normalizeTtsLanguage(value: string | undefined): TtsLanguageId | undefined {
  const key = (value ?? '').trim().toLowerCase()
  if (!key || key === 'auto') return undefined
  return ALIASES[key]
}

export function ttsLanguageById(id: string | undefined): TtsLanguage | undefined {
  return TTS_LANGUAGES.find((item) => item.id === id)
}

/**
 * 配音素材（Asset.spokenLanguage）该怎么转写：
 * - language：给 whisper 的语种码（英 / 西 / 俄 / 日按各自语种，不再一律按中文听 —— 按中文听英语配音，whisper 会直接译成中文）；
 * - sherpa：粤语先走本地 SenseVoice（whisper small 没有粤语，听出来是乱的普通话），没装 / 失败再退回 whisper。
 * 没标语种（实拍素材、老工程）返回 undefined，照原来的默认。
 */
export function asrLanguageFor(spoken: string | undefined): { language: string; sherpa: boolean } | undefined {
  const lang = ttsLanguageById(normalizeTtsLanguage(spoken))
  if (!lang) return undefined
  return { language: lang.id === 'yue' ? 'zh' : lang.whisper, sherpa: lang.id === 'yue' }
}

/** 粤语书面字：出现两个以上就当粤语稿 */
const YUE_MARKS = /[嘅嚟喺咗哋佢冇唔係嗰啲咁乜嘢噉睇攞俾畀嘞喎啱]/g

/** 没指定语种时按文字猜：汉字（有粤语书面字 → 粤语）、假名、西里尔、拉丁（有 ñ ¿ ¡ 或西语重音 → 西语） */
export function detectTtsLanguage(text: string): TtsLanguageId {
  const han = (text.match(/[\u4e00-\u9fff]/g) ?? []).length
  const kana = (text.match(/[\u3040-\u30ff]/g) ?? []).length
  const cyr = (text.match(/[\u0400-\u04ff]/g) ?? []).length
  const lat = (text.match(/[A-Za-zÀ-ÿ]/g) ?? []).length
  if (kana >= 2) return 'ja'
  if (han >= Math.max(cyr, lat * 0.3)) return (text.match(YUE_MARKS) ?? []).length >= 2 ? 'yue' : 'zh'
  if (cyr > lat) return 'ru'
  if (/[ñ¿¡]|[áéíóú]\w*\s/i.test(text)) return 'es'
  return lat ? 'en' : 'zh'
}

/** 这次合成实际按哪个语种处理：给了就用给的，没给按文字猜 */
export function effectiveTtsLanguage(language: string | undefined, text: string): TtsLanguage {
  return ttsLanguageById(normalizeTtsLanguage(language) ?? detectTtsLanguage(text)) ?? TTS_LANGUAGES[0]
}

/** 实测过语种的本地模型家族 */
const KNOWN_FAMILIES = ['voxcpm2', 'qwen3-tts', 'cosyvoice3', 'index-tts', 'omnivoice']

/** 本地模型 id（voxcpm2-q8_0 / qwen3-tts-1.7b / cosyvoice3 / index-tts2…）的家族前缀 */
function localFamily(modelId: string): string {
  const id = modelId.toLowerCase()
  return KNOWN_FAMILIES.find((f) => id.startsWith(f)) ?? id
}

/** 本地模型念不念得了这个语种（不在实测表里的模型不拦：没测过不等于不行） */
export function localModelSpeaks(modelId: string, language: TtsLanguageId): boolean {
  const fam = localFamily(modelId)
  if (!KNOWN_FAMILIES.includes(fam)) return true
  return ttsLanguageById(language)?.localModels.includes(fam) ?? true
}

/** 从本机装了的本地模型里挑一个念这个语种最好的（按 localModels 顺序）；都没有返回 undefined */
export function bestLocalModelFor(language: TtsLanguageId, installed: string[]): string | undefined {
  for (const fam of ttsLanguageById(language)?.localModels ?? []) {
    const hit = installed.find((id) => localFamily(id) === fam)
    if (hit) return hit
  }
  return undefined
}

/**
 * 给 audio.cpp 的语种参数：
 * - Qwen3-TTS：--language 小写英文名（模型 config 的 codec_language_id 键）；
 * - CosyVoice3：外语走跨语言模式（template_name=cross_lingual，参考音频只取音色、不拿参考原文当前文）；
 * - IndexTTS2：--language 语种码（zh / en / ja / es…）；
 * - OmniVoice：--language 语种码；
 * - VoxCPM2：只认 Auto，不传（传了会被拒）；粤语直接写粤语字就行。
 */
export function localLanguageArgs(modelId: string, language: TtsLanguageId): { language?: string; requestOptions?: Record<string, string> } {
  const fam = localFamily(modelId)
  if (fam === 'qwen3-tts') {
    const name: Partial<Record<TtsLanguageId, string>> = { zh: 'chinese', en: 'english', es: 'spanish', ru: 'russian', ja: 'japanese' }
    return name[language] ? { language: name[language] } : {}
  }
  if (fam === 'cosyvoice3') return language === 'zh' ? {} : { requestOptions: { template_name: 'cross_lingual' } }
  if (fam === 'index-tts') return language === 'yue' ? { language: 'zh' } : { language }
  // OmniVoice：--language 收 ISO 语种码（yue / es / ru…，见 audio.cpp 的 language_map.inc）
  if (fam === 'omnivoice') return { language }
  return {}
}
