import { clipEndFrame, getTimeline } from '@kb/project-schema'
import type { MotionValues } from '@kb/preview-engine'
import { genrePreset } from '../genrePresets'
import { clamp, width, type Input, type Plan, type Shot } from './director'
import { Layers, type Span } from './layers'
import type { Tone } from './profiles'
import type { Recipe } from './recipe'

type Look = {
  accent: string; font: string; entrance: string; weight: number; travel: number
  grade: MotionValues; zoom: number; change: string
  letter?: MotionValues; typeScale?: number
}
const looks: Record<Tone, Look> = {
  ink: { accent: '#F5DD9A', font: 'serif', entrance: 'unfold', weight: 690, travel: 0.04,
    grade: { saturation: 0.93, contrast: 1.06, highlights: -0.06 }, zoom: 0.03, change: 'tr-dissolve' },
  warm: { accent: '#FFDA87', font: 'round', entrance: 'rise', weight: 700, travel: 0.04,
    grade: { temperature: 0.032, highlights: -0.07, shadows: 0.045, saturation: 1.04 }, zoom: 0.038, change: 'tr-dissolve' },
  cool: { accent: '#89E9F1', font: 'sans', entrance: 'unfold', weight: 720, travel: 0.05,
    grade: { contrast: 1.05, temperature: -0.024, shadows: 0.03 }, zoom: 0.042, change: 'tr-morph-blur' },
  pop: { accent: '#FFDF55', font: 'round', entrance: 'lens', weight: 900, travel: 0.13,
    grade: { saturation: 1.09, contrast: 1.06, vibrance: 0.06 }, zoom: 0.065, change: 'tr-crosszoom' },
  studio: { accent: '#B5E0FF', font: 'sans', entrance: 'slide', weight: 710, travel: 0.038,
    grade: { contrast: 1.04, highlights: -0.08, shadows: 0.03 }, zoom: 0.03, change: 'tr-dissolve' },
  paper: { accent: '#F6D0A6', font: 'serif', entrance: 'rise', weight: 650, travel: 0.028,
    grade: { saturation: 0.9, contrast: 0.98, temperature: 0.026, shadows: 0.07 }, zoom: 0.029, change: 'tr-dissolve' },
  cinema: { accent: '#FFE0AB', font: 'serif', entrance: 'lens', weight: 620, travel: 0.044,
    grade: { contrast: 1.08, highlights: -0.13, saturation: 0.91, shadows: 0.02 }, zoom: 0.028, change: 'tr-dissolve' },
  signal: { accent: '#87F1C7', font: 'mono', entrance: 'slide', weight: 810, travel: 0.045,
    grade: { contrast: 1.08, saturation: 1.03, temperature: -0.019 }, zoom: 0.058, change: 'tr-blur-whip' }
}

function art(recipe: Recipe, args: Input): Look {
  const { slug, option: { id }, profile } = recipe
  const base = looks[profile.tone]
  const genre = slug === 'genre-packaging' && genrePreset(id)
  const accent = args.accent ?? (genre ? genre.subtitle.accentColor : base.accent)
  if (genre) {
    const { subtitle, fontKey } = genre
    const motion: Record<string, string> = {
      pop: 'pop', fade: 'fade', none: 'fade', type: 'type', stamp: 'stamp',
      karaoke: 'unfold', up: 'rise', jump: 'jump'
    }
    const calm = ['emotion','reading','law','finance-doc'].includes(id)
    const linear = ['law','finance','science','education','tech'].includes(id)
    const bold = ['fitness','food','pet'].includes(id)
    // Colour-critical shots must retain the camera's white balance.
    const reference = ['beauty','fashion','home'].includes(id)
    return {
      ...base, accent, font: args.font ?? fontKey.title, entrance: motion[subtitle.anim] || base.entrance,
      weight: bold ? 880 : calm ? 650 : base.weight,
      grade: reference ? { saturation: 1, contrast: 1.015, highlights: -0.025 } : base.grade,
      zoom: linear ? 0.012 : calm ? 0.017 : base.zoom,
      change: linear || reference ? 'tr-dissolve' : base.change,
      typeScale: id === 'tech' || id === 'vlog' ? 0.86 : bold ? 1.06 : 1,
      letter: {
        stressLook: subtitle.accentMode, edgeInk: subtitle.strokeColor, shadowColor: subtitle.strokeColor,
        edge: bold ? 0.051 : calm ? 0.012 : 0.026, shadow: calm ? 0.48 : 0.64,
        stagger: calm ? 0.48 : bold ? 0.2 : 0.28, blur: linear ? 0.1 : 0.16
      }
    }
  }
  const font = args.font ?? base.font
  const slowTuning: Record<string, MotionValues> = {
    taiwan: { contrast: 1.15, temperature: -0.07, saturation: 0.92, shadows: -0.03 },
    hand: { temperature: 0.065, saturation: 0.94, shadows: 0.13, highlights: -0.08, blacks: 0.07 },
    tonight: { temperature: -0.032, brightness: 0.025, contrast: 1.035, highlights: -0.11 },
    mist: { saturation: 0.72, contrast: 0.97, blacks: 0.05, highlights: -0.12 }
  }
  return { ...base, font, accent, grade: slug === 'slowmo-vlog' ? slowTuning[id] : base.grade }
}

