import { useEffect, useMemo } from 'react'
import { localMusicFamily } from '../../../shared/yueMusic'
import { formatClock } from '../lib/musicLyrics'
import { musicThumbUrl } from '../lib/musicThumb'
import { useEditor } from '../store'
import { useMusic, type MusicCot, type MusicTrack } from '../store/musicStore'

const COT_LABELS: Record<MusicCot, string> = {
  off: '直接生成',
  full: '完整规划',
  melody: '旋律条件'
}

const CLOUD_MUSIC_VENDOR: Record<string, string> = { minimax: 'MiniMax', qwen: '千问' }

/**
 * 列表项第二行「详情」：这首歌是**怎么来的**。
 *
 * 放模型/步数/规划/seed 而不是文件信息 —— 试了一轮觉得不对想复现或微调时，
 * 需要的正是这几个值。seed 为 0 是随机，复现不了，得如实说。
 */
function trackDetail(track: MusicTrack): string {
  if (track.modelId === 'piano-roll') return '钢琴卷帘 · WAV'
  // 云端生成的没有步数 / 规划 / seed 这些本地参数，只能说清是哪家哪个模型
  if (track.providerId) {
    return [`云端 ${CLOUD_MUSIC_VENDOR[track.providerId] ?? track.providerId}`, track.modelId].filter(Boolean).join(' · ')
  }
  const family = localMusicFamily(track.modelId)
  const parts = [track.modelId || '引擎默认模型']
  if (family !== 'heartmula' && track.steps > 0) parts.push(`${track.steps} 步`)
  if (family === 'yue2') parts.push(COT_LABELS[track.cot] || COT_LABELS.off)
  /**
   * 请求的目标时长和实际长度差超过 2 秒就摆出来。
   *
   * 只当上限时模型会自己 EOS 收尾，实际往往短于目标 —— 不显示的话用户会以为
   * 「时长这个设置没生效」，其实是模型唱完了。
   */
  if (track.targetSec > 0) {
    const missed = track.durationSec > 0 && track.durationSec < track.targetSec - 2
    if (family === 'stable_audio' || family === 'ace_step') parts.push(`目标 ${formatClock(track.targetSec)}`)
    else if (family === 'yue2' && track.exactDuration) parts.push(`固定 ${formatClock(track.targetSec)}`)
    else parts.push(missed ? `上限 ${formatClock(track.targetSec)}（提前收尾）` : `上限 ${formatClock(track.targetSec)}`)
  }
  parts.push(track.seed > 0 ? `seed ${track.seed}` : 'seed 随机')
  return parts.join(' · ')
}

/**
 * 列表项第三行「介绍」：这首歌**是什么样的**。
 *
 * 优先用风格/乐器描述（用户自己写的，最贴切）；没写就退回歌词首句。
 */
function trackIntro(track: MusicTrack): string {
  if (track.style) return track.style
  const line = track.lyrics
    .split('\n')
    .map((item) => item.trim())
    .find((item) => item && !/^\[.*\]$/.test(item))
  return line || '没有风格描述'
}

/** 作曲/作词署名。两个都没填就不占位置 */
function trackCredits(track: MusicTrack): string {
  const parts: string[] = []
  if (track.composer) parts.push(`作曲 ${track.composer}`)
  if (track.writer) parts.push(`作词 ${track.writer}`)
  return parts.join(' · ')
}

