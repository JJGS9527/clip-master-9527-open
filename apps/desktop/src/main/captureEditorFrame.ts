import type { IpcMainInvokeEvent, Rectangle, WebContents } from 'electron'

// 截取的范围严格限定为发起请求的剪辑主窗口。本功能没有桌面、其他窗口或文件读取权限。
const editors = new WeakSet<WebContents>()

export function registerEditorSurface(contents: WebContents): void {
  editors.add(contents)
}

export async function captureEditorFrame(event: IpcMainInvokeEvent, crop?: Rectangle): Promise<string> {
  const contents = event.sender
  if (!editors.has(contents) || !event.senderFrame || event.senderFrame !== contents.mainFrame) {
    throw new Error('只能在剪辑主窗口生成片头')
  }
  if (crop && (![crop.x, crop.y, crop.width, crop.height].every(Number.isSafeInteger) ||
    crop.x < 0 || crop.y < 0 || crop.width < 1 || crop.height < 1)) {
    throw new Error('时间线截取区域无效')
  }
  // DOM 是 CSS 像素，capturePage 的选区用 DIP，屏幕像素比由 Electron 处理。
  const z = contents.getZoomFactor()
  const area = crop && {
    x: Math.round(crop.x * z), y: Math.round(crop.y * z),
    width: Math.round(crop.width * z), height: Math.round(crop.height * z)
  }
  const frame = await contents.capturePage(area, { stayHidden: true })
  if (frame.isEmpty()) throw new Error('没有捕获到剪辑窗口，请恢复窗口后重试')
  return frame.toPNG().toString('base64')
}