const shorten = (span: Span, sec: number, fps: number, delay = 0): Span => {
  const a = Math.min(span.b - 1, span.a + Math.round(fps * delay))
  return { act: span.act, a, b: Math.min(span.b, a + Math.max(1, Math.round(sec * fps))) }
}
function stress(text: string): string {
  const amount = text.match(/[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:万亿|万|亿|千)?(?:公里|千米|亿元|倍|元|年|[%％]|℃|°[CF]|kg|km)?/iu)?.[0]
  const words = text.trim().split(/\s+/)
  if (amount) return amount
  if (words.length > 1) return words[words.length - 1].replace(/[?.,!]+$/, '')
  return text.length <= 7 ? text : ''
}

function lettering(l: Layers, shot: Shot, look: Look, label: string, support = '') {
  const { a, b, act } = shot
  if (!label || b - a < l.fps * 0.8) return
  const portrait = l.portrait
  const host = l.plan.host.find(c => c.startFrame <= a && c.startFrame + c.outFrame - c.inFrame > a)
  const media = shot.material
    ? l.project.timelines.find(t => t.id === l.project.activeTimelineId)?.clips.find(c =>
      c.assetId === shot.material!.id && c.inFrame <= shot.material!.from && c.outFrame > shot.material!.from)
    : host
  const sourceSec = (shot.material?.from ?? (host ? a - host.startFrame + host.inFrame : 0)) / l.fps
  const box = media?.faceSpans?.find(s => s.from <= sourceSec && sourceSec < s.to && s.sampleMode === 'mean3') ?? media?.face
  const freeLeft = box?.x ?? 0.395, freeRight = box ? 1 - box.x - box.w : 0.395
  const right = freeRight > freeLeft + 0.025
  const room = Math.max(freeLeft, freeRight)
  const margin = 0.063
  const lateral = !portrait && room > 0.339 &&
    (!!box || act === 'body' || look.entrance === 'slide' || look.font === 'serif')
  const measure = lateral ? clamp(room - margin - 0.035, 0.25, 0.52) : portrait ? 0.84 : 0.78
  const body = act === 'body'
  const overPicture = !!shot.material
  const preferred = (body ? (portrait ? 7.4 : 6.7) : (portrait ? 9.7 : 9.1)) * (look.typeScale ?? 1)
  const sizeLimit = measure * 100 * Math.max(1, l.project.width / l.project.height) * 1.87 / Math.max(1, width(label))
  const oneLine = sizeLimit / 1.87
  const fontSize = oneLine >= preferred * 0.8 ? Math.min(preferred, oneLine * 0.99)
    : Math.min(preferred, Math.max(body ? 5.1 : 5.5, sizeLimit))
  const py = lateral ? (l.plan.hasSubtitles ? 0.56 : 0.61)
    : l.plan.hasSubtitles ? (portrait ? 0.545 : 0.664) : (portrait ? 0.64 : 0.755)
  const sec = Math.max(body ? 1.8 : 2.5, Math.min(6.5, width(label) / 4.3 + 0.95))
  const span = shorten(shot, sec, l.fps, body ? 0.13 : 0)
  if (act === 'close') {
    span.a = Math.max(a, b - Math.round(l.fps * sec))
    span.b = b
  }
  const visible = (span.b - span.a) / l.fps
  const values: MotionValues = {
    words: label, support, stress: stress(label), accent: look.accent, typeface: look.font,
    sizePct: fontSize, weight: look.weight, travel: look.travel,
    side: lateral ? (right ? 'right' : 'left') : 'center', px: lateral ? (right ? 1 - margin : margin) : 0.5,
    py, measure,
    entrance: act === 'close' ? 'rise' : look.entrance,
    riseSec: Math.min(visible * 0.24, body ? 0.38 : 0.6),
    leaveSec: Math.min(visible * 0.15, act === 'close' ? 0.44 : 0.27),
    departure: act === 'close' ? 'fade' : 'rise', stagger: 0.27,
    dim: overPicture ? 0.55 : 0.385, edge: 0.019, ...look.letter
  }
  l.overlay('lettering', span, body ? '要点' : act === 'open' ? '主标题' : '结论', 'motion', 'cm-film-voice', values)
}

