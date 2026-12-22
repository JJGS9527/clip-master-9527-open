import { compoundHostClips, type Scene3d, type Scene3dNode } from '@kb/project-schema'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import {
  createEmptyScene3d,
  editGraph,
  saveNodeView,
  scene3dLength,
  scene3dTimeline
} from '../../lib/scene3dActions'
import {
  NODE_W,
  addLayers,
  addNode,
  attachToScene,
  connect,
  inputPorts,
  insertImageBefore,
  insertSceneAfter,
  keyFrames,
  nodeDef,
  nodeLabel,
  outputPorts,
  wrapTargetOf,
  type PortRef
} from '../../lib/scene3dGraph'
import { useEditor } from '../../store'
import { useScene3d } from '../../store/scene3dStore'
import { AddNodeMenu } from './AddNodeMenu'
import { Scene3dContext, Scene3dStaticContext, typingInField, type AddMenuRequest, type Scene3dCtx, type Scene3dStatic } from './context'
import { NodeEditor } from './NodeEditor'
import { NodeProps } from './NodeProps'
import { OutputPreview } from './OutputPreview'
import { Scene3dKeyframes } from './Scene3dKeyframes'
import { Scene3dLibrary } from './Scene3dLibrary'
import { Scene3dSession } from './session'
import { Transport } from './Transport'
import { Viewport3d } from './Viewport3d'

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value))

/**
 * 分隔条：拖动改旁边那一栏的尺寸。value = 按下时那一栏的尺寸，sign = 往右 / 往下拖是变大（1）还是变小（-1）；
 * 双击交给 onReset。
 */
function Splitter({
  dir,
  value,
  sign,
  onChange,
  onReset,
  title
}: {
  dir: 'col' | 'row'
  value: number
  sign: 1 | -1
  onChange: (next: number) => void
  onReset?: () => void
  title?: string
}) {
  const onDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    event.preventDefault()
    const origin = dir === 'col' ? event.clientX : event.clientY
    const startValue = value
    const move = (e: PointerEvent): void => onChange(startValue + sign * ((dir === 'col' ? e.clientX : e.clientY) - origin))
    const up = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      document.body.classList.remove('s3d-resizing-col', 's3d-resizing-row')
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    document.body.classList.add(dir === 'col' ? 's3d-resizing-col' : 's3d-resizing-row')
  }
  return <div className={`s3d-split s3d-split-${dir}`} title={title} onPointerDown={onDown} onDoubleClick={onReset} />
}

/** 3D合成页还没有可编辑的 3D合成：给一个「新建」 */
function EmptyPage() {
  return (
    <div className="s3d-page s3d-page-empty" data-shortcuts="local">
      <div className="s3d-empty-card">
        <h2>工程里还没有 3D合成</h2>
        <p>在时间线上选中几段素材，右键「新建 3D合成」：每层画面变成一张平面，默认摄像机下和原来一模一样。</p>
        <p>也可以先建一个空的，再从左边素材库把素材拖进 3D 视口。</p>
        <button
          type="button"
          className="s3d-primary"
          onClick={() => {
            const result = createEmptyScene3d()
            useEditor.getState().setStatus(result.message)
          }}
        >
          新建 3D合成（空白，5 秒，放在播放头处）
        </button>
      </div>
    </div>
  )
}

/**
 * 播放头 → 输出引擎：跳到这一帧；帧号超出长度（改短了时长）拉回最后一帧。
 * 单独一个不画东西的组件订阅帧号，免得整个 3D 页每帧重渲染（播放时帧号每帧都变）。
 */
function FrameSync({ session, length }: { session: Scene3dSession | null; length: number }) {
  const frame = useScene3d((s) => s.frame)
  useEffect(() => {
    session?.seek(frame)
  }, [session, frame])
  useEffect(() => {
    if (frame > length - 1) useScene3d.getState().setFrame(length - 1)
  }, [frame, length])
  return null
}

