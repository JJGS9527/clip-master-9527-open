/**
 * 「AI 乐谱」插件的后台脚本：注册命令（内置 AI / 外部 Agent / 菜单都调这里）。
 *
 * 存储（kb.storage，整份 1 MB 以内）：
 *   state       { current, rev, change }   面板每 0.6 秒看一次 rev，变了就重新画谱，并把 change 里的小节闪一下
 *   index       [{ id, title, updatedAt, measures, parts }]   乐谱列表
 *   score:<id>  乐谱本身（结构见 lib/score.mjs）
 *   hist:<id>   当前乐谱的撤销 / 重做快照（只给当前乐谱留，切换乐谱时清掉旧的）
 *
 * 每个命令都是「读存储 → 改 → 写回」，不在内存里留状态：后台脚本空闲 10 分钟会被回收，面板也能看到同一份数据。
 */
import { NOTATION_HELP } from './lib/help.mjs'
import { exportFileName, toMusicXml } from './lib/musicxml.mjs'
import * as S from './lib/score.mjs'
import { ScoreError } from './lib/theory.mjs'

const HISTORY_MAX = 25
const LIBRARY_MAX = 40
/** 留一点余量给别的键，超过就先砍撤销记录 */
const STORAGE_BUDGET = 900 * 1024
const PANEL_ID = 'score'
const SYNTAX_HINT = '写法：C4q = 中央 C 四分音符，F#4e 八分，Bb3h. 附点二分，Rq 四分休止，[C4 E4 G4]h 和弦，{3 C4e D4e E4e} 三连音，C4h~ 连线，小节之间用 | 分开；完整说明调 notation-help'

const bytes = (value) => new TextEncoder().encode(JSON.stringify(value ?? null)).byteLength
const clone = (value) => JSON.parse(JSON.stringify(value))

async function readState() {
  return (await kb.storage.get('state')) ?? { current: null, rev: 0, change: null }
}

async function readIndex() {
  const list = await kb.storage.get('index')
  return Array.isArray(list) ? list : []
}

function indexEntry(score) {
  return { id: score.id, title: score.title, updatedAt: score.updatedAt, measures: score.meas.length, parts: score.parts.map((p) => p.name).join('、') }
}

async function loadCurrent() {
  const state = await readState()
  if (!state.current) throw new ScoreError('还没有乐谱：先用 new-score 新建一份（或用 scores 切换到以前的乐谱）')
  const score = await kb.storage.get(`score:${state.current}`)
  if (!score) throw new ScoreError('当前乐谱找不到了（可能被删掉了），用 scores 看看还有哪些乐谱')
  return { state, score }
}

/** 写之前估一下整份存储：超了先砍撤销记录，还超就报错 */
async function fitBudget(score, hist, index) {
  let others = 0
  for (const entry of index) {
    if (entry.id === score.id) continue
    others += entry.bytes ?? 0
  }
  const fixed = bytes(score) + bytes(index) + 2048 + others
  while (fixed + bytes(hist) > STORAGE_BUDGET && (hist.undo.length || hist.redo.length)) {
    if (hist.redo.length) hist.redo.shift()
    else hist.undo.shift()
  }
  if (fixed > STORAGE_BUDGET) throw new ScoreError('插件存储快满了（上限 1 MB）：用 scores 删掉几份不要的旧乐谱再试')
  return hist
}

async function save(state, score, hist, change) {
  score.updatedAt = new Date().toISOString()
  const index = (await readIndex()).filter((entry) => entry.id !== score.id)
  const entry = { ...indexEntry(score), bytes: bytes(score) }
  index.unshift(entry)
  const fitted = await fitBudget(score, hist, index)
  await kb.storage.set(`score:${score.id}`, score)
  await kb.storage.set(`hist:${score.id}`, fitted)
  await kb.storage.set('index', index)
  await kb.storage.set('state', { current: score.id, rev: (state.rev ?? 0) + 1, change: { ...change, at: Date.now() } })
}

/**
 * 改当前乐谱：fn 在副本上改，返回结果；出错时什么都不写。
 * change.from / to 是面板要闪一下的小节（编号）。
 */
