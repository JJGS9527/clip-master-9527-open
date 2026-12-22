/**
 * 素材预览（源监视器）的快捷键入口。
 *
 * 快捷键系统一个键位只能属于一条命令（见 shortcuts/commands.ts 的 buildKeymap），所以素材预览不另起一套
 * 「空格 / ← → / 加标记 / 删除」，而是让同一条命令**按焦点分流**：用户最后点的是素材预览（根节点带
 * `data-source-preview`），空格就播素材、Shift+M 就在素材上打标记、Delete 就删选中的标记；
 * 点的是时间线，照旧作用在时间线上。改键也只需要改一处。
 *
 * 素材预览挂载时把自己的控制函数登记进来（按根节点区分，开了两个素材预览也各管各的）。
 */
export type SourcePreviewControl = {
  togglePlay: () => void
  /** 逐帧步进（负数往回） */
  step: (frames: number) => void
  seekStart: () => void
  seekEnd: () => void
  /** 在当前帧打一个标记 */
  addMarker: () => void
  /** 删掉选中的标记 / 标记片段；什么都没选返回 false */
  deleteSelection: () => boolean
  clearMarkers: () => void
  /** 跳到上一个 / 下一个标记 */
  jumpMarker: (direction: 1 | -1) => void
  toggleWaveform: () => void
  /** 把选中的标记片段（没选就是播放头所在那一段）放进时间线播放头处 */
  insertSegment: () => void
}

const controls = new Map<HTMLElement, SourcePreviewControl>()
/** 最近一次操作过的素材预览（命令不是从键盘来、拿不到焦点时用它） */
let lastUsed: HTMLElement | null = null

export function registerSourcePreview(root: HTMLElement, control: SourcePreviewControl): () => void {
  controls.set(root, control)
  return () => {
    if (controls.get(root) === control) controls.delete(root)
    if (lastUsed === root) lastUsed = null
  }
}

/** 记下「用户刚在这个素材预览里操作过」 */
export function touchSourcePreview(root: HTMLElement): void {
  lastUsed = root
}

/** 焦点（或最后点过的元素）在某个素材预览里 → 返回它的控制函数，否则 null（命令照旧作用在时间线上） */
export function sourcePreviewFor(target: HTMLElement | null | undefined): SourcePreviewControl | null {
  const root = target?.closest<HTMLElement>('[data-source-preview]')
  if (!root) return null
  return controls.get(root) ?? null
}

/** 素材预览专属的命令（切波形、清标记…）：焦点不在素材预览里时退回最近用过的那个 */
export function sourcePreviewOrLast(target: HTMLElement | null | undefined): SourcePreviewControl | null {
  const direct = sourcePreviewFor(target)
  if (direct) return direct
  if (lastUsed?.isConnected) return controls.get(lastUsed) ?? null
  const first = controls.values().next()
  return first.done ? null : first.value
}
