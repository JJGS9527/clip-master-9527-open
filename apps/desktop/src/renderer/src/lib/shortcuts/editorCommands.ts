/**
 * 内置命令的处理函数：文件、撤销重做、剪辑、播放定位、换工具、时间线缩放。
 *
 * 开窗口（AI 对话 / 画布…）、导入素材、重置布局要用 App 里的布局句柄和忙碌状态，在 App.tsx 里另外登记；
 * 适应缩放、加标记要用时间线面板自己的状态，走 timelineCommands 总线让面板去做。
 */
import { getContentEndFrame, getTimelineDurationFrames } from '@kb/composition-graph'
import { getTimeline } from '@kb/project-schema'
import { playheadOf, useEditor, type TimelineTool } from '../../store'
import { useSettings } from '../../store/settingsStore'
import { useShortcuts } from '../../store/shortcutStore'
import { redo, undo } from '../history'
import { undoDomainOf } from '../panelHistory'
import { relinkSelectedAudioOrSound, unlinkSelectedAudioOrSound } from '../motionSound'
import { currentPreviewEngine } from '../perfProbe'
import { livePlayhead } from '../playheadBus'
import { autosaveNow, newProjectSafely, openProjectDialog, saveProject, saveProjectAs } from '../projectFile'
import { sourcePreviewFor, sourcePreviewOrLast } from '../sourcePreviewControl'
import { emitTimelineCommand } from '../timelineCommands'
import { collectSnapFrames } from '../timelineSnap'
import { createCompoundHere, dissolveCompoundClip, enterCompoundClip, exitCompoundTimeline } from '../timelineNav'
import { uiAction } from '../uiLog'
import { bindCommands, type CommandHandler } from './dispatcher'

const editor = () => useEditor.getState()
const status = (message: string): void => editor().setStatus(message)

/** 焦点在素材预览里就交给它，否则作用在时间线上 */
function sourceOr(
  target: HTMLElement | null | undefined,
  onSource: (source: NonNullable<ReturnType<typeof sourcePreviewFor>>) => void,
  onTimeline: () => void
): void {
  const source = sourcePreviewFor(target)
  if (source) onSource(source)
  else onTimeline()
}

/** 按钮缩放和这里同一个倍率（时间线工具栏的 − / + 也是 1.35） */
const ZOOM_STEP = 1.35

/**
 * 当前时间线的播放头：从**总线**取。store 里的播放头播放期间只有 4Hz 同步，
 * 读它去切一刀 / 步进，起点会落在几十毫秒前。
 */
function livePlayheadNow(): number {
  const state = editor()
  const id = state.project.activeTimelineId
  return livePlayhead(id, playheadOf(state, id))
}

/**
 * 播放中先**同步**停下来。
 *
 * 预览在播放时不理会总线上的跳转（那时帧号是引擎自己发出来的），只改 store 的 playing 要等下一次渲染
 * 引擎才停 —— 这期间引擎又往前走了几帧、还把播放头写了回去，步进就像没按一样。
 * 时钟 pause 会同步回调预览的 onStop：把精确的停点写回 store、置 playing=false。
 */
function stopPlayback(): void {
  if (!editor().playing) return
  currentPreviewEngine()?.clock.pause()
  editor().setPlaying(false)
}

/** 跳转（夹在 0 ~ 时间线界面长度之间） */
function seekTo(next: (now: number) => number): void {
  const now = livePlayheadNow()
  stopPlayback()
  const state = editor()
  const id = state.project.activeTimelineId
  const max = getTimelineDurationFrames(state.project, id)
  state.setPlayhead(Math.max(0, Math.min(max, Math.round(next(now)))), id)
}

/**
 * 当前时间线跳到某一帧（播放中先停）。节目预览下面那排「到开始 / 前一帧 / 后一帧 / 到最后」按钮也走它，
 * 和 Home / ← / → 是同一个行为 —— 原来播放中点这几个按钮没反应（预览不理播放中的跳转）。
 */
