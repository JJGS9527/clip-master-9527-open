import { useCallback, useEffect, useState } from 'react'
import type { StorageInfo, StorageUsage } from '../../../shared/storage'
import { useEditor } from '../store'
import { useMusic } from '../store/musicStore'
import { desktopCall, uiAction, uiFail } from '../lib/uiLog'

function sizeText(bytes: number): string {
  if (bytes >= 1073741824) return `${(bytes / 1073741824).toFixed(2)} GB`
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`
  if (bytes > 0) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return '空'
}

function keyOf(path: string): string {
  return path.replace(/\//g, '\\').toLowerCase()
}

/** 当前工程 + 曲库里有多少条引用落在这个目录里（清理前要提醒）。 */
function referencesUnder(dir: string): number {
  const base = keyOf(dir.endsWith('\\') || dir.endsWith('/') ? dir : `${dir}\\`)
  const project = useEditor.getState().project
  let count = project.assets.filter((asset) => keyOf(asset.path).startsWith(base)).length
  count += useMusic.getState().tracks.filter((track) => keyOf(track.path).startsWith(base)).length
  return count
}

function UsageRow({
  item,
  onOpen,
  onClear,
  busy
}: {
  item: StorageUsage
  onOpen: () => void
  onClear?: () => void
  busy: boolean
}) {
  return (
    <div className="settings-list__row">
      <div className="settings-list__main">
        <strong title={item.dir}>
          {item.label}
          <span className="storage-size">
            {item.exists ? `${sizeText(item.bytes)} · ${item.files} 个文件` : '还没有'}
          </span>
        </strong>
        <p className="hint" title={item.dir}>
          {item.note}
        </p>
      </div>
      <button type="button" className="btn" onClick={onOpen} title={item.dir}>
        打开
      </button>
      {onClear ? (
        <button type="button" className="btn" disabled={busy || !item.files} onClick={onClear}>
          清理
        </button>
      ) : null}
    </div>
  )
}

/**
 * 设置 → 缓存与资产。
 *
 * 三块：当前工程缓存（按分类清）、全局缓存（代理 / 胶片条 / 临时文件 / 旧版目录）、
 * 资产目录（只能打开、换位置，**不提供任何删除**）。
 */
export function StorageSection() {
  const setStatus = useEditor((state) => state.setStatus)
  const [info, setInfo] = useState<StorageInfo | null>(null)
  const [busy, setBusy] = useState('')
  const [copyOnMove, setCopyOnMove] = useState(true)
  const [moveCache, setMoveCache] = useState(true)

  const refresh = useCallback((): void => {
    void desktopCall('settings', 'storageInfo', () => window.desktop.storageInfo())
      .then(setInfo)
      .catch((error: unknown) => setBusy(uiFail('settings', '读取缓存与资产信息失败', error)))
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const clear = async (scope: 'cache' | 'global', item: { id: string; label: string; dir: string }): Promise<void> => {
    const refs = scope === 'cache' || item.id === 'unsavedProject' ? referencesUnder(item.dir) : 0
    const choice = await window.desktop.confirmDialog({
      title: '清理缓存',
      message: `确定清理「${item.label}」吗？`,
      detail:
        (refs
          ? `当前工程 / 曲库里有 ${refs} 处引用了这个目录里的文件，清理后它们会变成「文件不存在」。\n想留着的先「保存为资产」。\n\n`
          : '') + `目录：${item.dir}\n这个操作不能撤销。`,
      buttons: ['清理', '取消'],
      defaultId: 1,
      cancelId: 1,
      type: refs ? 'warning' : 'question'
    })
    if (choice !== 0) return
    uiAction('settings', '清理缓存', { scope, id: item.id, 引用: refs })
    setBusy(`正在清理「${item.label}」…`)
    try {
      const result = await desktopCall('settings', 'storageClear', () => window.desktop.storageClear(scope, item.id))
      setBusy(result.message)
      setStatus(result.message)
    } catch (error) {
      setBusy(uiFail('settings', '清理缓存失败', error, { scope, id: item.id }))
    }
    refresh()
  }

  const open = (scope: 'cache' | 'global' | 'asset', id?: string): void => {
    void window.desktop
      .storageOpen(scope, id)
      .then((result) => {
        if (!result.ok) setBusy(result.message)
      })
      .catch((error: unknown) => setBusy(uiFail('settings', '打开目录失败', error)))
  }

  const changeAssetRoot = async (reset: boolean): Promise<void> => {
    if (!info) return
    const dir = reset
      ? info.assetRootDefault
      : await window.desktop.pickPath({ type: 'directory', title: '选择新的资产目录' })
    if (!dir) return
    setBusy('正在更换资产目录…')
    try {
      const result = await window.desktop.storageSetAssetRoot(dir, copyOnMove)
      setBusy(result.message)
      setStatus(result.message)
    } catch (error) {
      setBusy(uiFail('settings', '更换资产目录失败', error, { dir }))
    }
    refresh()
  }

  /** 换总缓存目录（reset = 恢复默认：程序目录下的「缓存」）。重启后生效 */
  const changeCacheRoot = async (reset: boolean): Promise<void> => {
    if (!info) return
    const dir = reset ? null : await window.desktop.pickPath({ type: 'directory', title: '选择总缓存目录（代理、胶片条、预览、配音等全局缓存都放这里）' })
    if (!reset && !dir) return
    uiAction('settings', '更换总缓存目录', { dir: dir ?? '(默认)', 搬过去: moveCache })
    setBusy(moveCache ? '正在把现有缓存复制到新目录（代理多的话要几分钟）…' : '正在更换总缓存目录…')
    try {
      const result = await window.desktop.storageSetCacheRoot(dir, moveCache)
      setBusy(result.message)
      setStatus(result.message)
      if (result.ok && result.restart) await askRestart()
    } catch (error) {
      setBusy(uiFail('settings', '更换总缓存目录失败', error, { dir }))
    }
    refresh()
  }

  const migrateLegacy = async (): Promise<void> => {
    setBusy('正在把旧位置的缓存复制到总缓存目录…')
    try {
      const result = await window.desktop.storageMigrateLegacyCache()
      setBusy(result.message)
      setStatus(result.message)
    } catch (error) {
      setBusy(uiFail('settings', '搬旧位置缓存失败', error))
    }
    refresh()
  }

  const askRestart = async (): Promise<void> => {
    const choice = await window.desktop.confirmDialog({
      title: '重启生效',
      message: '总缓存目录要重启程序后才生效，现在重启吗？',
      detail: '有未保存的修改时，关闭前照常会问要不要保存。',
      buttons: ['现在重启', '稍后'],
      defaultId: 0,
      cancelId: 1,
      type: 'question'
    })
    if (choice === 0) await window.desktop.relaunchApp()
  }

  const cacheTotal = info?.cache.reduce((sum, item) => sum + item.bytes, 0) ?? 0
  const assetTotal = info?.assets.reduce((sum, item) => sum + item.bytes, 0) ?? 0
  const globalTotal = info?.global.reduce((sum, item) => sum + item.bytes, 0) ?? 0
  const legacyCache = info?.global.find((item) => item.id === 'legacyCache')
  const cacheSourceText = !info
    ? ''
    : info.cacheRootSource === 'custom'
      ? '（自定义）'
      : info.cacheRootSource === 'default'
        ? '（默认：程序所在目录）'
        : `（兜底：${info.cacheRootReason ?? '程序目录写不进去'}）`

  return (
    <>
      <h3 className="settings-title">缓存与资产</h3>
      <p className="hint">
        AI 生成的东西（出图、配乐、音效、配音、动效、分镜、封面、合成帧、抠像…）默认放在
        <strong>当前工程的缓存目录</strong>，每类一个文件夹，可以在这里按分类单独清理。
        想长期留着、换个工程也能用，就在对应窗口里点「保存为资产」，它会被复制到
        <strong>资产目录</strong>的同名分类里。资产不能在软件里删除，只能到资产目录里手动删。
      </p>

      <h4 className="settings-subtitle">当前工程缓存 {info ? `· ${sizeText(cacheTotal)}` : ''}</h4>
      <p className="hint">
        位置：<code>{info?.projectCacheRoot ?? '—'}</code>
        {info?.projectCacheFallback ? (
          <>
            <br />
            工程还没保存过，生成物先放在「未保存工程」的缓存里（保存后新生成的会落到工程目录下的「缓存」）。
          </>
        ) : null}
      </p>
      <div className="settings-row">
        <button type="button" className="btn" onClick={() => open('cache')}>
          打开缓存目录
        </button>
        <button
          type="button"
          className="btn"
          disabled={!info || !cacheTotal || Boolean(busy && busy.startsWith('正在'))}
          onClick={() =>
            info && void clear('cache', { id: '*', label: '当前工程的全部缓存', dir: info.projectCacheRoot })
          }
        >
          清理全部工程缓存
        </button>
        <button type="button" className="btn" onClick={refresh}>
          刷新
        </button>
        {busy ? <span className="error-boundary__hint">{busy}</span> : null}
      </div>
      <div className="settings-list">
        {info?.cache.map((item) => (
          <UsageRow
            key={item.id}
            item={item}
            busy={Boolean(busy && busy.startsWith('正在'))}
            onOpen={() => open('cache', item.id)}
            onClear={() => void clear('cache', item)}
          />
        )) ?? <p className="hint">正在统计…</p>}
      </div>

      <h4 className="settings-subtitle">总缓存目录 {info ? `· ${sizeText(globalTotal)}` : ''}</h4>
      <p className="hint">
        位置：<code>{info?.cacheRoot ?? '—'}</code>
        {cacheSourceText}
        <br />
        代理、胶片条、转场 / 效果预览、配音、云端暂存、未保存工程的缓存都放在这里（工程自己的缓存仍跟着工程目录走）。
        默认是程序（exe）所在目录下的「缓存」文件夹；装在程序目录里时，卸载 / 覆盖安装可能会把它一起清掉 —— 缓存删了只会按需重建，
        想长期保留可以换到别的盘。<strong>更换后重启程序生效。</strong>
        {info?.cacheRootPending ? (
          <>
            <br />
            <strong>待生效：</strong>重启后改用 <code>{info.cacheRootPending}</code>
          </>
        ) : null}
      </p>
      <div className="settings-row">
        <button type="button" className="btn" onClick={() => open('global', 'cacheRoot')}>
          打开总缓存目录
        </button>
        <button
          type="button"
          className="btn"
          disabled={Boolean(busy && busy.startsWith('正在'))}
          onClick={() => void changeCacheRoot(false)}
        >
          更换位置…
        </button>
        {info && (info.cacheRootSource === 'custom' || info.cacheRootPending) ? (
          <button
            type="button"
            className="btn"
            disabled={Boolean(busy && busy.startsWith('正在'))}
            onClick={() => void changeCacheRoot(true)}
            title={info.cacheRootDefault}
          >
            恢复默认（程序目录）
          </button>
        ) : null}
        {info?.cacheRootPending ? (
          <button type="button" className="btn" onClick={() => void askRestart()}>
            立即重启
          </button>
        ) : null}
        <label className="settings-check">
          <input type="checkbox" checked={moveCache} onChange={(event) => setMoveCache(event.target.checked)} />
          更换时把现有缓存搬过去（复制后，旧位置在重启时删掉）
        </label>
      </div>
      {legacyCache ? (
        <div className="settings-row">
          <span className="hint">
            旧位置（userData）里还有 {sizeText(legacyCache.bytes)} 缓存，旧工程的代理可能还在用它们。
          </span>
          <button
            type="button"
            className="btn"
            disabled={Boolean(busy && busy.startsWith('正在'))}
            onClick={() => void migrateLegacy()}
          >
            搬到总缓存目录
          </button>
        </div>
      ) : null}

      <h4 className="settings-subtitle">全局缓存</h4>
      <p className="hint">
        不属于某个工程的派生数据：代理、胶片条、预览小视频、临时工作文件，以及旧版本留下的目录。
        代理 / 胶片条 / 预览清掉后会按需重建；「旧版目录」里的文件可能还被旧工程引用着，清之前确认一下。
        临时工作文件仍在系统临时目录里（本地 AI 引擎只认纯英文路径，不能跟着总缓存目录走）。
      </p>
      <div className="settings-list">
        {info?.global.map((item) => (
          <UsageRow
            key={item.id}
            item={item}
            busy={Boolean(busy && busy.startsWith('正在'))}
            onOpen={() => open('global', item.id)}
            onClear={() => void clear('global', item)}
          />
        )) ?? <p className="hint">正在统计…</p>}
      </div>

      <h4 className="settings-subtitle">资产目录 {info ? `· ${sizeText(assetTotal)}` : ''}</h4>
      <p className="hint">
        位置：<code>{info?.assetRoot ?? '—'}</code>
        {info && info.assetRoot !== info.assetRootDefault ? '（自定义）' : '（默认）'}
        <br />
        资产永久保存、所有工程通用。<strong>软件里没有删除资产的入口</strong>，不要的资产请到这个目录里手动删除。
      </p>
      <div className="settings-row">
        <button type="button" className="btn" onClick={() => open('asset')}>
          打开资产目录
        </button>
        <button type="button" className="btn" onClick={() => void changeAssetRoot(false)}>
          更换位置…
        </button>
        {info && info.assetRoot !== info.assetRootDefault ? (
          <button type="button" className="btn" onClick={() => void changeAssetRoot(true)}>
            恢复默认位置
          </button>
        ) : null}
        <label className="settings-check">
          <input type="checkbox" checked={copyOnMove} onChange={(event) => setCopyOnMove(event.target.checked)} />
          更换时把现有资产复制过去（旧目录里的文件保留）
        </label>
      </div>
      <div className="settings-list">
        {info?.assets.map((item) => <UsageRow key={item.id} item={item} busy={false} onOpen={() => open('asset', item.id)} />) ?? (
          <p className="hint">正在统计…</p>
        )}
      </div>
    </>
  )
}
