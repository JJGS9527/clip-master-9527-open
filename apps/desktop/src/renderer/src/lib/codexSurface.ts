/** 离屏编辑窗口没有系统拖放循环和原生下拉窗口，在同一份 DOM 中完成这两类交互。 */
export const isCodexSurface = typeof location !== 'undefined' && new URLSearchParams(location.search).get('host') === 'codex'

// 隐藏窗口没有系统焦点。Chromium 会更新 activeElement，却不一定发出
// focusout。属性栏用 onBlur 提交字幕和数值，离开工作台或从外部保存前也要提交。
export function commitSurfaceField(next: EventTarget | null = null): void {
  if (!isCodexSurface) return
  const field = document.activeElement
  if (!(field instanceof HTMLElement) || !field.matches('input,textarea,[contenteditable=true]') ||
      (next instanceof Node && field.contains(next))) return
  let sent = false
  const note = (): void => { sent = true }
  field.addEventListener('focusout', note)
  field.blur()
  field.removeEventListener('focusout', note)
  if (!sent && field.isConnected) {
    field.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: next }))
  }
}

export function installSurfaceInput(beforeClose: () => Promise<string>): () => void {
  const abort = new AbortController()
  const options = { signal: abort.signal, capture: true }
  window.addEventListener('pointerdown', (event) => {
    if (!document.hasFocus()) commitSurfaceField(event.target)
  }, options)
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Tab' || (event.ctrlKey && event.key.toLowerCase() === 's')) commitSurfaceField()
  }, options)
  let drag: { from: Element; over: Element | null; data: DataTransfer; tag: HTMLElement } | null = null
  let list: HTMLSelectElement | null = null
  const dismiss = (): void => {
    list?.remove()
    list = null
  }
  // 在 React 的 dragstart 处理器之后读取它填写的素材、动效和文件夹标识。
  window.addEventListener('dragstart', (e) => {
    if (e.defaultPrevented || !(e.target instanceof Element) || !e.dataTransfer) return
    const data = new DataTransfer()
    for (const type of e.dataTransfer.types) data.setData(type, e.dataTransfer.getData(type))
    if (!data.types.length) return
    e.preventDefault()
    const tag = document.createElement('div')
    tag.textContent = (e.target.textContent || '拖动').trim().slice(0, 28)
    tag.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;color:white;background:#245fbaed;padding:5px 9px;border-radius:4px;max-width:260px;overflow:hidden;white-space:nowrap'
    tag.style.left = e.clientX + 12 + 'px'
    tag.style.top = e.clientY + 12 + 'px'
    document.body.append(tag)
    drag = { from: e.target, over: null, data, tag }
  }, { signal: abort.signal })
  function dispatch(target: Element, type: string, e: MouseEvent, data: DataTransfer): boolean {
    return target.dispatchEvent(new DragEvent(type, {
      bubbles: true, cancelable: true, dataTransfer: data, clientX: e.clientX, clientY: e.clientY,
      ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, buttons: e.buttons
    }))
  }
  function finish(e: MouseEvent, drop: boolean): void {
    if (!drag) return
    const { from, data, tag, over } = drag
    drag = null
    tag.remove()
    const target = document.elementFromPoint(e.clientX, e.clientY)
    if (drop && target && !dispatch(target, 'dragover', e, data)) dispatch(target, 'drop', e, data)
    else if (over) dispatch(over, 'dragleave', e, data)
    dispatch(from, 'dragend', e, data)
  }
  window.addEventListener('mousemove', (e) => {
    if (!drag) return
    if (!(e.buttons & 1)) return finish(e, false)
    const next = document.elementFromPoint(e.clientX, e.clientY)
    drag.tag.style.left = e.clientX + 12 + 'px'
    drag.tag.style.top = e.clientY + 12 + 'px'
    if (drag.over !== next) {
      if (drag.over) dispatch(drag.over, 'dragleave', e, drag.data)
      if (next) dispatch(next, 'dragenter', e, drag.data)
      drag.over = next
    }
    if (next) dispatch(next, 'dragover', e, drag.data)
  }, options)
  window.addEventListener('mouseup', (e) => { if (drag) finish(e, true) }, options)
  const cancelDrag = (): void => {
    finish(new MouseEvent('mouseup'), false)
    dismiss()
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cancelDrag()
  }, options)
  // 宿主只能要求释放输入或准备退出。退出要等未保存标记送达主进程。
  const surface = window as Window & { kbReleaseInput?: (closing: boolean) => Promise<string> }
  surface.kbReleaseInput = async (closing) => {
    cancelDrag()
    commitSurfaceField()
    if (!closing) return ''
    await Promise.resolve()
    return beforeClose()
  }
  // size > 1 的 select 在 Chromium 页面内绘制，继承选项、禁用状态和键盘导航。
  document.addEventListener('mousedown', (e) => {
    const sel = e.target
    if (list && sel instanceof Node && list.contains(sel)) return
    dismiss()
    if (!(sel instanceof HTMLSelectElement) || e.button !== 0 || sel.disabled || sel.multiple || sel.size > 1) return
    e.preventDefault()
    const rect = sel.getBoundingClientRect()
    const box = sel.cloneNode(true) as HTMLSelectElement
    box.removeAttribute('id')
    box.removeAttribute('name')
    box.removeAttribute('class')
    box.size = Math.min(12, Math.max(2, sel.options.length))
    box.selectedIndex = sel.selectedIndex
    box.style.cssText = 'position:fixed;z-index:2147483647;display:block;max-width:90vw;height:auto;background:#25262a;color:#eee;border:1px solid #687387;border-radius:4px;padding:4px;font:13px "Segoe UI",sans-serif'
    box.style.minWidth = rect.width + 'px'
    list = box
    document.body.append(box)
    box.style.left = Math.max(0, Math.min(rect.left, innerWidth - box.offsetWidth - 4)) + 'px'
    box.style.top = Math.max(0, rect.bottom + box.offsetHeight > innerHeight ? rect.top - box.offsetHeight : rect.bottom) + 'px'
    box.focus({ preventScroll: true })
    box.selectedOptions[0]?.scrollIntoView({ block: 'nearest' })
    const commit = (): void => {
      if (box !== list || box.selectedIndex < 0) return
      sel.selectedIndex = box.selectedIndex
      dismiss()
      sel.dispatchEvent(new Event('input', { bubbles: true }))
      sel.dispatchEvent(new Event('change', { bubbles: true }))
      sel.focus({ preventScroll: true })
    }
    box.addEventListener('click', (event) => { if (event.target instanceof HTMLOptionElement) commit() })
    box.addEventListener('keydown', (event) => { if (event.key === 'Enter') commit() })
    box.addEventListener('blur', () => { if (box === list) dismiss() })
  }, options)
  return () => {
    delete surface.kbReleaseInput
    abort.abort()
    drag?.tag.remove()
    dismiss()
  }
}
