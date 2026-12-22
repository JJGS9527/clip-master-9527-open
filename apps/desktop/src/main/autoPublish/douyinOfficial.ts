/**
 * 「自动发布」里抖音走官方接口的那一段（设置「抖音发布方式」= 官方接口，默认）：不开浏览器，
 * 调抖音官方组件 douyin-open-cli 上传、投稿、核对（流程见 main/douyinCli/core/publish.ts）。
 *
 * 和网页脚本的差别：
 * - 作品描述只有一个字段：标题 / 简介 / #话题 / AI 声明按行拼好（shared/douyinCli.ts 的 buildDouyinText）；
 * - 「填完自动点发布」关着 = 只上传视频和封面，停在投稿前，等用户在任务里点「发布」；
 * - 已上传的视频记在任务里（remote.videoId），重试不重传；投稿结果不确定时不自动重投，等用户核对后点「重新投稿」。
 */
import { existsSync } from 'node:fs'
import { buildDouyinText, DEFAULT_DOUYIN_OPTIONS, DOUYIN_VISIBILITY_LABEL } from '../../shared/douyinCli'
import { pickPublishCover, publishPlatform, type PublishJob, type PublishTarget } from '../../shared/autoPublish'
import { mainError, mainLog } from '../fileLog'
import { DouyinFlowError, publishToDouyin } from '../douyinCli/core/publish'
import { douyinCli, installInfo, markLoggedOut } from '../douyinCli/service'
import { patchTarget, publishSettings, setLogin } from './store'

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

export async function runDouyinOfficial(job: PublishJob, target: PublishTarget, signal: AbortSignal, step: (label: string) => void): Promise<void> {
  const settings = publishSettings()
  const meta = publishPlatform('douyin')
  const base = target.copy ?? job.copy
  const built = buildDouyinText({ title: base.title, description: base.description, tags: base.tags }, settings.aiNote)
  const options = job.douyin ?? DEFAULT_DOUYIN_OPTIONS
  const coverPath = pickPublishCover(meta, job.covers)
  const cover = coverPath && existsSync(coverPath) ? coverPath : null
  const stopBeforePublish = !job.autoSubmit && target.confirmPublish !== true
  const notes = [...built.notes]
  try {
    if (!existsSync(job.videoPath)) throw new Error(`视频文件不在了：${job.videoPath}`)
    if (!installInfo().installed) {
      patchTarget(job.id, 'douyin', {
        status: 'needsLogin',
        message: '还没装抖音官方组件：点抖音那一行的「扫码登录」，会先从抖音官方下载安装（约 20 MB），装好后扫码',
        finishedAt: Date.now()
      })
      return
    }
    step('抖音官方接口：准备')
    const out = await publishToDouyin(
      douyinCli(),
      {
        video: job.videoPath,
        cover,
        coverSec: options.coverSec,
        text: built.text,
        visibility: options.visibility,
        allowDownload: options.allowDownload,
        stopBeforePublish,
        allowResubmit: target.resubmit === true,
        signal
      },
      target.remote ?? {},
      {
        step: (label) => step(`抖音官方接口：${label}`),
        saveRemote: (remote) => patchTarget(job.id, 'douyin', { remote }),
        sleep
      }
    )
    setLogin('douyin', true)
    notes.push(...out.notes)
    if (out.kind === 'uploaded') {
      patchTarget(job.id, 'douyin', {
        status: 'needsUser',
        remote: out.remote,
        message: [out.message, `可见范围：${DOUYIN_VISIBILITY_LABEL[options.visibility]}`, ...notes].join('；'),
        finishedAt: Date.now()
      })
    } else {
      patchTarget(job.id, 'douyin', {
        status: 'done',
        remote: out.remote,
        confirmPublish: false,
        resubmit: false,
        message: [out.message, out.url ? `作品：${out.url}` : '', `可见范围：${DOUYIN_VISIBILITY_LABEL[options.visibility]}`, ...notes].filter(Boolean).join('；'),
        finishedAt: Date.now()
      })
    }
    mainLog('autoPublish', 'info', '抖音（官方接口）结束', { job: job.id, 结果: out.kind, 作品: out.itemId, 核对到: out.remote.verified === true, 提醒: notes })
  } catch (error) {
    const flow = error instanceof DouyinFlowError ? error : null
    const message = error instanceof Error ? error.message : String(error)
    const status: PublishTarget['status'] = flow ? (flow.kind === 'needsLogin' ? 'needsLogin' : flow.kind === 'unknown' ? 'needsUser' : flow.kind === 'canceled' ? 'canceled' : 'failed') : 'failed'
    if (status === 'needsLogin') {
      setLogin('douyin', false)
      markLoggedOut('登录过期了或权限不够')
    }
    patchTarget(job.id, 'douyin', {
      status,
      resubmit: false,
      message: [message, ...notes].join('；'),
      finishedAt: Date.now()
    })
    if (status === 'failed') mainError('autoPublish', '抖音（官方接口）失败', error, { job: job.id, 错误码: flow?.code, LogID: flow?.logId })
    else mainLog('autoPublish', 'info', '抖音（官方接口）停下', { job: job.id, status, message, 错误码: flow?.code })
  }
}
