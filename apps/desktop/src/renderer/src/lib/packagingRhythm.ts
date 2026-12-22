/**
 * 成片体检（review_video）的「包装节奏」几项：同一刻两个重音、同屏过载、版式不轮换、停留太短、
 * 只有包装没有素材画面、同一条素材连着用。
 *
 * 规则来自开源口播镜头系统（video-talkcraft 的排版预算 / 版式轮换、adu-motion-video 的全片重复诊断，
 * 只借规则，代码自写）：
 * - 同屏重音同一时刻只能有一个；同屏主体组 ≤3，留一个空角落给人和字幕；
 * - 同一个组件不连用 3 次、全片不超过 1/3（≥6 处时才算），否则就是套模板；
 * - 入场 0.2–0.8 s + 出场 0.15–0.5 s，停不满 1 s 的大组件字都读不完；
 * - 全片零素材画面（只有人 + 包装）= 讲 PPT；同一条 B-roll 不进相邻两处。
 * 都是 P2（建议）：节奏是审美判断，程序只负责把可疑的地方点出来。
 */
import { clipEndFrame, type Asset, type Clip, type Timeline } from '@kb/project-schema'
import type { ReviewIssue } from './videoReview'

const sec = (frames: number, fps: number): number => Math.round((frames / Math.max(1, fps)) * 10) / 10

/** 小件（角标 / 标签 / 人名条 / 免责）不占「同屏大组件」名额 */
const SMALL = /(tag|pill|badge|compliance|date|lower|series|column|mark|chip|stamp-corner|watermark|logo|角标|人名|标签)/i

