import { clipEndFrame, type Project } from '@kb/project-schema'
import { width, type Input, type Plan, type Shot } from './director'
import type { Recipe } from './recipe'
import { live, overlaps } from './evidence'
import { isVisualTechnique, VISUAL_TECHNIQUES } from '../visualEditPlan'
import { contentFields } from './sceneContent'
import { speakerCard } from './speakerCard'
import { avatarWindowFor } from '../avatarOrder'
import { resolveGlassStyle, glassNeeds, GLASS_MAX_MEDIA } from '../../../../shared/glassType'
import { resolvePorcelainStyle, porcelainNeeds } from '../../../../shared/porcelainType'
import { resolveIntroStyle, INTRO_MAX_MEDIA } from '../../../../shared/introType'
import { resolveClockStyle, clockMediaUsed, CLOCK_MAX_MEDIA } from '../../../../shared/clockType'
import { resolveMahjongStyle, MAHJONG_MAX_MEDIA } from '../../../../shared/mahjongType'

type Values = Record<string, unknown>

/** Derive a concrete, inspectable native call from the same timed brief that will drive
 * finishing. Never create, spend, re-render or overwrite a native composition during planning. */
export function nativePlan(project: Project, recipe: Recipe, plan: Plan, args: Input) {
  const { tool, params, method } = recipe.signature
  if (method === 'builtIn') return
  if (plan.native.length) return {
    state: 'placed', tool, note: '已找到本风格的可见片段。保留已完成的主体，直接检查或补齐其余镜头。'
  }
  const fps = plan.frameRate
  const at = (frame: number) => Math.round(frame * 1000 / fps) / 1000
  const startSec = at(plan.start), endSec = at(plan.end)
  const clipId = plan.host.length === 1 ? plan.host[0].id : undefined
  const span = { ...(clipId ? { clipId } : {}), startSec, endSec }
  const timelineAssets = new Map(project.assets.map(a => [a.id, a]))
  const shots = plan.shots
  const cuts = shots.flatMap(shot => shot.material ? [{ shot, mat: shot.material }] : [])
  const missing: string[] = []
  const warnings: string[] = []
  const title = args.title ?? shots[0].label
  const subtitle = args.byline
  const concise = (shot: Shot, limit = 12) => width(shot.label) <= limit ? shot.label : ''
  const media = cuts.map(({ mat }) => ({ asset: mat.id, from: at(mat.from) }))
  const images = cuts.filter(({ mat }) => timelineAssets.get(mat.id)?.kind === 'image')
  const clips = cuts.map(({ mat }) => ({ asset: mat.id, inSec: at(mat.from) }))
  const check = (ok: unknown, message: string) => { if (!ok) missing.push(message) }
  const checkHost = () => check(plan.host.some(c => c.hasVideo), '需要保留可见的人物或主画面')
  const picture = (shot: Shot) => {
    const m = shot.material!
    const a = timelineAssets.get(m.id)
    // Preserve diagrams, captions, documents and very tall recordings. For live action,
    // let the native layout cover its own slot instead of adding two white bands.
    const ratio = a?.width && a.height ? a.width / a.height : 1
    const liveAction = a?.kind === 'video' && !a.mgScene && ratio > 0.72 && ratio < 2.15 &&
      !/录屏|屏幕|图表|字幕|截屏|演示稿|screen[ _-]?(record|cast)|slides?/iu.test(a.name)
    return { asset: m.id, inSec: at(m.from), fit: liveAction ? 'cover' : 'contain' }
  }
  const draft = (fields: Values, action: 'dryRun' | 'render' | 'prepare' = 'dryRun') => {
    const payload: Values = { ...params, ...fields }
    if (action === 'dryRun') payload.dryRun = true
    if (action === 'render') payload.render = false
    return {
      state: missing.length ? 'needsInput' : 'draft', tool, args: payload, missing, warnings,
      next: missing.length ? '补齐缺少的输入，重新规划。' : action === 'dryRun'
        ? '原生工具先预排，核对后以 dryRun=false 执行一次。'
        : action === 'render' ? '按本期素材检查场景，确认后沿用场景编号以 render=true、wait=true 渲染并检查落轨。'
          : '按所选原生工具说明核对输入、已有素材与授权，完成主体后重新规划。'
    }
  }
  if (method === 'template') return {
    state: 'needsInput', tool, args: { ...params },
    read: { tool: 'mg_reference', args: { topic: 'example', name: params.template } },
    contentFields: contentFields(String(params.template)),
    render: { tool: 'render_mg_scene', place: 'at', wait: true,
      guidance: '使用真实 sceneId 与相符分镜的 startSec。核对写入结果的内容检查和渲染返回的实际落点。' },
    missing: ['参照原生模板字段，以本期核实的数据填写 params，不能直接使用示例数字、地名或人物。'],
    anchors: shots.map(s => ({ atSec: at(s.a), lengthSec: at(s.b - s.a), purpose: s.purpose, subject: s.label })),
    next: '检查模板与真实内容，写入后预览关键时间点，再渲染并检查已落轨。'
  }
  if (method === 'lookup') return {
    state: 'needsInput', tool, read: { tool: 'gsmotion_list', args: {} }, name: recipe.option.name,
    missing: ['已安装的同名包 key 与匹配的主片段'], args: { sourceClipId: clipId }
  }
  if (tool === 'make_meme_edit') {
    check(plan.host.some(c => c.hasAudio), '先把录音放在配音轨，保留原声或 TTS 的真实时间')
    check(cuts.length >= 2 && cuts[0]?.shot.a === plan.start, '给开头和后面的反应镜头分别选择图片或视频，首张的 atSec 与开头一致')
    if (plan.host.some(c => c.hasVideo && c.hasAudio)) warnings.push('表情包使用配音轨，请确认原视频没有盖住底图')
    if (cuts.some(c => c.mat.from > 0)) warnings.push('反应图工具从素材开头播放，指定过入点的镜头请先单独截取')
    const nativeShots = cuts.map(({ shot, mat }, i) => {
      const a = timelineAssets.get(mat.id)
      const vertical = (a?.height ?? 1) > (a?.width ?? 1)
      const wideStage = project.width > project.height
      const hit = i === 0 || shot.purpose === 'contrast' || shot.purpose === 'reveal'
      const size = vertical && wideStage ? 0.78 : wideStage ? 0.785 : vertical ? 0.74 : 0.94
      return { assetId: mat.id, at: at(shot.a), size, pop: hit, sound: false,
        ...(vertical && wideStage && shot.label ? { x: -0.117 } : {}) }
    })
    return draft({ background: '#F8F3E9', lead: 0, y: -0.056, shots: nativeShots })
  }
  if (tool === 'make_talk_cards' || tool === 'make_motion_talk') {
    checkHost()
    let previous = ''
    const sections: Values[] = []
    for (const s of shots) {
      const text = concise(s, 14)
      const words = args.list?.map(item => item.label)
      const list = s.act === 'body' && words && !sections.some(row => row.kind === 'list')
      const key = s.purpose === 'proof' && text ? text.match(/\d+(?:\.\d+)?(?:%|倍|米|元|年|人|秒|℃)?/u)?.[0] : ''
      const part = s.material ? { kind: 'media', ...picture(s), text }
        : list ? { kind: 'list', words }
        : key && key.length > 1 ? { kind: 'counter', value: key, text: text.replace(key, '').trim() }
        : text && (s.act !== 'body' || s.purpose !== 'pause') && previous !== 'sentence'
          ? { kind: 'sentence', text } : { kind: 'host' }
      // Keep the camera stable through a continuous host explanation.
      if (!(part.kind === 'host' && previous === 'host')) sections.push({ atSec: at(s.a), ...part })
      previous = part.kind
    }
    check(sections.some(section => section.kind !== 'host'), '补充一条重点句、演示内容或匹配的实拍镜头')
    return draft({ ...span, sections, subtitles: true, transSec: 0.48,
      ...(tool === 'make_talk_cards' ? { person: 'window' } : {}) })
  }
  if (tool === 'make_detail_show') {
    checkHost()
    check(cuts.length, '先为需要展示的物件选择对应细节图或视频')
    const items = cuts.map(({ shot, mat }, i) => ({
      atSec: at(shot.a), ...picture(shot), label: mat.label || concise(shot, 8),
      ...(i && (shot.a - cuts[i - 1].shot.a) / fps > 5.5 ? { newGroup: true } : {})
    }))
    return draft({ ...span, items, transSec: 0.42 })
  }
  if (tool === 'make_pc_window') {
    checkHost()
    return draft({ ...span, title, verified: false, showChannel: !!args.byline, ...(args.byline ? { channel: args.byline } : {}), subtitles: true })
  }
  if (tool === 'make_wechat_chat') {
    check(plan.hasSubtitles, '先把每句文字放到字幕轨，可用 add_subtitles_from_transcript，单独的转录还不是聊天消息')
    const tl = project.timelines.find(t => t.id === project.activeTimelineId)
    const placed = tl?.clips.some(c => {
      const a = timelineAssets.get(c.assetId)
      return c.hasVideo && a && !a.transcript?.words?.length && (a.kind === 'image' || a.kind === 'video') &&
        live(tl, c, a) && overlaps(c, plan.start, plan.end)
    })
    if (!placed) warnings.push('右侧消息尚无图片或视频。将对应实物或演示放到画面轨，聊天工具将保留原始入点')
    if (args.materials.length && !placed) check(false, '先用 place_asset 将选择的素材放到对应时间，避免只出现单侧文字')
    warnings.push('核对每句的发言人和头像归属，保留真实对话次序。')
    return draft({ ...params, ...(title ? { title } : {}) })
  }
  if (tool === 'make_book_intro') {
    checkHost()
    check(title && width(title) <= 12, '请提供简短书名，建议不超过十二个汉字')
    warnings.push('书本开场推满后回到正文。如有新增定格，请将正文配图和提示词的时间按实际插入长度后移')
    const snippets = args.cues.map(c => c.text).filter(t => t !== title && width(t) <= 13)
    return draft({ clipId: plan.host[0].id, title, subtitle: subtitle ?? '', chapter: title,
      caption: subtitle || snippets[0] || title, ...(snippets.length ? { leftText: snippets.slice(0,4) } : {}),
      outro: 'fill', holdSec: 1.15, span: clipId ? 'clip' : 'run' })
  }
  if (tool === 'apply_visual_edit') {
    checkHost()
    const technique = recipe.option.hint
    if (!isVisualTechnique(technique)) throw Error('未识别的画面手法')
    const spec = VISUAL_TECHNIQUES[technique]
    const assetMode = spec.material
    // Leave the evidence visible. Use the native question at the opening, then one
    // significant card per thought rather than a row of almost identical tags.
    let previous = -Infinity
    const targets = assetMode ? cuts.map(c => c.shot) : shots.filter(s => {
      if (!s.label || s.act === 'close') return false
      if (technique !== 'card') return true
      if (s.a - previous < fps * 5 || s.material && s.act !== 'open') return false
      previous = s.a
      return true
    })
    check(targets.length, assetMode ? '提供与分镜同步的补画素材' : '提供口播转写或要点')
    // apply_visual_edit lengthens short edits to its minimum. Do not let a
    // one-second insert displace a later key demonstration or cover the next word.
    const frameCount = (shot: Shot) => Math.min(Math.round(spec.max * fps), shot.b - shot.a,
      assetMode && shot.material ? shot.material.length : Math.round(4 * fps))
    const fits = targets.filter(s => frameCount(s) >= Math.round(spec.min * fps))
    const short = targets.filter(s => !fits.includes(s))
    if (short.length) warnings.push(short.map(s => at(s.a)).join('、') + ' 秒处不足 ' + spec.min +
      ' 秒。短镜头保留原时长，交给正文编排，避免向后挤掉下一镜。')
    if (targets.length && !fits.length) check(false, '至少留一段 ' + spec.min + ' 秒以上的镜头给「' + spec.label + '」')
    const items = fits.map(s => ({
      ...(technique === 'card' ? speakerCard(project, plan, s, args.accent) : {}),
      technique, startSec: at(s.a), endSec: at(s.a + frameCount(s)),
      ...(s.material && assetMode ? { assetId: s.material.id, sourceInSec: at(s.material.from) } : {}),
      ...(technique === 'split' && project.height > project.width ? { layout: 'fx-split-head-half-bottom' } : {}),
      ...(s.label && ['text_behind', 'card', 'split'].includes(technique ?? '') ? { text: s.label } : {})
    }))
    return draft({ items, reframe: false })
  }
  if (tool === 'make_kinetic_scene') {
    check(shots.some(s => s.quote) || plan.hasSubtitles, '需要转录、字幕或逐句文字')
    return draft({ fromSec: startSec, toSec: endSec, purpose: 'speech',
      source: plan.hasSubtitles ? 'subtitles' : 'transcript' }, 'render')
  }
  if (tool === 'make_memoir_scene') {
    check(images.length >= 2, '按顺序至少选两张不同的真实照片')
    if (images.length !== cuts.length) warnings.push('相册只接受图片，未纳入视频素材。')
    const photos = images.map(({ shot, mat }) => ({ asset: mat.id, caption: mat.label || concise(shot) }))
    return draft({ startSec, photos, title, ending: args.ending, secPerPhoto: Math.round((endSec - startSec) * 10 / Math.max(1, photos.length)) / 10 }, 'render')
  }
  if (tool === 'make_reel_scene') {
    check(cuts.length, '请为关键镜头选好有内容的主体素材')
    const layouts: Record<Shot['purpose'], string> = {
      reveal: 'hero', contrast: 'split', proof: 'pinboard', detail: 'macro', pause: 'full', process: 'stage'
    }
    const assets: Record<string, string> = {}
    const aliases = new Map<string, string>()
    for (const { mat } of cuts) {
      if (aliases.has(mat.id)) continue
      const alias = 'source_' + (aliases.size + 1)
      aliases.set(mat.id, alias)
      assets[alias] = mat.id
    }
    check(Object.values(assets).filter(id => timelineAssets.get(id)?.kind === 'video').length <= 8,
      '同一拼贴场景最多使用八条不同的视频，请分段或换成照片')
    const prepared = shots.map(s => {
      const items: Values[] = []
      if (s.material) items.push({ kind: 'sticker', asset: aliases.get(s.material.id), in: at(s.material.from) })
      if (s.label) items.push({ kind: 'title', text: s.label })
      check(items.length, at(s.a) + ' 秒缺少图片或短标题')
      return { d: at(s.b - s.a), frame: s.material ? layouts[s.purpose] : 'type', items }
    })
    return draft({ shots: prepared, assets, startSec, avoidCaptions: true }, 'render')
  }
  if (recipe.profile.form === 'intro' && tool.endsWith('_scene')) {
    check(title, '需要本期片名')
    const people = args.personIds ?? []
    const id = recipe.option.id
    let count = INTRO_MAX_MEDIA, min = 1
    let person: string[] | { asset: string } | undefined
    let peopleAllowed = false
    if (tool === 'make_glass_scene') {
      const style = resolveGlassStyle(id)
      if (!style) throw Error('当前版本找不到片头 ' + id)
      const needs = glassNeeds(style)
      min = needs.minMedia
      count = style.cfg.balls === 'multi' ? GLASS_MAX_MEDIA : Number(needs.front) + Number(needs.balls)
      peopleAllowed = needs.person
      if (needs.person) {
        check(people.length === 1, '这款需要一位独立人像，在 personIds 指定图片或视频素材 ID')
        if (people.length === 1) person = { asset: people[0] }
      }
      if (needs.balls && needs.front && media.length === 1) warnings.push('正面和球面将用同一个镜头，建议分别提供画面')
      if (count > 0) warnings.push(needs.media)
    } else if (tool === 'make_porcelain_scene') {
      const style = resolvePorcelainStyle(id)
      if (!style) throw Error('当前版本找不到片头 ' + id)
      const needs = porcelainNeeds(style)
      min = count = 0
      peopleAllowed = needs.person !== 'no'
      if (needs.person === 'need') check(people.length >= 2, '变装请在 personIds 中按顺序放入至少两套造型')
      if (peopleAllowed && people.length) person = people
      warnings.push(needs.media)
    } else if (tool === 'make_intro_scene') {
      const style = resolveIntroStyle(id)
      check(style, '请先检查当前版本的片头目录')
      if (style?.family === 'walk') {
        count = style.cfg.finale === 'fill' ? 1 : 0
        min = 0
      }
    } else if (tool === 'make_clock_scene') {
      const style = resolveClockStyle(id)
      check(style, '请先检查当前版本的时钟目录')
      count = style ? Math.min(CLOCK_MAX_MEDIA, clockMediaUsed(style.cfg, media.length)) : 0
    } else if (tool === 'make_mahjong_scene') {
      check(resolveMahjongStyle(id), '请先检查当前版本的麻将目录')
      count = MAHJONG_MAX_MEDIA
    }
    if (people.length) {
      check(peopleAllowed, '这款不使用人像槽，移除 personIds 或改选有人像的风格')
      check(new Set(people).size === people.length, '请给每套造型提供独立的人像素材')
      for (const key of people) {
        const a = timelineAssets.get(key)
        check(a && (a.kind === 'image' || a.kind === 'video') && a.webSource?.rights !== 'restricted', '核对人像素材及使用权限 ' + key)
      }
    }
    // Do not accidentally use the same portrait as the projected image as well.
    const selected = media.filter(m => !people.includes(m.asset)).slice(0, count)
    check(selected.length >= min, '把片头所需的图片或视频按顺序放入 materials，人像单独放入 personIds')
    if (selected.length < media.length) warnings.push('本片头采用 ' + selected.length + ' 个配图镜头，其余素材保留给正文')
    const { width, height } = project
    warnings.push('插入片头会使正文顺延。渲染后按新时间线重新规划，正文的插图和卡点时间也须同步后移。')
    return draft({ ...params, title, subtitle, startSec, width, height, fps, place: 'insert',
      ...(person ? { person } : {}), ...(selected.length ? { media: selected } : {}) }, 'render')
  }
  if (tool === 'make_match_cut_intro') {
    const word = args.cues.find(c => width(c.text) <= 4)?.text || shots.map(s => s.label).find(s => s && width(s) <= 4)
    const lines = args.cues.filter(s => word && s.text.includes(word) && s.text !== word && s.text.length <= 30)
    check(word, '选一个反复出现的短词')
    check(lines.length >= 8, '补齐 8 至 16 条含该词、与题材有关的短句')
    warnings.push('片头快切独立于原声。检查实际插入长度，正文打点须和原声一起后移')
    return draft({ word, lines: lines.slice(0,16).map(c => c.text), ending: 'word', clipId: plan.host[0]?.id })
  }
  if (['make_shape_mask_beats','make_mask_cut_opener','make_pip_window_beats','make_grow_beats','make_color_split_beats'].includes(tool)) {
    const photos = tool === 'make_grow_beats' || tool === 'make_color_split_beats'
    check((photos ? images.length : clips.length) >= 2, photos ? '请提供多张清晰照片' : '至少提供两段可见素材')
    check(args.musicId || plan.beats.length, '指定真实配乐，核对鼓点或当前时间线的节拍')
    const music = args.musicId
    if (music) warnings.push('原生工具完成配乐后，保留它的音乐轨，避免在补充编排中重复混入。')
    return draft({ startSec, music, ...(photos ? { images: images.map(c => c.mat.id) } : { clips }),
      ...(tool === 'make_mask_cut_opener' ? { title, endText: args.ending } : {}) })
  }
  if (tool === 'matte_preroll') {
    checkHost()
    const pics = plan.host.filter(c => c.hasVideo && ['image', 'video'].includes(timelineAssets.get(c.assetId)?.kind ?? ''))
    const b = pics.findIndex((c, i) => i > 0 && Math.abs(c.startFrame - clipEndFrame(pics[i - 1])) <= 1 &&
      c.startFrame > plan.start && c.startFrame < plan.end)
    if (b < 1) {
      missing.push('请选择同一画面轨道上前后相接的两个镜头，范围内必须有真实切口')
      return draft({})
    }
    const out = params.side === 'out'
    const pivot = pics[out ? b - 1 : b]
    const cut = out ? clipEndFrame(pivot) : pivot.startFrame
    const portrait = project.width < project.height
    const box = portrait ? [0.14, 0.08, 0.86, 0.71] : [0.29, 0.07, 0.71, 0.88]
    if (params.subject === 'window') warnings.push('几何窗已按画幅预留头顶和字幕空间。请根据实际人物位置复核 box。')
    return draft({ clipId: pivot.id, atSec: at(cut),
      ...(params.subject === 'window' ? { shape: 'roundrect', box } : {}) })
  }
  if (tool === 'matte_lock_swap') {
    checkHost()
    check(clips.length >= 2, '至少提供两段同一构图下的背景')
    const points = cuts.map(({ shot }) => at(shot.a))
    check(!!clipId, '锁定换景需指定一条连续的主画面，请选择 clipId')
    return draft({ ...span, backgrounds: clips.map(c => ({ assetId: c.asset, inSec: c.inSec })),
      switchSec: points.filter(t => t > startSec), fromStart: points[0] === startSec })
  }
  if (tool === 'make_strobe_loop') {
    if (!cuts.length) check(plan.host.length > 1, '请分别指定拍点上的两个来源')
    return draft({ atSec: startSec, durationSec: Math.min(0.72, endSec - startSec),
      ...(cuts.length ? { sources: clips.map(c => ({ assetId: c.asset, inSec: c.inSec })) }
        : { clipIds: plan.host.slice(0, 4).map(c => c.id) }) })
  }
  if (tool === 'make_avatar_host' || tool === 'make_character_talk') {
    const sound = plan.host.find(c => timelineAssets.get(c.assetId)?.kind === 'audio')
    check(sound, '确认整段配音素材，或改用经核实的正文与用户选定的音色')
    if (sound && (plan.host.length > 1 || sound.inFrame || sound.outFrame !== timelineAssets.get(sound.assetId)?.durationFrames)) {
      missing.push('需先将所选声音区间合为独立配音，否则可能重复播放裁去的声音。')
    }
    warnings.push('检查配音轨是否已存在，避免同一声音播放两次。')
    if (tool === 'make_avatar_host') {
      // No footage under a transparent window would leave the rest of the frame black.
      const tl = project.timelines.find(t => t.id === project.activeTimelineId)
      const spans = (tl?.clips ?? []).filter(c => c.hasVideo && tl && live(tl, c, timelineAssets.get(c.assetId)) &&
        overlaps(c, plan.start, plan.end) && ['video', 'image'].includes(timelineAssets.get(c.assetId)?.kind ?? ''))
        .sort((a, b) => a.startFrame - b.startFrame)
      let covered = plan.start
      for (const c of spans) {
        if (c.startFrame > covered) break
        covered = Math.max(covered, clipEndFrame(c))
      }
      const window = avatarWindowFor(String(params.character))
      const hasFootage = covered >= plan.end
      if (!hasFootage && spans.length) warnings.push('底片存在空档，已选居中主播。补齐底片后可改成叠加小窗。')
      return draft({ audioAssetId: sound?.assetId, startSec, window,
        ...(hasFootage ? { layout: 'overlay' } : { layout: 'center', size: window === 'rect' ? 0.785 : 0.702 })
      }, 'prepare')
    }
    return draft({ audioAssetId: sound?.assetId, startSec }, 'prepare')
  }
  if (recipe.slug === 'glasses-ball') {
    const style = recipe.option.id
    if (style === 'style1' || style === 'style8') {
      const id = plan.host[0]?.assetId
      const voice = timelineAssets.get(id)
      const whole = voice?.kind === 'audio' && plan.host.length === 1 && plan.host[0].inFrame === 0 &&
        plan.host[0].outFrame === voice.durationFrames && plan.start === plan.host[0].startFrame &&
        plan.end === clipEndFrame(plan.host[0])
      check(whole, '请使用完整的独立配音素材，或把正文交给原生工具。不要把视频的全部声音重复贴到新时间线上。')
      if (style === 'style8') check(endSec - startSec <= 60, '表情球口播单条不超过 60 秒，请先分段')
      return draft({ title, ...(whole ? { audioAssetId: id } : {}), ...(style === 'style1' ? { open: false } : {}) })
    }
    if (style === 'style2') missing.push('提供实际成片 contestants 或实测目录 evalDir，并在看片后补充逐条点评。')
    if (style === 'style9') missing.push('选定本期课程，在原生工具中填写 lesson 为 addition 或 ren。')
    if (['style3', 'style4', 'style5', 'style6'].includes(style)) {
      warnings.push('先核对预排返回的可选题目与台词时间窗，确认 variant 和本期声音后制作。')
    }
    if (style === 'style7') warnings.push('五球口技使用分声部原声，请核对起始小节和拍数。')
    return draft({ title })
  }
  // Spatial models require the user's actual dimensions.
  missing.push(recipe.slug === 'interior-design' ? '请按户型图、建筑尺寸与动线填写场景参数。' :
    '先读本玩法配方，确定规则、角色与声音，再提供本期完整脚本。')
  return draft({}, 'prepare')
}
