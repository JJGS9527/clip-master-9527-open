/**
 * 成片体检（review_video）：按专业剪辑的交片标准把整条片子过一遍，问题分三级、每条都说清楚怎么修，能自动修的给出修法。
 *
 * - P0 必须修（导出前拦下）：中途整帧黑场、旁白比画面长（末尾黑屏只剩人声）、片段引用不到素材（渲染时整条丢掉）
 * - P1 应该修：画面结束后还有配乐 / 音效、旁白中间断成绝对静音、配乐提前断了 / 被硬切、两首配乐同时响、
 *   有旁白时配乐太响、字幕伸出画面、同轨重叠、碎片
 * - P2 建议：没配乐、没字幕、开头 3 秒没有钩子、画面太久没变化、静态图停太久、字幕太快读不完、音效太密
 *
 * 全是确定性的规则（看时间线结构、时长、音量、字幕字数），不靠模型「看一眼觉得还行」：
 * 模型改完就调它，按清单一条条修到没有 P0、分数够了再导出。能力弱一些的模型也能照单做对。
 */
import {
  checkTimelineHealth,
  clipEndFrame,
  clipProducesPicture,
  getTimeline,
  pictureEndFrame,
  type Asset,
  type Clip,
  type Project,
  type Timeline
} from '@kb/project-schema'
import { useEditor } from '../store'
import { planTailTrim } from './audioTail'
import { beginHistoryGroup, endHistoryGroup } from './history'
import { packagingRhythmIssues } from './packagingRhythm'
import {evidenceReview} from './visual/evidenceReview'
import { speechSyncIssues } from './speechVisualSync'
import { fitMusicClip, musicClipsOf } from './musicFit'
import {measureBed,type BedCheck} from './visual/narrationBed'
import { SFX_ROLES, sfxLengthOf } from '../../../shared/sfxChannel'
import { clipSoundCues } from './motionSound'
import { auditSoundPoints } from './sfx/cueAudit'

export type ReviewLevel = 'P0' | 'P1' | 'P2'

export type ReviewFix =
  | { kind: 'fit_music'; clipId: string; endFrame?: number }
  | { kind: 'trim_end'; clipId: string; endFrame: number }
  | { kind: 'volume'; clipId: string; volume: number }
  | { kind: 'fade_in'; clipId: string; frames: number }

export type ReviewIssue = {
  level: ReviewLevel
  code: string
  /** 一句话：什么问题、在哪 */
  title: string
  /** 怎么修（写成工具调用） */
  how: string
  atSec?: number
  clipIds?: string[]
  /** 程序能直接修的（review_video fix:true） */
  fix?: ReviewFix[]
}

export type ReviewResult = {
  score: number
  timelineName: string
  issues: ReviewIssue[]
  stats: Record<string, unknown>
}

const sec = (frames: number, fps: number): number => Math.round((frames / Math.max(1, fps)) * 10) / 10

function assetOf(assets: Asset[], clip: Clip): Asset | undefined {
  return assets.find((asset) => asset.id === clip.assetId)
}

/** 人声片段：配音轨上的、TTS 配音、带原声的实拍画面（口播主轨） */
function isVoice(timeline: Timeline, assets: Asset[], clip: Clip): boolean {
  if (!clip.hasAudio || clip.hidden) return false
  const track = timeline.tracks.find((item) => item.id === clip.trackId)
  if (track?.muted) return false
  if (track?.role === 'voice') return true
  if (clip.hasVideo) return Boolean(assetOf(assets, clip)?.hasAudio)
  return assetOf(assets, clip)?.synthesized === 'tts'
}

function overlaps(a: Clip, from: number, to: number): boolean {
  return a.startFrame < to && clipEndFrame(a) > from
}

/** 画面底（不算贴纸和字幕）：视频 / 图片 / 复合 / MG 渲染出的视频 */
function isBaseShot(timeline: Timeline, assets: Asset[], clip: Clip): boolean {
  const asset = assetOf(assets, clip)
  if (!asset || !clipProducesPicture(clip, asset, timeline.tracks.find((t) => t.id === clip.trackId))) return false
  return asset.kind === 'video' || asset.kind === 'image' || asset.kind === 'compound'
}

