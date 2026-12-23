import type { GenreId } from '../genrePresets'
import type { AgentSkill, AgentSkillRef } from '../agentSkills'
import { catalog, type Option } from './catalog'
import { filmProfile, utilityProfile, type Profile, type Tone } from './profiles'

export type Scope = 'film' | 'single'
export type Native = {
  tool: string
  params: Record<string, unknown>
  // "builtIn" is composed directly into editable tracks. Other routes retain their own renderers.
  method: 'builtIn' | 'native' | 'template' | 'lookup'
  instruction?: string
}
export type Recipe = {
  slug: string
  option: Option
  profile: Profile
  signature: Native
  scope: Scope
  ref: AgentSkillRef
}

const sceneTools: Record<string, string> = {
  'koubo-intro': 'make_intro_scene', 'koubo-mahjong': 'make_mahjong_scene',
  'koubo-clock': 'make_clock_scene', 'koubo-glass': 'make_glass_scene',
  'koubo-porcelain': 'make_porcelain_scene'
}
const families: Record<string, [string, string]> = {
  'koubo-kinetic-type': ['make_kinetic_scene', 'style'],
  'koubo-memoir': ['make_memoir_scene', 'style'],
  'koubo-reel-style': ['make_reel_scene', 'look'],
  'koubo-wechat-chat': ['make_wechat_chat', 'theme'],
  'koubo-book-intro': ['make_book_intro', 'material'],
  'koubo-pc-window': ['make_pc_window', 'template'],
  'koubo-shape-mask-beats': ['make_shape_mask_beats', 'look'],
  'koubo-mask-cut-opener': ['make_mask_cut_opener', 'look']
}
const history: Record<string, string> = {
  route: 'map-route', timeline: 'diagram-timeline', board: 'collage-vox-investigation', globe: 'globe-flight'
}
const finance: Record<string, string> = {
  combo: 'fin-combo-dual', race: 'chart-bar-race', line: 'fin-multi-line',
  count: 'fin-count-up', map: 'map-world-countries'
}
const colorBeats: Record<string, Record<string, string>> = {
  moody: { look: 'moody', build: 'stack', finaleAnim: 'spread' },
  plain: { look: 'plain', build: 'switch', finaleAnim: 'fade' },
  pop: { switchAnim: 'pop', edge: 'glow' },
  wipe: { finaleAnim: 'wipe', edge: 'outline' }
}
const matte: Record<string, Record<string, unknown>> = {
  hard: { enter: 'pop' }, flash: { flashIn: 1 }, peek: { enter: 'peek', from: 'bottom', peek: 0.35 },
  steps: { enter: 'steps' }, slide: { enter: 'slide', from: 'left' },
  window: { subject: 'window' }, out: { side: 'out' }
}

const native = (tool: string, params: Native['params'] = {}, instruction?: string): Native =>
  ({ tool, params, method: 'native', instruction })
const direct = (tool: string, params: Native['params'] = {}, instruction?: string): Native =>
  ({ tool, params, method: 'builtIn', instruction })
const template = (name: string): Native => ({
  tool: 'write_mg_scene', method: 'template', params: { template: name },
  instruction: '先检查模板支持的字段，用本期核实过的内容填写 params。预览后调用 render_mg_scene，等落轨再检查，禁止沿用示例数据。'
})