export function seekActiveTimeline(frame: number): void {
  seekTo(() => frame)
}

/** 剪辑点：画面 / 声音片段的头尾（字幕的头尾不算 —— 一句一条，算进来上下键就成了逐句跳） */
function editPoints(): number[] {
  const state = editor()
  const timeline = getTimeline(state.project, state.project.activeTimelineId)
  const subtitleTracks = new Set(timeline.tracks.filter((track) => track.kind === 'subtitle').map((track) => track.id))
  const clips = timeline.clips.filter((clip) => !subtitleTracks.has(clip.trackId))
  return [...new Set(collectSnapFrames(clips))].sort((a, b) => a - b)
}

function jumpEdit(direction: 1 | -1): void {
  const now = livePlayheadNow()
  const points = editPoints()
  const target = direction > 0 ? points.find((frame) => frame > now) : [...points].reverse().find((frame) => frame < now)
  if (target === undefined) {
    status(direction > 0 ? '后面没有剪辑点了' : '前面没有剪辑点了')
    return
  }
  seekTo(() => target)
}

function hasTextSelection(): boolean {
  const selection = window.getSelection()
  return Boolean(selection && !selection.isCollapsed && selection.toString().trim())
}

/**
 * 复制 / 剪切要不要让给浏览器去处理文字：键盘触发、焦点不在时间线上、而且确实选中了文字。
 * 焦点在时间线上时一律是片段 —— 别的面板里残留的文字选区不能把时间线上的 Ctrl+C 抢走。
 */
function textClipboardWins(ctx: Parameters<CommandHandler>[0]): boolean {
  return Boolean(ctx.event) && !ctx.target?.closest('.tl') && hasTextSelection()
}

function setTool(tool: TimelineTool): void {
  editor().setTimelineTool(tool)
}

function withSelectedClip(run: (clipId: string) => { message: string }): void {
  const id = editor().selectedClipId
  status(id ? run(id).message : '先选中一个复合片段')
}

