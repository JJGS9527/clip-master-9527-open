/**
 * 把下载好的字体文件注册进渲染进程。
 *
 * 和 `customAssets.ts` 是同一个形状的搬运：磁盘上有文件、内存里要有登记，
 * 中间这一次搬运必须在启动时跑，否则「已下载」的字体在画面上完全不起作用。
 *
 * ## 为什么要走 kb-media
 *
 * 渲染进程跑在 `file://` 下。`new FontFace(family, 'url(file:///…)')` 会被
 * 同源策略挡掉 —— Chromium 把每个 `file://` 文档当成独立的 opaque origin，
 * 读任何别的 file:// 资源都算跨源。所以字体必须经 `kb-media` 协议（自注册的
 * standard scheme，字体目录已在它的读取白名单里）。
 *
 * URL 在这里现算、不由主进程给：和 musicStore / sfxCatalog 一个口径，
 * 协议万一变化只改 `toMediaUrl` 一处。
 */

import { fontAvailability, loadBundledFonts, previewLog } from '@kb/preview-engine'
import { useSyncExternalStore } from 'react'
import type { InstalledFontFile } from '../../../shared/fontPacks'

export type FontInstallResult = {
  /** 成功注册的 FontFace 数量（按「族 + 字重」计） */
  registered: number
  /** 注册后，五个档位里有几档真的拿到了本档想要的字体 */
  faithful: number
  total: number
}

/**
 * 读一遍已装字体并注册。
 *
 * 可以重复调用：`loadBundledFonts` 内部按「族|字重|地址」去重，
 * 下载完一个新字体后再调一次即可，不用重启。
 */
export async function syncInstalledFonts(): Promise<FontInstallResult> {
  const started = performance.now()
  let files: InstalledFontFile[] = []
  try {
    files = await window.desktop.installedFontFiles()
  } catch (error) {
    // 读不到不该拦住启动：所有文字照常走系统字体，只是跨机器版式不一致
    previewLog.error('fonts', '读取已装字体失败，本次启动只用系统字体', error)
    return { registered: 0, faithful: 0, total: 0 }
  }

  if (files.length) {
    await loadBundledFonts(
      files.map((item) => ({
        family: item.family,
        weight: item.weight,
        url: window.desktop.toMediaUrl(item.file),
        license: item.license
      }))
    )
  }

  /**
   * 注册完立刻复核一遍「每档实际落到什么字体」。
   *
   * 这一步是必要的，不是好看：`FontFace.load()` 成功只说明文件能解析，
   * **不**说明 `FONT_FACES` 里写的族名和字体文件内部的族名对得上。对不上的话
   * 一切照旧回退，而日志里却是一片「加载成功」—— 那种不一致只能这样发现。
   */
  const avail = fontAvailability()
  const faithful = avail.filter((item) => item.faithful).length
  previewLog.log('fonts', 'info', '字体注册完成', {
    注册数: files.length,
    档位到位: `${faithful}/${avail.length}`,
    逐档: avail.map((item) => `${item.label}→${item.resolved || '(系统默认)'}`).join(' '),
    ms: Math.round(performance.now() - started)
  })
  for (const item of avail) {
    if (item.faithful) continue
    previewLog.log('fonts', 'debug', `「${item.label}」这一档没有拿到本档字体，会回退`, {
      落到: item.resolved || '(系统默认)',
      候选: item.probes.map((p) => `${p.family}${p.available ? '✓' : '✗'}`).join(' ')
    })
  }
  if (files.length) bumpInstalledFonts()
  return { registered: files.length, faithful, total: avail.length }
}

/**
 * 字体注册的版本号：每注册完一批 +1。
 *
 * 字体下拉框（fontOptions）的「（需下载）」标注读的是 fontKit 里的可用性缓存，那份缓存在注册完会清掉重量，
 * 但改它不会让任何组件重渲染。原来靠 App 每次状态栏变化顺带把面板整体重画一遍掩盖过去；
 * 现在停靠区不再跟着 App 重画，用到 fontOptions 的组件要订阅这个版本号（useInstalledFontsRev）。
 */
let fontsRev = 0
const fontsListeners = new Set<() => void>()

function bumpInstalledFonts(): void {
  fontsRev += 1
  for (const listener of fontsListeners) listener()
}

function subscribeInstalledFonts(listener: () => void): () => void {
  fontsListeners.add(listener)
  return () => fontsListeners.delete(listener)
}

/** 订阅字体注册版本号（返回值本身不用，订阅就是为了在注册完后重渲染） */
export function useInstalledFontsRev(): number {
  return useSyncExternalStore(subscribeInstalledFonts, () => fontsRev)
}