/** A restrained zero-velocity return at both ends, never an abrupt crop on a speaker. */
function camera(l: Layers, shot: Shot, magnitude: number) {
  const end = shot.material ? shot.a + shot.material.length : shot.b
  const len = end - shot.a
  if (len < l.fps * 1.35) return
  l.overlay('camera', { a: shot.a, b: end, act: shot.act }, '推近与落稳', 'effect', 'fx-transform', {}, {
    scale: [
      { frame: 0, value: 1, ease: 'ease' },
      { frame: Math.round(len * 0.57), value: 1 + magnitude, ease: 'ease' },
      { frame: len - 1, value: 1, ease: 'ease' }
    ]
  })
}

function beatAccent(l: Layers, shot: Shot, id: string) {
  const at = l.plan.beats.find(f => f >= shot.a && f < shot.b - l.fps * 0.35) ?? shot.a
  const hit = id === 'fx-flashwhite' || id === 'fx-rgbglitch' || id === 'fx-filmjump'
  l.overlay('accent', shorten({ ...shot, a: at }, hit ? 0.24 : 0.62, l.fps),
    '重音', 'effect', id, id === 'fx-filmjump' ? { speed: 0.6 } :
      { amount: hit ? 0.32 : 0.077, speed: hit ? 0.8 : 1 })
}


// Called from plan AND apply. Keep the first shot's actual duration and any
// user-pinned cut intact instead of silently truncating or moving a title.
function listSetup(plan: Plan, args: Input) {
  const labels = args.list?.map(e => e.label) ?? [...new Set(plan.shots.map(s => s.label).filter(Boolean))].slice(0, 4)
  const shot = plan.shots[0], fps = plan.frameRate
  const span = shorten(shot, Math.max(2.7, labels.length * 1.12), fps)
  if (shot.b - span.b < fps * 0.82) span.b = shot.b
  const time = (span.b - span.a) / fps
  return { labels, span, time, chars: Math.max(0, ...labels.map(s => Array.from(s).length)) }
}

const corners = (text: string) => /\s/u.test(text) ? text.split(/\s+/u) : Array.from(text)

export function directNeeds(plan: Plan, recipe: Recipe, args: Input): string[] {
  if (recipe.signature.method !== 'builtIn') return []
  const { slug, option: { id } } = recipe
  const result: string[] = []
  const title = plan.shots[0]?.label
  const inserts = plan.shots.filter(s => s.material)
  if (slug === 'koubo-packaging') {
    if (id === 'lower' && !args.byline) result.push('人名条需要真实署名 byline，可用标题说明其身份')
    if (!title && (id === 'fancy' || id === 'sticker')) result.push('需要同期关键词，请传 title 或先完成转录')
  }
  if (slug === 'koubo-wanggan') {
    if (!title) result.push('需要同期关键词，请提供转录或 title')
    if (title && id === 'surprise' && corners(title).length > 4) result.push('四角跳窗请提供不超过四个字或四个词的标题')
    if (id.startsWith('list-') || id === 'cardsfan') {
      const { labels, time, chars } = listSetup(plan, args)
      if (labels.length < 2) result.push('清单至少需要两项真实内容，请传 list')
      if (id === 'cardsfan' && labels.length > 4) result.push('扇形卡一次可放两到四项，更多条目请分组或改用清单')
      if (labels.some(s => /[|\n、，,；;]/u.test(s))) result.push('每个清单词只能有一项，请拆开并列词放入 list')
      if (id === 'list-typer' && (Math.max(...labels.map(width)) > 12 || chars > (time * 0.39 - 0.23) * 24)) {
        result.push('打字清单来不及读完，请精简词语或延长第一镜')
      }
    }
  }
  if (slug === 'koubo-beatsync' && !plan.beats.length) result.push('卡点需要真实节拍，请提供 beats 或已检测的节拍标记')
  if ((slug === 'koubo-beatsync' && id === 'cut' || slug === 'koubo-packaging' && id === 'transition') && !inserts.length)
    result.push('这套手法需要至少一条切入画面，请提供 materials')
  if (slug === 'slowmo-vlog' && !inserts.some(s => s.material?.speed === 0.5)) result.push('请补充两倍工程帧率以上的动作素材')
  if (slug === 'vlog-edit' && id === 'silent') {
    if (plan.audibleSpeech) result.push('检测到主片有口播。请先保留一份原声，再静音口播或换用只有环境声的画面，保留字幕或提供 cues')
    if (!args.cues.length && !plan.shots.some(s => s.quote)) result.push('无口播字幕风格需要对应镜头的 cues 旁白')
  }
  if (plan.end - plan.start > plan.frameRate * 45 && !inserts.length && plan.host.length < 3)
    result.push('整段只有单机位原片。请先补充与各段对应的演示或实拍素材，再做长片编排。')
  return result
}