export function Scene3dPage() {
  const project = useEditor((s) => s.project)
  const target = useScene3d((s) => s.target)
  const child = scene3dTimeline(project, target?.childTimelineId)
  const childId = child?.id ?? null

  // 正在编辑的 3D合成没了（撤销了新建、片段被删）：换到工程里别的 3D合成，一个都没有就显示「新建」
  useEffect(() => {
    if (child) return
    for (const timeline of project.timelines) {
      if (!timeline.scene3d) continue
      const host = compoundHostClips(project, timeline.id)[0]
      if (!host) continue
      useScene3d.getState().open({ childTimelineId: timeline.id, hostClipId: host.clip.id })
      return
    }
  }, [child, project])

  if (!child?.scene3d || !childId) return <EmptyPage />
  return <Scene3dWorkspace key={childId} />
}

function Scene3dWorkspace() {
  const project = useEditor((s) => s.project)
  const previewVolume = useEditor((s) => s.previewVolume)
  const target = useScene3d((s) => s.target)
  const draft = useScene3d((s) => s.draft)
  // 不订阅帧号：播放时帧号每帧都变，整个 3D 页（节点区、属性面板、素材库…）跟着每帧重渲染。跟帧有关的在 FrameSync 和各自组件里
  const playing = useScene3d((s) => s.playing)
  const outputVisible = useScene3d((s) => s.outputVisible)
  const outputWidth = useScene3d((s) => s.outputWidth)
  const keyframesOpen = useScene3d((s) => s.keyframesOpen)
  const keyframesRatio = useScene3d((s) => s.keyframesRatio)
  const libraryWidth = useScene3d((s) => s.libraryWidth)
  const propsWidth = useScene3d((s) => s.propsWidth)
  const nodeHeight = useScene3d((s) => s.nodeHeight)
  const setPrefs = useScene3d.getState().setPrefs
  const pageRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  const child = scene3dTimeline(project, target?.childTimelineId)
  const childId = child?.id ?? ''
  const draftGraph = draft && draft.timelineId === childId ? draft.graph : null
  const graph = (draftGraph ?? child?.scene3d) as Scene3d
  const length = child ? scene3dLength(project, childId) : 1
  // fps 跟着走：视口求值时云飘、雨雪下落按秒算，和成片一样快
  const size = useMemo(() => ({ width: project.width, height: project.height, fps: project.fps }), [project.width, project.height, project.fps])

  // ── 输出引擎：跟着工程 / 草稿 / 播放头 / 播放状态 ──
  const [session, setSession] = useState<Scene3dSession | null>(null)
  useEffect(() => {
    if (!childId) return
    const created = new Scene3dSession(childId, useEditor.getState().project)
    setSession(created)
    return () => {
      created.dispose()
      setSession(null)
    }
  }, [childId])
  useEffect(() => {
    session?.setSource(project, draftGraph)
  }, [session, project, draftGraph])
  useEffect(() => {
    session?.setVolume(previewVolume)
  }, [session, previewVolume])
  useEffect(() => {
    if (!session) return
    if (playing) session.play(useScene3d.getState().frame)
    else session.pause()
  }, [session, playing])

  // 节点被删掉（撤销、别处改了）：选中里不存在的去掉
  useEffect(() => {
    if (!graph) return
    const ui = useScene3d.getState()
    const ids = new Set(graph.nodes.map((node) => node.id))
    const kept = ui.selected.filter((id) => ids.has(id))
    const activeOk = Boolean(ui.active && ids.has(ui.active))
    if (kept.length !== ui.selected.length || (ui.active && !activeOk)) ui.select(kept, activeOk ? ui.active : (kept[0] ?? null))
  }, [graph])

  // 离开这个 3D合成：节点区视图写回工程（下次打开还是原样）
  useEffect(
    () => () => {
      const view = useScene3d.getState().views[childId]
      if (view && childId) saveNodeView(childId, view)
    },
    [childId]
  )

  // ── 添加节点菜单 ──
  const [addMenu, setAddMenu] = useState<AddMenuRequest | null>(null)
  const openAddMenu = useCallback((request: AddMenuRequest) => setAddMenu(request), [])
  const pickNode = (type: string, variantId?: string): void => {
    const request = addMenu
    setAddMenu(null)
    const def = nodeDef(type)
    const base = child?.scene3d
    if (!request || !def || !base) return
    // 选的是现成的样子（曲线的直线、圆环…）：带着它的参数加进来
    const variant = variantId ? def.variants?.find((item) => item.id === variantId) : undefined
    let at = request.at
    if (!at) {
      // 视口里按 Shift+A：放在现有节点的右边
      const xs = base.nodes.map((node) => node.x ?? 0)
      const ys = base.nodes.map((node) => node.y ?? 0)
      at = { x: xs.length ? Math.max(...xs) + NODE_W + 60 : 0, y: ys.length ? Math.min(...ys) : 0 }
    }
    const place = at
    let created = ''
    // 选中着一张平面（或别的出 3D 场景的节点）时加遮罩 / 平面分割：直接接上（遮罩插在平面的图前面，分割插在它后面）
    const activeId = useScene3d.getState().active
    const anchor = activeId ? base.nodes.find((node) => node.id === activeId) : undefined
    const anchorScene = Boolean(anchor && nodeDef(anchor.type)?.outputs.some((item) => item.type === 'scene'))
    // AI 抠像、自定义抠像、平面跟踪也是图像进、图像出：一样插在平面的图前面
    const footageNode = type === 'aiMatte' || type === 'customMatte' || type === 'planarTrack'
    const insertMask = !request.port && (type === 'mask' || footageNode) && anchor?.type === 'plane'
    const insertSplit = !request.port && type === 'planeSplit' && anchorScene
    // 包裹吸附：选中的是平面（或一组平面）就插在它后面；模型口接哪个 —— 一起选中的模型 / 空物体，选中的就是模型，或者图里只有一个模型
    const insertWrap = !request.port && type === 'wrap' && anchorScene && anchor?.type !== 'model'
    const wrapTarget = type === 'wrap' && !request.port ? wrapTargetOf(base, anchor, useScene3d.getState().selected) : null
    // 节点区进到了哪个组：新节点放进这一组（从视口加的也是）
    const level = useScene3d.getState().groupLevel
    // 灯光、天气大气、云是整个场景的东西：不是从插口拖出来的就直接接进主链的合并3D（加进来马上看得到效果）
    const global = type === 'light' || type === 'atmosphere' || type === 'studio' || type === 'clouds'
    // 角色自己就是一个完整的物体（不用再接图）：一样直接接进场景，加进来就看得到
    const xiaoju = type === 'rig' && variant?.id === 'xiaoju'
    const character = type === 'character' || xiaoju
    // 选中几个出图的节点再加「图层」：按它们在节点区里从上到下的顺序接成图层 1、2、3…
    const layerSources: PortRef[] =
      type === 'layers2d' && !request.port
        ? useScene3d
          .getState()
          .selected.map((id) => base.nodes.find((node) => node.id === id))
          .filter((node): node is Scene3dNode => Boolean(node && node.type !== 'output' && (node.group ?? null) === level))
          .sort((a, b) => (a.y ?? 0) - (b.y ?? 0) || (a.x ?? 0) - (b.x ?? 0))
          .flatMap((node) => {
            const out = outputPorts(node, base).find((item) => item.type === 'image')
            return out ? [[node.id, out.id] as PortRef] : []
          })
        : []
    editGraph(childId, `添加${variant ? `${def.label}（${variant.label}）` : def.label}`, (g) => {
      const name = type === 'plane' ? `平面 ${g.nodes.filter((node) => node.type === 'plane').length + 1}` : undefined
      // 从左下角的添加菜单插入角色时，避免新角色叠在合并或渲染节点上。
      const pos = { ...place }
      if (xiaoju && !request.port) {
        const siblings = g.nodes.filter((item) => (item.group ?? null) === level)
        while (siblings.some((item) => Math.abs((item.x ?? 0) - pos.x) < NODE_W + 16 && Math.abs((item.y ?? 0) - pos.y) < 100)) {
          pos.y += 120
        }
      }
      const added = addNode(g, type, pos.x, pos.y, { name, params: variant ? { ...variant.params } : undefined, group: level })
      created = added.id
      let next = added.graph
      const node = next.nodes.find((item) => item.id === added.id)
      const port = request.port
      if (node && port) {
        if (port.dir === 'out') {
          const input = inputPorts(next, node).find((item) => item.type === port.type)
          if (input) next = connect(next, [port.node, port.port], [added.id, input.id])
        } else {
          const output = outputPorts(node, next).find((item) => item.type === port.type)
          if (output) next = connect(next, [added.id, output.id], [port.node, port.port])
        }
      } else if (insertMask && anchor) {
        next = insertImageBefore(next, anchor.id, added.id)
      } else if ((insertSplit || insertWrap) && anchor) {
        next = insertSceneAfter(next, anchor.id, added.id)
        if (wrapTarget) next = connect(next, [wrapTarget.id, 'scene'], [added.id, 'target'])
      } else if (wrapTarget) {
        next = connect(next, [wrapTarget.id, 'scene'], [added.id, 'target'])
      } else if (layerSources.length) {
        next = addLayers(next, added.id, layerSources)
      } else if ((request.from === 'viewport' || global || character) && def.outputs.some((item) => item.type === 'scene')) {
        next = attachToScene(next, added.id)
      }
      return next
    })
    if (!created) return
    useScene3d.getState().select([created], created)
    if (xiaoju) useScene3d.getState().requestReveal([created])
    if (type === 'plane' && request.port?.dir !== 'out') {
      useEditor.getState().setStatus('平面要接一张图才有画面：从素材库拖一个进来，或者把素材输入 / 文字 / 纯色的图像口连到它上面')
    } else if (type === 'replicator' && request.port?.dir !== 'out') {
      useEditor.getState().setStatus('复制器要接图才有东西：把素材输入 / 文字的图像口连到它的输入上，接几张就轮流用几张')
    } else if (type === 'cameraTrack') {
      useEditor.getState().setStatus('摄像机跟踪：右边属性面板里点「一键接好」（接上素材和渲染3D），再点「开始跟踪」')
    } else if (type === 'curve' && request.port?.dir !== 'in') {
      useEditor.getState().setStatus('曲线要接到「曲线实例」的曲线口上才会摆东西（Shift+A →「曲线」→「曲线实例」）；选中曲线时视口里看得到它、能拖')
    } else if (type === 'curveInstance' && request.port?.type !== 'curve') {
      useEditor.getState().setStatus('曲线实例：曲线口接一条曲线，输入口接平面 / 文字平面（接几个就轮流用几个），它们就沿着曲线摆开')
    } else if (type === 'mask') {
      useEditor
        .getState()
        .setStatus(
          insertMask && anchor
            ? `遮罩接在「${nodeLabel(anchor)}」的图前面了：属性面板点「在视口里画形状」画 / 改形状`
            : '遮罩：接在图和平面（或输出）中间，只留形状里面；属性面板点「在视口里画形状」画 / 改形状'
        )
    } else if (type === 'wrap') {
      const where = insertWrap && anchor ? `接在「${nodeLabel(anchor)}」后面了` : '要接在平面（或一组平面）和合并3D 中间'
      const target = wrapTarget ? `，「模型」口接上了「${nodeLabel(wrapTarget)}」` : '；再把模型接到「模型」口上'
      useEditor.getState().setStatus(`包裹吸附${where}${target}：平面摆在模型前面、朝着它，就贴到模型表面上了（模型口的模型只当形状，要看得到它就也接进合并3D）`)
    } else if (footageNode) {
      const where = insertMask && anchor ? `接在「${nodeLabel(anchor)}」的图前面了` : '接在素材输入和平面（或输出）中间'
      const next =
        type === 'aiMatte'
          ? '属性面板点「开始抠像」（MODNet 人像 / BiRefNet 通用主体，逐帧抠整段）'
          : type === 'customMatte'
            ? '属性面板点「在视口里选主体」框 / 点出主体，再点「跟踪整段」'
            : '属性面板点「在视口里框平面」对好四个角，再点「开始跟踪」；要贴的图接到「贴图」口'
      useEditor.getState().setStatus(`${def.label}${where}：${next}`)
    } else if (type === 'planeSplit') {
      useEditor
        .getState()
        .setStatus(
          insertSplit && anchor
            ? `平面分割接在「${nodeLabel(anchor)}」后面了：选形状或点「在视口里画形状」；「留下」选「两块都要」时两块能分开挪`
            : '平面分割：3D 场景口接平面（或一组平面），按形状切开；要按遮罩节点画的形状切，就把它接到「遮罩」口'
        )
    } else if (type === 'model') {
      useEditor.getState().setStatus('模型：在右边属性里选模型文件（也可以在素材库「模型」页直接导入，材质和纹理会替你接好）')
    } else if (type === 'texture') {
      useEditor.getState().setStatus('纹理：选一张图片（或接一个画面），再把「纹理」口接到模型左边的纹理口上')
    } else if (type === 'textSplit') {
      useEditor.getState().setStatus('文字拆分：把文字节点的「文字」口（绿色）接进来，每个字一个输出口；属性里「一键接到曲线实例」')
    } else if (type === 'layers2d') {
      useEditor
        .getState()
        .setStatus(
          layerSources.length
            ? `选中的 ${layerSources.length} 个节点接成了图层（节点区里靠上的在上面）：属性面板里拖着排前后，再把图层的图像口接到输出 / 平面上`
            : '图层：把图接到左边的插口上，接一个多一层（图层 1 在最上面）；属性面板里拖着排前后。先选中几个出图的节点再加，会替你接好'
        )
    } else if (type === 'empty') {
      useEditor.getState().setStatus('空物体：把平面 / 模型 / 灯光的 3D 场景口接到它的输入上，它们就成了它的子物体')
    } else if (global && request.port?.dir !== 'in') {
      useEditor.getState().setStatus(`${def.label}已接进场景${type === 'light' ? '：灯光只照模型（平面上的图照旧原样）' : ''}`)
    } else if (xiaoju && !request.port) {
      useEditor.getState().setStatus('已添加小桔。在属性面板点选表情和动作，移动播放头可以继续编排。')
    } else if (character && !request.port) {
      useEditor
        .getState()
        .setStatus(
          `${nodeLabel({ id: created, type, params: variant?.params })}已接进场景：给「位置」在不同时间打关键帧，它就一跳一跳地走过去；右边属性里点表情按钮切表情，说话、手势也在那里调，都能打关键帧`
        )
    }
  }

  // ── 页面级按键：空格播放、← → 逐帧（Shift 到头尾）、↑ ↓ 跳关键帧（和 Blender 一样） ──
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.defaultPrevented || typingInField(event) || !graph) return
    const ui = useScene3d.getState()
    const last = Math.max(0, length - 1)
    if (event.key === ' ' && !event.ctrlKey && !event.altKey) {
      ui.setPlaying(!ui.playing)
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const forward = event.key === 'ArrowRight'
      const next = event.shiftKey ? (forward ? last : 0) : ui.frame + (forward ? 1 : -1)
      if (ui.playing) ui.setPlaying(false)
      ui.setFrame(clamp(next, 0, last))
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      const frames = keyFrames(graph)
      const next = event.key === 'ArrowUp' ? frames.find((f) => f > ui.frame) : [...frames].reverse().find((f) => f < ui.frame)
      if (next === undefined) return
      if (ui.playing) ui.setPlaying(false)
      ui.setFrame(next)
    } else return
    event.preventDefault()
  }

  const ctx = useMemo<Scene3dCtx | null>(
    () =>
      child && graph
        ? { timelineId: childId, hostClipId: target?.hostClipId ?? null, graph, child, size, length, fps: project.fps, session, openAddMenu }
        : null,
    [child, graph, childId, target?.hostClipId, size, length, project.fps, session, openAddMenu]
  )
  // 不带节点图的那份：拖动中草稿每一下都换节点图，这份不变（属性面板的参数行用它，见 useScene3dStatic）
  const staticCtx = useMemo<Scene3dStatic | null>(
    () => (child ? { timelineId: childId, hostClipId: target?.hostClipId ?? null, child, size, length, fps: project.fps, session, openAddMenu } : null),
    [child, childId, target?.hostClipId, size, length, project.fps, session, openAddMenu]
  )
  if (!ctx || !staticCtx) return null
  const pageHeight = pageRef.current?.clientHeight ?? 900
  const bottomWidth = bottomRef.current?.clientWidth ?? 1200
  return (
    <Scene3dStaticContext.Provider value={staticCtx}>
      <Scene3dContext.Provider value={ctx}>
        <FrameSync session={session} length={length} />
        {/* tabIndex：点在页里不能聚焦的地方（输出画面、素材库）时焦点落在页面上，空格 / 方向键照样归 3D 页 */}
        <div ref={pageRef} className="s3d-page" data-shortcuts="local" tabIndex={-1} onKeyDown={onKeyDown}>
          <div className="s3d-top">
            <div className="s3d-col" style={{ width: libraryWidth }}>
              <Scene3dLibrary />
            </div>
            <Splitter dir="col" value={libraryWidth} sign={1} onChange={(next) => setPrefs({ libraryWidth: clamp(next, 160, 480) })} />
            <div className="s3d-center">
              <div className="s3d-views">
                <Viewport3d onToggleOutput={() => setPrefs({ outputVisible: !outputVisible })} />
                {outputVisible ? (
                  <>
                    <Splitter
                      dir="col"
                      value={outputWidth}
                      sign={-1}
                      title="拖动改输出画面的宽度"
                      onChange={(next) => setPrefs({ outputWidth: clamp(next, 160, 900) })}
                    />
                    <div className="s3d-col" style={{ width: outputWidth }}>
                      <OutputPreview onHide={() => setPrefs({ outputVisible: false })} />
                    </div>
                  </>
                ) : null}
              </div>
              <Transport />
            </div>
            <Splitter dir="col" value={propsWidth} sign={-1} onChange={(next) => setPrefs({ propsWidth: clamp(next, 200, 520) })} />
            <div className="s3d-col" style={{ width: propsWidth }}>
              <NodeProps />
            </div>
          </div>
          <Splitter
            dir="row"
            value={nodeHeight}
            sign={-1}
            title="拖动改节点区的高度"
            onChange={(next) => setPrefs({ nodeHeight: clamp(next, 140, Math.max(180, pageHeight - 260)) })}
          />
          <div ref={bottomRef} className="s3d-bottom" style={{ height: nodeHeight }}>
            <div className="s3d-nodes-wrap" style={{ width: keyframesOpen ? `${keyframesRatio * 100}%` : '100%' }}>
              <NodeEditor />
            </div>
            {keyframesOpen ? (
              <>
                <Splitter
                  dir="col"
                  value={keyframesRatio * bottomWidth}
                  sign={1}
                  title="拖动改节点区和关键帧时间线的宽度占比，双击回到一半"
                  onChange={(next) => setPrefs({ keyframesRatio: clamp(next / Math.max(1, bottomWidth), 0.2, 0.8) })}
                  onReset={() => setPrefs({ keyframesRatio: 0.5 })}
                />
                <div className="s3d-keys-wrap">
                  <Scene3dKeyframes />
                </div>
              </>
            ) : null}
          </div>
          {addMenu ? <AddNodeMenu request={addMenu} graph={graph} onPick={pickNode} onClose={() => setAddMenu(null)} /> : null}
        </div>
      </Scene3dContext.Provider>
    </Scene3dStaticContext.Provider>
  )
}
