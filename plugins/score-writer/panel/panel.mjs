/**
 * 乐谱面板：读插件存储里的当前乐谱 → 生成 MusicXML → OpenSheetMusicDisplay 画成五线谱。
 *
 * 实时：每 0.6 秒看一次 state.rev（后台脚本每改一次乐谱加 1），变了就重画，并把这次改到的小节闪一下。
 * 撤销 / 重做 / 切换乐谱走插件命令（内置 AI 正在跑时软件会拒绝，避免两边同时改）；导出直接在面板里做。
 */
import { exportFileName, toMusicXml } from '../lib/musicxml.mjs'
import { buildPlayback } from '../lib/playback.mjs'
import { firstNumber, noteCount } from '../lib/score.mjs'
import { keyLabel, timeText } from '../lib/theory.mjs'
import { Synth } from './synth.mjs'

const POLL_MS = 600
const $ = (id) => document.getElementById(id)
const ui = {
  select: $('scoreSelect'),
  play: $('play'),
  stop: $('stop'),
  undo: $('undo'),
  redo: $('redo'),
  zoomIn: $('zoomIn'),
  zoomOut: $('zoomOut'),
  zoomLabel: $('zoomLabel'),
  exportBtn: $('export'),
  status: $('status'),
  paper: $('paper'),
  sheet: $('sheet'),
  empty: $('empty')
}

/**
 * 缩放 = 按面板宽度自动算的「适应宽度」× 用户按 +/− 调的倍数。
 * OSMD 里 1 个单位 = 1 个谱线间距 = 10 px × 缩放；一行大约要 FIT_UNITS 个单位（三四个小节）才不会显得「一行没几个音」。
 * 停在左边窄栏（四五百像素宽）时谱子自动缩小，宽的时候最大到 100%。
 */
const FIT_UNITS = 78
const FIT_MIN = 0.42
/** 面板很宽（最大化）时也不放得太大：0.85 左右是印刷谱的大小，一行不会高得占半屏 */
const FIT_MAX = 0.85
const view = {
  rev: -1,
  current: null,
  score: null,
  index: [],
  /** 用户在适应宽度的基础上再放大缩小的倍数（1 = 适应宽度） */
  factor: 1,
  zoom: 1,
  width: 0,
  rendering: false,
  pendingChange: null,
  playMarks: [],
  playback: null,
  rafId: 0
}

const synth = new Synth()

const OSMD = globalThis.opensheetmusicdisplay
const osmd = OSMD
  ? new OSMD.OpenSheetMusicDisplay(ui.sheet, {
    // 尺寸变化自己处理（要跟着重算适应宽度的缩放），不用 OSMD 的自动重画
    autoResize: false,
    backend: 'svg',
    drawTitle: true,
    drawSubtitle: false,
    drawComposer: true,
    drawLyricist: true,
    drawPartNames: true,
    drawMeasureNumbers: true,
    autoBeam: false,
    newSystemFromXML: false,
    pageBackgroundColor: '#FFFFFF',
    defaultFontFamily: 'Microsoft YaHei UI, PingFang SC, Noto Sans CJK SC, sans-serif'
  })
  : null

function setStatus(html, kind = '') {
  ui.status.className = `status ${kind}`
  ui.status.innerHTML = html
}

const escapeHtml = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

function describe(score) {
  const first = score.meas[0]
  return `${escapeHtml(score.title)} · ${keyLabel(first.key)} · ${timeText(first.time)} · ♩=${first.tempo.bpm} · ${score.meas.length} 小节 · ${score.parts.length} 个声部 · ${noteCount(score)} 个音`
}

// ── 画谱 ────────────────────────────────────────────────────────────────

/** 面板里能用来画谱的宽度（px） */
function sheetWidth() {
  return Math.max(200, ui.sheet.clientWidth || ui.paper.clientWidth - 24)
}

function fitZoom() {
  return Math.min(FIT_MAX, Math.max(FIT_MIN, sheetWidth() / (10 * FIT_UNITS)))
}

function applyZoom() {
  view.zoom = Math.min(2.5, Math.max(0.3, fitZoom() * view.factor))
  ui.zoomLabel.textContent = view.factor === 1 ? '适应宽度' : `${Math.round(view.factor * 100)}%`
  ui.zoomLabel.title = `实际缩放 ${Math.round(view.zoom * 100)}%`
  if (osmd) osmd.Zoom = view.zoom
}

