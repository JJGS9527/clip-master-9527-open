import type { ReactElement, SyntheticEvent } from 'react'
import { useFavorites, type FavoriteScope } from '../store/favoriteStore'

/**
 * 素材面板左侧的分类栏 + 卡片上的收藏星标。
 *
 * 动效、音效、视频效果 / 转场、贴纸动画、字幕效果都用这一套：
 * 左边一列分类（最上面固定是「收藏」），右边是这个分类的卡片网格。
 * 以前分类是顶部一排会换行的标签，分类一多就占掉三四行，网格被挤得只剩一半。
 */

/** 「收藏」分类的 id（各面板自己的分类 id 里不会有它） */
export const FAVORITES_CATEGORY = 'fav'

export type RailItem = {
  id: string
  label: string
  /** 右侧显示的数量；不给就不显示 */
  count?: number
  title?: string
}

export function CategoryRail({
  items,
  active,
  onSelect,
  favoriteCount,
  label
}: {
  items: RailItem[]
  active: string
  onSelect: (id: string) => void
  favoriteCount: number
  /** 给读屏的名字，例如「动效分类」 */
  label: string
}): ReactElement {
  return (
    <nav className="cat-rail" aria-label={label}>
      <button
        type="button"
        className={`cat-rail__item cat-rail__item--fav${active === FAVORITES_CATEGORY ? ' is-on' : ''}`}
        aria-pressed={active === FAVORITES_CATEGORY}
        title="收藏：卡片左上角点一下 ☆ 就收进来，常用的、喜欢的下次直接在这里找"
        onClick={() => onSelect(FAVORITES_CATEGORY)}
      >
        <span>★ 收藏</span>
        <em>{favoriteCount}</em>
      </button>
      <span className="cat-rail__sep" aria-hidden="true" />
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`cat-rail__item${active === item.id ? ' is-on' : ''}`}
          aria-pressed={active === item.id}
          title={item.title ?? item.label}
          onClick={() => onSelect(item.id)}
        >
          <span>{item.label}</span>
          {item.count !== undefined ? <em>{item.count}</em> : null}
        </button>
      ))}
    </nav>
  )
}

/** 星标里的事件都不往卡片上冒：卡片单击是试听 / 应用，双击是放到时间线，右键有的是删除 */
function stop(event: SyntheticEvent): void {
  event.stopPropagation()
}

/**
 * 卡片左上角的收藏星标。没收藏时只在悬停卡片时出现，收藏了一直亮着。
 */
export function FavStar({
  scope,
  id,
  name,
  hint
}: {
  scope: FavoriteScope
  id: string
  name?: string
  /** 没收藏时的悬停提示（默认指向左侧分类栏的「★ 收藏」；封面预设页的收藏是一个页签） */
  hint?: string
}): ReactElement {
  const on = useFavorites((state) => state.lists[scope].includes(id))
  const toggle = useFavorites((state) => state.toggle)
  return (
    <button
      type="button"
      className={`fav-star${on ? ' is-on' : ''}`}
      draggable={false}
      aria-pressed={on}
      aria-label={on ? `取消收藏：${name ?? id}` : `收藏：${name ?? id}`}
      title={on ? '已收藏（点一下取消）' : hint ?? '收藏：下次到左侧「★ 收藏」里直接找'}
      onPointerDown={stop}
      onMouseDown={stop}
      onDoubleClick={stop}
      onContextMenu={stop}
      onKeyDown={stop}
      onClick={(event) => {
        event.stopPropagation()
        toggle(scope, id)
      }}
    >
      {on ? '★' : '☆'}
    </button>
  )
}
