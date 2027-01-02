import type { BrowserWindow } from 'electron'
export type PanelState = {
  ok: boolean
  running: boolean
  connected: boolean
  displayed: boolean
  panel_url?: string
  message: string
}
export interface EditorPanel { stop(): void; status(): PanelState }
export function createSession(
  win: BrowserWindow, pages: {html: string; js: string; css: string},
  authorize: (code: string) => Promise<boolean>, onDone: () => void
): Promise<EditorPanel>