async function mutate(label, fn) {
  const { state, score } = await loadCurrent()
  const before = clone(score)
  const result = fn(score) ?? {}
  const hist = (await kb.storage.get(`hist:${score.id}`)) ?? { undo: [], redo: [] }
  hist.undo.push(before)
  if (hist.undo.length > HISTORY_MAX) hist.undo.splice(0, hist.undo.length - HISTORY_MAX)
  hist.redo = []
  await save(state, score, hist, { label, from: result.from, to: result.to })
  return { score, result }
}

/** 命令外面包一层：ScoreError → { ok:false, message }（AI 照着改），别的错误记日志 */
function command(id, handler) {
  kb.commands.register(id, async (args, ctx) => {
    try {
      const value = await handler(args ?? {}, ctx)
      return { ok: true, ...value }
    } catch (error) {
      if (error instanceof ScoreError) return { ok: false, message: error.message, ...(error.details ?? {}) }
      kb.log('error', `命令 ${id} 出错`, { message: String(error?.message ?? error), stack: String(error?.stack ?? '').slice(0, 1500) })
      return { ok: false, message: `插件内部出错：${String(error?.message ?? error).slice(0, 300)}` }
    }
  })
}

const where = (r) => (r.from === undefined ? undefined : r.from === r.to || r.to === undefined ? `第 ${r.from} 小节` : `第 ${r.from}–${r.to} 小节`)

function withWarnings(base, warnings) {
  return warnings?.length ? { ...base, 提醒: warnings } : base
}

// ── 命令 ────────────────────────────────────────────────────────────────

command('new-score', async (args) => {
  const index = await readIndex()
  if (index.length >= LIBRARY_MAX) throw new ScoreError(`已经存了 ${index.length} 份乐谱（上限 ${LIBRARY_MAX}），用 scores 删掉几份旧的再新建`)
  const score = S.createScore(args)
  const state = await readState()
  // 换了当前乐谱：旧乐谱的撤销记录不留了（省存储）
  if (state.current) await kb.storage.set(`hist:${state.current}`, undefined)
  await save(state, score, { undo: [], redo: [] }, { label: '新建乐谱' })
  kb.ui.openPanel(PANEL_ID)
  return {
    message: `新建了「${score.title}」，乐谱窗口已打开（以后也能从「设置 → 扩展 → AI 乐谱」打开）`,
    ...S.scoreSummary(score),
    写法: SYNTAX_HINT
  }
})

command('write-measures', async (args) => {
  const { result } = await mutate('写入小节', (score) => S.writeMeasures(score, args))
  return withWarnings({ message: `写好了${where(result)}${result.added ? `（乐谱加长了 ${result.added} 小节）` : ''}` }, result.warnings)
})

command('write-chords', async (args) => {
  const { result } = await mutate('写和弦名', (score) => S.writeChords(score, args))
  return { message: `和弦名写好了：${where(result)}` }
})

command('set-lyrics', async (args) => {
  const { result } = await mutate('填歌词', (score) => S.setLyrics(score, args))
  if (result.cleared) return { message: '这一段歌词清掉了' }
  if (result.removed) return { message: `去掉了从第 ${result.from} 小节开始的这段歌词` }
  return withWarnings({ message: `歌词配好了：${result.placed}/${result.syllables} 个音节，${where(result)}` }, result.warnings)
})

command('set-measures', async (args) => {
  const { result } = await mutate('小节设置', (score) => S.setMeasures(score, args))
  return { message: `改好了：${result.done.join('；')}` }
})

command('edit-measures', async (args) => {
  const { score, result } = await mutate('增删复制小节', (s) => S.editMeasures(s, args))
  return { message: result.done, 小节: `现在是第 ${S.firstNumber(score)}–${S.lastNumber(score)} 小节` }
})

command('edit-parts', async (args) => {
  const { score, result } = await mutate('声部管理', (s) => S.editParts(s, args))
  return withWarnings({ message: result.done, 声部: score.parts.map((p, i) => `${i + 1} ${p.name}（${p.instrument}）`) }, result.warnings)
})

command('transpose', async (args) => {
  const { result } = await mutate('移调', (score) => S.transposeScore(score, args))
  return { message: result.done, ...(result.keys ? { 调号: result.keys } : {}) }
})

command('set-info', async (args) => {
  const { result } = await mutate('改曲名和作者', (score) => S.setInfo(score, args))
  return { message: `改好了：${result.done}` }
})

