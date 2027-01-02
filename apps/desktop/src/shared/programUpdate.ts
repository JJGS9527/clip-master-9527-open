export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'current'
  | 'available'
  | 'manual'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'ready'
  | 'installing'
  | 'error'
export interface UpdatePreferences {
  autoCheck: boolean
  autoDownload: boolean
}
export interface ProgramUpdate extends UpdatePreferences {
  phase: UpdatePhase
  current: string
  latest?: string
  target?: string
  notes?: string
  downloaded: number
  size: number
  checkedAt?: number
  message?: string
  online: boolean
  packaged: boolean
  canResume?: boolean
}
export type UpdateCommand =
  'read' | 'check' | 'download' | 'pause' | 'import' | 'install' | { autoCheck: boolean } | { autoDownload: boolean }
export interface ProgramUpdateApi {
  command: (action: UpdateCommand) => Promise<ProgramUpdate>
  subscribe: (listener: (state: ProgramUpdate) => void) => () => void
}