/**
 * 排版紧凑一些：OSMD 默认是按整页 A4 的留白排的，放在软件的面板里太松（谱表之间、行与行之间、标题上下都空很多）。
 * 每次 load 之后、render 之前设一遍（换一份谱也一样）。
 */
function tightenLayout() {
  const rules = osmd?.EngravingRules
  if (!rules) return
  const set = (name, value) => {
    if (name in rules) rules[name] = value
  }
  set('PageTopMargin', 2)
  set('PageBottomMargin', 2)
  set('PageLeftMargin', 2)
  set('PageRightMargin', 2)
  set('TitleTopDistance', 2)
  set('TitleBottomDistance', 1)
  set('SheetTitleHeight', 4)
  set('SheetComposerHeight', 1.6)
  set('SystemComposerDistance', 1)
  set('InstrumentLabelTextHeight', 1.6)
  // 同一乐器上下两行（钢琴）之间、不同乐器之间、行与行之间
  set('BetweenStaffDistance', 3.5)
  set('StaffDistance', 4.5)
  set('MinSkyBottomDistBetweenStaves', 1.5)
  set('MinimumDistanceBetweenSystems', 2.5)
  set('MinSkyBottomDistBetweenSystems', 2)
  // 横向排得紧一点：同样宽度多放一两个小节
  set('VoiceSpacingMultiplierVexflow', 0.72)
  set('VoiceSpacingAddendVexflow', 2.2)
  set('ChordSymbolTextHeight', 1.8)
  set('MeasureNumberLabelHeight', 1.3)
  set('StretchLastSystemLine', false)
}

async function render() {
  if (!osmd || !view.score) return
  view.rendering = true
  const keepScroll = ui.paper.scrollTop
  try {
    const xml = toMusicXml(view.score)
    await osmd.load(xml)
    tightenLayout()
    applyZoom()
    view.width = sheetWidth()
    osmd.render()
    ui.paper.scrollTop = keepScroll
  } catch (error) {
    setStatus(`画谱出错：${escapeHtml(error?.message ?? error)}`, 'error')
    kb.log('error', '画谱出错', { message: String(error?.message ?? error) })
  } finally {
    view.rendering = false
  }
}

/** 小节（下标）在画布上的矩形：同一个系统里各行谱表并起来 */
function measureRects(index) {
  const list = osmd?.GraphicSheet?.MeasureList?.[index]
  if (!list) return []
  const unit = 10 * view.zoom
  const svg = ui.sheet.querySelector('svg')
  const offX = svg ? svg.getBoundingClientRect().left - ui.sheet.getBoundingClientRect().left : 0
  const offY = svg ? svg.getBoundingClientRect().top - ui.sheet.getBoundingClientRect().top : 0
  let box = null
  for (const gm of list) {
    const bb = gm?.PositionAndShape
    if (!bb) continue
    const x = bb.AbsolutePosition.x + bb.BorderLeft
    const y = bb.AbsolutePosition.y + bb.BorderTop
    const w = bb.BorderRight - bb.BorderLeft
    const h = bb.BorderBottom - bb.BorderTop
    if (!box) box = { x1: x, y1: y, x2: x + w, y2: y + h }
    else box = { x1: Math.min(box.x1, x), y1: Math.min(box.y1, y), x2: Math.max(box.x2, x + w), y2: Math.max(box.y2, y + h) }
  }
  if (!box) return []
  return [{ left: offX + box.x1 * unit - 2, top: offY + box.y1 * unit - 6, width: (box.x2 - box.x1) * unit + 4, height: (box.y2 - box.y1) * unit + 12 }]
}

