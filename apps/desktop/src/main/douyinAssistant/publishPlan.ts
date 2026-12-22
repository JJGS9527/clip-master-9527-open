/**
 * 抖音助手的发布：先出方案（文件、大小、时长、账号、最终描述、封面、可见范围、定时、是不是重复），
 * 再由**主进程**弹确认框（列出同一份方案），用户点了「确认」才建任务进队列。
 * 官方 Skill：「投稿前列出实际文件、目标账号、最终文案及封面等可确认信息，等待用户确认这份方案后才上传或发布。」
 */
import { BrowserWindow, dialog } from 'electron'
import { randomUUID } from 'node:crypto'
import { existsSync, statSync } from 'node:fs'
import { basename, extname } from 'node:path'
import { buildDouyinText, cleanDouyinOptions, DOUYIN_VISIBILITY_LABEL } from '../../shared/douyinCli'
import type { DaPublishDraft, DaPublishJob, DaPublishPlan } from '../../shared/douyinAssistant'
import { probeDurationSec } from '../cloudMedia'
import { currentAccount, installInfo, refreshAccount } from '../douyinCli/service'
import { mainLog } from '../fileLog'
import { scriptedConfirmAnswer } from '../scriptedConfirm'
import { kickDaScheduler } from './runner'
import { allDaJobs, daSettings, putDaJob } from './store'

export const VIDEO_EXT = new Set(['.mp4', '.mov', '.webm', '.mkv', '.m4v'])
export const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp'])

export function isMediaFile(path: unknown, exts: Set<string>): path is string {
  try {
    return typeof path === 'string' && exts.has(extname(path).toLowerCase()) && existsSync(path) && statSync(path).isFile()
  } catch {
    return false
  }
}

const plans = new Map<string, DaPublishPlan>()
const PLAN_TTL = 60 * 60_000

function prunePlans(): void {
  const now = Date.now()
  for (const [id, plan] of plans) if (now - plan.createdAt > PLAN_TTL) plans.delete(id)
}