command('read-score', async (args) => {
  const { score } = await loadCurrent()
  const issues = S.checkScore(score)
  return { ...S.readScore(score, args), ...(issues.length ? { 检查: issues } : {}) }
})

command('undo', async (args) => {
  const { state, score } = await loadCurrent()
  const hist = (await kb.storage.get(`hist:${score.id}`)) ?? { undo: [], redo: [] }
  const steps = Math.max(1, Math.min(20, Number(args.steps) || 1))
  const from = args.redo ? hist.redo : hist.undo
  const to = args.redo ? hist.undo : hist.redo
  if (!from.length) throw new ScoreError(args.redo ? '没有可以重做的修改' : '没有可以撤销的修改（新建、切换乐谱之前的修改撤销不了）')
  let current = score
  let done = 0
  while (done < steps && from.length) {
    to.push(current)
    current = from.pop()
    done += 1
  }
  await save(state, current, hist, { label: args.redo ? '重做' : '撤销' })
  return { message: `${args.redo ? '重做' : '撤销'}了 ${done} 步`, 还能撤销: hist.undo.length, 还能重做: hist.redo.length }
})

function pickScore(index, ref) {
  const raw = String(ref ?? '').trim()
  if (!raw) throw new ScoreError('score 要写列表里的编号或曲名（先用 action=list 看列表）')
  const n = Number(raw)
  const entry = Number.isInteger(n) && n >= 1 && n <= index.length ? index[n - 1] : index.find((e) => e.id === raw) ?? index.find((e) => e.title === raw) ?? index.find((e) => e.title.includes(raw))
  if (!entry) throw new ScoreError(`没有找到乐谱「${raw}」`, { 乐谱: index.map((e, i) => `${i + 1} ${e.title}`) })
  return entry
}

command('scores', async (args) => {
  const index = await readIndex()
  const state = await readState()
  const action = args.action ?? 'list'
  if (action === 'list') {
    return {
      message: index.length ? `共 ${index.length} 份乐谱` : '还没有乐谱',
      当前: index.find((e) => e.id === state.current)?.title ?? '（没有）',
      乐谱: index.map((e, i) => `${i + 1} ${e.title}（${e.measures} 小节，${e.parts}，${String(e.updatedAt).slice(0, 16).replace('T', ' ')}）`)
    }
  }
  const entry = pickScore(index, args.score)
  if (action === 'open') {
    const score = await kb.storage.get(`score:${entry.id}`)
    if (!score) throw new ScoreError('这份乐谱的数据找不到了')
    if (state.current && state.current !== entry.id) await kb.storage.set(`hist:${state.current}`, undefined)
    await kb.storage.set('state', { current: entry.id, rev: (state.rev ?? 0) + 1, change: { label: '切换乐谱', at: Date.now() } })
    kb.ui.openPanel(PANEL_ID)
    return { message: `切换到「${entry.title}」`, ...S.scoreSummary(score) }
  }
  if (action === 'delete') {
    await kb.storage.set(`score:${entry.id}`, undefined)
    await kb.storage.set(`hist:${entry.id}`, undefined)
    const rest = index.filter((e) => e.id !== entry.id)
    await kb.storage.set('index', rest)
    const current = state.current === entry.id ? rest[0]?.id ?? null : state.current
    await kb.storage.set('state', { current, rev: (state.rev ?? 0) + 1, change: { label: '删除乐谱', at: Date.now() } })
    return { message: `删掉了「${entry.title}」`, 当前: rest.find((e) => e.id === current)?.title ?? '（没有）' }
  }
  throw new ScoreError('action 只能是 list / open / delete')
})

command('export-musicxml', async () => {
  const { score } = await loadCurrent()
  const xml = toMusicXml(score)
  const saved = await kb.files.saveAs(xml, {
    defaultName: exportFileName(score),
    title: '导出 MusicXML',
    filters: [{ name: 'MusicXML', extensions: ['musicxml', 'xml'] }]
  })
  return saved ? { message: `「${score.title}」已导出成 MusicXML（保存在用户选的位置），可以直接用 MuseScore 打开` } : { ok: false, message: '用户取消了保存' }
})

command('notation-help', async () => ({ message: '本插件的记谱写法', ...NOTATION_HELP }))

command('open-panel', async () => {
  kb.ui.openPanel(PANEL_ID)
  return { message: '乐谱窗口已打开' }
})