// Whole-file RMS is meaningful only for a single narration and bed covering the same interval.
export async function reviewBed(project:Project,tid:string){
  const tl=getTimeline(project,tid)
  const music=musicClipsOf(tl,project.assets)
  const speech=tl.clips.filter(c=>c.volume>0 && isVoice(tl,project.assets,c))
  if(music.length!==1||speech.length!==1)return null
  const m=music[0],s=speech[0]
  if(tl.tracks.find(t=>t.id===m.trackId)?.muted||Math.abs(m.startFrame-s.startFrame)>1||Math.abs(clipEndFrame(m)-clipEndFrame(s))>1)return null
  return measureBed(project,s,m)
}

export function reviewTimeline(project: Project, timelineId?: string, measured?:BedCheck|null): ReviewResult {
  const timeline = getTimeline(project, timelineId)
  const assets = project.assets
  const fps = Math.max(1, project.fps)
  const issues: ReviewIssue[] = []
  const add = (issue: ReviewIssue): void => {
    issues.push(issue)
  }
  const health = checkTimelineHealth(timeline, assets, { fps })
  const picture = pictureEndFrame(timeline, assets)
  const tail = planTailTrim(timeline, assets, fps)
  const byLevel = { P0: 0, P1: 0, P2: 0 }

  // ── P0 ──
  if (health.orphans.length) {
    add({ level: 'P0', code: 'orphan', title: `${health.orphans.length} 个片段引用不到素材，渲染时会整条丢掉`, how: '素材被删了或文件丢了：delete_clip 删掉这些片段，或让用户在素材页重新链接', clipIds: health.orphans.map((o) => o.clipId).slice(0, 10) })
  }
  if (health.degenerate.length) {
    add({ level: 'P0', code: 'degenerate', title: `${health.degenerate.length} 个片段起点为负或时长为 0`, how: 'delete_clip 删掉，或 trim_clip 给它一个正常的长度', clipIds: health.degenerate.map((d) => d.clipId).slice(0, 10) })
  }
  const blackMin = Math.round(fps * 0.3)
  for (const range of health.blackRanges) {
    if (range.fromFrame === 0) {
      if (range.lengthFrames >= Math.round(fps * 0.5)) {
        add({ level: 'P1', code: 'black-head', title: `片头有 ${sec(range.lengthFrames, fps)} 秒黑场（观众前 3 秒就划走了）`, how: '把第一个镜头挪到第 0 帧（move_clip），或在前面放一个开场画面', atSec: 0 })
      }
      continue
    }
    if (range.lengthFrames < blackMin) continue
    add({
      level: 'P0',
      code: 'black-gap',
      title: `第 ${sec(range.fromFrame, fps)} 秒起有 ${sec(range.lengthFrames, fps)} 秒整帧黑场`,
      how: '把前一个镜头的出点往后拉（trim_clip edge:"out"）或后一个镜头往前挪（move_clip），或在那里放 B-roll / 字幕卡（place_asset）',
      atSec: sec(range.fromFrame, fps)
    })
  }
  if (tail.voiceOverFrames > Math.round(fps * 0.5)) {
    const lastShot = timeline.clips.filter((clip) => isBaseShot(timeline, assets, clip)).sort((a, b) => clipEndFrame(b) - clipEndFrame(a))[0]
    add({
      level: 'P0',
      code: 'voice-past-picture',
      title: `旁白比画面长 ${sec(tail.voiceOverFrames, fps)} 秒：末尾那段是黑屏只剩人声`,
      how: `把最后一个镜头拉长到旁白结束（trim_clip${lastShot ? ` clipId:"${lastShot.id}"` : ''} edge:"out" seconds:${sec(picture + tail.voiceOverFrames, fps)}），或补一张片尾卡 / 定格`,
      atSec: sec(picture, fps),
      clipIds: lastShot ? [lastShot.id] : undefined
    })
  }

  // ── P1：声音 ──
  const music = musicClipsOf(timeline, assets)
  if (tail.tail.frames > Math.round(fps * 0.5)) {
    const fixes: ReviewFix[] = []
    const musicIds = new Set(music.map((clip) => clip.id))
    for (const over of tail.tail.clips) {
      if (over.role === 'voice') continue
      if (musicIds.has(over.clipId)) fixes.push({ kind: 'fit_music', clipId: over.clipId })
      else fixes.push({ kind: 'trim_end', clipId: over.clipId, endFrame: picture })
    }
    add({
      level: 'P1',
      code: 'audio-tail',
      title: `画面在 ${sec(picture, fps)} 秒结束，后面还有 ${sec(tail.tail.frames, fps)} 秒声音（${[...new Set(tail.tail.clips.map((c) => (c.role === 'music' ? '配乐' : c.role === 'sfx' ? '音效' : c.role === 'voice' ? '旁白' : '声音')))].join('、')}）`,
      how: '配乐 fit_music（按小节剪，结尾落在画面最后一帧）；音效 trim_clip 收到画面结束。导出时虽然会截掉并淡出，但那是硬截，不如适配过的自然收尾',
      atSec: sec(picture, fps),
      clipIds: tail.tail.clips.map((c) => c.clipId).slice(0, 8),
      fix: fixes.length ? fixes : undefined
    })
  }
  if (health.audioGaps.length) {
    const first = health.audioGaps.slice(0, 3).map((gap) => `${sec(gap.fromFrame, fps)}–${sec(gap.toFrame, fps)} 秒`)
    add({
      level: 'P1',
      code: 'voice-gap',
      title: `旁白中间有 ${health.audioGaps.length} 处断成绝对静音（${first.join('、')}${health.audioGaps.length > 3 ? ' 等' : ''}）`,
      how: '把后一段贴到前一段末尾（move_clip），整片错位就重做 auto_rough_cut；故意留的停顿用 add_room_tone 垫底噪，别让它掉到数字静音',
      atSec: sec(health.audioGaps[0].fromFrame, fps)
    })
  }
  const voiceClips = timeline.clips.filter((clip) => isVoice(timeline, assets, clip))
  const narration = voiceClips.length > 0
  music.forEach((clip, index) => {
    const asset = assetOf(assets, clip)
    const end = clipEndFrame(clip)
    const next = music.slice(index + 1).find((item) => item.startFrame >= clip.startFrame + fps)
    // 两首同时响
    for (const other of music.slice(index + 1)) {
      const shared = Math.min(end, clipEndFrame(other)) - Math.max(clip.startFrame, other.startFrame)
      if (shared >= fps) {
        add({ level: 'P1', code: 'music-stack', title: `两段配乐在 ${sec(Math.max(clip.startFrame, other.startFrame), fps)} 秒起同时响 ${sec(shared, fps)} 秒`, how: `不要的那段 delete_clip；要接着放就把后一段挪到前一段结束处，再 fit_music`, atSec: sec(Math.max(clip.startFrame, other.startFrame), fps), clipIds: [clip.id, other.id] })
      }
    }
    // 有旁白时太响
    const talking = voiceClips.some((voice) => overlaps(voice, clip.startFrame, end))
    const volume = clip.volumeKeyframes?.length ? Math.max(...clip.volumeKeyframes.map((k) => k.value)) : clip.volume
    if(talking && measured?.bedId===clip.id && voiceClips.some(v=>v.id===measured.voiceId)){
      const db=measured.diffDb
      if(db>-6||db< -20){
        const loud=db>-6
        add({level:loud?'P1':'P2',code:loud?'music-loud':'music-quiet',
          title:'配乐相对口播 '+db.toFixed(1)+' dB RMS，'+(loud?'可能影响字音':'旋律可能听不清'),
          how:'抽听后可用 set_clip_props 调整到 '+measured.gain,clipIds:[clip.id],
          fix:loud && measured.gain<volume?[{kind:'volume',clipId:clip.id,volume:measured.gain}]:undefined})
      }
    }else if(talking && volume>.4){
      add({level:'P2',code:'music-check',title:'配乐滑块较高，暂无法测量与人声的音量差',how:'抽听实际混音后调整，保留现有音量与包络',clipIds:[clip.id]})
    }
    // 提前断了：后面既没有下一段配乐、画面也还没完
    const stop = next ? next.startFrame : picture
    if (picture > 0 && stop - end >= fps * 1.5 && end < picture) {
      add({ level: 'P1', code: 'music-short', title: `配乐在 ${sec(end, fps)} 秒就停了，后面 ${sec(stop - end, fps)} 秒没有配乐`, how: `fit_music clipId:"${clip.id}"（按小节重复中段，结尾落在${next ? '下一段配乐开始' : '画面最后一帧'}）`, atSec: sec(end, fps), clipIds: [clip.id], fix: [{ kind: 'fit_music', clipId: clip.id, ...(next ? { endFrame: next.startFrame } : {}) }] })
    } else if (asset && !asset.musicFit && clip.outFrame < asset.durationFrames - fps && (clip.audio?.fadeOutFrames ?? 0) < Math.round(fps * 0.3) && end <= picture + 1) {
      // 被硬切：出点在曲子中间、又没淡出
      add({ level: 'P1', code: 'music-cut', title: `配乐在 ${sec(end, fps)} 秒被硬切断（曲子还没完，也没淡出）`, how: `fit_music clipId:"${clip.id}"（按小节剪，让结尾和弦落在这里）`, atSec: sec(end, fps), clipIds: [clip.id], fix: [{ kind: 'fit_music', clipId: clip.id, endFrame: end }] })
    }
    // 从曲子中间硬进
    if (asset && !asset.musicFit && clip.inFrame > fps * 0.5 && (clip.audio?.fadeInFrames ?? 0) === 0) {
      add({ level: 'P2', code: 'music-hard-in', title: `配乐从曲子第 ${sec(clip.inFrame, fps)} 秒硬进（没淡入）`, how: `给它 0.4 秒淡入（set_clip_props clipId:"${clip.id}" fadeInSeconds:0.4），或 fit_music 让它从强拍进`, clipIds: [clip.id], fix: [{ kind: 'fade_in', clipId: clip.id, frames: Math.round(fps * 0.4) }] })
    }
  })
  if (!music.length && picture >= fps * 12) {
    add({ level: 'P2', code: 'no-music', title: `${sec(picture, fps)} 秒的片子没有配乐`, how: narration ? 'add_music_bed（几秒编好、长度正好，有旁白自动压到 25%）或 generate_music' : 'add_music_bed 按风格编一段，或 generate_music' })
  }

  // ── P1：字幕 / 结构 ──
  const subtitles = timeline.clips.filter((clip) => timeline.tracks.find((t) => t.id === clip.trackId)?.kind === 'subtitle' && !clip.hidden)
  const subPast = picture > 0 ? subtitles.filter((clip) => clipEndFrame(clip) > picture + Math.round(fps * 0.2)) : []
  if (subPast.length) {
    add({ level: 'P1', code: 'subtitle-past-picture', title: `${subPast.length} 条字幕伸出了画面结尾（黑底白字）`, how: 'trim_clip 收到画面结束，或把画面拉长', clipIds: subPast.map((c) => c.id).slice(0, 8), fix: subPast.map((clip) => ({ kind: 'trim_end' as const, clipId: clip.id, endFrame: picture })) })
  }
  if (health.overlaps.length) {
    add({ level: 'P1', code: 'overlap', title: `${health.overlaps.length} 处同轨片段重叠`, how: '把后一段往后挪（move_clip），或收前一段的出点（trim_clip）', clipIds: health.overlaps.flatMap((o) => [o.earlier, o.later]).slice(0, 8) })
  }
  if (health.slivers.length) {
    add({ level: 'P1', code: 'sliver', title: `${health.slivers.length} 个不到 5 帧的碎片（导出是闪一下 / 咔嗒一声）`, how: 'delete_clip 删掉，或 trim_clip 并进相邻片段', clipIds: health.slivers.map((s) => s.clipId).slice(0, 8) })
  }

  // ── P2：节奏与可读性 ──
  if (narration && !subtitles.length && picture >= fps * 10) {
    add({ level: 'P2', code: 'no-subtitle', title: '有旁白但没有字幕（大部分人静音刷视频）', how: 'add_subtitles_from_transcript（没转写先 transcribe_media）' })
  }
  const shortSubs = subtitles.filter((clip) => clip.outFrame - clip.inFrame < Math.round(fps * 0.5))
  if (shortSubs.length) add({ level: 'P2', code: 'subtitle-flash', title: `${shortSubs.length} 条字幕不到 0.5 秒，一闪而过读不完`, how: '和相邻字幕合并，或拉长到至少 0.8 秒', clipIds: shortSubs.map((c) => c.id).slice(0, 8) })
  const fastSubs = subtitles.filter((clip) => {
    const text = (assetOf(assets, clip)?.name ?? '').replace(/\s+/g, '')
    const seconds = (clip.outFrame - clip.inFrame) / fps
    return text.length >= 6 && seconds > 0 && text.length / seconds > 9
  })
  if (fastSubs.length) add({ level: 'P2', code: 'subtitle-fast', title: `${fastSubs.length} 条字幕每秒超过 9 个字，读不完`, how: '拆成两条、删掉口头禅，或拉长显示时间', clipIds: fastSubs.map((c) => c.id).slice(0, 8) })
  // 开头钩子：前 3 秒里有没有标题 / 字幕卡 / 包装 / 切镜头
  const hookWindow = Math.round(fps * 3)
  const shots = timeline.clips.filter((clip) => isBaseShot(timeline, assets, clip)).sort((a, b) => a.startFrame - b.startFrame)
  const changes = timeline.clips.filter((clip) => {
    if (subtitles.includes(clip)) return false
    const asset = assetOf(assets, clip)
    if (!asset || clip.hidden) return false
    return asset.kind !== 'audio' && clip.hasVideo
  })
  const hasHook = changes.some((clip) => clip.startFrame > 0 && clip.startFrame < hookWindow) || changes.some((clip) => clip.startFrame < hookWindow && !isBaseShot(timeline, assets, clip))
  if (picture >= fps * 15 && !hasHook) {
    add({ level: 'P2', code: 'no-hook', title: '开头 3 秒没有钩子（没有标题、大字、包装，也没切镜头）', how: '前 3 秒放一个大字标题 / 问题卡（add_motion 标题动效或 write_mg_scene 做一个开场），或把最抓人的一句话提到最前面' })
  }
  // 画面太久没变化：相邻两次变化（切镜头、B-roll、包装、效果）之间最长隔了多久
  if (picture >= fps * 20) {
    const marks = [...new Set([0, ...changes.map((clip) => clip.startFrame), ...shots.map((clip) => clipEndFrame(clip)), picture])].filter((f) => f >= 0 && f <= picture).sort((a, b) => a - b)
    let longest = 0
    let at = 0
    for (let i = 1; i < marks.length; i += 1) {
      if (marks[i] - marks[i - 1] > longest) {
        longest = marks[i] - marks[i - 1]
        at = marks[i - 1]
      }
    }
    if (longest > fps * 12) {
      add({ level: 'P2', code: 'static-long', title: `第 ${sec(at, fps)} 秒起 ${sec(longest, fps)} 秒画面没有任何变化`, how: '按节奏档给变化：plan_visual_edit（fromSec / toSec 只排这一段）排推近、切素材、分屏、卡片，再 apply_visual_edit', atSec: sec(at, fps) })
    }
  }
  /**
   * 画面设计：口播里「只有人脸 + 字幕」的时间太长。
   *
   * static-long 把每一个剪切点都算作变化 —— 跳剪剪得密的口播永远过关，哪怕从头到尾就是同一张脸，
   * 用户说的「成片还是很简单的拼接」它查不出来。这里只数**设计过的画面事件**：上层的素材画面、分屏 / 抠像 / 推近这类效果、
   * 包装动效和贴纸。整段铺满一条口播片段的变换（填满黑边、景别交替）不算 —— 那不改变「观众看到的还是这张脸」。
   */
  const talking = shots.filter((clip) => Boolean(assetOf(assets, clip)?.transcript?.words.length) && assetOf(assets, clip)?.kind === 'video')
  const talkingFrames = talking.reduce((sum, clip) => sum + (clipEndFrame(clip) - clip.startFrame), 0)
  if (picture >= fps * 30 && talkingFrames >= picture * 0.6) {
    const talkingIds = new Set(talking.map((clip) => clip.id))
    const spansHost = (clip: Clip): boolean =>
      talking.some((host) => Math.abs(host.startFrame - clip.startFrame) <= 1 && Math.abs(clipEndFrame(host) - clipEndFrame(clip)) <= 1)
    const designed = timeline.clips.filter((clip) => {
      if (clip.hidden || talkingIds.has(clip.id) || subtitles.includes(clip)) return false
      const asset = assetOf(assets, clip)
      if (!asset || asset.kind === 'audio' || !clip.hasVideo) return false
      if (clip.effect) {
        const id = clip.effect.id
        // 整段铺满口播片段的变换 / 调色 = 填满黑边、景别交替、校色，不算画面事件
        if ((id === 'fx-transform' || id === 'fx-color') && spansHost(clip)) return false
        return true
      }
      return true
    })
    const perMinute = designed.length / (picture / fps / 60)
    const starts = [...new Set(designed.map((clip) => clip.startFrame))].sort((a, b) => a - b)
    let quiet = 0
    let quietAt = 0
    let cursor = 0
    for (const start of [...starts, picture]) {
      if (start - cursor > quiet) {
        quiet = start - cursor
        quietAt = cursor
      }
      const ends = designed.filter((clip) => clip.startFrame === start).map((clip) => clipEndFrame(clip))
      cursor = Math.max(cursor, start, ...ends)
    }
    if (!designed.length) {
      add({
        level: 'P1',
        code: 'flat-edit',
        title: `${sec(picture, fps)} 秒的口播从头到尾只有原画面（人脸 + 字幕），没有插素材、分屏、推近、包装`,
        how: 'plan_visual_edit 出画面设计方案（切素材 / 半屏 / 圆头像 / 小窗 / 推近 / 字在人后），审过后 apply_visual_edit 落地'
      })
    } else if (perMinute < 3 || quiet > fps * 15) {
      add({
        level: 'P2',
        code: 'flat-edit',
        title:
          perMinute < 3
            ? `画面事件太少：每分钟 ${Math.round(perMinute * 10) / 10} 处（口播一般每分钟 8–12 处），大部分时间只有一张脸`
            : `第 ${sec(quietAt, fps)} 秒起 ${sec(quiet, fps)} 秒只有人脸 + 字幕，没有任何画面设计`,
        how: 'plan_visual_edit（可传 fromSec / toSec 只排这一段）补切素材 / 分屏 / 推近，再 apply_visual_edit',
        atSec: sec(quietAt, fps)
      })
    }
  }
  const longStills = shots.filter((clip) => assetOf(assets, clip)?.kind === 'image' && clip.outFrame - clip.inFrame > fps * 6)
  if (longStills.length) {
    add({ level: 'P2', code: 'still-long', title: `${longStills.length} 张图片静止超过 6 秒`, how: '给图片加慢推（add_effect 缩放 / 位移关键帧），或切成两张', clipIds: longStills.map((c) => c.id).slice(0, 8) })
  }
  // 音效：任意 1 秒里超过 4 个
  const sfx = timeline.clips
    .filter((clip) => clip.hasAudio && !clip.hasVideo && (timeline.tracks.find((t) => t.id === clip.trackId)?.role === 'sfx' || assetOf(assets, clip)?.synthesized === 'sfx'))
    .sort((a, b) => a.startFrame - b.startFrame)
  const cues = auditSoundPoints(timeline, fps, sfx, clipSoundCues, clip => assetOf(assets,clip)?.path || clip.assetId)
  if (cues.dense.length) {
    const atSec = sec(cues.dense[0].frame, fps)
    add({ level: 'P2', code: 'sfx-dense', title: `第 ${atSec} 秒附近 1 秒里有至少 5 个音效点`, how: '检查独立音轨和组件自带的音效。保留最重要的动作声，删去或关闭其余点缀。', atSec, clipIds: [...new Set(cues.dense.map(c=>c.clipId))] })
  }
  if (cues.near.length) {
    const atSec = sec(cues.near[0][0].frame, fps)
    add({level:'P2', code:'sfx-overlay-stack',title:`有 ${cues.near.length} 处组件自带声和独立音效靠得很近，首处在 ${atSec} 秒`,
      how:'试听是否重复触发。若已有动作声，可以在属性中关闭该组件的自带声，或在添加动效和贴纸时传 embeddedSound:false。',
      atSec,clipIds:[...new Set(cues.near.slice(0,4).flat().map(c=>c.clipId))]})
  }
  if(cues.recurring.length){
    const first = cues.recurring[0]
    add({level:'P2',code:'sfx-repeats',title:`${first.origin==='overlay'?'多个组件使用同一个音效':'独立音轨使用同一来源'}共 ${cues.recurring.length} 次`,
      how:'检查是否有意复现同一提示音。可保留关键落点，其他位置换为与动作有关的声音或留白。',
      atSec:sec(first.frame,fps),clipIds:[...new Set(cues.recurring.map(c=>c.clipId))].slice(0,8)})
  }
  // 音效：点缀音拖得太长（一个音效点只要一下；环境声、雨声这类铺底不算）。2026-12-11 豆包剪的片子里 7–8 秒的「转场」「数据」音整条压在卡片上
  // 上限按文件所在的用途分类（无版权音效的文件夹名）取：上升铺垫可以到 5 秒，环境声 / 自然声是铺底不算；认不出分类的按 3 秒
  const BED_WORDS = /ambience|ambient|nature|rain|wind|雨|风声/i
  const longSfx = sfx.filter((clip) => {
    const a = assetOf(assets, clip)
    const where = `${a?.path ?? ''} ${a?.name ?? ''}`
    const role = SFX_ROLES.find((item) => where.includes(item.label))?.id ?? null
    const len = role ? sfxLengthOf('', role) : null
    if ((len && len.cap <= 0) || (!role && BED_WORDS.test(where))) return false
    const limit = Math.max(3, (len?.cap ?? 0) + 0.3)
    const fadeOut = clip.audio?.fadeOutFrames ?? 0
    return clip.outFrame - clip.inFrame > fps * limit && fadeOut < fps * 0.1
  })
  if (longSfx.length) {
    add({
      level: 'P2',
      code: 'sfx-long',
      title: `${longSfx.length} 条音效拖了 3 秒以上（第 ${longSfx.slice(0, 3).map((c) => sec(c.startFrame, fps)).join('、')} 秒…），一个点缀音会一直响到下一个画面`,
      how: '删掉重放：add_sfx 会按这一类该有的长度自动剪短、尾巴淡出；确实要长的（铺底环境声）传 maxSec:0',
      atSec: sec(longSfx[0].startFrame, fps),
      clipIds: longSfx.map((c) => c.id).slice(0, 8)
    })
  }

  // 包装节奏：同刻两个重音、同屏过载、组件连用 / 占比、停留太短、只有包装没有素材、同一条素材连用（见 packagingRhythm.ts）
  for (const issue of packagingRhythmIssues(timeline, assets, fps, picture)) add(issue)
  // 口播和素材的配合：设问 / 表态被素材盖住、转折后素材没撤、长段人脸连报事实没配画面（见 speechVisualSync.ts）
  for (const issue of speechSyncIssues(project, timeline.id, fps)) add(issue)

  const evidence=evidenceReview(project,timeline)
  for(const note of evidence.issues)add(note)
  for (const issue of issues) byLevel[issue.level] += 1
  const score = Math.max(0, 100 - byLevel.P0 * 25 - byLevel.P1 * 8 - Math.min(15, byLevel.P2 * 3))
  const shotLengths = shots.map((clip) => (clip.outFrame - clip.inFrame) / fps)
  return {
    score,
    timelineName: timeline.name,
    issues: issues.sort((a, b) => a.level.localeCompare(b.level)),
    stats: {
      观众视角:evidence.stats,      画面秒: sec(picture, fps),
      镜头数: shots.length,
      平均镜头秒: shotLengths.length ? Math.round((shotLengths.reduce((a, b) => a + b, 0) / shotLengths.length) * 10) / 10 : 0,
      最长镜头秒: shotLengths.length ? Math.round(Math.max(...shotLengths) * 10) / 10 : 0,
      字幕条数: subtitles.length,
      音效数: sfx.length,
      音效落点核对: cues.stats,
      配乐段数: music.length,
      旁白: narration ? '有' : '无'
    }
  }
}

