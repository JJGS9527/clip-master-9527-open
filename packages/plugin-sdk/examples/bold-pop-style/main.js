// 剪辑风格的编排命令：一个命令做完一种风格的全部画面。
// 跑在软件的沙箱里，能力都通过全局对象 kb 调（API 见 @kb/plugin-sdk 的 README.md，类型在 kb.d.ts）。

/** 每种风格的字幕样式和关键词强调方式（参数就是内置工具 style_subtitles / emphasize_keywords 认的那些） */
const LOOKS = {
  'bold-pop': {
    name: '大字弹跳',
    // 两种风格互相切换时，对方设过的项要显式改回来（style_subtitles 只改传了的项）：这里把底色清掉
    subtitle: { style: 'outline', anim: 'pop', color: '#FFE600', strokeColor: '#000000', strokeWidth: 0.35, bgOpacity: 0, font: 'douyin', weight: 900, scale: 1.25 },
    accent: { mode: 'scale', scale: 1.3, color: '#FF4D4F' }
  },
  'calm-card': {
    name: '白底卡片',
    // 从「大字弹跳」切过来时描边还在，深色字会糊成一团：描边宽度显式归零
    subtitle: { style: 'card', anim: 'fade', color: '#222222', strokeWidth: 0, bgColor: '#FFFFFF', bgOpacity: 0.92, font: 'round', weight: 600, scale: 1 },
    accent: { mode: 'underline', color: '#1677FF' }
  },
  'key-cards': {
    name: '重点卡片',
    subtitle: { style: 'outline', anim: 'pop', color: '#FFE600', strokeColor: '#000000', strokeWidth: 0.35, bgOpacity: 0, font: 'douyin', weight: 900, scale: 1.25 },
    accent: { mode: 'scale', scale: 1.3, color: '#FF4D4F' },
    // 另外把几个关键词做成卡片：用本插件自带的版式「关键词卡片」（docs/keyword-card.json）
    cards: true
  }
}

/** 卡片之间至少隔几秒（太密了很吵） */
const CARD_GAP_SEC = 2.5

/**
 * 从带关键词的字幕里挑卡片：按时间均匀挑，两张之间至少隔 CARD_GAP_SEC 秒。
 * 关键词是 emphasize_keywords 写进字幕参数里的 keyword。
 */
function pickCards(project, timeline, count) {
  const kindOf = new Map(project.assets.map((asset) => [asset.id, asset.kind]))
  const fps = project.fps || 30
  const candidates = timeline.clips
    .filter((clip) => kindOf.get(clip.assetId) === 'subtitle' && typeof clip.subtitle?.params?.keyword === 'string' && clip.subtitle.params.keyword.trim())
    .sort((a, b) => a.startFrame - b.startFrame)
  if (!candidates.length) return []
  const step = Math.max(1, Math.floor(candidates.length / count))
  const picked = []
  for (let i = 0; i < candidates.length && picked.length < count; i += step) {
    const clip = candidates[i]
    const last = picked[picked.length - 1]
    if (last && (clip.startFrame - last.startFrame) / fps < CARD_GAP_SEC) continue
    picked.push(clip)
  }
  return picked.map((clip) => ({ startFrame: clip.startFrame, frames: clip.outFrame - clip.inFrame, keyword: clip.subtitle.params.keyword.trim() }))
}

/** 时间线上最长的有声片段（视频或音频）：口播 / 配音一般就是它 */
function mainClip(project, timeline) {
  const kindOf = new Map(project.assets.map((asset) => [asset.id, asset.kind]))
  let best = null
  for (const clip of timeline.clips) {
    const kind = kindOf.get(clip.assetId)
    if (kind !== 'video' && kind !== 'audio') continue
    if (!best || clip.outFrame - clip.inFrame > best.outFrame - best.inFrame) best = clip
  }
  return best
}