function signature(l: Layers, recipe: Recipe, shot: Shot, look: Look, args: Input) {
  const { slug, option: { id }, signature: route } = recipe
  const { accent } = look
  const effect = String(route.params.effectId ?? '')
  const text = shot.label
  const small = shorten(shot, 2.75, l.fps)
  if (slug === 'koubo-packaging' && id === 'lower') {
    l.overlay('lettering', small, '人物身份', 'motion', 'kb-lower-third', { text: args.byline ?? '', text2: text === args.byline ? '' : text, accent })
  } else if (slug === 'koubo-packaging' && id === 'fancy') {
    if (!text) throw Error('花字需要真实原词，请传 title 或提供转录')
    l.overlay('lettering', small, '题眼', 'motion', 'tk-hook-slam', { text: '', text2: text, accent })
  } else if (slug === 'koubo-packaging' && id === 'sticker') {
    if (!text) throw Error('贴纸需要给出同期关键词')
    l.overlay('lettering', shorten(shot, 2.1, l.fps), '物件提示', 'sticker', 'pk-talk-lookhere',
      { text, accent, x: l.portrait ? 0.33 : 0.23, y: 0.56, size: width(text) > 6 ? 0.64 : 0.88, rotate: -4 })
  } else if (effect.startsWith('fx-wg-') || effect.startsWith('fx-list-') || effect === 'fx-orbit-text') {
    if (!text) throw Error('需要同期关键词，请提供转录或 title')
    const v: MotionValues = {}
    const { labels, span, time: duration, chars } = listSetup(l.plan, args)
    const icons = args.list?.map(item => item.icon ?? '').join('|') ?? ''
    if (effect.startsWith('fx-list-')) {
      v.items = labels.join('|')
      v.interval = Math.min(1.25, Math.max(0.1, duration * 0.61 / (labels.length - 1)))
      if (id !== 'list-orbit' && id !== 'list-typer') {
        v.icons = icons
        if (id !== 'list-tray') v.palette = [accent, '#87BBDF', '#F5A58A', '#82CBB4'].join(',')
      }
      if (id === 'list-typer') {
        v.typeCps = Math.max(9, Math.ceil(chars / (duration * 0.39 - 0.23)))
        v.notes = args.list?.map(item => item.note ?? '').join('|') ?? ''
        v.noteColor = accent
        if (args.list?.some(item => item.assetId)) {
          v.photoRows = true
          v.photoX = l.portrait ? 0.21 : 0.294
          v.photoWidth = l.portrait ? 0.31 : 0.216
          v.textX = l.portrait ? 0.67 : 0.62
          v.y = 0.44
        } else {
          v.textSize = clamp(0.71 / (Math.max(...labels.map(width)) + 1), 0.06, 0.17)
        }
      }
    } else if (id === 'torn') {
      Object.assign(v, { title: text, sub: '', props: icons, frameColor: accent, titleColor: '#FFFEF5', titleSize: 0.106 })
    } else if (id === 'textfirst') {
      Object.assign(v, { lines: text, accent, lineSize: 0.097, personAt: 0.65 })
    } else if (id === 'badge') {
      Object.assign(v, { word: text, badge: args.byline || '', pinyin: '', wordAccent: accent })
    } else if (id === 'shrink') {
      Object.assign(v, { title: text, arcText: args.byline || '', props: icons, ringColor: accent })
    } else if (id === 'surprise') {
      v.corners = corners(text).join('|')
      v.color = accent
    } else if (id === 'bigtype') Object.assign(v, { text, accent, size: clamp(0.95 / width(text), 0.09, 0.29) })
    else if (id === 'cardsfan') Object.assign(v, { labels: labels.join('|'), count: Math.max(2, Math.min(4, labels.length)) })
    else Object.assign(v, { text, color2: accent, radius: 0.23 })
    const pics = (args.list ?? []).map(item => l.project.assets.find(a => a.id === item.assetId && a.kind === 'image'))
    if (id === 'cardsfan' || (effect.startsWith('fx-list-') && id !== 'list-orbit')) {
      pics.slice(0, id === 'cardsfan' ? 4 : 6).forEach((pic, i) => { if (pic) v[i === 0 ? 'img' : 'img' + (i + 1)] = pic.path })
    }
    l.overlay('accent', span, '网感主镜', 'effect', effect, v)
  } else return false
  return true
}