/** 把体检里能自动修的都修了（一步撤销）。返回修了什么 / 没修成的 */
export async function applyReviewFixes(result: ReviewResult, levels: ReviewLevel[] = ['P0', 'P1', 'P2']): Promise<{ applied: string[]; failed: string[] }> {
  const applied: string[] = []
  const failed: string[] = []
  const fixes = result.issues.filter((issue) => levels.includes(issue.level) && issue.fix?.length).flatMap((issue) => issue.fix?.map((fix) => ({ fix, issue })) ?? [])
  if (!fixes.length) return { applied, failed }
  const done = new Set<string>()
  beginHistoryGroup('成片体检：自动修复')
  try {
    for (const { fix, issue } of fixes) {
      const key = `${fix.kind}:${fix.clipId}`
      if (done.has(key)) continue
      done.add(key)
      const editor = useEditor.getState()
      const timeline = getTimeline(editor.project)
      const clip = timeline.clips.find((item) => item.id === fix.clipId)
      if (!clip) {
        failed.push(`${issue.title}：片段 ${fix.clipId} 不在了`)
        continue
      }
      if (fix.kind === 'fit_music') {
        const outcome = await fitMusicClip(fix.clipId, fix.endFrame !== undefined ? { endFrame: fix.endFrame } : {})
        if (outcome.ok) applied.push(`配乐适配：${outcome.plan?.summary ?? outcome.message}`)
        else failed.push(`配乐适配失败：${outcome.message}`)
      } else if (fix.kind === 'trim_end') {
        const length = fix.endFrame - clip.startFrame
        if (length < 1) {
          failed.push(`「${issue.title}」：片段 ${clip.id} 整个在画面结束之后，要删掉（delete_clip）`)
          continue
        }
        editor.patchClip(clip.id, { outFrame: clip.inFrame + length })
        applied.push(`片段 ${clip.id} 收到画面结束（第 ${fix.endFrame} 帧）`)
      } else if (fix.kind === 'volume') {
        editor.setClipVolume(clip.id, fix.volume)
        applied.push(`配乐 ${clip.id} 音量调到 ${Math.round(fix.volume * 100)}%`)
      } else if (fix.kind === 'fade_in') {
        editor.patchClip(clip.id, { audio: { speed: 1, pitch: 0, pan: 0, fadeOutFrames: 0, ...(clip.audio ?? {}), fadeInFrames: fix.frames } })
        applied.push(`配乐 ${clip.id} 加了 ${fix.frames} 帧淡入`)
      }
    }
  } finally {
    endHistoryGroup()
  }
  return { applied, failed }
}

