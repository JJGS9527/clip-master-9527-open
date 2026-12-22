import { useEffect, useState } from 'react'
import type { ApiSettings } from '../../../shared/apiSettings'
import { invalidateApiSettingsCache } from './capabilityPick'
import { uiFail } from './uiLog'

/**
 * 各对话窗口用的 API 配置（厂商开没开、密钥填没填、有哪些模型）。
 *
 * 以前每个窗口都是挂载时 `getApiSettings()` 读一次存进自己的 state，之后再没人通知它：
 * 在「API 配置」里刚启用的厂商，对话窗口里一直显示「未启用」、发送按钮灰着，只能重启程序才认。
 *
 * 现在 API 配置存盘后主进程会广播 `apiSettings:changed`（见 main/index.ts 的 apiSettings:save），
 * 这里收到就重新读一遍。存盘可能发生在任何窗口（API 配置弹窗、字幕窗口记住转写模型、AI 工具改模型目录），
 * 所以靠主进程广播而不是在弹窗里手动通知。
 *
 * @param scope 日志分类（读失败时记在哪）
 */
export function useApiSettings(scope: string): ApiSettings | null {
  const [settings, setSettings] = useState<ApiSettings | null>(null)
  useEffect(() => {
    let alive = true
    // 广播可能连着来几次（例如保存后又自动存了一次），只认最后一次请求的结果
    let seq = 0
    const load = (): void => {
      const mine = ++seq
      void window.desktop
        .getApiSettings()
        .then((next) => {
          if (alive && mine === seq) setSettings(next)
        })
        .catch((error: unknown) => {
          if (!alive || mine !== seq) return
          // 拿不到 API 配置 → 厂商/模型下拉是空的，用户以为「没配过」
          uiFail(scope, '读取 API 配置失败，厂商与模型下拉会是空的', error)
          setSettings(null)
        })
    }
    load()
    const off = window.desktop.onApiSettingsChanged(() => {
      // 能力解析那份 2 秒缓存也作废，别让它挡住刚启用的厂商
      invalidateApiSettingsCache()
      load()
    })
    return () => {
      alive = false
      off()
    }
  }, [scope])
  return settings
}
