import type { Asset } from '@kb/project-schema'
import { create } from 'zustand'
import type { ApiProviderId } from '../../../shared/apiSettings'
import type { VideoGenMode } from '../../../shared/cloudMedia'
import type { VideoGenProgress, VideoGenRequest, VideoGenResult } from '../../../shared/videoGen'
import { persistRead, persistWrite, storeAction, storeFail, storeNoop, trackedSet } from '../lib/storeLog'
import { useEditor } from '../store'

/**
 * 云端生视频的任务表：千问万相 3.0 / 2.7、HappyHorse，豆包 Seedance，MiniMax H3 / 海螺（见 main/videoGen.ts）。
 *
 * 原来有个独立的「AI 视频」窗口，现在并进了 AI 画布：画布上的「视频节点」接首帧 / 尾帧 / 参考图、
 * 在卡片里填描述和参数，点生成就在这里开一条任务；AI 对话的 generate_video 也走这里。
 * 画布工具条的「视频任务」抽屉列出全部任务（谁发起的都在）。
 *
 * 一次生成从提交跑到下载完要几十秒到十几分钟，所以任务单独成表：在跑的显示阶段和进度，
 * 成了的直接进工程素材（标成 AI 生成的视频），失败 / 中途关了软件的保留厂商任务 id，
 * 能「接着取」—— 厂商那边任务照跑照收费，白扔可惜。
 */

export type VideoGenJob = {
  /**
   * 任务的身份，**整个生命周期不变**。
   *
   * requestId 不行：「接着取」要换一个新的 requestId 重新发起查询（老的那次调用已经结束了），
   * 画布节点要是按 requestId 认任务，接着取一次就找不到自己的任务了。
   */
  jobKey: string
  /** 这一次（或接着取的那一次）调用的请求 id：进度、取消都按它对 */
  requestId: string
  providerId: ApiProviderId
  modelId: string
  mode: VideoGenMode
  prompt: string
  status: 'running' | 'done' | 'failed' | 'cancelled'
  ratio: number
  label: string
  vendorTaskId?: string
  path?: string
  assetId?: string
  message: string
  hint?: string
  durationSec?: number
  createdAt: string
  elapsedSec?: number
  /** 谁发起的：画布的视频节点 / AI 对话 */
  origin?: 'canvas' | 'agent'
  /** 画布上发起它的那个视频节点（节点删了也不要紧，任务照样留着） */
  nodeId?: string
}

export type VideoJobDone = VideoGenResult & { assetId?: string }

type VideoGenState = {
  jobs: VideoGenJob[]
  /**
   * 发起一条生成：**立刻**返回任务键（画布节点拿它对进度和结果），done 等到成片进素材库才落定。
   * 可同时跑几条：厂商并发限制各不相同，超了会被厂商拒，消息里写着。
   */
  submit: (
    request: Omit<VideoGenRequest, 'requestId'>,
    options: { origin: 'canvas' | 'agent'; nodeId?: string }
  ) => { jobKey: string; done: Promise<VideoJobDone> }
  /** 给 AI 对话用：发起并等结果 */
  generateWith: (request: Omit<VideoGenRequest, 'requestId'>, origin?: 'canvas' | 'agent') => Promise<VideoJobDone>
  cancel: (jobKey: string) => Promise<void>
  /** 接着取一个有厂商任务 id 的任务（失败 / 软件关过）：只查询 + 下载，不重新提交、不重复收费 */
  resume: (jobKey: string) => Promise<VideoJobDone | null>
  removeJob: (jobKey: string) => void
}

const STORAGE_KEY = 'kb.videoGen.v1'

type PersistShape = { jobs: VideoGenJob[] }

function load(): VideoGenJob[] {
  const parsed = persistRead<{ jobs?: Array<Partial<VideoGenJob>> } | null>('videoGen', STORAGE_KEY, null)
  if (!parsed?.jobs) return []
  return parsed.jobs
    .filter((job): job is Partial<VideoGenJob> & { requestId: string } => typeof job?.requestId === 'string')
    .map((job) => {
      // 合并进画布之前存的任务没有 jobKey：用当时的 requestId 当身份
      const base = { ...job, jobKey: job.jobKey || job.requestId } as VideoGenJob
      /**
       * 上次关软件时还在跑的任务：本地已经不在等了（主进程那次调用随窗口结束），
       * 标成失败但留着厂商任务 id —— 点「接着取」就能把结果拿回来。
       */
      return base.status === 'running'
        ? {
          ...base,
          status: 'failed' as const,
          message: base.vendorTaskId ? '上次关软件时还没出结果，厂商那边可能已经生成好了：点「接着取」' : '上次关软件时中断了',
          label: ''
        }
        : base
    })
}

function save(state: VideoGenState): void {
  persistWrite('videoGen', STORAGE_KEY, JSON.stringify({ jobs: state.jobs.slice(0, 50) } satisfies PersistShape))
}

/** 成片进工程素材库（标成 AI 生成的视频），返回 assetId */
async function importVideo(path: string): Promise<{ assetId?: string; message?: string }> {
  try {
    const fps = useEditor.getState().project.fps
    const imported = await window.desktop.importMediaPaths([path], fps)
    const asset = imported.assets[0]
    if (!asset) return { message: imported.errors[0] ?? '导入素材失败' }
    useEditor.getState().addAssets(imported.assets.map((item, index) =>
      index === 0 ? ({ ...item, synthesized: 'video' } as Asset) : item
    ))
    return { assetId: asset.id }
  } catch (error) {
    return { message: error instanceof Error ? error.message : '导入素材失败' }
  }
}

