/**
 * 智能抠像模型（SAM 2.1）在界面这一侧的状态：装没装、正在下载的进度、推理设备。
 * 面板（TrackPanel）和预览编辑层（PreviewDoodle）共用；智能遮罩的签名也看它（装好之后旧的 GrabCut 遮罩自动重算）。
 */
import { create } from 'zustand'
import type { SamDownloadProgress, SamStatus } from '../../../../shared/samModel'
import { SAM_MODEL_BYTES } from '../../../../shared/samModel'
import { uiWarn } from '../uiLog'

type SamModelState = {
  status: SamStatus | null
  download: SamDownloadProgress | null
  error: string | null
}

export const useSamModel = create<SamModelState>(() => ({ status: null, download: null, error: null }))

let checking: Promise<SamStatus | null> | null = null

/** 问一次主进程模型在不在（并发调用合并成一次） */
export function refreshSamStatus(): Promise<SamStatus | null> {
  if (checking) return checking
  checking = (async () => {
    try {
      const status = await window.desktop.samStatus()
      useSamModel.setState({ status })
      return status
    } catch (error) {
      uiWarn('sam', '查询智能抠像模型状态失败', { detail: error instanceof Error ? error.message : String(error) })
      return null
    } finally {
      checking = null
    }
  })()
  return checking
}

/** 模型装好了（只看已知状态，不发请求；状态还没查过算没装） */
export function samReady(): boolean {
  return useSamModel.getState().status?.installed === true
}

/** 没查过就查一次再回答 */
export async function ensureSamStatus(): Promise<boolean> {
  const known = useSamModel.getState().status
  if (known) return known.installed
  return (await refreshSamStatus())?.installed === true
}

export const SAM_DOWNLOAD_MB = Math.round(SAM_MODEL_BYTES / 1048576)

let stopProgress: (() => void) | null = null

export async function downloadSamModel(): Promise<boolean> {
  if (useSamModel.getState().download && useSamModel.getState().download?.phase !== 'error') return false
  useSamModel.setState({ error: null, download: { received: 0, total: SAM_MODEL_BYTES, percent: 0, phase: 'download', message: '正在连接…' } })
  stopProgress?.()
  stopProgress = window.desktop.onSamDownloadProgress((progress) => useSamModel.setState({ download: progress }))
  try {
    const res = await window.desktop.samDownload()
    useSamModel.setState({ status: res.status, download: null, error: res.ok ? null : res.message })
    return res.ok
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    useSamModel.setState({ download: null, error: `下载失败：${message}` })
    return false
  } finally {
    stopProgress?.()
    stopProgress = null
  }
}