function finish(l: Layers, recipe: Recipe, look: Look) {
  const { slug, option: { id } } = recipe
  const all: Span = { a: l.plan.start, b: l.plan.end, act: 'body' }
  if (slug === 'vlog-edit' && id === 'cinematic') {
    l.overlay('finish', all, '电影色调', 'effect', 'fx-cinematic', { amount: 0.3 })
    if (!l.portrait && l.project.width / l.project.height >= 1.5 && !l.plan.hasSubtitles) {
      l.overlay('finish', all, '画幅', 'effect', 'fx-letterbox', { ratio: 2.05 })
    }
  } else if (['genre-packaging', 'vlog-edit', 'slowmo-vlog', 'koubo-packaging', 'koubo-wanggan'].includes(slug)) {
    l.overlay('finish', all, '影调', 'effect', 'fx-color', look.grade)
    if (slug === 'slowmo-vlog' && id === 'mist') l.overlay('finish', all, '柔光', 'effect', 'fx-softmist', { amount: 0.17 })
  }
}

/** Respect the exact interval a native layer owns. A 2s title in a 7s sentence must not
 * prevent illustrating the remaining 5s. Do not slide a precisely placed insert past its cue. */
function exposed(l: Layers, shot: Shot): Shot | undefined {
  let at = shot.a
  const gaps: Array<{ a: number; b: number }> = []
  const end = shot.b
  const native = l.plan.native.filter(c => c.hasVideo && c.startFrame < end && clipEndFrame(c) > at)
    .sort((a, b) => a.startFrame - b.startFrame)
  for (const c of native) {
    if (at < c.startFrame) gaps.push({ a: at, b: c.startFrame })
    at = Math.max(at, clipEndFrame(c))
  }
  if (at < end) gaps.push({ a: at, b: end })
  const m = shot.material
  const gap = gaps.sort((a,b) => (b.b - b.a) - (a.b - a.a)).find(g => m ? g.a === m.at : true)
  if (!gap || gap.b - gap.a < l.fps * (m ? 0.5 : 1.2)) return
  return { ...shot, ...gap, material: m ? { ...m, length: Math.min(m.length, gap.b - gap.a) } : undefined }
}

/** Native reaction shots own the crop. Let the expression settle first. A supplementary
 * remark is only shown when it is authored, short and clear of existing stickers. */