function addMark(index, kind) {
  const marks = []
  for (const r of measureRects(index)) {
    const el = document.createElement('div')
    el.className = `mark ${kind}`
    Object.assign(el.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` })
    ui.sheet.appendChild(el)
    marks.push(el)
  }
  return marks
}

/** 这次改到的小节闪一下，并滚到第一个改动的地方 */
function flashChange(change) {
  if (!change || change.from === undefined || !view.score) return
  const first = firstNumber(view.score)
  const from = Math.max(0, change.from - first)
  const to = Math.min(view.score.meas.length - 1, (change.to ?? change.from) - first)
  let scrolled = false
  for (let i = from; i <= to && i - from < 64; i += 1) {
    const marks = addMark(i, 'changed')
    if (!scrolled && marks[0]) {
      const top = marks[0].offsetTop - 40
      if (top < ui.paper.scrollTop || top > ui.paper.scrollTop + ui.paper.clientHeight - 80) ui.paper.scrollTo({ top, behavior: 'smooth' })
      scrolled = true
    }
    for (const el of marks) setTimeout(() => el.remove(), 3000)
  }
}

// ── 读存储 ──────────────────────────────────────────────────────────────

function fillSelect() {
  ui.select.innerHTML = ''
  if (!view.index.length) {
    const opt = document.createElement('option')
    opt.textContent = '（还没有乐谱）'
    ui.select.appendChild(opt)
    ui.select.disabled = true
    return
  }
  ui.select.disabled = false
  for (const entry of view.index) {
    const opt = document.createElement('option')
    opt.value = entry.id
    opt.textContent = entry.title
    if (entry.id === view.current) opt.selected = true
    ui.select.appendChild(opt)
  }
}

async function refresh(state) {
  view.rev = state.rev
  const changedScore = state.current !== view.current
  view.current = state.current
  view.index = (await kb.storage.get('index')) ?? []
  fillSelect()
  if (!state.current) {
    view.score = null
    osmd?.clear()
    ui.empty.hidden = false
    ui.sheet.hidden = true
    setStatus('')
    updateButtons()
    return
  }
  const score = await kb.storage.get(`score:${state.current}`)
  if (!score) return
  if (changedScore) stopPlayback()
  view.score = score
  ui.empty.hidden = true
  ui.sheet.hidden = false
  await render()
  const change = state.change
  const fresh = change && Date.now() - (change.at ?? 0) < 15000
  const where = change?.from === undefined ? '' : change.from === change.to || change.to === undefined ? `第 ${change.from} 小节` : `第 ${change.from}–${change.to} 小节`
  setStatus(`${describe(score)}${fresh ? ` · <span class="changed">刚刚：${escapeHtml(change.label)}${where ? ` ${where}` : ''}</span>` : ''}`)
  if (fresh) flashChange(change)
  updateButtons()
}

async function poll() {
  try {
    const state = (await kb.storage.get('state')) ?? { current: null, rev: 0 }
    if (state.rev !== view.rev && !view.rendering) await refresh(state)
  } catch (error) {
    setStatus(`读乐谱出错：${escapeHtml(error?.message ?? error)}`, 'error')
  } finally {
    setTimeout(poll, POLL_MS)
  }
}

function updateButtons() {
  const has = Boolean(view.score)
  for (const b of [ui.play, ui.undo, ui.redo, ui.exportBtn, ui.zoomIn, ui.zoomOut]) b.disabled = !has
}

// ── 按钮 ────────────────────────────────────────────────────────────────

async function runCommand(id, args, label) {
  const result = await kb.commands.run(id, args).catch((error) => ({ ok: false, message: String(error?.message ?? error) }))
  if (result && result.ok === false) {
    kb.ui.toast(`${label}没做成：${result.message ?? ''}`, 'warn')
    setStatus(`${label}没做成：${escapeHtml(result.message ?? '')}`, 'error')
  }
  return result
}

ui.undo.addEventListener('click', () => runCommand('undo', { steps: 1, redo: false }, '撤销'))
ui.redo.addEventListener('click', () => runCommand('undo', { steps: 1, redo: true }, '重做'))
ui.select.addEventListener('change', () => {
  const position = view.index.findIndex((e) => e.id === ui.select.value)
  if (position >= 0) void runCommand('scores', { action: 'open', score: String(position + 1) }, '切换乐谱')
})

function setFactor(f) {
  view.factor = Math.min(2.5, Math.max(0.5, Math.round(f * 10) / 10))
  if (!osmd || !view.score || view.rendering) {
    applyZoom()
    return
  }
  applyZoom()
  osmd.render()
}
ui.zoomIn.addEventListener('click', () => setFactor(view.factor + 0.1))
ui.zoomOut.addEventListener('click', () => setFactor(view.factor - 0.1))
// 点中间的文字回到「适应宽度」
ui.zoomLabel.addEventListener('click', () => setFactor(1))

// 面板宽度变了（拖动分栏、换停靠位置）：重算适应宽度再重画；拖动过程中合并成一次
let resizeTimer = 0
let lastResizeRender = 0
new ResizeObserver(() => {
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(() => {
    if (!osmd || !view.score || view.rendering) return
    const width = sheetWidth()
    // 只认真正的宽度变化（拖分栏、换停靠），小于 24px 的抖动（滚动条之类）不重排；重排之间至少隔半秒
    if (Math.abs(width - view.width) < 24 || Date.now() - lastResizeRender < 500) return
    lastResizeRender = Date.now()
    view.width = width
    applyZoom()
    try {
      osmd.render()
    } catch (error) {
      kb.log('warn', '改尺寸后重画失败', { message: String(error?.message ?? error) })
    }
  }, 180)
}).observe(ui.paper)

ui.exportBtn.addEventListener('click', async () => {
  if (!view.score) return
  try {
    const ok = await kb.files.saveAs(toMusicXml(view.score), {
      defaultName: exportFileName(view.score),
      title: '导出 MusicXML',
      filters: [{ name: 'MusicXML', extensions: ['musicxml', 'xml'] }]
    })
    if (ok) kb.ui.toast('已导出 MusicXML，可以用 MuseScore 打开')
  } catch (error) {
    kb.ui.toast(`导出没做成：${String(error?.message ?? error)}`, 'error')
  }
})

// ── 试听 ────────────────────────────────────────────────────────────────

function clearPlayMarks() {
  for (const el of view.playMarks) el.remove()
  view.playMarks = []
}

function stopPlayback() {
  synth.stop()
  cancelAnimationFrame(view.rafId)
  clearPlayMarks()
  ui.play.hidden = false
  ui.stop.hidden = true
}

ui.play.addEventListener('click', () => {
  if (!view.score) return
  const playback = buildPlayback(view.score)
  if (!playback.notes.length) {
    kb.ui.toast('乐谱里还没有音符', 'warn')
    return
  }
  view.playback = playback
  ui.play.hidden = true
  ui.stop.hidden = false
  synth.play(playback.notes, { onEnd: () => stopPlayback() })
  let shown = -1
  const tick = () => {
    const t = synth.position()
    if (t === null) return
    const m = playback.measures.find((item) => t >= item.t && t < item.t + item.d) ?? (t < 0 ? playback.measures[0] : null)
    if (m && m.index !== shown) {
      shown = m.index
      clearPlayMarks()
      view.playMarks = addMark(m.index, 'playing')
      const el = view.playMarks[0]
      if (el && (el.offsetTop < ui.paper.scrollTop || el.offsetTop + el.offsetHeight > ui.paper.scrollTop + ui.paper.clientHeight)) {
        ui.paper.scrollTo({ top: el.offsetTop - 40, behavior: 'smooth' })
      }
    }
    view.rafId = requestAnimationFrame(tick)
  }
  view.rafId = requestAnimationFrame(tick)
})
ui.stop.addEventListener('click', () => stopPlayback())

// ── 启动 ────────────────────────────────────────────────────────────────

/** 给自检脚本看排版：宽度、缩放、每行几个小节、每行多高（px） */
globalThis.__scorePanelStats = () => {
  const systems = osmd?.GraphicSheet?.MusicPages?.flatMap((page) => page.MusicSystems) ?? []
  const unit = 10 * view.zoom
  return {
    width: sheetWidth(),
    zoom: Math.round(view.zoom * 100) / 100,
    factor: view.factor,
    systems: systems.length,
    measuresPerSystem: systems.map((s) => s.GraphicalMeasures.length),
    systemHeights: systems.map((s) => Math.round((s.PositionAndShape.BorderBottom - s.PositionAndShape.BorderTop) * unit)),
    svgHeight: Math.round(ui.sheet.querySelector('svg')?.getBoundingClientRect().height ?? 0)
  }
}

if (!osmd) setStatus('五线谱渲染库没有加载成功（vendor/opensheetmusicdisplay.min.js）', 'error')
updateButtons()
void poll()
