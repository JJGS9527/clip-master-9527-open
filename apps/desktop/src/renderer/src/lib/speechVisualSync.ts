/**
 * 成片体检（review_video）的「说到即给、说完即回」几项：口播台词和素材画面配合得对不对。
 *
 * 规则来自 Brand财经社 8 支 + 小Lin说 7 支的逐格标注（参考 / 剪辑博主 / 剪辑技巧与排版分析）：
 * - 出镜 = 观点层：设问 / 反问 90% 留给主播的脸；情绪、判断、吐槽、总结一定回到脸上；
 * - 素材 = 事实层：专名、数字、日期、来源一出口就给画面，说完即回；
 * - 从素材切回主播，第一句常是「但 / 其实 / 所以 / 不过」—— 转折之后素材还盖着，观点就落在了素材上；
 * - 主播一段 p90 约 19 秒：一直是脸、却连着报好几个专名 / 数字，就是该给画面没给；
 * - 前 3 秒是钩子，观众要看到人。
 * 都是 P2（建议）：程序按台词和轨道粗判，最终以你的判断为准。
 *
 * 只依赖 project-schema（纯函数，方便离线自检）。主画面轨 / 上层轨的判定和 brollPlan.ts 同一套：
 * 轨道数组越靠后越在下面，最后一条画面轨是口播主画面。
 */
import { clipEndFrame, getTimeline, isOverlayAssetKind, trackGroup, type Asset, type Clip, type Project, type Track } from '@kb/project-schema'
import { parseDeckBeats } from '@kb/preview-engine'
import type { ReviewIssue } from './videoReview'

type Span = { startSec: number; endSec: number }
type Sentence = Span & { text: string; question: boolean }

const r1 = (v: number): number => Math.round(v * 10) / 10

/** 句末标点（转写里带标点时按它断句） */
const END_PUNCT = /[。！？!?；;…]$/
const HAS_PUNCT = /[，。！？、；：,.!?;:]/
/** 问句：带问号；或句末语气词（「什么 / 这么 / 那么 / 怎么」结尾的不算）；没标点的转写再看疑问词 */
const END_PARTICLE = /(吗|呢|嘛)$|(?<![什这那怎多要])么$/
const ASK_WORDS = /为什么|凭什么|难道|是不是|有没有|对不对|对吧|怎么办|怎么回事|何必|谁能|能不能|会不会|要不要/
/** 表态 / 吐槽 / 判断：这些句子观众要看着人听 */
const OPINION = /我觉得|我认为|说实话|说实在|说白了|讲真|离谱|气愤|过分|简直|无非(就是)?|谁也不敢|打包票|太(贵|狠|离谱|夸张|过分|难)了|不得不说|笑死|绝了|服了|天(要)?塌|鬼故事|良心|活该/
/** 从素材回到人的信号词 */
const TURN = /^(但是?|其实|不过|所以|那么?|换句话说|当然了?|可是|然而|说到底|问题是|关键是)/
/** 事实信号：数字、年份、单位、来源、宣布、外文专名（公司 / 产品 / 人名多是英文） */
const FACT = /\d[\d.,]*\s*(%|％|万|亿|倍|年|月|日|元|美元|块|吨|公里|千米|家|个|人|岁|天|小时)?|[一二三四五六七八九十百千两]+(万|亿|倍|成|年)|据.{0,10}(报道|消息|统计|数据|透露)|报告显示|数据显示|宣布|发布会|财报|招股书|公告|[A-Za-z][A-Za-z0-9]{2,}/g

function overlapSec(a: Span, b: Span): number {
  return Math.max(0, Math.min(a.endSec, b.endSec) - Math.max(a.startSec, b.startSec))
}

/** a 里被 list 盖住的秒数（list 已按时间排好、互不重叠） */
function coveredSec(a: Span, list: Span[]): number {
  let sum = 0
  for (const s of list) {
    if (s.startSec >= a.endSec) break
    sum += overlapSec(a, s)
  }
  return sum
}

