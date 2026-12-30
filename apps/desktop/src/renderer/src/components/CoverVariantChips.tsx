/**
 * 封面窗口底栏的「比例版本」：AI 自动封面（设置 → AI 剪辑 → 封面）按比例各做一张，存在 coverStore.variants。
 *
 * - 点某个比例：把那张打开到编辑器（可撤销），之后在这里改会同步写回那个版本；
 * - 「存为 x:y」：把编辑器里的当前封面存成这个比例的版本（手动做的也能随视频导出成「视频名-4x3.png」）；
 * - 右键某个比例：删掉这个版本。
 */
import type { ReactElement } from 'react'
import { useEditor } from '../store'
import { COVER_VARIANT_RATIOS, hasVisibleCoverContent, isCoverVariantRatio, useCover } from '../store/coverStore'

export function CoverVariantChips({ busy, hasContent }: { busy: boolean; hasContent: boolean }): ReactElement | null {
  const variants = useCover((state) => state.variants)
  const active = useCover((state) => state.activeVariant)
  const aspect = useCover((state) => state.aspect)
  const loadVariant = useCover((state) => state.loadVariant)
  const saveVariant = useCover((state) => state.saveVariant)
  const removeVariant = useCover((state) => state.removeVariant)
  const setStatus = useEditor((state) => state.setStatus)
  const visible = useCover(hasVisibleCoverContent)
  const saved = COVER_VARIANT_RATIOS.filter((ratio) => hasVisibleCoverContent(variants[ratio]))
  const savable = isCoverVariantRatio(aspect) && active !== aspect ? aspect : null
  if (!saved.length && !savable) return null
  return (
    <span className="cover-variants" role="group" aria-label="封面比例版本">
      <span className="cover-variants__label" title="比例版本：导出视频时每个版本写一张「视频名-4x3.png」放在视频旁边">
        版本
      </span>
      {saved.map((ratio) => (
        <button
          type="button"
          key={ratio}
          className={`sub-mini${active === ratio ? ' sub-mini--primary' : ''}`}
          aria-pressed={active === ratio}
          disabled={busy}
          title={`${ratio} 版本${variants[ratio]?.origin?.name ? `（${variants[ratio]?.origin?.name}）` : ''}：点一下打开到编辑器，接着改会同步写回；右键删掉这个版本`}
          onClick={() => {
            if (loadVariant(ratio)) setStatus(`已打开 ${ratio} 封面版本：在这里改会同步写回这个版本（Ctrl+Z 可撤销打开）`)
          }}
          onContextMenu={(event) => {
            event.preventDefault()
            removeVariant(ratio)
            setStatus(`已删掉 ${ratio} 封面版本`)
          }}
        >
          {ratio}
        </button>
      ))}
      {savable ? (
        <button
          type="button"
          className="sub-mini"
          disabled={busy || !hasContent || !visible}
          title={`把当前封面存成 ${savable} 版本：导出视频时写成「视频名-${savable.replace(':', 'x')}.png」`}
          onClick={() => {
            saveVariant(savable)
            setStatus(`已存成 ${savable} 封面版本`)
          }}
        >
          存为 {savable}
        </button>
      ) : null}
    </span>
  )
}
