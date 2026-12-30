import { ModelQueue } from './ModelQueue'
import { useEffect, useRef, useState, type ReactNode } from 'react'

export type MenuItem = {
  label: string
  action?: () => void
  shortcut?: string
  disabled?: boolean
  /**
   * 勾选项（面板显示 / 隐藏这一类）：勾 = 显示着，不勾 = 没显示。
   *
   * 可以给函数：菜单展开那一刻现算。flexlayout 的布局是原地改的，App 不会因为关了一个页签就重渲染，
   * 存一个布尔值的话菜单里的勾会停在上一次的状态。不给 = 普通命令项，不画勾的位置。
   */
  checked?: boolean | (() => boolean)
  /** 跟在名字后面的小标签（比如「实验功能」） */
  badge?: string
  /** 悬停提示（灰掉的项说明为什么灰、去哪打开） */
  title?: string
  /**
   * 子菜单：鼠标悬停在这一项上时在右边展开（「设置 → 扩展」的插件列表）。可以再套一层。
   * 同时给了 action 的：点这一项本身执行 action，悬停展开子菜单；没给 action 的点一下也是展开 / 收起。
   */
  submenu?: MenuItem[]
}

export type Menu = {
  title: string
  items?: MenuItem[]
  action?: () => void
  /** 只对单按钮的顶层项生效：灰掉、点不动 */
  disabled?: boolean
  badge?: string
  /** 顶层按钮的悬停提示 */
  tooltip?: string
}

export const menuDivider: MenuItem = { label: '-' }

type MenuBarProps = {
  menus: Menu[]
  status?: string
  brand?: string
  /** 紧跟在菜单后面的额外按钮（「账号」） */
  accessory?: ReactNode
}

/** 一列菜单项（下拉菜单本身，或者某一项右边展开的子菜单） */
function MenuList({ items, onRun, className }: { items: MenuItem[]; onRun: (item: MenuItem) => void; className: string }) {
  /** 现在展开着哪一项的子菜单（下标） */
  const [subOpen, setSubOpen] = useState<number | null>(null)
  // 这一列里只要有一项能勾，所有项都留出勾的位置，名字才对得齐
  const checkColumn = items.some((item) => item.checked !== undefined)
  return (
    <div className={className} role="menu">
      {items.map((item, i) => {
        if (item.action === undefined && item.label === '-' && !item.submenu) {
          return <div key={`d${i}`} className="menu-divider" />
        }
        const checkable = item.checked !== undefined
        const checked = typeof item.checked === 'function' ? item.checked() : item.checked === true
        const hasSub = Boolean(item.submenu) && !item.disabled
        const open = hasSub && subOpen === i
        return (
          // 灰掉的项自己不出悬停提示，提示挂在外面这一层上；有子菜单的挂在按钮上（不然子菜单里每一项都冒这一条提示）
          <div
            key={item.label + i}
            className={`menu-entry-wrap${hasSub ? ' menu-entry-wrap--sub' : ''}`}
            title={hasSub ? undefined : item.title}
            onPointerEnter={() => setSubOpen(hasSub ? i : null)}
          >
            <button
              type="button"
              role={checkable ? 'menuitemcheckbox' : 'menuitem'}
              aria-checked={checkable ? checked : undefined}
              aria-haspopup={hasSub ? 'menu' : undefined}
              aria-expanded={hasSub ? open : undefined}
              title={hasSub ? item.title : undefined}
              className={`menu-entry${checkable && checked ? ' is-checked' : ''}${open ? ' is-open' : ''}`}
              disabled={item.disabled}
              onClick={() => {
                if (hasSub && !item.action) setSubOpen(open ? null : i)
                else onRun(item)
              }}
            >
              <span className="menu-entry__label">
                {checkColumn ? (
                  <span className="menu-check" aria-hidden="true">
                    {checkable && checked ? '✓' : ''}
                  </span>
                ) : null}
                <span>{item.label}</span>
                {item.badge ? <span className="menu-badge">{item.badge}</span> : null}
              </span>
              {hasSub ? (
                <span className="menu-submenu-arrow" aria-hidden="true">
                  ›
                </span>
              ) : item.shortcut ? (
                <span className="menu-shortcut">{item.shortcut}</span>
              ) : null}
            </button>
            {open && item.submenu ? <MenuList items={item.submenu} onRun={onRun} className="menu-dropdown menu-submenu" /> : null}
          </div>
        )
      })}
    </div>
  )
}

export function MenuBar({ menus, status, brand = '剪辑高手9527', accessory }: MenuBarProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (openIndex === null) return
    const onDocPointerDown = (event: PointerEvent): void => {
      if (barRef.current && !barRef.current.contains(event.target as Node)) {
        setOpenIndex(null)
      }
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpenIndex(null)
    }
    document.addEventListener('pointerdown', onDocPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDocPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [openIndex])

  const runItem = (item: MenuItem): void => {
    if (item.disabled || !item.action) return
    setOpenIndex(null)
    item.action()
  }

  return (
    <div className="menubar" ref={barRef}>
      {menus.map((menu, index) => {
        if (menu.action && !menu.items?.length) {
          return (
            // 灰掉的按钮自己不出悬停提示（disabled 不收鼠标事件），提示挂在外面这一层上
            <div key={menu.title} className={menu.title === '支持与关注' ? 'menubar-item-wrap cm-support-menu' : 'menubar-item-wrap'} title={menu.tooltip}>
              <button
                type="button"
                className={`menubar-title${menu.badge ? ' menubar-title--badge' : ''}`}
                data-badge={menu.badge}
                disabled={menu.disabled}
                onClick={() => {
                  if (menu.disabled) return
                  setOpenIndex(null)
                  menu.action?.()
                }}
              >
                {menu.title}
              </button>
            </div>
          )
        }
        const open = openIndex === index
        return (
          <div key={menu.title} className="menubar-item-wrap">
            <button
              type="button"
              className={`menubar-title${open ? ' menubar-title--open' : ''}`}
              onClick={() => setOpenIndex(open ? null : index)}
              onPointerEnter={() => openIndex !== null && setOpenIndex(index)}
            >
              {menu.title}
            </button>
            {open ? <MenuList items={menu.items ?? []} onRun={runItem} className="menu-dropdown" /> : null}
          </div>
        )
      })}
      {accessory}
      <div className="menubar-spacer" />
      <ModelQueue />
      {status ? <span className="menubar-status">{status}</span> : null}
      <span className="menubar-brand">{brand}</span>
    </div>
  )
}
