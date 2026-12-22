import { useState, type ReactElement } from 'react'
import type { FreeLibraryDirResult, FreeLibraryWhere } from '../../../shared/freeLibrary'
import type { MenuAnchor } from '../lib/floatingMenu'
import { desktopCall, uiFail } from '../lib/uiLog'
import { ContextMenu, type ContextMenuItem } from './ContextMenu'

/** 两页各自的叫法 */
export type FreeLibraryText = {
  /** 「无版权音乐」/「无版权音效」，也是文件夹名 */
  label: string
  /** 「曲库」/「音效库」 */
  noun: string
  /** 「曲库包」/「音效包」 */
  pack: string
  /** 「首」/「个」 */
  unit: string
  /** 数量后面跟的词：音乐不跟（「224 首」），音效跟「音效」（「681 个音效」） */
  countSuffix: string
  /** 「曲子」/「音效」 */
  item: string
}

export const FREE_MUSIC_TEXT: FreeLibraryText = { label: '无版权音乐', noun: '曲库', pack: '曲库包', unit: '首', countSuffix: '', item: '曲子' }
export const FREE_SFX_TEXT: FreeLibraryText = { label: '无版权音效', noun: '音效库', pack: '音效包', unit: '个', countSuffix: '音效', item: '音效' }

type Listing = FreeLibraryWhere & { dir: string; files: readonly unknown[] }

type Api = {
  pickDir: () => Promise<FreeLibraryDirResult>
  resetDir: () => Promise<FreeLibraryDirResult>
  openUnpackDir: () => Promise<string>
}

/** 1 GB 以上写 GB，以下写 MB */
function sizeText(bytes: number | undefined): string {
  if (!bytes) return ''
  return bytes >= 1073741824 ? `约 ${(bytes / 1073741824).toFixed(1)} GB` : `约 ${Math.round(bytes / 1048576)} MB`
}

/**
 * 「安装包只带了一部分」的提示和右上「完整曲库…」/「完整音效库…」按钮、菜单（无版权音乐、无版权音效两页共用）。
 *
 * 部分库、自定义位置、音效包未解压或找不到库时提供选择和重读入口。
 * 主进程每次现找库（main/freeLibrary.ts），换了位置 / 解压完重读清单就行。
 */
export function useFreeLibraryFull(opts: {
  listing: Listing | null
  text: FreeLibraryText
  /** desktopCall 日志里的名字前缀：freeMusic / freeSfx */
  ipc: 'freeMusic' | 'freeSfx'
  api: Api
  /** 重读清单 */
  reload: () => Promise<Listing>
  /** 重读前要做的（停掉试听） */
  beforeReload?: () => void
  setStatus: (message: string) => void
  setLoadError: (message: string) => void
}): { button: ReactElement | null; note: ReactElement | null; menu: ReactElement } {
  const { listing, text, ipc, api, setStatus, setLoadError } = opts
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null)
  const subset = listing?.subset
  const fullSize = sizeText(subset?.totalBytes)
  const count = (n: number): string => `${n.toLocaleString('en-US')} ${text.unit}${text.countSuffix}`

  const reload = (done?: (next: Listing) => void): void => {
    opts.beforeReload?.()
    void opts
      .reload()
      .then((next) => {
        setLoadError('')
        done?.(next)
      })
      .catch((error: unknown) => setLoadError(uiFail('sfx', `重新读取${text.label}失败`, error)))
  }

  const pick = (): void => {
    void desktopCall('sfx', `${ipc}PickDir`, () => api.pickDir())
      .then((result) => {
        if (result.canceled) return
        setStatus(result.message)
        if (result.ok) reload()
      })
      .catch((error: unknown) => setStatus(uiFail('sfx', `选择${text.noun}文件夹失败`, error)))
  }

  const reset = (): void => {
    void desktopCall('sfx', `${ipc}ResetDir`, () => api.resetDir())
      .then((result) => {
        setStatus(result.message)
        reload()
      })
      .catch((error: unknown) => setStatus(uiFail('sfx', `${text.noun}位置改回默认失败`, error)))
  }

  const openUnpack = (): void => {
    void desktopCall('sfx', `${ipc}OpenUnpackDir`, () => api.openUnpackDir())
      .then((problem) => {
        if (problem) setStatus(`打不开默认解压位置：${problem}`)
      })
      .catch((error: unknown) => setStatus(uiFail('sfx', '打开默认解压位置失败', error)))
  }

  const rescan = (): void => {
    reload((next) =>
      setStatus(next.subset ? `还没找到完整${text.noun}，先用安装包随带的 ${count(next.subset.included)}` : `已读到 ${next.files.length} ${text.unit}${text.label}：${next.dir}`)
    )
  }

  const items: ContextMenuItem[] = [
    {
      kind: 'title',
      label: subset ? `完整${text.noun} ${subset.total.toLocaleString('en-US')} ${text.unit}${fullSize ? `（${fullSize}）` : ''}` : `${text.noun}位置：${listing?.dir || '没找到'}`
    },
    { label: `选择${text.noun}文件夹…`, title: `选${text.pack}解压出来的「${text.label}」文件夹（解压到哪个盘都行）`, onClick: pick },
    {
      label: '打开默认解压位置',
      title: listing?.unpackDir ? `${text.pack}解压到这里（得到 素材\\${text.label}），软件自己会找到：${listing.unpackDir}` : '没有默认解压位置',
      onClick: openUnpack,
      disabled: !listing?.unpackDir
    },
    { label: `重新查找${text.noun}`, title: '解压完点这个就能用上，不用重启', onClick: rescan },
    { kind: 'sep' },
    {
      label: '改回默认位置',
      title: listing?.customDir ? `现在用的是选过的文件夹：${listing.customDir}` : '现在就是默认位置',
      onClick: reset,
      disabled: !listing?.customDir
    }
  ]

  const button =
    subset || listing?.customDir || (ipc === 'freeSfx' && listing && !listing.dir) ? (
      <button
        type="button"
        className="btn btn--mini"
        data-free-library-button={text.label}
        title={subset || !listing?.dir ? `选择或重新查找完整${text.noun}` : `${text.noun}位置：${listing.dir}`}
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect()
          setAnchor({ x: box.left, y: box.bottom + 4, key: `free-library-${ipc}` })
        }}
      >
        {`完整${text.noun}…`}
      </button>
    ) : null

  const note = subset ? (
    <p className="asset-note" data-free-library-subset={text.label}>
      {`安装包只带了 ${count(subset.included)}。完整${text.noun} ${subset.total.toLocaleString('en-US')} ${text.unit}${fullSize ? `（${fullSize}）` : ''}另有${text.pack}：` +
        `解压到任意盘后点右上「完整${text.noun}…」→「选择${text.noun}文件夹…」` +
        (listing?.unpackDir ? `；或者解压到 ${listing.unpackDir}，再点「完整${text.noun}…」→「重新查找${text.noun}」。` : '。')}
    </p>
  ) : null

  const menu = <ContextMenu anchor={anchor} items={anchor ? items : []} onClose={() => setAnchor(null)} />
  return { button, note, menu }
}
