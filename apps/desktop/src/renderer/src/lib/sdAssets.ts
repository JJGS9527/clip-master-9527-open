import { useEffect, useState } from 'react'
import { isComponentModel, modelsOfKind, type ApiModelInfo } from '../../../shared/apiSettings'
import type { SdStyleAssets } from '../../../shared/canvasImage'
import { uiFail } from './uiLog'

/**
 * 本地 SD 出图模型与风格资产的读取。
 *
 * 数据源和「API 配置」弹窗完全相同（主进程扫模型目录 / 风格资产目录），
 * 两边看到的列表必须一致，否则用户会遇到「配置里有、面板里没有」这种查不出原因的问题。
 *
 * 注意：`InfiniteCanvasPanel` 里还有一份更早的内联实现（带画布自己的提示文案）。
 * 下次改动模型列表读取时两处都要看，别只改一处。
 */

export type SdModelList = {
  /** 主模型（排除配套组件，如 VAE / 文本编码器） */
  models: ApiModelInfo[]
  /** 给界面直接显示的一行说明：扫到几个、还是只有官方目录、还是读失败 */
  note: string
  loading: boolean
}

export function useSdModels(): SdModelList {
  const [models, setModels] = useState<ApiModelInfo[]>([])
  const [note, setNote] = useState('正在读取模型列表…')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let alive = true
    void window.desktop
      .listApiModels('sd')
      .then((result) => {
        if (!alive) return
        const mains = modelsOfKind(result.models, 'image').filter((item) => !isComponentModel(item))
        setModels(mains)
        setNote(
          mains.length
            ? result.source === 'live'
              ? `扫到 ${mains.length} 个本地模型`
              : `模型目录里没扫到文件，列的是官方目录（${mains.length} 个）`
            : '模型目录里没有模型，先去「API 配置 → Stable Diffusion.cpp」下载'
        )
        setLoading(false)
      })
      .catch((error: unknown) => {
        if (!alive) return
        uiFail('storyboard', '读取 SD 模型列表失败', error)
        setNote('读不到模型列表，留空会用引擎默认模型')
        setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])
  return { models, note, loading }
}

export function useSdStyleAssets(): SdStyleAssets | null {
  const [assets, setAssets] = useState<SdStyleAssets | null>(null)
  useEffect(() => {
    let alive = true
    void window.desktop
      .listSdStyleAssets()
      .then((result) => {
        if (alive) setAssets(result)
      })
      .catch((error: unknown) => {
        if (alive) uiFail('storyboard', '读取风格资产目录失败', error)
      })
    return () => {
      alive = false
    }
  }, [])
  return assets
}

/**
 * 把「当前选中但不在列表里」的值补进下拉。
 *
 * 老工程存的模型名可能已经被删掉了，或者是用户手填的。不补的话一进面板
 * 下拉就会自动跳到第一项 —— 等于悄悄改了用户的设置，而且他不会发现。
 */
export function withCurrent<T extends { id: string; name: string }>(list: T[], current: string, make: (id: string) => T): T[] {
  const value = current.trim()
  if (!value || list.some((item) => item.id === value)) return list
  return [make(value), ...list]
}
