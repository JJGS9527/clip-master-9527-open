/**
 * 视频效果用的内置字体（文字遮罩一类：Anton、Bebas Neue、思源黑体 Heavy、抖音美好体…）。
 *
 * 字体文件随安装包带（resources/mg/styles/_shared/fonts，OFL-1.1 / Apache-2.0，许可证全文在同目录 licenses/），
 * 原来只给 MG 风格模板的场景页用。这里给它们起一套带 `KB ` 前缀的族名（不和系统里装的同名字体打架），
 * 启动时宿主和下载的字体走同一条路注册进 document.fonts（主进程 installedFontFiles 列出文件，
 * 渲染进程 loadBundledFonts）。
 *
 * 这个模块只管两件事：
 * - 档位 key → ctx.font 用的族名链（拉丁字体后面接思源黑体 Heavy，中文字落到它上面，不会退成宋体）；
 * - 宿主报告「注册进行中」的 promise：导出前 settleSources 等它，效果面板录缩略视频前也等它
 *   （缩略视频按 id 长期缓存，录的时候字体还没到就一直是回退字体）。
 *
 * key 会存进工程（效果参数 font），发布后不能改。
 */

export type EffectFontDef = {
  key: string
  /** 面板下拉里显示的名字 */
  label: string
  /** 注册用的 CSS 族名（带 KB 前缀，避免和本机装的同名字体混用不同版本） */
  family: string
  /** 文件里的字重（注册时用；画的时候也按它要，免得浏览器合成加粗） */
  weight: number
  /** resources/mg/styles/_shared/fonts 下的文件名 */
  file: string
  license: 'ofl-1.1' | 'apache-2.0'
  /** 只有拉丁字母：中文字要落到后备的黑体上 */
  latin: boolean
}

export const EFFECT_FONTS: readonly EffectFontDef[] = [
  { key: 'heavy', label: '思源黑体 Heavy（中文粗黑）', family: 'KB Heavy SC', weight: 900, file: 'noto-sans-sc-900.woff2', license: 'ofl-1.1', latin: false },
  { key: 'douyin', label: '抖音美好体', family: 'KB Douyin', weight: 700, file: 'douyin-sans-700.ttf', license: 'ofl-1.1', latin: false },
  { key: 'light', label: '思源黑体 Light（中文细黑）', family: 'KB Light SC', weight: 300, file: 'noto-sans-sc-300.woff2', license: 'ofl-1.1', latin: false },
  { key: 'serif', label: '思源宋体 Heavy', family: 'KB Serif SC', weight: 900, file: 'noto-serif-sc-900.woff2', license: 'ofl-1.1', latin: false },
  { key: 'kuaile', label: '站酷快乐体', family: 'KB KuaiLe', weight: 400, file: 'zcool-kuaile-400.woff2', license: 'ofl-1.1', latin: false },
  { key: 'marker', label: '霞鹜漫黑（手写感）', family: 'KB Marker', weight: 400, file: 'lxgw-marker-gothic-400.woff', license: 'ofl-1.1', latin: false },
  { key: 'longcang', label: '龙藏体（毛笔行书）', family: 'KB LongCang', weight: 400, file: 'long-cang-400.woff2', license: 'ofl-1.1', latin: false },
  { key: 'anton', label: 'Anton（英文窄粗）', family: 'KB Anton', weight: 400, file: 'anton-400.woff2', license: 'ofl-1.1', latin: true },
  { key: 'bebas', label: 'Bebas Neue（英文窄体）', family: 'KB Bebas', weight: 400, file: 'bebas-neue-400.woff2', license: 'ofl-1.1', latin: true },
  { key: 'poppins', label: 'Poppins Black（英文圆粗）', family: 'KB Poppins', weight: 900, file: 'poppins-900.woff2', license: 'ofl-1.1', latin: true },
  { key: 'unbounded', label: 'Unbounded（英文宽体）', family: 'KB Unbounded', weight: 800, file: 'unbounded-800.woff2', license: 'ofl-1.1', latin: true },
  { key: 'luckiest', label: 'Luckiest Guy（英文卡通）', family: 'KB Luckiest', weight: 400, file: 'luckiest-guy-400.woff2', license: 'apache-2.0', latin: true },
  { key: 'fraunces', label: 'Fraunces Soft（英文圆润粗衬线）', family: 'KB Fraunces Soft', weight: 900, file: 'fraunces-liquid.woff2', license: 'ofl-1.1', latin: true }
] as const

const BY_KEY = new Map(EFFECT_FONTS.map((item) => [item.key, item]))

/** 下拉选项（Sel 用的二元组） */
export function effectFontOptions(): Array<[string, string]> {
  return EFFECT_FONTS.map((item) => [item.key, item.label])
}

export function effectFontDef(key: string | undefined): EffectFontDef {
  return BY_KEY.get(key ?? '') ?? EFFECT_FONTS[0]
}

/** 中文后备：思源黑体 Heavy（随包）→ 本机装的思源黑体 / 雅黑 */
const CJK_FALLBACK = '"KB Heavy SC", "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", "PingFang SC", sans-serif'

/**
 * ctx.font 串。字重按字体文件自己的来（Anton 只有 400，要 900 会被浏览器合成加粗，笔画糊成一团）；
 * 拉丁字体后面接中文黑体。
 */
export function effectFont(key: string | undefined, px: number): string {
  const def = effectFontDef(key)
  const size = Math.max(1, Math.round(px))
  return `${def.weight} ${size}px "${def.family}", ${CJK_FALLBACK}`
}

// ── 注册进度（宿主报告） ────────────────────────────────────────────

let loading: Promise<void> | null = null
let settled = false
const listeners = new Set<() => void>()

/**
 * 宿主开始注册字体时调（renderer 启动时的 syncInstalledFonts）：
 * 导出 / 录缩略视频前等它，注册完通知预览重画一遍。
 */
export function setEffectFontsLoading(task: Promise<unknown>): void {
  settled = false
  const mine: Promise<void> = task.then(
    () => undefined,
    () => undefined
  )
  loading = mine
  void mine.then(() => {
    if (loading !== mine) return
    settled = true
    for (const listener of listeners) {
      try {
        listener()
      } catch {
        // 监听方出错不影响别的
      }
    }
  })
}

/** 字体注册完了吗（宿主没报告过 = 当作没有要等的） */
export function effectFontsSettled(): boolean {
  return settled || !loading
}

/** 等字体注册完（没有在注册的就立即返回） */
export function effectFontsReady(): Promise<void> {
  return loading ?? Promise.resolve()
}

export function onEffectFontsLoaded(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