function MusicTrackRow({ track, dense }: { track: MusicTrack; dense?: boolean }) {
  const currentId = useMusic((s) => s.currentId)
  const playing = useMusic((s) => s.playing)
  const select = useMusic((s) => s.select)
  const play = useMusic((s) => s.play)
  const pause = useMusic((s) => s.pause)
  const removeTrack = useMusic((s) => s.removeTrack)
  const rerollThumb = useMusic((s) => s.rerollThumb)
  const addToAssets = useMusic((s) => s.addToAssets)
  const saveTrackAsAsset = useMusic((s) => s.saveTrackAsAsset)
  const missing = useMusic((s) => Boolean(s.missing[track.id]))

  const active = currentId === track.id
  const thumb = musicThumbUrl(track.thumbPath)
  const credits = trackCredits(track)

  return (
    <div
      className={`msc-item${active ? ' is-on' : ''}${dense ? ' msc-item--dense' : ''}`}
      onClick={() => select(track.id)}
      onDoubleClick={(event) => { if (!(event.target as HTMLElement).closest('button')) play(track.id) }}
    >
      <div className="msc-item__thumb">
        {thumb ? (
          <img src={thumb} alt="" draggable={false} />
        ) : (
          // 素材目录不在时不要留一个纯黑方块，说清楚为什么没有图
          <span className="msc-item__thumb-empty">无素材图</span>
        )}
        <button
          type="button"
          className="msc-item__play"
          title={active && playing ? '暂停' : '播放'}
          aria-label={active && playing ? '暂停' : '播放'}
          onClick={(event) => {
            event.stopPropagation()
            if (active && playing) pause()
            else play(track.id)
          }}
        >
          {active && playing ? '❚❚' : '▶'}
        </button>
      </div>
      <div className="msc-item__body">
        <div className="msc-item__line1">
          <strong title={track.title}>{track.title}</strong>
          <span className="msc-item__dur">（{formatClock(track.durationSec)}）</span>
          {track.origin === 'agent' ? (
            <span className="msc-item__tag" title="在 AI 对话里生成的配乐">AI 对话</span>
          ) : null}
          {track.savedAsset ? (
            <span className="msc-item__tag is-asset" title="已保存为资产：换工程、清缓存都还在">
              资产
            </span>
          ) : missing ? (
            <span className="msc-item__tag is-missing" title="文件已不在（工程缓存被清理了），只能从列表移除">
              文件已清理
            </span>
          ) : null}
          <span className="msc-item__gap" />
          {!track.savedAsset && !missing ? (
            <button
              type="button"
              className="msc-item__mini"
              title="保存为资产：复制到资产目录「AI音乐」，清理工程缓存也不会丢"
              onClick={(event) => {
                event.stopPropagation()
                void saveTrackAsAsset(track.id)
              }}
            >
              存为资产
            </button>
          ) : null}
          <button
            type="button"
            className="msc-item__mini"
            title="换一张封面"
            onClick={(event) => {
              event.stopPropagation()
              void rerollThumb(track.id)
            }}
          >
            换图
          </button>
          <button
            type="button"
            className="msc-item__mini"
            title="把这首歌加入素材库"
            onClick={(event) => {
              event.stopPropagation()
              void addToAssets(track.id)
            }}
          >
            入库
          </button>
          <button
            type="button"
            className="msc-item__mini is-danger"
            title="从列表移除（不删文件）"
            onClick={(event) => {
              event.stopPropagation()
              removeTrack(track.id)
            }}
          >
            移除
          </button>
        </div>
        <div className="msc-item__line2" title={trackDetail(track)}>
          {trackDetail(track)}
          {credits ? ` · ${credits}` : ''}
        </div>
        <div className="msc-item__line3" title={trackIntro(track)}>
          {trackIntro(track)}
        </div>
      </div>
    </div>
  )
}

/**
 * 生成的音乐列表。生成页和播放器页共用同一份渲染 ——
 * 两边看到的顺序、封面、署名必须完全一致。
 *
 * `dense` 给播放器右侧那一栏用：那里宽度更窄，缩略图小一号。
 */
export function MusicTrackList({ dense }: { dense?: boolean }) {
  const tracks = useMusic((s) => s.tracks)
  const checkMissing = useMusic((s) => s.checkMissing)
  const addGeneratedTrack = useMusic((s) => s.addGeneratedTrack)
  const assets = useEditor((s) => s.project.assets)

  // 曲目数变了（新生成 / AI 配乐 / 移除）或者列表刚打开：查一次哪些文件已经被清理
  useEffect(() => {
    void checkMissing()
  }, [checkMissing, tracks.length])

  /**
   * 素材库里有、曲库里没有的 AI 配乐。
   *
   * 修复之前，AI 对话生成的配乐只进了素材库，从没进过曲库 —— 这里给个一键找回，
   * 不然那些歌只能在素材库里当普通音频用，试听、换封面、保存为资产都做不了。
   */
  const orphans = useMemo(() => {
    const known = new Set(tracks.map((track) => track.path))
    return assets.filter((asset) => asset.synthesized === 'music' && !known.has(asset.path))
  }, [assets, tracks])

  const adopt = (): void => {
    void (async () => {
      for (const asset of orphans) {
        await addGeneratedTrack({
          path: asset.path,
          title: asset.name.replace(/\.[^.]+$/, ''),
          durationSec: asset.durationSec ?? 0,
          lyrics: '',
          style: '',
          origin: 'agent'
        })
      }
    })()
  }

  const banner = orphans.length ? (
    <div className="msc-orphans">
      <span>素材库里有 {orphans.length} 首 AI 生成的配乐还不在曲库里</span>
      <button type="button" className="msc-item__mini" onClick={adopt}>
        加入曲库
      </button>
    </div>
  ) : null

  if (!tracks.length) {
    return (
      <>
        {banner}
        <div className="msc-empty">还没有生成过歌曲。去「音乐生成」写好歌词和风格，点「生成歌曲」；AI 对话里生成的配乐也会出现在这里。</div>
      </>
    )
  }

  return (
    <div className="msc-list">
      {banner}
      {tracks.map((track) => (
        <MusicTrackRow key={track.id} track={track} dense={dense} />
      ))}
    </div>
  )
}