function reaction(l: Layers, args: Input) {
  const tl = getTimeline(l.project)
  const fps = l.fps
  const slots = l.plan.native.filter(c => c.effect?.id === 'fx-transform' && c.effect.params?.memeClip)
    .sort((a, b) => a.startFrame - b.startFrame)
  let nextAt = -1
  let last = ''
  for (const [idx, slot] of slots.entries()) {
    const p = slot.effect?.params ?? {}
    const source = l.plan.native.find(c => c.id === p.memeClip)
    if (!source || slot.startFrame < l.plan.start || slot.startFrame >= l.plan.end) continue
    const end = Math.min(l.plan.end, clipEndFrame(slot))
    const at = slot.startFrame
    const cue = args.cues.find(c => Math.abs(c.atSec * fps - at) < 0.12 * fps)
    const label = (cue?.text || (idx === 0 ? args.title : idx === slots.length - 1 ? args.ending : ''))?.trim()
    if (!label || width(label) > 11 || label === last || at < nextAt || end - at < fps * 1.04) continue
    if (tl.clips.some(c => !c.hidden && (c.sticker || c.motion) && c.startFrame < end && clipEndFrame(c) > at)) continue
    const image = l.project.assets.find(a => a.id === source.assetId)
    const inset = Number(p.x ?? 0)
    const narrow = (image?.height ?? 0) > (image?.width ?? 0) * 1.27 && !l.portrait
    const start = at + Math.round(fps * 0.18)
    const span: Span = {
      act: idx === 0 ? 'open' : idx === slots.length - 1 ? 'close' : 'body',
      a: start, b: Math.min(end - 1, start + Math.round(fps * Math.max(1.55, Math.min(3.1, width(label) / 3.5 + 0.6))))
    }
    const left = inset > 0.05 || (inset >= -0.05 && idx % 2 === 1)
    // Only print outside the image if there is room. These captions have no plate or arrow.
    if (narrow) {
      l.overlay('lettering', span, '反应旁白', 'motion', 'cm-film-voice', {
        words: label, support: '', stress: '', sizePct: 8.1, weight: 790, typeface: 'round',
        ink: '#282335', edge: 0.009, edgeInk: '#FFF8E9', shadow: 0, dim: 0,
        px: left ? 0.223 : 0.737, py: 0.474, measure: 0.292,
        entrance: 'slide', travel: 0.046, riseSec: 0.32, leaveSec: 0.2
      })
    } else {
      const question = /[？?]/u.test(label) || cue?.purpose === 'reveal'
      const asset = cue?.purpose === 'contrast' ? 'pk-talk-thinking' : question
        ? 'pk-variety-vx-face-curious' : idx === slots.length - 1 ? 'pk-variety-vx-face-happy' : 'pk-talk-idea'
      l.overlay('accent', span, '表情回应', 'sticker', asset, {
        x: left ? 0.22 : 0.78, y: l.portrait ? 0.24 : 0.255, size: width(label) > 6 ? 0.74 : 0.89,
        rotate: left ? -6 : 6, text: label
      })
    }
    nextAt = at + Math.round(fps * 2.25)
    last = label
  }
}

/** Original layout and scene tools already draw their own frame. Add only the complementary
 * beats, outside native coverage. Never restyle the presenter's frame under an active mask. */