/** Explicit mappings for aliases, typed parameters and variants which share the same tool. */
function route(slug: string, { id, hint = '', name }: Option): Native {
  if (sceneTools[slug]) return native(sceneTools[slug], { style: id },
    '用本片素材和文字替换场景槽位，先看预览，确认后 render=true、wait=true 并放上时间线。只渲一次，勿重复插入。')
  if (families[slug]) {
    const [tool, key] = families[slug]
    const value = hint.match(/:\s*([-\w]+)/)?.[1] ?? id
    return native(tool, { [key]: value }, tool.endsWith('_scene')
      ? '按原话或照片顺序组镜，核准后 render=true、wait=true，核对实际落轨片段。' : undefined)
  }
  switch (slug) {
    case 'koubo-talk-cards':
      return native('make_talk_cards', id.startsWith('decor-') ? { decor: id.slice(6) } : { topic: id },
        '以本期内容安排 sections，明确每格承担的内容和真实素材，优先稳定人物侧。')
    case 'koubo-motion-talk':
      return native('make_motion_talk', id.startsWith('look-') ? { look: id.slice(5) } : { template: id })
    case 'koubo-detail-show':
    case 'koubo-outfit-show':
      return native('make_detail_show', { board: slug === 'koubo-outfit-show' ? 'outfit' : 'detail', template: id },
        '用 items 明确物件、时间和素材配对，检查全部遮挡，禁止按素材库顺序乱配。')
    case 'character-host':
      return id.startsWith('avatar-')
        ? native('make_avatar_host', { character: id.slice(7) })
        : native('make_character_talk', { character: id })
    case 'koubo-match-cut-intro':
      return native('make_match_cut_intro', id === 'mono' ? { look: id } : { mix: id },
        'word 取自实际口播，lines 使用含该词的文本。')
    case 'koubo-grow-beats':
      return native('make_grow_beats', id === 'fine' ? { bands: 6 } : { order: id })
    case 'koubo-color-split-beats':
      return native('make_color_split_beats', colorBeats[id], '分析每幅图的主体区域，先检查遮罩与音乐重拍。')
    case 'koubo-pip-window-beats':
      return native('make_pip_window_beats', id === 'mix' ? {} : { moves: id })
    case 'koubo-matte-preroll':
      return id === 'lock' ? native('matte_lock_swap') : native('matte_preroll', matte[id])
    case 'koubo-meme-edit':
      return native('make_meme_edit', { mode: 'make' }, '先用 mode=sentences 列出原句，按情绪和对象填 shots。在需要回应的镜头起点给 cues 短句，留出人物反应时间。')
    case 'koubo-mg-video':
      return template(id.startsWith('vox-') ? 'collage-' + id : 'look-' + id)
    case 'finance-doc': return template(finance[id])
    case 'history-doc': return template(history[id])
    case 'glasses-ball': return native('make_glasses_ball_' + id, {}, '先读 ' + id + ' 原配方，脚本和声音按这期内容制作。')
    case 'interior-design': return native('make_interior_style1', {}, '以用户提供的户型和需求为准，核对尺寸后渲染，检查真实上轨的素材。')
    case 'koubo-gsmotion':
      return { tool: 'gsmotion_apply', params: {}, method: 'lookup',
        instruction: '先 gsmotion_list，按名称「' + name + '」查已安装包和版本，将返回的准确 key 与 sourceClipId 一起传入。缺包时说明缺失项。' }
    case 'koubo-wanggan':
      return direct('add_effect', { effectId: hint }, '替换主词和列表项，单个效果不承载过长文字。')
    case 'koubo-visual-edit':
      return id === 'punch' ? direct('add_effect', { effectId: 'fx-punchzoom' }) :
        native('apply_visual_edit', {}, 'items 内使用 technique=' + hint + '，每条包含真实起止时间和对应素材或文案。')
    case 'koubo-packaging':
      if (id === 'grade') return direct('add_color', { effectId: 'fx-color' })
      if (id === 'lower') return direct('add_motion', { motionId: 'kb-lower-third' })
      if (id === 'transition') return direct('add_transition', { transitionId: 'tr-lens-push' })
      if (id === 'sticker') return direct('add_sticker', { stickerId: 'pk-talk-lookhere' })
      if (id === 'fancy') return direct('add_motion', { motionId: 'tk-hook-slam' })
      return direct('add_effect', { effectId: 'fx-punchzoom' })
    case 'koubo-beatsync':
      if (id === 'strobe') return native('make_strobe_loop', { framesPer: 3 }, '只在确定的短段使用，避免连续强闪。')
      if (id === 'cut') return direct('place_asset', {}, '用真实镜头或动作切点配合鼓点。')
      return direct('add_effect', { effectId: id === 'punch' ? 'fx-punchzoom' : id === 'flash'
        ? 'fx-flashwhite' : id === 'glitch' ? 'fx-rgbglitch' : 'fx-filmjump' })
    case 'genre-packaging': return direct('plan_packaging', { genre: id }, '使用对应题材的配方、角色和字体，按内容安排图文。')
    case 'slowmo-vlog': return direct('set_clip_props', {}, '提供动作镜头素材，按实际素材帧率决定可用慢放倍率。')
    case 'vlog-edit': return direct('add_color', { effectId: id === 'cinematic' ? 'fx-cinematic' : 'fx-color' })
    default: throw Error('未登记的技能 ' + slug)
  }
}