export const useVideoGen = create<VideoGenState>((rawSet, get) => {
  const set = trackedSet<VideoGenState>('videoGen', rawSet, get)

  const patchJob = (jobKey: string, patch: Partial<VideoGenJob>): void => {
    set((state) => ({ jobs: state.jobs.map((job) => (job.jobKey === jobKey ? { ...job, ...patch } : job)) }))
  }

  /** 进度从主进程单向推过来；按 requestId 对到任务上 */
  let unsubscribe: (() => void) | null = null
  const ensureProgress = (): void => {
    if (unsubscribe) return
    unsubscribe = window.desktop.onVideoProgress((progress: VideoGenProgress) => {
      const job = get().jobs.find((item) => item.requestId === progress.requestId)
      if (!job || job.status !== 'running') return
      patchJob(job.jobKey, {
        ratio: progress.ratio,
        label: progress.label,
        elapsedSec: progress.elapsedSec,
        ...(progress.vendorTaskId ? { vendorTaskId: progress.vendorTaskId } : {})
      })
    })
  }

  const finish = async (jobKey: string, result: VideoGenResult): Promise<VideoJobDone> => {
    if (!result.ok || !result.path) {
      patchJob(jobKey, {
        status: result.cancelled ? 'cancelled' : 'failed',
        message: result.message,
        hint: result.hint,
        vendorTaskId: result.vendorTaskId ?? get().jobs.find((job) => job.jobKey === jobKey)?.vendorTaskId,
        label: ''
      })
      save(get())
      return result
    }
    const imported = await importVideo(result.path)
    patchJob(jobKey, {
      status: 'done',
      ratio: 1,
      label: '',
      path: result.path,
      assetId: imported.assetId,
      durationSec: result.durationSec,
      vendorTaskId: result.vendorTaskId,
      message: imported.assetId ? `${result.message}，已加入素材` : `${result.message}（导入素材失败：${imported.message}）`
    })
    save(get())
    return { ...result, assetId: imported.assetId }
  }

  const run = async (jobKey: string, request: VideoGenRequest): Promise<VideoJobDone> => {
    try {
      const result = await window.desktop.generateVideo(request)
      return await finish(jobKey, result)
    } catch (error) {
      storeFail('videoGen', 'generate', error, { model: request.modelId })
      const message = error instanceof Error ? error.message : '生视频异常'
      patchJob(jobKey, { status: 'failed', message, label: '' })
      save(get())
      return { ok: false, message, providerId: request.providerId, modelId: request.modelId }
    }
  }

  return {
    jobs: load(),

    submit: (request, options) => {
      ensureProgress()
      const requestId = `vg-${crypto.randomUUID().slice(0, 12)}`
      const job: VideoGenJob = {
        jobKey: requestId,
        requestId,
        providerId: request.providerId,
        modelId: request.modelId,
        mode: request.mode,
        prompt: request.prompt,
        status: 'running',
        ratio: 0,
        label: '准备中…',
        message: options.origin === 'agent' ? 'AI 对话发起的' : '',
        createdAt: new Date().toISOString(),
        origin: options.origin,
        nodeId: options.nodeId
      }
      set((state) => ({ jobs: [job, ...state.jobs] }))
      save(get())
      storeAction('videoGen', 'generate', {
        provider: request.providerId,
        model: request.modelId,
        mode: request.mode,
        时长: request.durationSec,
        分辨率: request.resolution,
        来源: options.origin,
        节点: options.nodeId
      })
      return { jobKey: job.jobKey, done: run(job.jobKey, { ...request, requestId }) }
    },

    generateWith: (request, origin = 'agent') => get().submit(request, { origin }).done,

    cancel: async (jobKey) => {
      const job = get().jobs.find((item) => item.jobKey === jobKey)
      if (!job || job.status !== 'running') return
      patchJob(jobKey, { label: '取消中…' })
      try {
        await window.desktop.cancelVideo(job.requestId)
      } catch (error) {
        storeFail('videoGen', 'cancel', error, { jobKey })
      }
    },

    resume: async (jobKey) => {
      const job = get().jobs.find((item) => item.jobKey === jobKey)
      if (!job?.vendorTaskId) {
        storeNoop('videoGen', 'resume', '没有厂商任务 id', { jobKey })
        return null
      }
      if (job.status === 'running') {
        storeNoop('videoGen', 'resume', '这条任务正在跑', { jobKey })
        return null
      }
      ensureProgress()
      // 换一个 requestId（老的那次调用已经结束了），任务行原地复用、jobKey 不变
      const nextId = `vg-${crypto.randomUUID().slice(0, 12)}`
      patchJob(jobKey, { requestId: nextId, status: 'running', ratio: 0.5, label: '接着取结果…', message: '', hint: undefined })
      try {
        const result = await window.desktop.resumeVideo({
          requestId: nextId,
          providerId: job.providerId,
          modelId: job.modelId,
          vendorTaskId: job.vendorTaskId
        })
        return await finish(jobKey, result)
      } catch (error) {
        storeFail('videoGen', 'resume', error, { vendorTaskId: job.vendorTaskId })
        patchJob(jobKey, { status: 'failed', message: error instanceof Error ? error.message : '接着取失败', label: '' })
        save(get())
        return null
      }
    },

    removeJob: (jobKey) => {
      const job = get().jobs.find((item) => item.jobKey === jobKey)
      if (job?.status === 'running') return
      set((state) => ({ jobs: state.jobs.filter((item) => item.jobKey !== jobKey) }))
      save(get())
    }
  }
})
