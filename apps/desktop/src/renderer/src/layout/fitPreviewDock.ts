import { Actions, Model, RowNode, TabSetNode, type Node } from 'flexlayout-react'
import { DOCK } from './flexLayout'

const TAB_BAR = 26
const TRANSPORT = 40
const INSET = 10
const DOCK_ASPECT = 16 / 9
const MIN_ASSETS = 180
const MIN_INSPECTOR = 160
const MIN_PREVIEW = 160
/** 样式里 `--splitter-size` 的值；flexlayout 量到之前（挂载的头一帧）用它兜底 */
const SPLITTER = 4

function weightOf(node: Node): number {
  return node instanceof RowNode || node instanceof TabSetNode ? node.getWeight() : 0
}

/**
 * 让节目预览刚好是 16:9（左右不留黑边）：只在「项目」和「预览」之间挪宽度，「属性」保持它的占比。
 *
 * 所有尺寸都由**顶行自己的尺寸 + 三块的权重**推出来，不去量三块各自的 DOM：
 * - 有标签组最大化时，其余标签组是 `display:none`（量出来 0×0），最大化的那个铺满整个布局区。
 *   原来就是拿这些尺寸算的：项目栏被压到 180、属性栏压到 160，而且立刻存盘 ——
 *   取消最大化之后整个界面都变了，下次启动还是这样。
 * - 属性栏原来按「当前量到的像素宽」保持，一次量错就被永久固化；按权重占比保持，
 *   结果只取决于用户拖出来的比例和窗口大小，最大化 / 还原窗口来回几次都回到同一个样子。
 *
 * 有标签组最大化时直接不动；取消最大化的那一刻 App 会再调一次（最大化期间窗口可能变过大小）。
 */
export function fitPreviewDock(model: Model): void {
  if (model.getMaximizedTabset()) return
  const row = model.getNodeById(DOCK.top)
  if (!(row instanceof RowNode)) return
  const children = row.getChildren()
  if (children.length !== 3) return
  const assets = children.find((child) => child.getId() === DOCK.assets)
  const preview = children.find((child) => child.getId() === DOCK.preview)
  const inspector = children.find((child) => child.getId() === DOCK.inspector)
  if (!assets || !preview || !inspector) return

  const rowRect = row.getRect()
  if (rowRect.width < 400 || rowRect.height < 80) return
  const videoH = rowRect.height - TAB_BAR - TRANSPORT - INSET * 2
  if (videoH < 40) return

  const splitter = model.getSplitterSize() || SPLITTER
  const usable = rowRect.width - splitter * (children.length - 1)
  const total = children.reduce((sum, child) => sum + weightOf(child), 0)
  if (!(total > 0) || usable < MIN_ASSETS + MIN_PREVIEW + MIN_INSPECTOR) return
  const widthOf = (node: Node): number => (usable * weightOf(node)) / total

  const inspectorW = Math.max(MIN_INSPECTOR, widthOf(inspector))
  const desiredPreview = Math.round(videoH * DOCK_ASPECT + INSET * 2)
  const assetsW = Math.max(MIN_ASSETS, usable - desiredPreview - inspectorW)
  const previewW = Math.max(MIN_PREVIEW, usable - assetsW - inspectorW)
  if (Math.abs(widthOf(preview) - previewW) < 2 && Math.abs(widthOf(inspector) - inspectorW) < 2) return

  // 权重按子节点的实际顺序给（用户把属性拖到最左边也不会配错）
  const want = new Map<string, number>([
    [DOCK.assets, assetsW],
    [DOCK.preview, previewW],
    [DOCK.inspector, inspectorW]
  ])
  model.doAction(Actions.adjustWeights(DOCK.top, children.map((child) => want.get(child.getId()) ?? weightOf(child))))
}
