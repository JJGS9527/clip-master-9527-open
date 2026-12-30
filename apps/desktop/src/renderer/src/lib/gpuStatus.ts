import { useEditor } from '../store'
import { desktopCall } from './uiLog'

type Status = Awaited<ReturnType<typeof window.desktop.getGpuStatus>>
let pending: Promise<Status> | undefined

/** Boot and a first export may overlap. A pending device probe is not a negative result. */
export function ensureGpuStatus(): Promise<Status> {
  const current = useEditor.getState().gpu
  if (current) return Promise.resolve(current)
  if (!pending) {
    pending = desktopCall('boot', 'getGpuStatus', () => window.desktop.getGpuStatus())
      .then(gpu => {
        useEditor.getState().setGpu(gpu)
        return gpu
      })
      .finally(() => { pending = undefined })
  }
  return pending
}