const groupActs: Record<string, [Tone, number, string]> = {
  '取景胶片': ['cinema', 6, '末格画幅与正片首镜对齐，快门合拢时接实景'],
  '取景传送带': ['studio', 4.6, '按传送方向接续同主体近景，停靠后才读标题'],
  '取景传送带 · 简洁': ['ink', 5.5, '只留单个焦点，中心画面展开后继续动作'],
  '拼图': ['paper', 5, '从关键局部切到完整画面，再逐个解释各部分'],
  '扑克牌': ['signal', 4.4, '按牌面次序展示选项，翻最后一张时给出答案'],
  '快切': ['pop', 3.7, '快速预示不同动作，接一段不切的完整动作'],
  '地面大字': ['cinema', 6.3, '人物越过字面后接同方向跟镜，字幕避开脚下'],
  '翻转换面': ['warm', 5, '沿翻转轴做前后对照，换面后给足细节时间'],
  '单牌走位': ['ink', 4.7, '以单牌落点为视觉中心，接主体同方向动作'],
  '多牌阵': ['pop', 4, '稳定俯视关系，按牌阵分组逐一揭示'],
  '环绕人像': ['studio', 6, '保持视线高度，转至侧面时接同角度人物'],
  '平面光珠': ['cool', 5.8, '沿高光轨迹引出材质特写，避开过曝区域'],
  '穿越转场': ['cinema', 5, '让镜头穿过球面后直接进入有关的环境，勿叠第二个转场'],
  '隐形容器': ['ink', 6.1, '由折射轮廓揭示物体，续接透明度与尺度对比'],
  '侧面行走': ['warm', 5.1, '沿步伐切到街景或物件，保留前进空间'],
  '地面星环': ['signal', 5.8, '从贴地镜头抬向主体，运动末端保持稳定'],
  '翻转换装': ['pop', 4.4, '在相同轮廓的位置切换两种材质或造型'],
  '一排平移': ['paper', 5.8, '按陈列顺序做同尺度的逐件特写'],
  '转台展示': ['studio', 6.2, '延续旋转方向，对照正面、侧面和局部纹理'],
  '金银元宝': ['warm', 5.3, '侧逆光突出金属边缘，切近景说明形状和重量'],
  '扫盘外环': ['studio', 5.6, '用表盘方位对应阶段，顺时针进入下一段'],
  '数字换图': ['signal', 4.2, '只在时间或数量真的改变时换图，数字与原话对齐'],
  '表盘换画': ['paper', 6.4, '同一地点按时间推进，最后对齐首尾两幅画面'],
  '拨轮': ['ink', 4.8, '以机械拨动落点切换状态，留住数字停止的瞬间']
}

