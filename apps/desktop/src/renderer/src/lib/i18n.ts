/**
 * 轻量界面多语言（i18n）。
 *
 * 设计目标：对现有「全中文硬编码」的界面低摩擦接入、可渐进扩展。
 * - 词条用语义 key（如 'section.ai'），每条带 zh / en 两份文本；
 * - translate() 找不到 key、或某语言缺词时，回退中文，再回退 key 本身 ——
 *   所以「英文还没铺到的地方」会自动显示中文，不会出现空白或 [missing]；
 * - 组件用 useT()：它订阅当前语言，用户切换语言时组件自动重渲染。
 *
 * 当前语言存在 settingsStore（language / setLanguage），持久化到 localStorage。
 * 词典按模块逐步补齐即可：这是「第一批」，覆盖设置窗口的框架与语言页。
 */
import { useSettings, type Lang } from '../store/settingsStore'

export const UI_LANGUAGES: ReadonlyArray<{ id: Lang; label: string }> = [
  { id: 'zh', label: '简体中文' },
  { id: 'en', label: 'English' }
]

type Entry = { zh: string; en: string }

const DICT: Record<string, Entry> = {
  'settings.title': { zh: '设置', en: 'Settings' },
  'settings.close': { zh: '关闭', en: 'Close' },
  // en 下在设置页顶部给一条汉化进度提示；zh 为空串（不显示）
  'settings.l10nNotice': {
    zh: '',
    en: 'Interface localization is in progress — sections without an English version still show Chinese for now.'
  },
  'section.timeline': { zh: '项目 / 画幅帧率', en: 'Project · Size & FPS' },
  'section.save': { zh: '保存 / 自动保存', en: 'Save & Autosave' },
  'section.models': { zh: '模型与工具', en: 'Models & Tools' },
  'section.ai': { zh: 'AI 剪辑', en: 'AI Editing' },
  'section.proxy': { zh: '代理素材 / 预览流畅度', en: 'Proxy Media & Preview' },
  'section.storage': { zh: '缓存与资产', en: 'Cache & Assets' },
  'section.mcp': { zh: 'MCP 接口（外部 Agent）', en: 'MCP (External Agents)' },
  'section.plugins': { zh: '插件', en: 'Plugins' },
  'section.beat': { zh: '音频节奏 / 节拍检测', en: 'Audio & Beat Detection' },
  'section.font': { zh: '字体', en: 'Fonts' },
  'section.mapdata': { zh: '地图数据', en: 'Map data' },
  'section.shortcuts': { zh: '快捷键', en: 'Shortcuts' },
  'section.experimental': { zh: '实验功能', en: 'Experimental features' },
  'section.diagnostics': { zh: '诊断 / 日志', en: 'Diagnostics & Logs' },
  'section.language': { zh: '语言', en: 'Language' },
  'language.title': { zh: '语言', en: 'Language' },
  'language.label': { zh: '界面语言', en: 'Interface language' },
  'language.hint': {
    zh: '切换软件界面显示语言。目前「简体中文」是完整界面；English 正在逐步铺开，尚未翻译的部分会暂时回退显示中文。',
    en: 'Switch the interface display language. Simplified Chinese is the complete interface; English is rolling out gradually, and parts not yet translated fall back to Chinese for now.'
  }
}

/**
 * 取某语言下 key 的文本；缺词回退中文，没有这个词条才回退 key 本身。
 *
 * 词条在、中文写的是空串 = 故意不显示（settings.l10nNotice 只在英文界面出提示）。
 * 原来这里最后还有一个 `|| key`，空串被当成缺词，中文界面的设置页顶部一直显示「settings.l10nNotice」这串字。
 */
export function translate(lang: Lang, key: string): string {
  const entry = DICT[key]
  if (!entry) return key
  return entry[lang] || entry.zh
}

/** 组件里取翻译函数；订阅当前语言，切换语言会触发重渲染。 */
export function useT(): (key: string) => string {
  const lang = useSettings((state) => state.language)
  return (key: string) => translate(lang, key)
}
