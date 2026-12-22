/**
 * 发布窗口右边：任务列表（每个任务一张卡，每个平台一行状态）+ 正在跑的那一步。
 */
import type { ReactElement } from 'react'
import { publishPlatform, type PublishJob, type PublishState, type PublishTargetStatus } from '../../../shared/autoPublish'

const STATUS_LABEL: Record<PublishTargetStatus, string> = {
  pending: '待发',
  running: '发布中',
  done: '已发布',
  failed: '失败',
  needsLogin: '要登录',
  needsUser: '等你处理',
  canceled: '已取消'
}

function when(job: PublishJob): string {
  if (job.scheduleAt === null) return '马上发'
  const d = new Date(job.scheduleAt)
  return `定时 ${d.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
}

export function JobList({
  state,
  onEdit,
  setNotice,
  onDouyinLogin
}: {
  state: PublishState
  onEdit: (job: PublishJob) => void
  setNotice: (text: string) => void
  /** 抖音走官方接口时「登录」= 打开扫码框 */
  onDouyinLogin: () => void
}): ReactElement {
  const blocked = state.jobs.find(j => (j.douyinMode === 'desktop' || j.douyinMode === 'web') && j.targets.some(t =>
    t.platform === 'douyin' && t.startedAt && t.status !== 'pending' && t.status !== 'running' && t.status !== 'done'))
  const run = async (job: () => Promise<{ ok: boolean; message: string } | unknown>, done?: string): Promise<void> => {
    const result = (await job()) as { ok?: boolean; message?: string } | undefined
    setNotice(result && typeof result === 'object' && 'message' in result && result.message ? String(result.message) : done ?? '')
  }
  return (
    <section className="pub-jobs">
      {blocked && <div className="pub-desktop" role="status">
        <strong>抖音任务待核实 · {blocked.copy.title}</strong>
        <span>请先核对抖音内容管理。处理或移除这条任务后，队列会继续。</span>
        <button className="pub-btn" type="button" onClick={() => document.getElementById('pub-' + blocked.id)?.scrollIntoView({ block: 'center' })}>定位待处理任务</button>
      </div>}
      {state.running ? (
        <div className="pub-running" role="status">
          <span className="pub-dot" />
          <span>
            正在发 {publishPlatform(state.running.platform).name}：{state.running.step}
          </span>
          <button type="button" className="pub-btn" onClick={() => void run(() => window.desktop.autoPublishCancel(), '已请求停止')}>
            停止
          </button>
        </div>
      ) : null}
      {!state.jobs.length ? <p className="pub-empty">还没有发布任务：在左边选视频、勾平台，点「加入发布队列」。</p> : null}
      {state.jobs.map((job) => (
        <article key={job.id} id={'pub-' + job.id} className="pub-job">
          <header>
            <strong title={job.videoPath}>{job.videoPath.split(/[\\/]/).pop()}</strong>
            <span className="pub-muted">
              {when(job)}
              {job.targets.some(t => t.platform === 'douyin') && (job.douyinMode === 'desktop' ? ' · 桌面版' : job.douyinMode === 'web' ? ' · 网页' : ' · 官方接口')}
              {job.autoSubmit ? '' : ' · 只填不发'}
            </span>
          </header>
          <div className="pub-job__title">{job.copy.title || '（没写通用标题）'}</div>
          <ul className="pub-targets">
            {job.targets.map((target) => {
              const meta = publishPlatform(target.platform)
              const desktop = (job.douyinMode === 'desktop' || job.douyinMode === 'web') && target.platform === 'douyin'
              const douyinOfficial = job.douyinMode === 'official'
              const stopped = ['failed', 'needsUser', 'needsLogin', 'canceled'].includes(target.status)
              return (
                <li key={target.platform} className={`pub-target is-${target.status}${desktop && stopped ? ' pub-target--review' : ''}`}>
                  <span className="pub-target__name">{meta.name}</span>
                  <span className="pub-chip">{STATUS_LABEL[target.status]}</span>
                  <span className="pub-target__msg" title={target.message}>
                    {target.message ?? ''}
                  </span>
                  {target.status === 'needsLogin' ? (
                    <button
                      type="button"
                      className="pub-btn"
                      onClick={() => (target.platform === 'douyin' && douyinOfficial ? onDouyinLogin() : void run(() => window.desktop.autoPublishLogin(target.platform)))}
                    >
                      {target.platform === 'douyin' && douyinOfficial ? '扫码登录' : '登录'}
                    </button>
                  ) : null}
                  {/* 抖音（官方接口）只上传不发布的任务：确认后点「发布」用已传的视频投稿 */}
                  {target.platform === 'douyin' && target.status === 'needsUser' && target.remote?.videoId && !target.remote.submittedAt && !target.remote.itemId ? (
                    <button type="button" className="pub-btn pub-btn--primary" onClick={() => void run(() => window.desktop.autoPublishDouyinAct(job.id, 'publish'))}>
                      发布
                    </button>
                  ) : null}
                  {/* 上次投稿结果不确定、列表里没找到：用户在抖音里确认没发出去后才点 */}
                  {target.platform === 'douyin' && target.status === 'needsUser' && target.remote?.submittedAt && !target.remote.itemId ? (
                    <button type="button" className="pub-btn" title="先到抖音 App 里确认没有这条作品，否则会重复" onClick={() => void run(() => window.desktop.autoPublishDouyinAct(job.id, 'resubmit'))}>
                      重新投稿
                    </button>
                  ) : null}
                  {target.platform === 'douyin' && target.remote?.itemId ? (
                    <button type="button" className="pub-btn" onClick={() => void window.desktop.openExternal(`https://www.douyin.com/video/${target.remote?.itemId}`)}>
                      看作品
                    </button>
                  ) : null}
                  {desktop && stopped && target.startedAt ? (
                    <button type="button" className="pub-btn" onClick={() => void run(() => window.desktop.autoPublishDouyinAct(job.id, 'verified'))}>
                      已核实发布
                    </button>
                  ) : null}
                  {desktop && stopped && target.desktopReview ? (
                    <button type="button" className="pub-btn" onClick={() => void run(() => window.desktop.autoPublishDouyinAct(job.id, 'notPosted'))}>
                      确认未发，重试
                    </button>
                  ) : stopped ? (
                    <button type="button" className="pub-btn" onClick={() => void run(() => window.desktop.autoPublishRetry(job.id, target.platform))}>
                      重试
                    </button>
                  ) : null}
                </li>
              )
            })}
          </ul>
          <footer>
            <button type="button" className="pub-btn" disabled={!job.targets.some((t) => t.status !== 'done') || job.targets.some(t => t.desktopReview || t.status === 'running')} onClick={() => void run(() => window.desktop.autoPublishRetry(job.id))}>
              {job.autoSubmit ? '立即发布' : '立即填写'}
            </button>
            <button type="button" className="pub-btn" disabled={job.targets.some(t => t.desktopReview || t.status === 'running')} onClick={() => onEdit(job)}>
              改
            </button>
            <button
              type="button"
              className="pub-btn pub-btn--danger"
              disabled={job.targets.some(t => t.status === 'running')}
              onClick={() => void run(() => window.desktop.autoPublishRemove(job.id), '已删除任务（已经发出去的不受影响）')}
            >
              删除
            </button>
          </footer>
        </article>
      ))}
    </section>
  )
}