function hasSubtitles(project, timeline) {
  const kindOf = new Map(project.assets.map((asset) => [asset.id, asset.kind]))
  return timeline.clips.some((clip) => kindOf.get(clip.assetId) === 'subtitle')
}

kb.commands.register('apply-look', async (args, ctx) => {
  const look = LOOKS[args.look] ?? LOOKS['bold-pop']
  const project = await kb.project.get()
  const timeline = project.timelines.find((item) => item.id === project.activeTimelineId)
  if (!timeline) return { ok: false, message: '没有当前时间线' }
  const clip = args.clipId ? timeline.clips.find((item) => item.id === args.clipId) : mainClip(project, timeline)
  if (!clip) return { ok: false, message: args.clipId ? `时间线上没有片段 ${args.clipId}` : '时间线上没有口播 / 配音片段：先导入素材或生成配音' }
  const needSubtitles = !hasSubtitles(project, timeline)
  const accent = { ...look.accent, ...(args.accentColor ? { color: args.accentColor } : {}) }
  const steps = [
    needSubtitles ? `按片段 ${clip.id} 的转写落字幕` : '时间线上已经有字幕，直接改样式',
    `字幕样式：${look.name}`,
    `关键词强调：${accent.mode}，最多 ${Math.round(args.keywordRatio * 100)}% 的字幕`,
    ...(look.cards ? [`挑 ${args.cardCount} 句带关键词的字幕，各弹一张「关键词卡片」（标签「${args.cardLabel}」）`] : [])
  ]
  if (args.dryRun) return { ok: true, dryRun: true, look: args.look, clipId: clip.id, steps }
  if (ctx.caller === 'user' && !(await kb.ui.confirm(`给当前时间线套用「${look.name}」字幕风格？`, steps.join('\n')))) {
    return { ok: false, message: '用户取消' }
  }
  // 整个风格合成一步撤销
  const done = await kb.edit(`套用字幕风格「${look.name}」`, async () => {
    if (needSubtitles) {
      const made = await kb.tools.call('add_subtitles_from_transcript', { clipId: clip.id })
      if (!made.ok) return { ok: false, message: `落字幕没成功：${made.message ?? '未知原因'}（片段可能还没有转写，先 transcribe_media）` }
    }
    const styled = await kb.tools.call('style_subtitles', { params: look.subtitle })
    if (!styled.ok) return { ok: false, message: `改字幕样式没成功：${styled.message ?? '未知原因'}` }
    const emphasized = await kb.tools.call('emphasize_keywords', { auto: true, mode: accent.mode, color: accent.color, ...(accent.scale ? { scale: accent.scale } : {}), maxRatio: args.keywordRatio })
    const cards = []
    if (look.cards) {
      // 强调词写进字幕之后再读一次工程，按关键词挑卡片
      const now = await kb.project.get()
      const line = now.timelines.find((item) => item.id === now.activeTimelineId)
      const main = line?.clips.find((item) => item.id === clip.id)
      const fps = now.fps || 30
      for (const card of line && main ? pickCards(now, line, args.cardCount) : []) {
        const placed = await kb.tools.call('add_motion', {
          // 插件版式在软件里的 id：kb.docs.id('文档 id')
          motionId: kb.docs.id('keyword-card'),
          clipId: main.id,
          startOffsetSeconds: Math.max(0, (card.startFrame - main.startFrame) / fps),
          durationSeconds: Math.min(3, Math.max(1.5, card.frames / fps + 0.6)),
          params: { title: card.keyword, label: args.cardLabel, accent: accent.color }
        })
        cards.push({ keyword: card.keyword, ok: placed.ok !== false, ...(placed.ok === false ? { message: placed.message } : {}) })
      }
    }
    return { ok: true, emphasized: emphasized.ok ? emphasized : { ok: false, message: emphasized.message }, ...(look.cards ? { cards } : {}) }
  })
  if (!done.ok) return done
  kb.ui.toast(`已套用「${look.name}」`)
  return { ok: true, look: args.look, clipId: clip.id, steps, ...done }
})
