import { useEffect, useState } from 'react'
import type { ExternalAssetTab } from '../../../shared/externalAssets'
import type { ExternalAssetUse } from '../store/settingsStore'
import { desktopCall, uiAction, uiFail } from '../lib/uiLog'

/** 素材来源里算「画面素材」的外部资产切换项（表情包只给表情包剪辑用，不在这里） */
export const EXTERNAL_FOOTAGE_TABS: readonly ExternalAssetTab[] = ['视频', '图像', 'GIF', '动画']
export const EXTERNAL_SFX_TABS: readonly ExternalAssetTab[] = ['音效']
export const EXTERNAL_MUSIC_TABS: readonly ExternalAssetTab[] = ['音乐']

/** 外部资产用法三档的文案（音效 / 配乐 / 素材来源各自传一套） */
export type ExternalUseLabels = Record<ExternalAssetUse, string>

/**
 * 设置 → AI 剪辑 里「外部资产」用法的下拉框。
 *
 * 外部资产是程序目录 外部资产\ 下用户自己放的素材（和「外部资产」窗口同一份），
 * 这里只决定 AI 剪辑时用不用、排在哪；文件夹本身在下面的状态行里打开。
 */
export function ExternalAssetUseField({
  label,
  value,
  labels,
  onChange
}: {
  label: string
  value: ExternalAssetUse
  labels: ExternalUseLabels
  onChange: (value: ExternalAssetUse) => void
}) {
  return (
    <label className="music-dialog__field">
      <span>{label}</span>
      <select
        value={value}
        onChange={(event) => {
          const next = event.target.value
          onChange(next === 'prefer' || next === 'off' ? next : 'mix')
        }}
      >
        <option value="prefer">{labels.prefer}</option>
        <option value="mix">{labels.mix}</option>
        <option value="off">{labels.off}</option>
      </select>
    </label>
  )
}

/**
 * 外部资产几个切换项现在各有多少个文件，外加「打开文件夹」。
 *
 * 设置页打开时读一次（和外部资产窗口走同一个 externalAssets:list），让用户知道 AI 能挑的有多少；
 * 往文件夹里放了东西之后点「刷新」重读。
 */
export function ExternalAssetStatus({ tabs }: { tabs: readonly ExternalAssetTab[] }) {
  const [counts, setCounts] = useState<Partial<Record<ExternalAssetTab, string>>>({})
  const [problem, setProblem] = useState('')
  const key = tabs.join('|')

  const refresh = (): (() => void) => {
    let alive = true
    setProblem('')
    void Promise.all(
      tabs.map((tab) =>
        desktopCall('settings', 'externalAssetsList', () => window.desktop.externalAssetsList(tab), {
          data: { tab },
          summarize: (value) => ({ 文件: value.total, 截断: value.truncated })
        })
          .then((listing): [ExternalAssetTab, string] => [
            tab,
            listing.error ? `读取失败（${listing.error}）` : `${listing.total}${listing.truncated ? '+' : ''} 个`
          ])
          .catch((error: unknown): [ExternalAssetTab, string] => [tab, `读取失败（${uiFail('settings', '读取外部资产失败', error, { tab })}）`])
      )
    ).then((rows) => {
      if (alive) setCounts(Object.fromEntries(rows) as Partial<Record<ExternalAssetTab, string>>)
    })
    return () => {
      alive = false
    }
  }

  // tabs 是每次渲染新建的数组，按内容（key）判断要不要重读
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(refresh, [key])

  const openDir = (tab: ExternalAssetTab): void => {
    uiAction('settings', '打开外部资产文件夹', { tab })
    void desktopCall('settings', 'externalAssetsOpenDir', () => window.desktop.externalAssetsOpenDir(tab))
      .then((message) => setProblem(message ? `打不开外部资产文件夹：${message}` : ''))
      .catch((error: unknown) => setProblem(uiFail('settings', '打开外部资产文件夹失败', error, { tab })))
  }

  return (
    <>
      <p className="hint">
        外部资产：
        {tabs.map((tab, index) => (
          <span key={tab}>
            {index ? ' · ' : ''}
            {tab} {counts[tab] ?? '读取中…'}{' '}
            <button type="button" className="btn btn--mini" onClick={() => openDir(tab)}>
              打开文件夹
            </button>
          </span>
        ))}{' '}
        <button type="button" className="btn btn--mini" onClick={() => void refresh()}>
          刷新
        </button>
      </p>
      {problem ? <p className="hint hint--warn">{problem}</p> : null}
    </>
  )
}