// A genre changes the editing brief and cut budget as well as the title style.
// Timing follows the existing genre guide. A material/cue pin always wins.
type GenreFlow = [Tone, number, ...Profile['acts']]
const genres: Record<GenreId, GenreFlow> = {
  beauty: ['warm', 2.7, '同一光源先看上脸结果', '质地微距接试色对照，不用调色掩盖真实色差', '同角度复看妆效，交代适用条件'],
  vlog: ['warm', 3.7, '先交代地点与动作', '沿行走和视线接镜，留一段环境声', '回到开头的地点，保留动作尾声'],
  finance: ['cool', 2.9, '用原话里的关键数字提出问题', '图表保留时间、单位与口径，分开呈现原因和变化', '回到最初数字，说明结论的范围'],
  'finance-doc': ['ink', 3.1, '用现场和时间交代事件', '档案与数据交替，完整保留因果链和反例', '以原始出处和待验证的问题结束'],
  emotion: ['paper', 5.4, '从具体动作切入，给反应留空间', '情绪转折后再切镜，保留一段不推近的停顿', '回到动作或眼神，末句自然消退'],
  science: ['cool', 3.8, '先给现象，让观众做预测', '固定观察视角，从结构到过程再到结果，同一实验不打断', '重复关键步骤，验证最初预测'],
  law: ['studio', 3.8, '点明冲突和当事人的问题', '分清事实、条件和依据，重点只标原句关键限定词', '回到案情，保留适用范围与例外'],
  fashion: ['ink', 2.4, '开场看完整穿搭和比例', '由全身到面料、剪裁再回到动态上身，换装对齐同一部位', '同景别并看搭配，回到穿着场景'],
  food: ['warm', 2.5, '先给剖面、汁水或出锅瞬间', '俯拍步骤与侧面质地特写相接，保留手部操作和火候变化', '还原成品与入口时的真实反应'],
  fitness: ['signal', 3.4, '站稳全身镜头，先示范一次', '连续完成动作，关节细节放到下一次重复里', '用相同机位对照要领，不遮住支撑点'],
  reading: ['paper', 4.8, '先给书名和一个具体问题', '引文、书页与个人解读分镜呈现，引文保留上下文', '回到问题，留下可验证的一句话'],
  career: ['studio', 2.9, '从工作中的具体障碍开始', '操作、证据和结果沿任务顺序呈现', '对照完成前后，保留可复用的步骤'],
  parenting: ['warm', 3.9, '从日常场景和反应开始', '先完整观察，再看示范与回应，不遮挡互动', '回到最初场景，说明可观察到的改变'],
  tech: ['signal', 2.8, '先呈现设备或软件的实际结果', '全貌接细节，固定操作位置，指标比较保持同一尺度', '让同条件复测画面说明差异'],
  home: ['warm', 3.8, '从入口交代空间和尺度', '沿动线从全景推到材料和收纳细节', '同角度比较前后，完整展示通行空间'],
  pet: ['pop', 2.4, '用一次真实反应开场', '动作和反应相接，保留完整动作，不裁掉四肢', '等动作结束后再接回应'],
  education: ['paper', 3.9, '题面和问题先出现，给思考时间', '把推理拆成可见步骤，标出每步用到的条件', '回到题面，用结论检验条件']
}

const variants: Record<string, [Tone, number]> = {
  daily: ['warm', 4.4], silent: ['paper', 5.2], cinematic: ['cinema', 7.5],
  taiwan: ['cool', 5.6], hand: ['warm', 7.1], tonight: ['studio', 5.8], mist: ['cinema', 7.8],
  polaroid: ['warm', 5], filmstrip: ['cinema', 5.7], timeline: ['paper', 7],
  kenburns: ['cinema', 7.4], carousel: ['pop', 4.9], press: ['paper', 6.4],
  'look-vhs': ['cinema', 5.5], 'look-pastel-dots': ['pop', 5],
  'leather-brown': ['warm', 6.7], 'cloth-navy': ['ink', 7.2], 'vintage': ['paper', 7.6],
  grade: ['cinema', 7.2], fancy: ['pop', 4.7], lower: ['studio', 7],
  punch: ['signal', 4.8], transition: ['cinema', 5.5], sticker: ['pop', 5]
}

export function matchesOption(o: Option, key: string) {
  return [o.id, o.name, o.desc, o.group, o.hint].some(x => x?.toLowerCase().includes(key))
}

export function optionsOf(slug: string): readonly Option[] {
  return Object.hasOwn(catalog, slug) ? catalog[slug] : []
}

/** Only IDs and unique complete names are safe here. Fuzzy search belongs in the picker. */
export function exactOption(slug: string, name: string): Option | undefined {
  const choices = optionsOf(slug)
  const query = name.trim().toLowerCase()
  if (!query) return
  const hit = choices.find(o => o.id === query)
  if (hit) return hit
  const matches = choices.filter(o => o.name.toLowerCase() === query)
  return matches.length === 1 ? matches[0] : undefined
}

