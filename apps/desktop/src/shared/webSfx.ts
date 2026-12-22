/**
 * 联网找音效（主进程 webSfx.ts ↔ 渲染进程 webSfxTools.ts 共用的类型）。
 *
 * 内置音效是合成的（lib/sfx），「快门、收银机、人群欢呼、雨声、键盘」这类真实录音合成不像。
 * 这里从 CC 授权的音频库里找**真实录音**：下载 → 存进「我的音效」（文件型音效）→ 和内置音效一样落到音效轨。
 */
import type { WebMediaRights } from './webMedia'

export type WebSfxSource = 'openverse' | 'wikimedia'

export const WEB_SFX_SOURCE_LABEL: Record<WebSfxSource, string> = {
  openverse: 'Openverse（汇总 Freesound / Jamendo 等 CC 音频）',
  wikimedia: '维基共享资源'
}

export type WebSfxCandidate = {
  /** 「源:原始 id」，下载时用它取回这条 */
  id: string
  source: WebSfxSource
  /** 实际的库（freesound / jamendo / wikimedia_audio / ccmixter…），署名时写它 */
  provider?: string
  title: string
  /** 音频直链 */
  url: string
  /** 出处页面（署名用） */
  pageUrl: string
  durationSec?: number
  author?: string
  license: string
  licenseUrl?: string
  rights: WebMediaRights
  tags?: string[]
  /** mp3 / ogg / wav / flac… */
  format?: string
}

export type WebSfxSearchRequest = {
  query: string
  /** 最多返回几条（默认 10，上限 24） */
  count?: number
  /** 最长几秒（默认 20；雨声、海浪、咖啡馆这类环境声默认 120，见 shared/sfxLexicon.sfxIsAmbient） */
  maxSec?: number
  /** 只要能商用的（CC0 / 公有领域 / CC BY / CC BY-SA，排除 NC / ND） */
  commercial?: boolean
  sources?: WebSfxSource[]
}

export type WebSfxSearchResult = {
  ok: boolean
  message: string
  /** 中文检索词联想成的英文词（实际搜的那几条，见 shared/sfxLexicon.ts） */
  queries?: string[]
  candidates: WebSfxCandidate[]
  sources: Array<{ source: WebSfxSource; ok: boolean; count: number; message?: string }>
}

export type WebSfxFetchRequest = { candidateId: string }

export type WebSfxFetchResult = {
  ok: boolean
  message: string
  path?: string
  candidate?: WebSfxCandidate
}