const HANDLERS: Record<string, CommandHandler> = {
  // ── 文件 ──
  'file.new': () => void newProjectSafely(),
  'file.open': () => void openProjectDialog(),
  'file.save': () => void saveProject(),
  'file.saveAs': () => void saveProjectAs(),
  'file.export': () => {
    // 和菜单、时间线工具栏上的导出按钮一致：忙的时候（导入 / 导出进行中）不开
    if (editor().busy) {
      status('正在导入 / 导出，等它做完再导出')
      return
    }
    editor().setExportOpen(true)
  },
  'file.startPage': () => editor().setStartupOpen(true),
  'file.autosave': () => {
    void autosaveNow(true).then((ok) => status(ok ? '已写入自动保存草稿（在开始页可以恢复）' : '自动保存失败，详情见日志'))
  },

  // ── 编辑 ──
  // 用户在自带撤销栈的面板里（AI 画布…）：撤销那个面板的编辑，不穿透到时间线（见 panelHistory 的撤销域）
  'edit.undo': ({ target }) => status((undoDomainOf(target)?.undo ?? undo)().message),
  'edit.redo': ({ target }) => status((undoDomainOf(target)?.redo ?? redo)().message),
  'edit.cut': (ctx) => {
    if (textClipboardWins(ctx)) return false
    const state = editor()
    if (!state.selectedClipId) {
      status('先选中要剪切的片段')
      return
    }
    // 复制不进撤销栈，删除是一步：撤销一次就回到剪切之前
    state.copySelectedClips()
    state.deleteSelected()
  },
  'edit.copy': (ctx) => {
    if (textClipboardWins(ctx)) return false
    editor().copySelectedClips()
  },
  'edit.paste': () => {
    // 播放头处被占时 action 自己会往上层轨道叠，状态栏文案也写好了；这里只兜住失败原因
    const result = editor().pasteClipboardAtPlayhead()
    if (!result.ok) status(result.message)
  },
  'edit.delete': ({ target }) => {
    // 焦点在素材预览里：删选中的标记 / 标记片段，不碰时间线上选着的片段
    const source = sourcePreviewFor(target)
    if (source) {
      if (!source.deleteSelection()) status('素材预览里没有选中的标记或标记片段')
      return
    }
    editor().deleteSelected()
  },
  /**
   * 全选按**焦点所在面板**分流。
   *
   * body 是 `user-select: none`、只有 AI 对话区放行，交给浏览器的「整页全选」，
   * 高亮就只在对话区显出来 —— 用户在时间线上按全选，看到的是对话里的文字被选中。
   * 所以：时间线里 → 全选这条时间线的片段；标了 `data-select-scope` 的文本区 → 只选这块的文字；
   * 别的面板 → 什么都不做（拦掉，总比选错地方好）。从菜单点的没有焦点面板可言，按全选片段处理。
   */
  'edit.selectAll': ({ event, target }) => {
    if (!event || target?.closest('.tl')) {
      const result = editor().selectAllClips()
      // 之前可能已经被谁做过一次整页全选，擦掉，否则对话区会留着一片高亮
      window.getSelection()?.removeAllRanges()
      status(
        result.skipped
          ? `已全选 ${result.count} 个片段（锁定轨上的 ${result.skipped} 个跳过）`
          : `已全选 ${result.count} 个片段`
      )
      return
    }
    const scope = target?.closest<HTMLElement>('[data-select-scope]')
    if (scope) {
      const selection = window.getSelection()
      if (selection) {
        const range = document.createRange()
        range.selectNodeContents(scope)
        selection.removeAllRanges()
        selection.addRange(range)
      }
      return
    }
    uiAction('shortcut', '全选落在没有全选语义的面板上，已忽略', {
      面板: target?.closest<HTMLElement>('.panel-fill,.panel-scroll')?.className ?? target?.tagName ?? '(未知)'
    })
  },
  'edit.deselect': () => editor().selectClip(null),
  'edit.split': () => editor().splitSelected(),
  'edit.splitAll': () => status(editor().splitAllAtFrame(livePlayheadNow()).message),
  // 移除分割：选中片段和前 / 后一段连回一条（只认同一条片段切出来、还紧挨着的）
  'edit.joinPrev': () => {
    const id = editor().selectedClipId
    if (!id) return status('先点选一个片段，再移除它和前一段之间的分割')
    editor().joinSplitClips(id, 'prev')
  },
  'edit.joinNext': () => {
    const id = editor().selectedClipId
    if (!id) return status('先点选一个片段，再移除它和后一段之间的分割')
    editor().joinSplitClips(id, 'next')
  },
  // 动效 / 贴纸自带的声音：分离成单独的音效片段 / 收回来（普通视频走原来的分离 / 恢复音频）
  'edit.unlinkAudio': () => unlinkSelectedAudioOrSound(),
  'edit.relinkAudio': () => relinkSelectedAudioOrSound(),
  'edit.toggleHidden': () => editor().toggleSelectedClipHidden(),
  'edit.freeze': () => {
    // 定格读的是 store 的播放头：播放中先停下来，停点才是精确的
    stopPlayback()
    editor().freezeFrameAtPlayhead()
  },
  'edit.addMarker': ({ target }) => {
    // 焦点在素材预览里：标记打在素材上（两个标记自动连成一段，可以拖到时间线）
    const source = sourcePreviewFor(target)
    if (source) return source.addMarker()
    if (!emitTimelineCommand('addMarker')) status('先打开时间线面板')
  },
  'compound.create': () => status(createCompoundHere().message),
  'compound.enter': () => withSelectedClip(enterCompoundClip),
  'compound.exit': () => status(exitCompoundTimeline().message),
  'compound.dissolve': () => withSelectedClip(dissolveCompoundClip),

  // ── 播放与定位 ──
  // 焦点在素材预览里时，播放 / 步进 / 跳转作用在素材上（见 lib/sourcePreviewControl.ts）
  'play.toggle': ({ target }) => {
    const source = sourcePreviewFor(target)
    if (source) return source.togglePlay()
    editor().requestPlay(!editor().playing)
  },
  'play.prevFrame': ({ target }) => sourceOr(target, (source) => source.step(-1), () => seekTo((now) => now - 1)),
  'play.nextFrame': ({ target }) => sourceOr(target, (source) => source.step(1), () => seekTo((now) => now + 1)),
  'play.back10': ({ target }) => sourceOr(target, (source) => source.step(-10), () => seekTo((now) => now - 10)),
  'play.forward10': ({ target }) => sourceOr(target, (source) => source.step(10), () => seekTo((now) => now + 10)),
  // 素材预览里上下键 = 跳到上一个 / 下一个标记
  'play.prevEdit': ({ target }) => sourceOr(target, (source) => source.jumpMarker(-1), () => jumpEdit(-1)),
  'play.nextEdit': ({ target }) => sourceOr(target, (source) => source.jumpMarker(1), () => jumpEdit(1)),
  'play.start': ({ target }) => sourceOr(target, (source) => source.seekStart(), () => seekTo(() => 0)),
  'play.end': ({ target }) => {
    const source = sourcePreviewFor(target)
    if (source) return source.seekEnd()
    const state = editor()
    const end = getContentEndFrame(state.project, state.project.activeTimelineId)
    seekTo(() => Math.max(0, end - 1))
  },

  // ── 素材预览 ──
  'source.toggleWaveform': ({ target }) => {
    const source = sourcePreviewOrLast(target)
    if (!source) return status('先打开素材预览')
    source.toggleWaveform()
  },
  'source.addMarker': ({ target }) => {
    const source = sourcePreviewOrLast(target)
    if (!source) return status('先打开素材预览')
    source.addMarker()
  },
  'source.clearMarkers': ({ target }) => {
    const source = sourcePreviewOrLast(target)
    if (!source) return status('先打开素材预览')
    source.clearMarkers()
  },
  'source.insertSegment': ({ target }) => {
    const source = sourcePreviewOrLast(target)
    if (!source) return status('先打开素材预览')
    source.insertSegment()
  },

  // ── 时间线工具 ──
  'tool.select': () => setTool('select'),
  'tool.razor': () => setTool('razor'),
  'tool.ripple': () => setTool('ripple'),
  'tool.roll': () => setTool('roll'),
  'tool.slip': () => setTool('slip'),
  'tool.slide': () => setTool('slide'),
  'tool.spacer': () => setTool('spacer'),
  // 误切到某个工具之后总得有一个不用记的退路；已经是选择工具时不归我（右键菜单之类自己会关）
  'tool.reset': () => {
    if (editor().timelineTool === 'select') return false
    setTool('select')
  },

  // ── 时间线视图 ──
  'timeline.zoomIn': () => editor().setPixelsPerFrame(editor().pixelsPerFrame * ZOOM_STEP),
  'timeline.zoomOut': () => editor().setPixelsPerFrame(editor().pixelsPerFrame / ZOOM_STEP),
  'timeline.zoomFit': () => {
    if (!emitTimelineCommand('fitZoom')) status('先打开时间线面板')
  },
  'timeline.snap': () => {
    const next = !editor().snapEnabled
    editor().setSnapEnabled(next)
    status(next ? '吸附：开' : '吸附：关')
  },

  // ── 窗口 / 帮助 ──
  'view.settings': () => useSettings.getState().setOpen(true),
  'help.shortcuts': () => {
    const shortcuts = useShortcuts.getState()
    shortcuts.setOpen(!shortcuts.open)
  }
}

/** 登记内置命令。返回撤销登记的函数（App 的 effect 里用） */
export function installEditorCommands(): () => void {
  return bindCommands(HANDLERS)
}