export function stageFilm(project: ConstructorParameters<typeof Layers>[0], plan: Plan, recipe: Recipe, args: Input) {
  const l = new Layers(project, plan)
  const look = art(recipe, args)
  const { slug, option: { id }, signature: route, profile } = recipe
  const direct = route.method === 'builtIn'
  const packaged = slug === 'koubo-packaging'
  const silent = slug === 'vlog-edit' && id === 'silent'
  const hardCut = slug === 'koubo-beatsync' && id === 'cut'
  const cutaway = packaged && id === 'transition'
  // Native loops already own the accent. A second effect would have no ID.
  const wantsBeat = direct && slug === 'koubo-beatsync'
  const missing = directNeeds(plan, recipe, args)
  if (missing.length) throw Error(missing.join('。'))
  if (!direct && !plan.native.length) throw Error('请先执行所选风格的原生工具并检查实际落轨')
  if (direct) finish(l, recipe, look)

  // The PC window wraps the footage *and* its inserts. All other native stages own their
  // occupied areas. For partial placements the uncovered part can still carry the rest of a film.
  const inside = slug === 'koubo-pc-window'
  const card = slug === 'koubo-visual-edit' && id === 'card'
  const norm = (v: unknown) => String(v ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  const written = plan.native.flatMap(c => {
    const p = c.motion?.params ?? c.sticker?.params
    if (!p) return []
    return [p.text, p.text2, p.words, p.line].map(norm).filter(Boolean)
      .map(word => ({ word, a: c.startFrame, b: clipEndFrame(c) }))
  })
  const recentLabel = (text: string, from: number, to: number) => {
    const word = norm(text)
    return !!word && written.some(t => t.a < to && t.b > from - l.fps * 1.3 &&
      (t.word === word || Math.min(t.word.length, word.length) >= 4 && (t.word.includes(word) || word.includes(t.word))))
  }
  if (slug === 'koubo-meme-edit') reaction(l, args)
  let lastTitle = -Infinity
  let lastHit = -Infinity
  let signatureAdded = false
  for (const [i, original] of plan.shots.entries()) {
    // Text cards sit above cutaways. Respect the requested source time even while
    // a card is on screen. Other full-frame layouts own their own masks and footage.
    const withBacking = card && original.material && plan.native.some(c => c.motion || c.sticker)
    const shot = direct || inside || withBacking ? original : exposed(l, original)
    if (!shot) {
      const m = original.material
      if (m && !plan.native.some(c => c.assetId === m.id) &&
          !['intro', 'scene', 'document'].includes(profile.form)) {
        plan.notes.push('原生镜头占用 ' + (original.a / l.fps).toFixed(2) + ' 秒，未重复铺图。请确认原生画面中是否已包含素材 ' + m.id)
      }
      continue
    }
    const isFirst = shot.act === 'open'
    const isLast = shot.act === 'close'
    const pinned = args.cues.some(c => Math.round(c.atSec * l.fps) === original.a)
    if (shot.material) {
      const transition = cutaway ? String(route.params.transitionId) : look.change
      l.material(shot, transition, hardCut || wantsBeat)
    }
    if (direct && isFirst) signatureAdded = signature(l, recipe, shot, look, args)
    const hasOwnType = (signatureAdded || inside || profile.form === 'intro' && !!plan.native.length) && isFirst
    const label = shot.label
    const meaningful = ['contrast', 'proof', 'process', 'reveal'].includes(shot.purpose)
    const mark = (shot.a - lastTitle) / l.fps >= (profile.interval * 1.4)
    const hit = (shot.a - lastHit) / l.fps >= (wantsBeat ? 4 : 9)
    const separate = isFirst || isLast || pinned
    const nativeCard = card && plan.native.some(c => c.startFrame < original.b && clipEndFrame(c) > original.a)
    const needLabel = !(silent && plan.hasSubtitles && !isFirst) && !nativeCard && !recentLabel(label, original.a, original.b) &&
      (separate || silent || (meaningful && mark && !shot.material))
    if (!hasOwnType && label && needLabel) {
      if (silent && !isFirst) {
        const line = shot.quote && width(shot.quote) <= 24 ? shot.quote : label
        l.overlay('lettering', shot, '生活旁白', 'motion', 'rv-vlog-caption', {
          line, face: 'sans', sz: 113, py: l.portrait ? 0.66 : 0.79, ink: '#FFFDF7'
        })
      } else if (slug === 'vlog-edit' && id === 'daily' && isFirst) {
        l.overlay('lettering', shorten(shot, 3.4, l.fps), '开篇手记', 'motion', 'rv-typewriter-title', {
          line: label, py: 0.64, face: 'serif', cps: 13, caret: false, sz: 125
        })
      } else if (slug === 'slowmo-vlog' && isFirst) {
        l.overlay('lettering', shorten(shot, 4.4, l.fps), '片名', 'motion', 'ttl-cinema-reveal',
          { text: label, text2: args.byline ?? '', accent: look.accent, ypos: 0.62 })
      } else if (!isFirst && slug === 'genre-packaging' && shot.purpose === 'reveal' && /[?？]$/.test(label)) {
        l.overlay('lettering', shorten(shot, 3.2, l.fps), '问题', 'motion', 'tk-question', { text: label, accent: look.accent })
      } else {
        lettering(l, shot, look, label, isFirst ? args.byline : '')
      }
      written.push({ word: norm(label), a: shot.a, b: shot.b })
      lastTitle = shot.a
    }
    if (!hasOwnType && hit && (id === 'punch' && direct || wantsBeat && !hardCut) &&
      (i === 1 || meaningful || (lastHit === -Infinity && !isLast && i > 0) || (wantsBeat && i % 2 === 0))) {
      beatAccent(l, shot, String(route.params.effectId))
      lastHit = shot.a
    } else if (!hasOwnType && !wantsBeat && !isLast && (shot.material || meaningful || i % 3 === 1)) {
      const cameraSafe = !shot.material?.speed || shot.material.speed === 1
      if (cameraSafe) camera(l, shot, look.zoom * (shot.material ? 1.34 : 0.81))
    }
  }
  l.music(args)
  return l.commit(recipe)
}