export function packagingRhythmIssues(timeline: Timeline, assets: Asset[], fps: number, picture: number): ReviewIssue[] {
  const out: ReviewIssue[] = []
  const assetOf = (clip: Clip): Asset | undefined => assets.find((a) => a.id === clip.assetId)
  const isMgOverlay = (clip: Clip): boolean => {
    const asset = assetOf(clip)
    return Boolean(asset?.mgScene && asset.alpha)
  }
  const packaging = timeline.clips
    .filter((clip) => !clip.hidden && (clip.motion || clip.sticker || isMgOverlay(clip)))
    .sort((a, b) => a.startFrame - b.startFrame)
  const idOf = (clip: Clip): string => clip.motion?.id ?? clip.sticker?.id ?? `MG「${assetOf(clip)?.mgScene?.name ?? assetOf(clip)?.name ?? clip.assetId}」`
  const big = packaging.filter((clip) => !SMALL.test(idOf(clip)))

  // 1. 同一刻两个重音
  for (let i = 1; i < big.length; i += 1) {
    if (big[i].startFrame - big[i - 1].startFrame < fps * 0.3) {
      out.push({
        level: 'P2',
        code: 'pkg-collision',
        title: `第 ${sec(big[i].startFrame, fps)} 秒两个包装同时入场（同屏重音一次只能一个）`,
        how: '错开 0.5 秒以上（move_clip），或删掉次要的那个',
        atSec: sec(big[i].startFrame, fps),
        clipIds: [big[i - 1].id, big[i].id]
      })
      break
    }
  }

  // 2. 同屏过载：同一时刻在画面上的包装 > 3
  const edges = packaging.flatMap((clip) => [
    { f: clip.startFrame, d: 1 },
    { f: clipEndFrame(clip), d: -1 }
  ])
  edges.sort((a, b) => a.f - b.f || a.d - b.d)
  let live = 0
  let peak = 0
  let peakAt = 0
  for (const e of edges) {
    live += e.d
    if (live > peak) {
      peak = live
      peakAt = e.f
    }
  }
  if (peak > 3) {
    out.push({
      level: 'P2',
      code: 'pkg-overload',
      title: `第 ${sec(peakAt, fps)} 秒同时有 ${peak} 个包装在画面上（同屏建议 ≤3 组，留一个空角落给人和字幕）`,
      how: '上一个讲完就让它退场（trim_clip 收出点），或合并成一个组件',
      atSec: sec(peakAt, fps)
    })
  }

  // 3. 版式轮换：同一个组件连用 3 次 / 占全片 1/3 以上
  let run = 1
  for (let i = 1; i < big.length; i += 1) {
    run = idOf(big[i]) === idOf(big[i - 1]) ? run + 1 : 1
    if (run >= 3) {
      out.push({
        level: 'P2',
        code: 'pkg-repeat',
        title: `同一个包装「${idOf(big[i])}」连着用了 ${run} 次（模板感）`,
        how: '中间那次换成同角色的其它组件（list_packaging 按角色找；plan_packaging 会自动避开连用）',
        atSec: sec(big[i].startFrame, fps),
        clipIds: big.slice(i - run + 1, i + 1).map((c) => c.id)
      })
      break
    }
  }
  if (big.length >= 6) {
    const counts = new Map<string, number>()
    for (const clip of big) counts.set(idOf(clip), (counts.get(idOf(clip)) ?? 0) + 1)
    const [topId, topN] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
    if (topN > big.length / 3 && topN >= 3) {
      out.push({
        level: 'P2',
        code: 'pkg-dominant',
        title: `「${topId}」占了全片大包装的 ${Math.round((topN / big.length) * 100)}%（超过 1/3 就像套模板）`,
        how: '一半换成同角色的其它组件，变化来自手法轮换，不是每次换一套皮'
      })
    }
  }

  // 4. 停留太短
  const flash = big.filter((clip) => clipEndFrame(clip) - clip.startFrame < fps)
  if (flash.length) {
    out.push({
      level: 'P2',
      code: 'pkg-flash',
      title: `${flash.length} 个包装停留不到 1 秒，入场还没站稳就走了`,
      how: '拉长到 1.5 秒以上（trim_clip），或删掉',
      clipIds: flash.slice(0, 8).map((c) => c.id)
    })
  }

  // 5. 只有包装没有素材画面 / 同一条素材连着用
  const talking = timeline.clips.filter((clip) => assetOf(clip)?.kind === 'video' && Boolean(assetOf(clip)?.transcript?.words.length))
  const talkingIds = new Set(talking.map((c) => c.id))
  const inserts = timeline.clips
    .filter((clip) => {
      if (clip.hidden || talkingIds.has(clip.id) || clip.motion || clip.sticker || clip.effect || clip.subtitle) return false
      const asset = assetOf(clip)
      return Boolean(asset && (asset.kind === 'image' || (asset.kind === 'video' && !asset.mgScene)) && clip.hasVideo !== false)
    })
    .sort((a, b) => a.startFrame - b.startFrame)
  if (picture >= fps * 60 && talking.length && big.length >= 4 && !inserts.length) {
    out.push({
      level: 'P2',
      code: 'no-broll',
      title: '全片只有人脸 + 包装，一条素材画面（B-roll / 图片 / 截图）都没有：看起来像在讲 PPT',
      how: '讲到具体的东西、例子、地点时切素材：suggest_broll / search_web_media 找，plan_visual_edit 排 broll / 半屏 / 小窗'
    })
  }
  for (let i = 1; i < inserts.length; i += 1) {
    if (inserts[i].assetId === inserts[i - 1].assetId && inserts[i].startFrame - clipEndFrame(inserts[i - 1]) < fps * 20) {
      out.push({
        level: 'P2',
        code: 'broll-repeat',
        title: `同一条素材在 ${sec(inserts[i - 1].startFrame, fps)} 秒和 ${sec(inserts[i].startFrame, fps)} 秒连着用了两次`,
        how: '后一处换一条素材，或改成截一帧做「指认」（急推 / 圈注）',
        atSec: sec(inserts[i].startFrame, fps),
        clipIds: [inserts[i - 1].id, inserts[i].id]
      })
      break
    }
  }
  return out
}
