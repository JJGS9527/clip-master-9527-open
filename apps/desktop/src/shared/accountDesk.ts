/** 台账独立于定时队列。收片不会触发上传，直发命令需绑定具体稿件与目的地。 */
export const deskPlatforms = ['抖音', '快手', '视频号', '小红书', 'B站', 'YouTube', 'Instagram', '其他'] as const
export const channelNames = { desktop: '抖音桌面版', edge: '抖音网页版 · Edge', manual: '手动发布' } as const
export type DeskChannel = keyof typeof channelNames
export function deskEpisode(file: string): string | undefined {
  const name = file.split(/[\\/]/).pop() || ''
  // 按运营目录归档时，即使成片改名、复制到另一版或重新编码，仍然是同一期。
  // 只有明确的「第NN期-主题/第N版」两级结构才从目录取号，绝不拿版号充当集号。
  const n = /第\s*(\d+)\s*(?:集|期)/.exec(name)?.[1]
    ?? /(?:^|[\\/])第\s*(\d+)\s*期(?:[-－_ ][^\\/]*)?[\\/]第\d+版[\\/]/.exec(file)?.[1]
    ?? /^(\d{1,3})[ .、_－-]+/.exec(name)?.[1]
  return n ? String(Number(n)) : undefined
}
export type ExportCopy = { title: string; description: string }
export type SessionAction = 'check' | 'login' | 'switch' | 'logout'
export type DeskAccount = { id: string; name: string; platform: string; note: string; channel: DeskChannel }
export function channelOf(platform: string, value?: unknown): DeskChannel {
  if (platform !== '抖音') return 'manual'
  if (value === undefined || value === 'desktop') return 'desktop'
  if (value === 'edge' || value === 'manual') return value
  throw new Error('此账号的发布通道不受支持，请检查配置')
}
export type DeskSeries = { id: string; accountId: string; name: string; folder: string; remote: string }
export const deskLabels = {
  ready: '待发布', review: '待审批', approved: '已批准', returned: '已退回', verify: '待核实', published: '已发布'
}
export type DeskStatus = keyof typeof deskLabels
export type DeskDraft = { title: string; description: string; landscape: string; portrait: string; ai: boolean }
export type DeskVideo = DeskDraft & {
  id: string; seriesId: string; path: string; hash: string; stamp: string; source: string
  status: DeskStatus; revision: number; created: number; missing?: boolean
  submissionPending?: boolean; resumable?: boolean; message?: string; submitted?: number; published?: number; receipt?: string
  publishedVia?: DeskChannel; seal?: string; routedFrom?: string[]; history: { when: number; what: string }[]
}
export type DeskData = { version: 1; accounts: DeskAccount[]; series: DeskSeries[]; videos: DeskVideo[] }
export type DeskView = DeskData & { warnings: string[]; sessionNote?: string; focus?: string; prompt?: boolean; working?: { id: string; step: string } }
export type DirectPost = {
  channel?: 'desktop' | 'edge'
  /** 用户明确确认延续当前浏览器内的上传，禁止选择文件和自动重试。 */
  continueUploaded?: boolean
  /** 最早允许提交的本机时间（毫秒）。可以提前上传，等候后仍须核验原稿。 */
  notBefore?: number
  videoId: string; revision: number; accountId: string; seriesId: string
  accountName: string; collection: string; title: string
}
export type DeskAgent = { type: 'list'; seriesId?: string; videoId?: string; offset?: number; refresh?: boolean; verifyReceipt?: boolean }
  | ({ type: 'publish' } & DirectPost)
  | { type: 'review'; videoId: string; seriesId: string }
export type DeskCommand =
  | { type: 'read' | 'scan' | 'import' | 'pickVideo' }
  | ({ type: 'publish' } & DirectPost)
  | { type: 'batch'; items: { id: string; revision: number }[] }
  | { type: 'session'; id: string; action: SessionAction }
  | { type: 'account'; value: DeskAccount }
  | { type: 'series'; value: DeskSeries }
  | { type: 'remove'; kind: 'account' | 'series'; id: string }
  | ({ id: string; revision: number } & (
    | { type: 'edit'; draft: DeskDraft; seriesId: string }
    | { type: 'request' | 'approve' | 'fill' | 'resume' | 'show' | 'stop' | 'receipt' }
    | { type: 'return' | 'reset'; message: string }
    | { type: 'record'; when: number; receipt: string }
  ))
export type DeskNotice = { focus?: string; prompt?: boolean }
export type DeskApi = {
  enable: (on: boolean) => Promise<void>
  open: () => Promise<void>
  exports: (paths: string[], copy?: ExportCopy) => Promise<unknown>
  agent: (args: DeskAgent) => Promise<unknown>
  run: (command: DeskCommand) => Promise<DeskView>
  pick: (kind: 'folder' | 'cover') => Promise<string>
  onChanged: (fn: (notice: DeskNotice) => void) => () => void
}