/** 给模型 / 界面看的体检报告 */
export function describeReview(result: ReviewResult): Record<string, unknown> {
  const group = (level: ReviewLevel): Array<Record<string, unknown>> =>
    result.issues
      .filter((issue) => issue.level === level)
      .map((issue) => ({
        问题: issue.title,
        怎么修: issue.how,
        ...(issue.atSec !== undefined ? { 秒: issue.atSec } : {}),
        ...(issue.clipIds?.length ? { clipIds: issue.clipIds } : {}),
        ...(issue.fix?.length ? { 能自动修: true } : {})
      }))
  const p0 = group('P0')
  const p1 = group('P1')
  const p2 = group('P2')
  const autoFixable = result.issues.filter((issue) => issue.fix?.length).length
  return {
    评分: result.score,
    评分范围:'时间线与内容风险复核，不代表留存率或传播概率',
    结论: p0.length
      ? `有 ${p0.length} 个必须修的问题，修完再导出`
      : p1.length
        ? `没有硬伤，还有 ${p1.length} 个应该修的问题`
        : p2.length
          ? '可以交片了；下面几条建议改了会更好'
          : '可以交片',
    时间线: result.timelineName,
    ...(p0.length ? { 'P0 必须修': p0 } : {}),
    ...(p1.length ? { 'P1 应该修': p1 } : {}),
    ...(p2.length ? { 'P2 建议': p2 } : {}),
    ...(autoFixable ? { 自动修: `${autoFixable} 条能自动修：review_video 传 fix:true` } : {}),
    统计: result.stats
  }
}