const mb = (bytes: number): string => `${(bytes / 1048576).toFixed(1)} MB`
const clock = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`

export type PlanPublishResult = { ok: true; plan: DaPublishPlan } | { ok: false; message: string; needsLogin?: boolean }

export async function planPublish(raw: DaPublishDraft): Promise<PlanPublishResult> {
  prunePlans()
  if (!raw || typeof raw !== 'object') return { ok: false, message: '方案参数不对' }
  if (!isMediaFile(raw.videoPath, VIDEO_EXT)) return { ok: false, message: '视频文件不在了，或者不是视频（mp4 / mov / webm / mkv / m4v）' }
  const cover = raw.cover ? (isMediaFile(raw.cover, IMAGE_EXT) ? raw.cover : null) : null
  if (raw.cover && !cover) return { ok: false, message: '封面图不在了，或者不是图片（png / jpg / webp）' }
  if (!installInfo().installed) return { ok: false, needsLogin: true, message: '还没装抖音官方组件：到抖音助手的「账号」页安装并扫码登录' }
  let account = currentAccount()
  if (account.loggedIn !== true) account = await refreshAccount(true)
  if (account.loggedIn !== true) return { ok: false, needsLogin: true, message: `抖音还没登录（${account.reason ?? '没有登录凭据'}）：到抖音助手的「账号」页扫码登录` }
  const settings = daSettings()
  const title = String(raw.title ?? '').trim().slice(0, 200)
  const description = String(raw.description ?? '').trim().slice(0, 3000)
  const tags = Array.isArray(raw.tags) ? raw.tags.map((t) => String(t)).slice(0, 30) : []
  if (!title && !description) return { ok: false, message: '标题和简介至少写一样' }
  const built = buildDouyinText({ title, description, tags }, settings.aiNote)
  const scheduleAt = typeof raw.scheduleAt === 'number' && Number.isFinite(raw.scheduleAt) && raw.scheduleAt > Date.now() + 30_000 ? raw.scheduleAt : null
  const options = cleanDouyinOptions({
    visibility: raw.visibility ?? settings.defaultVisibility,
    allowDownload: raw.allowDownload ?? settings.allowDownload,
    coverSec: raw.coverSec ?? null
  })
  const size = statSync(raw.videoPath).size
  const durationSec = await probeDurationSec(raw.videoPath).catch(() => 0)
  const duplicates = allDaJobs()
    .filter((job) => job.videoPath === raw.videoPath && job.status !== 'failed' && job.status !== 'canceled')
    .map((job) => `${new Date(job.createdAt).toLocaleString()} 已经有一条用这个文件的任务（${job.status === 'done' ? '已发布' : job.status === 'uploaded' ? '已上传未发布' : '还在队列里'}）`)
  const draft: DaPublishDraft = {
    videoPath: raw.videoPath,
    cover,
    title,
    description,
    tags,
    visibility: options.visibility,
    allowDownload: options.allowDownload,
    coverSec: options.coverSec,
    scheduleAt,
    uploadOnly: raw.uploadOnly === true,
    source: raw.source === 'assistantChat' || raw.source === 'editorChat' ? raw.source : 'window'
  }
  const plan: DaPublishPlan = {
    id: randomUUID(),
    createdAt: Date.now(),
    draft,
    videoName: basename(raw.videoPath),
    sizeBytes: size,
    ...(durationSec > 0 ? { durationSec } : {}),
    text: built.text,
    notes: built.notes,
    account: account.nickname ? `「${account.nickname}」` : '当前登录的抖音号（没取到昵称）',
    duplicates
  }
  plans.set(plan.id, plan)
  return { ok: true, plan }
}

/** 方案写成给人看的几行（确认框、对话里都用这一份） */
export function planLines(plan: DaPublishPlan): string[] {
  const d = plan.draft
  return [
    `文件：${plan.videoName}（${mb(plan.sizeBytes)}${plan.durationSec ? `，${clock(plan.durationSec)}` : ''}）`,
    `发到：${plan.account}`,
    `可见范围：${DOUYIN_VISIBILITY_LABEL[d.visibility ?? 0]}；${d.allowDownload === false ? '不允许下载' : '允许下载'}`,
    `封面：${d.cover ? basename(d.cover) : d.coverSec !== null && d.coverSec !== undefined ? `第 ${d.coverSec} 秒的画面` : '平台默认'}`,
    `时间：${d.scheduleAt ? `定时 ${new Date(d.scheduleAt).toLocaleString()}（软件要开着）` : '马上'}${d.uploadOnly ? '；只上传，不投稿（传完等你点「发布」）' : ''}`,
    ...plan.notes.map((n) => `提醒：${n}`),
    ...plan.duplicates.map((n) => `重复：${n}`)
  ]
}

export type ConfirmPublishResult = { ok: true; job: DaPublishJob; message: string } | { ok: false; message: string; denied?: boolean }

export async function confirmPublish(planId: unknown, win: BrowserWindow | null): Promise<ConfirmPublishResult> {
  prunePlans()
  const plan = typeof planId === 'string' ? plans.get(planId) : undefined
  if (!plan) return { ok: false, message: '方案过期了或者不存在：重新出一次方案' }
  if (!isMediaFile(plan.draft.videoPath, VIDEO_EXT)) return { ok: false, message: '视频文件不在了' }
  const verb = plan.draft.uploadOnly ? '上传' : '发布'
  const message = `确认按这个方案${verb}到抖音？`
  const detail = [...planLines(plan), '', '作品描述（原样发出）：', plan.text].join('\n')
  const scripted = scriptedConfirmAnswer(message)
  const options: Electron.MessageBoxOptions = { type: 'question', title: '抖音助手 · 确认发布', message, detail, buttons: [`确认${verb}`, '取消'], defaultId: 1, cancelId: 1, noLink: true }
  const choice = scripted ?? (win ? await dialog.showMessageBox(win, options) : await dialog.showMessageBox(options)).response
  if (choice !== 0) {
    mainLog('douyinAssistant', 'info', '用户取消了发布方案', { plan: plan.id })
    return { ok: false, denied: true, message: '用户没有确认，没发' }
  }
  plans.delete(plan.id)
  const d = plan.draft
  const job: DaPublishJob = {
    id: randomUUID(),
    createdAt: Date.now(),
    videoPath: d.videoPath,
    cover: d.cover ?? null,
    copy: { title: d.title, description: d.description, tags: d.tags },
    text: plan.text,
    options: cleanDouyinOptions({ visibility: d.visibility, allowDownload: d.allowDownload, coverSec: d.coverSec }),
    scheduleAt: d.scheduleAt ?? null,
    uploadOnly: d.uploadOnly === true,
    source: d.source,
    status: 'pending'
  }
  putDaJob(job)
  kickDaScheduler()
  mainLog('douyinAssistant', 'info', '用户确认了发布方案，已进队列', { job: job.id, 来源: d.source, 定时: job.scheduleAt ? new Date(job.scheduleAt).toISOString() : '马上', 只上传: job.uploadOnly })
  return { ok: true, job, message: job.scheduleAt ? `已排上：${new Date(job.scheduleAt).toLocaleString()} ${verb}（软件要开着）` : `已进队列，马上${verb}` }
}
