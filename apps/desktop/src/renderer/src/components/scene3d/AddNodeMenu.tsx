import type { Scene3d } from '@kb/project-schema'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFloatingMenu } from '../../lib/floatingMenu'
import { CATEGORIES, NODE_DEFS, PORT_LABEL, type NodeCategory, type NodeDef, type NodeVariant } from '../../lib/scene3dGraph'
import type { AddMenuRequest } from './context'

/** 菜单里的一项：一个节点，或者一个节点的一个现成样子（曲线的直线、圆环…） */
type MenuItem = { key: string; def: NodeDef; variant: NodeVariant | null; label: string; desc: string }

function menuItems(defs: readonly NodeDef[]): MenuItem[] {
  return defs.flatMap((def): MenuItem[] =>
    def.variants?.length
      ? def.variants.map((variant) => ({ key: `${def.type}:${variant.id}`, def, variant, label: variant.label, desc: variant.desc }))
      : [{ key: def.type, def, variant: null, label: def.label, desc: def.desc }]
  )
}

/** 这个节点能不能接上「从插口拖出来的那条线」 */
function fitsPort(def: NodeDef, port: AddMenuRequest['port']): boolean {
  if (!port) return true
  // 从输出口拖出来 → 要一个吃这种类型的输入口；从输入口拖出来 → 要一个出这种类型的输出口
  if (port.dir === 'out') return def.multiInput === port.type || def.inputs.some((item) => item.type === port.type)
  // 文字拆分的输出口随接着的文字变，加进来时还没有：从 3D 场景输入口拖出来不列它
  return def.outputs.some((item) => item.type === port.type)
}

/**
 * 添加节点菜单：左边分类、右边这一类的节点和一句说明，顶上直接打字搜。
 * 节点区左下角「+」、节点区 / 视口里按 Shift+A、从插口拖线落到空白处，都打开它。
 */
export function AddNodeMenu({
  request,
  graph,
  onPick,
  onClose
}: {
  request: AddMenuRequest
  graph: Scene3d
  /** variant = 选的是这个节点的哪个现成样子（没有样子的节点不给） */
  onPick: (type: string, variant?: string) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const defs = useMemo(() => NODE_DEFS.filter((def) => !def.hidden && fitsPort(def, request.port)), [request.port])
  const items = useMemo(() => menuItems(defs), [defs])
  const categories = CATEGORIES.filter((category) => defs.some((def) => def.category === category.id))
  const [category, setCategory] = useState<NodeCategory>(categories[0]?.id ?? 'input')
  const [hover, setHover] = useState(0)
  /** 上一次在列表上看到的鼠标位置（判断鼠标是不是真的动了，见列表项的 onPointerMove） */
  const pointerRef = useRef<{ x: number; y: number } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const { ref, style } = useFloatingMenu<HTMLDivElement>({ x: request.clientX, y: request.clientY, key: request.from })

  const q = query.trim().toLowerCase()
  /**
   * 名字（或节点类型名）里有这几个字的排前面，只是说明里提到的排后面；同一档里照节点表的顺序（打「合并」还是先出合并3D）。
   * 原来全按节点表的顺序：打「曲线实例」回车加进来的是「文字拆分」（它排在前面，说明里写着「接到曲线实例」）
   */
  const rank = (item: MenuItem): number => {
    if (item.label.toLowerCase().includes(q) || item.def.label.toLowerCase().includes(q) || item.def.type.toLowerCase().includes(q)) return 0
    return item.desc.includes(q) ? 1 : 2
  }
  const shown = q
    ? items
      .map((item) => ({ item, rank: rank(item) }))
      .filter((entry) => entry.rank < 2)
      .sort((a, b) => a.rank - b.rank)
      .map((entry) => entry.item)
    : items.filter((item) => item.def.category === category)
  const blocked = (def: NodeDef): string | null =>
    def.unique && graph.nodes.some((node) => node.type === def.type) ? `整张图只能有一个「${def.label}」` : null

  // 量好位置之前菜单是 visibility:hidden（见 useFloatingMenu），那时聚焦不上：摆好了再聚焦，打开就能直接打字
  const placed = style.visibility !== 'hidden'
  useEffect(() => {
    if (placed) inputRef.current?.focus()
  }, [placed])

  /**
   * 关掉菜单时把焦点还给打开它的那一块（节点区 / 视口）。
   * 不还的话焦点掉到 body 上：鼠标还在节点区里，接着按 Shift+A、Home、Delete 全都没反应，
   * 要把鼠标移出去再移回来才好。
   */
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    return () => {
      const now = document.activeElement
      if (opener && opener.isConnected && (!now || now === document.body)) opener.focus({ preventScroll: true })
    }
  }, [])
  useEffect(() => setHover(0), [query, category])

  // 点菜单外面就关
  useEffect(() => {
    const onDown = (event: PointerEvent): void => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose()
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [onClose, ref])

  const pick = (item: MenuItem | undefined): void => {
    if (!item || blocked(item.def)) return
    onPick(item.def.type, item.variant?.id)
  }

  return (
    <div
      ref={ref}
      className="s3d-addmenu"
      style={style}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
        else if (event.key === 'Enter') pick(shown[hover])
        else if (event.key === 'ArrowDown') setHover((value) => Math.min(shown.length - 1, value + 1))
        else if (event.key === 'ArrowUp') setHover((value) => Math.max(0, value - 1))
        else return
        event.preventDefault()
        event.stopPropagation()
      }}
    >
      <input
        ref={inputRef}
        className="s3d-addmenu-search"
        placeholder="搜索节点…（直接打字）"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {request.port ? (
        <div className="s3d-addmenu-note">只列能接上这个「{PORT_LABEL[request.port.type]}」插口的节点，选了就接上</div>
      ) : null}
      <div className="s3d-addmenu-body">
        {q ? null : (
          <div className="s3d-addmenu-cats">
            {categories.map((item) => (
              <button
                key={item.id}
                type="button"
                className={item.id === category ? 'on' : ''}
                onPointerEnter={() => setCategory(item.id)}
                onClick={() => setCategory(item.id)}
              >
                <i style={{ background: item.color }} />
                {item.label}
              </button>
            ))}
          </div>
        )}
        <div className="s3d-addmenu-items">
          {shown.length ? (
            shown.map((item, index) => {
              const reason = blocked(item.def)
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`${index === hover ? 'hover' : ''}${reason ? ' blocked' : ''}`}
                  title={reason ?? item.desc}
                  onPointerMove={(event) => {
                    /**
                     * 鼠标真的动了才跟着高亮。列表换了内容（打字搜索）时 Chromium 会对停着不动的鼠标补发一次进入事件，
                     * 原来用 pointerenter：鼠标停在列表上打字，高亮被拽到鼠标下面那一项，回车加进来的不是第一个结果
                     */
                    const last = pointerRef.current
                    pointerRef.current = { x: event.clientX, y: event.clientY }
                    if (last && last.x === event.clientX && last.y === event.clientY) return
                    if (index !== hover) setHover(index)
                  }}
                  onClick={() => pick(item)}
                >
                  <b>{item.label}</b>
                  <span>{reason ?? item.desc}</span>
                </button>
              )
            })
          ) : (
            <div className="s3d-addmenu-none">没有叫「{query}」的节点</div>
          )}
        </div>
      </div>
      <div className="s3d-addmenu-foot">节点区里按 Shift+A，在鼠标处打开同一个菜单</div>
    </div>
  )
}