/** 按时间合并重叠 / 紧挨着的区间 */
function merge(list: Span[], joinGapSec = 0.1): Span[] {
  const out: Span[] = []
  for (const s of [...list].sort((a, b) => a.startSec - b.startSec)) {
    const last = out[out.length - 1]
    if (last && s.startSec <= last.endSec + joinGapSec) last.endSec = Math.max(last.endSec, s.endSec)
    else out.push({ startSec: s.startSec, endSec: s.endSec })
  }
  return out
}

/** 从 list 里挖掉 holes（都已合并、排好） */
function subtract(list: Span[], holes: Span[]): Span[] {
  const out: Span[] = []
  for (const s of list) {
    let cur = s.startSec
    for (const h of holes) {
      if (h.endSec <= cur || h.startSec >= s.endSec) continue
      if (h.startSec > cur) out.push({ startSec: cur, endSec: h.startSec })
      cur = Math.max(cur, h.endSec)
    }
    if (cur < s.endSec) out.push({ startSec: cur, endSec: s.endSec })
  }
  return out.filter((s) => s.endSec - s.startSec > 0.05)
}

function mainTrackOf(tracks: Track[]): Track | undefined {
  return [...tracks].reverse().find((track) => trackGroup(track.kind) === 'video')
}

/** 主画面轨上的口播，按句子铺平到时间线秒（带标点按标点断，没有就按停顿 / 字数断） */
function sentencesOf(project: Project, timelineId: string | undefined, fps: number): { sentences: Sentence[]; span: Span } | null {
  const timeline = getTimeline(project, timelineId)
  const main = mainTrackOf(timeline.tracks)
  if (!main) return null
  const assetOf = (clip: Clip): Asset | undefined => project.assets.find((a) => a.id === clip.assetId)
  const clips = timeline.clips
    .filter((clip) => clip.trackId === main.id && !clip.hidden)
    .filter((clip) => {
      const asset = assetOf(clip)
      return !asset || !isOverlayAssetKind(asset.kind)
    })
    .sort((a, b) => a.startFrame - b.startFrame)
  if (!clips.length) return null
  const sentences: Sentence[] = []
  for (const clip of clips) {
    const words = (assetOf(clip)?.transcript?.words ?? []).filter((w) => {
      const f = (w.startMs / 1000) * fps
      return f >= clip.inFrame && f < clip.outFrame
    })
    if (!words.length) continue
    const toSec = (ms: number): number => (clip.startFrame + Math.max(0, (ms / 1000) * fps - clip.inFrame)) / fps
    const punctuated = words.some((w) => HAS_PUNCT.test(w.word))
    let buf: typeof words = []
    const flush = (): void => {
      if (!buf.length) return
      const last = buf[buf.length - 1].word.trim()
      const plain = buf
        .map((w) => w.word)
        .join('')
        .replace(/\s+/g, '')
        .replace(/[，。！？、；：,.!?;:…“”"'‘’]/g, '')
      if (plain.length) {
        sentences.push({
          startSec: r1(toSec(buf[0].startMs)),
          endSec: r1(Math.min(clipEndFrame(clip) / fps, toSec(buf[buf.length - 1].endMs))),
          text: plain,
          question: /[？?]$/.test(last) || END_PARTICLE.test(plain) || (!punctuated && ASK_WORDS.test(plain))
        })
      }
      buf = []
    }
    for (let i = 0; i < words.length; i += 1) {
      const w = words[i]
      buf.push(w)
      const next = words[i + 1]
      const gap = next ? next.startMs - w.endMs : Infinity
      const chars = buf.reduce((n, x) => n + x.word.length, 0)
      if (END_PUNCT.test(w.word.trim()) || (!punctuated && gap >= 450) || gap >= 900 || chars >= 40) flush()
    }
    flush()
  }
  sentences.sort((a, b) => a.startSec - b.startSec)
  const spanStart = clips[0].startFrame / fps
  const spanEnd = Math.max(...clips.map((c) => clipEndFrame(c))) / fps
  return { sentences, span: { startSec: spanStart, endSec: spanEnd } }
}

/** 主播不在画面里的时间：上层轨的视频 / 图片素材，扣掉同时挂着主播圆头像 / 分屏的那些时刻 */
function noFaceSpans(project: Project, timelineId: string | undefined, fps: number): Span[] {
  const timeline = getTimeline(project, timelineId)
  const main = mainTrackOf(timeline.tracks)
  if (!main) return []
  const mainIndex = timeline.tracks.findIndex((t) => t.id === main.id)
  const upper = new Set(timeline.tracks.filter((t, i) => i < mainIndex && trackGroup(t.kind) === 'video').map((t) => t.id))
  const material: Span[] = []
  const pip: Span[] = []
  // Only the upper track actually consumed at an @ cue becomes a material
  // pane. An ordinary overlay on a higher track can still hide the presenter.
  const panes = new Map<string, Span[]>()
  if (project.width / project.height < .67) {
    for (const layer of timeline.clips) {
      const fx=layer.effect
      if (!fx || layer.hidden || layer.opacity===0 || fx.id!=='fx-eb1-s3'||fx.params?.matFit!=='evidence'||!upper.has(layer.trackId))continue
      const index=timeline.tracks.findIndex(t=>t.id===layer.trackId)
      const source=timeline.tracks.slice(0,index).reverse().find(t=>upper.has(t.id))
      if(!source)continue
      const beats=parseDeckBeats(String(fx.params.beats||''))
      const keyframes=panes.get(source.id)??[]
      for (const [k,beat] of beats.entries()) {
        if(!beat.mat||(beat.state!=='mat'&&beat.state!=='pair'))continue
        const startSec=layer.startFrame/fps+beat.t
        const endSec=Math.min(clipEndFrame(layer)/fps,layer.startFrame/fps+(beats[k+1]?.t??Infinity))
        if(endSec>startSec)keyframes.push({startSec,endSec})
      }
      panes.set(source.id,keyframes)
    }
  }
  for (const clip of timeline.clips) {
    if (!upper.has(clip.trackId) || clip.hidden) continue
    const span = { startSec: clip.startFrame / fps, endSec: clipEndFrame(clip) / fps }
    if (clip.effect) {
      // 圆头像 / 半屏 / 小窗：素材在画面上，但主播还在
      if (/split-head|split-pip|-pip\b/.test(clip.effect.id)) pip.push(span)
      continue
    }
    if (clip.motion || clip.sticker || !clip.hasVideo) continue
    const asset = project.assets.find((a) => a.id === clip.assetId)
    if (!asset || isOverlayAssetKind(asset.kind)) continue
    if (asset.kind !== 'video' && asset.kind !== 'image') continue
    // 透明视频（抠像人像、透明 MG 叠加层）不挡人
    if (asset.kind === 'video' && asset.alpha) continue
    const consumed=panes.get(clip.trackId)?.filter(x=>Math.abs(x.startSec-span.startSec)<.6/fps)
    material.push(...(consumed?.length?subtract([span],consumed):[span]))
  }
  return subtract(merge(material), merge(pip))
}

const quote = (s: Sentence): string => `${r1(s.startSec)} 秒「${s.text.length > 12 ? s.text.slice(0, 12) + '…' : s.text}」`

export function speechSyncIssues(project: Project, timelineId: string | undefined, fps: number): ReviewIssue[] {
  const base = sentencesOf(project, timelineId, fps)
  if (!base || base.sentences.length < 4) return []
  const { sentences, span } = base
  const noFace = noFaceSpans(project, timelineId, fps)
  const out: ReviewIssue[] = []
  const total = span.endSec - span.startSec
  const covered = (s: Sentence): number => coveredSec(s, noFace) / Math.max(0.1, s.endSec - s.startSec)

  // 1. 开场钩子被素材盖住
  const hookCover = coveredSec({ startSec: span.startSec, endSec: span.startSec + 3 }, noFace)
  if (hookCover >= 2 && total >= 20) {
    out.push({
      level: 'P2',
      code: 'sync-hook-covered',
      title: `开场 3 秒有 ${r1(hookCover)} 秒被素材盖住：钩子那几秒观众要看到是谁在说`,
      how: '把这段素材挪到钩子之后（move_clip），或开场改成主播出镜抛钩、第一个名词出口再切素材',
      atSec: r1(span.startSec)
    })
  }

  // 2. 设问 / 反问落在素材上（问句是露脸的专属）
  const qCovered = sentences.filter((s) => s.question && covered(s) >= 0.6)
  if (qCovered.length >= 2 || (qCovered.length === 1 && total < 180)) {
    out.push({
      level: 'P2',
      code: 'sync-question-covered',
      title: `${qCovered.length} 句设问 / 反问落在了素材画面上（${qCovered.slice(0, 3).map(quote).join('、')}）：问句一般留给主播的脸`,
      how: '素材出点收到问句之前（trim_clip），问句回到人脸；必须留素材的，同时加圆头像分屏（fx-split-head-bl / -br）或换成问题卡（kb-question-card）',
      atSec: r1(qCovered[0].startSec)
    })
  }

  // 3. 表态 / 吐槽 / 判断落在素材上
  const oCovered = sentences.filter((s) => !s.question && (OPINION.test(s.text) || /[！!]$/.test(s.text)) && covered(s) >= 0.6)
  if (oCovered.length >= 2) {
    out.push({
      level: 'P2',
      code: 'sync-opinion-covered',
      title: `${oCovered.length} 句表态 / 吐槽落在了素材画面上（${oCovered.slice(0, 3).map(quote).join('、')}）：情绪和判断要看着人听`,
      how: '素材收到这句之前结束（trim_clip），让这句回到主播脸上；素材里的事实说完就撤',
      atSec: r1(oCovered[0].startSec)
    })
  }

  // 4. 转折之后素材还没撤（「说完即回」）
  const stuck = sentences.filter((s) => TURN.test(s.text) && noFace.some((m) => m.startSec + 1 <= s.startSec && m.endSec - s.startSec >= 1.2))
  if (stuck.length >= 2) {
    out.push({
      level: 'P2',
      code: 'sync-turn-stuck',
      title: `${stuck.length} 处转折（${stuck.slice(0, 3).map(quote).join('、')}）之后素材还盖着：从素材回到人，常常就落在「但 / 其实 / 所以」上`,
      how: '素材出点收到这个转折词开口的地方（trim_clip），转折后的判断回到人脸；转折后还在报事实的就保留',
      atSec: r1(stuck[0].startSec)
    })
  }

  // 5. 长段一直是人脸，却连着报专名 / 数字（「说到即给」）
  const dense: Array<{ s: Span; facts: Sentence[] }> = []
  for (const f of subtract([span], noFace)) {
    if (f.endSec - f.startSec < 18) continue
    const facts = sentences.filter((s) => s.startSec >= f.startSec && s.endSec <= f.endSec + 0.2 && !s.question && (s.text.match(FACT)?.length ?? 0) >= 1)
    if (facts.length >= 3) dense.push({ s: f, facts })
  }
  if (dense.length) {
    const top = dense.slice(0, 3)
    out.push({
      level: 'P2',
      code: 'sync-face-facts',
      title:
        `${dense.length} 段长时间只有人脸，却连着报专名 / 数字 / 日期：` +
        top.map((d) => `${r1(d.s.startSec)}–${r1(d.s.endSec)} 秒（${d.facts.slice(0, 2).map(quote).join('、')}）`).join('；'),
      how: '名词、数字、年份一出口就给对应画面、说完即回：suggest_broll（fromSec / toSec 只排这一段，竖屏快评传 profile="commentary"）',
      atSec: r1(top[0].s.startSec)
    })
  }
  return out
}