export function recipeFor(slug: string, key: string, scope: Scope = 'film'): Recipe | undefined {
  const base = filmProfile(slug)
  const option = exactOption(slug, key)
  if (!base || !option) return
  const group = option.group && groupActs[option.group]
  const variant = Object.hasOwn(variants, option.id) ? variants[option.id] : undefined
  const genre = slug === 'genre-packaging' && Object.hasOwn(genres, option.id) ? genres[option.id as GenreId] : undefined
  const [tone, interval] = genre || group || variant || [base.tone, base.interval]
  const profile: Profile = { ...base, tone, interval,
    acts: genre ? [genre[2],genre[3],genre[4]]
      : group ? [base.acts[0], group[2], base.acts[2]] : base.acts }
  const signature = route(slug, option)
  const params = Object.keys(signature.params).length ? JSON.stringify(signature.params) : ''
  const title = option.name + (scope === 'film' ? ' · 成片编排' : ' · 单独使用')
  const original = ['glasses-ball', 'interior-design', 'genre-packaging'].includes(slug)
  const body = [
    title,
    option.desc,
    original ? '原有配方也要读：load_skill({name:"' + slug + '",ref:"' + option.id + '"})。' : '',
    '原生工具 ' + signature.tool + ' ' + params + '。' + (signature.instruction ?? ''),
    scope === 'single'
      ? '只完成指定范围的操作。保留原时间线其他内容，核对起止画面与原声。'
      : [
          ...profile.acts.map((act, i) => ['开场　', '展开　', '收束　'][i] + act + '。'),
          '先读原片与转录，再 compose_skill_film(' + JSON.stringify({ skill: slug, style: option.id, mode: 'plan' }) + ')。按需传 title、ending、cues、materials 和 musicId。',
          signature.method === 'builtIn'
            ? '该效果由成片工具直接编排，避免再单独叠一层。'
            : '检查 nativePlan 的工具与参数。needsInput 时补齐 missing，draft 时核实后按 next 预排并完成主体，placed 时勿重复调用。涉及渲染时确认实际落轨，保留片段 ID。不要重复生成。',
          '以相同技能和风格运行 mode=apply。按返回的审片时间检查画面，mode=review 复核；缺少内容时先补齐，避免拿预排当成成片。'
        ].join('\n')
  ].filter(Boolean).join('\n')
  return { slug, option, signature, profile, scope, ref: { name: (scope === 'film' ? 'film-' : 'part-') + option.id, title, body } }
}

export function recipeRef(slug: string, ref: string): AgentSkillRef | undefined {
  const hit = /^(film|part)-([a-z0-9-]+)$/.exec(ref)
  return hit ? recipeFor(slug, hit[2], hit[1] === 'part' ? 'single' : 'film')?.ref : undefined
}

export function utilityGuidance(slug: string, option?: Option): string {
  const spec = utilityProfile(slug)
  if (!spec) return ''
  const hint = option?.hint || option?.desc
  const sub = slug === 'koubo-captions' && hint
    ? (option?.id === 'keyword' ? 'emphasize_keywords 用 mode=scale。'
      : 'style_subtitles 的 params 内写入 ' + hint + '。') : ''
  return [spec[0] + '　' + spec[1], option ? option.name + '　' + (hint ?? '') : '', sub,
    slug === 'article-remake' && option ? '读取原配方 ' + option.id + '。' : ''].filter(Boolean).join('\n')
}

/** Bind only maintained built-ins. Keep the index small and materialize a single recipe on demand. */
export function bindCraftSkill(skill: AgentSkill): AgentSkill {
  if (skill.source !== 'builtin') return skill
  const slug = skill.slug
  const profile = filmProfile(slug)
  if (!profile && !utilityProfile(slug)) return skill
  const refs = skill.refs?.filter((r, i, all) => all.findIndex(a => a.name === r.name && a.body === r.body) === i)
  const guidance = profile ? [
    '整片任务先按所选编号读取 film-<编号> 配方，编号见 list_styles。只加局部时用 part-<编号>，保留当前工程的其它内容。',
    ...profile.acts.map((a, i) => ['开场　', '展开　', '收束　'][i] + a + '。'),
    '整片按 compose_skill_film 的 plan、原生落轨、apply、review 顺序处理。每处画面要能解释同期原话，材料不足就标注缺口。',
    '竖屏分屏时让主字幕紧接上方演示，人物置底，提取该段三帧取平均固定头部位置；关键词与人物错开。'
  ].join('\n') : utilityGuidance(slug)
  const tools = profile ? [...new Set([...skill.tools, 'compose_skill_film', 'read_timeline', 'capture_preview'])] : skill.tools
  return { ...skill, tools, refs, body: skill.body + '\n\n## 本次任务的交付范围\n' + guidance }
}
