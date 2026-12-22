import { nativeImage } from 'electron'
import { statSync } from 'node:fs'
import { extname, isAbsolute } from 'node:path'
import { cleanTags, publishPlatform, type PublishJob, type PublishTarget } from '../../shared/autoPublish'
import { mainLog } from '../fileLog'
import { cacheBaseInfo } from '../paths'
import { probeDesktop, type DesktopTask } from './desktopFlow'
import { withDesktopUi } from './douyinUi'
import { deliver } from '../accountDesk/delivery'
import { patchTarget } from './store'

export async function checkEdgeEntry(): Promise<{ok:boolean; message:string}> {
  try {
    await withDesktopUi(cacheBaseInfo().dir,AbortSignal.timeout(65_000),async ui=>{
      await ui.act('sessionEdge')
      const page=await ui.scan()
      if (!['https://www.douyin.com','https://creator.douyin.com'].includes(new URL(page.url).origin)) throw new Error('未能核实抖音首页')
    })
    return {ok:true,message:'已连接 Edge 的抖音工作页。投稿时会核对目标账号。'}
  } catch(err) {return {ok:false,message:err instanceof Error?err.message:String(err)}}
}

export async function checkDesktop(): Promise<{ ok: boolean; message: string }> {
  try {
    const message = await withDesktopUi(cacheBaseInfo().dir, AbortSignal.timeout(35_000), probeDesktop)
    return { ok: true, message }
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) }
  }
}

function requireFile(path: string | undefined, label: string, allowed: RegExp): string {
  if (!path || !isAbsolute(path) || !allowed.test(extname(path)) || !statSync(path, { throwIfNoEntry: false })?.isFile())
    throw new Error('请检查' + label + '文件')
  return path
}

/** 保存和执行前都检查素材。定时期间文件被换掉时，不用另一张图或视频帧凑数。 */
export function desktopTask(job: PublishJob, target: PublishTarget, edge = false): DesktopTask {
  if (edge && (job.autoSubmit || !job.douyinDesktop?.account?.trim()))
    throw new Error('Edge 网页版仅允许核对账号后填写，请先设置抖音昵称')
  if (edge && !!job.covers['4:3'] !== !!job.covers['3:4']) throw new Error('请选齐横竖封面，或同时留空，在平台选择 AI 封面')
  const useFrame = edge && !job.covers['4:3'] && !job.covers['3:4']
  const options = job.douyinDesktop
  if (!options || !job.douyin) throw new Error('请补充桌面发布选项')
  if (job.autoSubmit && !options.account) throw new Error('自动发布前请填写要核对的抖音昵称')
  if (options.collection && job.douyin.visibility !== 0) throw new Error('加入合集的抖音作品须公开，请检查可见范围')
  const meta = publishPlatform('douyin')
  const copy = target.copy ?? job.copy
  const title = copy.title.trim()
  const description = copy.description.trim()
  const tags = cleanTags(copy.tags, 0)
  if (!title || [...title].length > meta.titleMax) throw new Error('请输入 1 至 30 个字的抖音标题')
  if (tags.length > meta.tagMax) throw new Error('抖音最多添加 5 个话题')
  if ([...description].length + tags.reduce((sum, t) => sum + t.length + 2, 0) > meta.descMax)
    throw new Error('简介和话题合计请控制在 1000 字以内')
  const cover = (ratio: '3:4' | '4:3'): string => {
    const path = requireFile(job.covers[ratio], ratio + ' 封面', /^\.(png|jpe?g|webp)$/i)
    const { width, height } = nativeImage.createFromPath(path).getSize()
    if (!width || !height || Math.abs(Math.log((width / height) / (ratio === '3:4' ? 3 / 4 : 4 / 3))) >= 0.04)
      throw new Error(ratio + ' 封面无法读取或比例不符')
    return path
  }
  return {
    ...options,
    video: requireFile(job.videoPath, '视频', /^\.(mp4|mov|mkv|m4v|webm)$/i),
    landscape: useFrame ? '' : cover('4:3'), portrait: useFrame ? '' : cover('3:4'),
    edge,
    copy: { title, description, tags },
    visibility: (['公开', '仅自己可见', '好友可见'] as const)[job.douyin.visibility],
    allowDownload: job.douyin.allowDownload,
    autoSubmit: job.autoSubmit
  }
}

export async function runDouyinDesktop(job: PublishJob, target: PublishTarget, signal: AbortSignal, step: (label: string) => void, edge=false): Promise<void> {
  let stage = edge ? '核对 Edge 网页任务' : '检查桌面任务'
  const progress = (s: string): void => { stage = s; step((edge ? 'Edge 网页版 · ' : '桌面版 · ') + s) }
  const finish = (status: PublishTarget['status'], message: string, desktopReview: boolean): void => {
    patchTarget(job.id, 'douyin', { status, message, desktopReview, finishedAt: Date.now() })
    mainLog('autoPublish', 'info', edge ? '抖音网页任务停止' : '抖音桌面任务停止', { job: job.id, status, stage })
  }
  try {
    progress(stage)
    const task = desktopTask(edge ? {...job,autoSubmit:false} : job, target, edge)
    if (edge) {
      task.requireAccountBeforeUpload = true
      task.directEdge = job.autoSubmit === true
      if (task.directEdge && (!task.landscape || !task.portrait)) throw new Error('网页直发需要横竖双封面')
    }
    if (target.desktopReview || target.remote?.submittedAt) throw new Error('请先确认上一次投稿结果')
    if (!patchTarget(job.id, 'douyin', { message: stage })) throw new Error('无法保存队列，未启动上传')
    if (task.account) task.requireAccountBeforeUpload = true
    const result = await deliver({
      dir: cacheBaseInfo().dir, signal, task, active: () => !signal.aborted,
      report: progress, progress,
      beforeSubmit: () => {
        if (!patchTarget(job.id, 'douyin', { desktopReview: true })) throw new Error('无法记录投稿状态，未点击发布')
      },
      confirm: task.directEdge ? async advice => !advice && !signal.aborted && job.autoSubmit : undefined
    })
    finish(result.submitted ? 'done' : 'needsUser', result.message, !result.submitted)
  } catch (err) {
    const reason = signal.aborted ? '任务已停止' : err instanceof Error ? err.message : String(err)
    const review = target.desktopReview === true
    finish(signal.aborted && !review ? 'canceled' : 'needsUser',
      (review ? '投稿结果待核对，请勿重复发布。' : '') + stage + ' · ' + reason, review)
  }
}
