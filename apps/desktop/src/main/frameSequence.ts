/**
 * 长素材密集抽帧的主进程实现。见 `shared/frameSequence.ts` 里关于「为什么不复用
 * `extractAssetFrames`」以及「为什么返回路径而不是 base64」的说明。
 */

import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, stat } from 'node:fs/promises'
import { basename } from 'node:path'
import type {
  FrameBatchRequest,
  FrameBatchResult,
  FrameSequenceRequest,
  FrameSequenceResult
} from '../shared/frameSequence'
import { extractJpegSequence } from './ffmpeg'
import { mainCount, mainError, mainLog, mainSpan } from './fileLog'
import { tempWorkDir } from './paths'

/** 单批 base64 的默认上限。20MB 是现有抽帧路径实测「再大就容易被厂商拒」的线。 */
const DEFAULT_BATCH_BYTES = 16 * 1048576
/** 一条素材最多抽多少张。按 1 秒 1 帧算够 100 分钟，再长的先让用户裁一下。 */
const HARD_MAX_FRAMES = 6000

function seqDir(assetId: string): string {
  // 和 kb-frames 分开：那边是「抽三帧就删」的临时目录，这里的序列要跨多次工具调用存活。
  // 两个都登记在 paths.ts 的 TEMP_WORK_DIRS 里，所以都会被启动清理扫到
  return tempWorkDir('kb-frameseq', assetId)
}

export async function extractFrameSequence(request: FrameSequenceRequest): Promise<FrameSequenceResult> {
  const dir = seqDir(request.assetId)
  const everySec = Math.max(0.05, request.everySec || 1)
  const startSec = Math.max(0, request.startSec ?? 0)
  mainLog('frameSeq', 'info', '开始密集抽帧', {
    assetId: request.assetId,
    file: request.filePath ? basename(request.filePath) : '',
    每隔秒: everySec,
    起始秒: startSec,
    宽: request.width ?? 720
  })
  if (!request.filePath || !existsSync(request.filePath)) {
    mainCount('frameSeq.missingFile')
    mainLog('frameSeq', 'warn', '抽帧失败：素材文件不存在', { file: request.filePath })
    return { ok: false, message: '素材文件不存在', assetId: request.assetId, dir, frames: [], spanSec: 0 }
  }
  try {
    return await mainSpan(
      'frameSeq:extract',
      async () => {
        // 每次重抽都清干净：参数（间隔/宽度）变了而旧文件还在，序号会和新序列混在一起
        await rm(dir, { recursive: true, force: true }).catch(() => undefined)
        await mkdir(dir, { recursive: true })
        const produced = await extractJpegSequence(request.filePath, dir, {
          everySec,
          startSec,
          width: request.width,
          maxFrames: Math.min(HARD_MAX_FRAMES, request.maxFrames ?? HARD_MAX_FRAMES)
        })
        const frames = produced.map((item, index) => ({
          index,
          timestampSec: item.timestampSec,
          path: item.path
        }))
        // 磁盘占用要报出来：600 张 720 宽约 30–50MB，用户该知道 temp 里多了什么
        let bytes = 0
        for (const frame of frames) {
          try {
            bytes += (await stat(frame.path)).size
          } catch {
            // 单张 stat 失败不影响整体，只是占用统计少算一点
          }
        }
        const spanSec = frames.length ? Number((startSec + (frames.length - 1) * everySec).toFixed(3)) : 0
        mainLog('frameSeq', 'info', '密集抽帧完成', {
          assetId: request.assetId,
          张数: frames.length,
          覆盖秒: spanSec,
          磁盘MB: Number((bytes / 1048576).toFixed(2)),
          dir
        })
        mainCount('frameSeq.done')
        return {
          ok: true,
          message: `已抽 ${frames.length} 帧（每 ${everySec} 秒一帧，覆盖 ${spanSec.toFixed(1)} 秒）`,
          assetId: request.assetId,
          dir,
          frames,
          spanSec
        }
      },
      { slowMs: 120_000, data: { assetId: request.assetId, 每隔秒: everySec } }
    )
  } catch (error) {
    mainCount('frameSeq.failed')
    mainError('frameSeq', '密集抽帧失败', error, { assetId: request.assetId, file: request.filePath })
    return {
      ok: false,
      message: error instanceof Error ? error.message : '抽帧失败',
      assetId: request.assetId,
      dir,
      frames: [],
      spanSec: 0
    }
  }
}

/**
 * 按批把帧读成 base64。
 *
 * 有字节上限而且**宁可少读也不超**：超出上限的那几张报在 `skipped` 里，
 * 调用方能据此缩小批次重试。悄悄塞满一个 40MB 的请求体然后被厂商以
 * 「请求过大」拒掉，那个错误信息完全指不到病因。
 */
export async function readFrameBatch(request: FrameBatchRequest): Promise<FrameBatchResult> {
  const limit = Math.max(1048576, request.maxBytes ?? DEFAULT_BATCH_BYTES)
  const images: FrameBatchResult['images'] = []
  let bytes = 0
  let skipped = 0
  for (const path of request.paths) {
    if (!existsSync(path)) {
      skipped += 1
      continue
    }
    try {
      const base64 = (await readFile(path)).toString('base64')
      if (bytes + base64.length > limit && images.length > 0) {
        skipped += 1
        continue
      }
      bytes += base64.length
      images.push({ path, base64 })
    } catch (error) {
      skipped += 1
      mainError('frameSeq', '读帧失败', error, { path })
    }
  }
  if (skipped) {
    mainLog('frameSeq', 'warn', '有帧没被读进这一批', {
      读到: images.length,
      跳过: skipped,
      上限MB: Number((limit / 1048576).toFixed(1)),
      实际MB: Number((bytes / 1048576).toFixed(2))
    })
  }
  return {
    ok: images.length > 0,
    message: images.length
      ? `已读 ${images.length} 张（${(bytes / 1048576).toFixed(1)}MB）${skipped ? `，${skipped} 张超出单批上限或读取失败` : ''}`
      : '一张都没读到',
    images,
    skipped
  }
}

/** 清掉某条素材的帧序列。工具用完要调，否则 temp 会越积越大。 */
export async function clearFrameSequence(assetId: string): Promise<{ ok: boolean; message: string }> {
  const dir = seqDir(assetId)
  try {
    await rm(dir, { recursive: true, force: true })
    mainLog('frameSeq', 'info', '已清理帧序列', { assetId, dir })
    return { ok: true, message: '已清理' }
  } catch (error) {
    mainError('frameSeq', '清理帧序列失败', error, { assetId, dir })
    return { ok: false, message: error instanceof Error ? error.message : '清理失败' }
  }
}
