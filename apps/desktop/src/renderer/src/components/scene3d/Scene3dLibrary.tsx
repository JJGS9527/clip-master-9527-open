import {
  allStickerAssets,
  drawMotionAsset,
  EB7_BODIES,
  LOWPOLY_MODELS,
  OFFICE_MODELS,
  TOON_KID_FILE,
  XIAOJU_PRESET,
  loadImageTexture,
  lowpolyName,
  officeName,
  motionAssetById,
  paintEffectThumb,
  planetTexturePath,
  onEffectFontsLoaded,
  onMotionImagesChanged,
  paintStickerThumb,
  renderTextImage,
  textStyleAt
} from '@kb/preview-engine'
import type { Asset, AssetKind } from '@kb/project-schema'
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { fitRect } from '../../lib/aspect'
import { writeMotionDrag, writeS3dTextDrag, writeStickerDrag } from '../../lib/dnd'
import {
  addLayerToScene3d,
  addMotionToScene3d,
  addStickerToScene3d,
  addTextToScene3d,
  scene3dAssetProblem,
  type AddResult,
  type LayerPlacement
} from '../../lib/scene3dActions'
import { TEXT_PRESETS, type TextPreset } from '../../lib/scene3dText'
import { addOfficeSetToScene3d, addRigToScene3d, importLowpolyToScene3d, importModelToScene3d, importOfficeToScene3d, pickAndImportModel } from '../../lib/scene3dModel'
import { useEditor } from '../../store'
import { useScene3d } from '../../store/scene3dStore'
import type { BlenderStatus } from '../../../../shared/blender'
import { ExternalAssetsPanel } from '../ExternalAssetsPanel'
import { MediaLibrary } from '../MediaLibrary'
import { useScene3dCtx } from './context'
import { enabledMotionAssets } from '../../lib/motionAccess'

type Tab = 'media' | 'external' | 'motion' | 'sticker' | 'text' | 'model'

const TABS: ReadonlyArray<{ id: Tab; label: string }> = [
  { id: 'media', label: '素材' },
  { id: 'external', label: '外部资产' },
  { id: 'motion', label: '动效' },
  { id: 'sticker', label: '贴纸' },
  { id: 'text', label: '文字' },
  { id: 'model', label: '模型' }
]

/**
 * 「模型」页：导入模型文件（glTF / GLB、Blender 工程、FBX、OBJ），列出这个 3D合成里用到的模型（点一下再导入一份），
 * Blender 在哪（导入 .blend 要用本机的 Blender 转换）
 */
function ModelPanel() {
  const { timelineId, graph } = useScene3dCtx()
  const [blender, setBlender] = useState<BlenderStatus | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let alive = true
    void window.desktop.scene3dBlenderStatus().then((status) => {
      if (alive) setBlender(status)
    })
    return () => {
      alive = false
    }
  }, [])
  const files = useMemo(() => {
    const seen = new Map<string, number>()
    for (const node of graph.nodes) {
      if (node.type !== 'model') continue
      const file = typeof node.params?.file === 'string' ? node.params.file : ''
      if (file) seen.set(file, (seen.get(file) ?? 0) + 1)
    }
    return [...seen.entries()]
  }, [graph])
  const run = async (job: () => Promise<unknown>): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      await job()
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="s3d-model-lib">
      <div className="s3d-model-files s3d-planets">
        <div className="s3d-model-files-head">骨骼角色 · 独立表情与动作</div>
        <div className="s3d-planet-grid">
          <button type="button" className="s3d-planet s3d-lowpoly" disabled={busy}
            title="小桔 · 14 种墨线表情、8 个动作，支持按口播生成嘴型"
            onClick={() => void run(async () => addRigToScene3d(timelineId, { ...XIAOJU_PRESET }, '小桔'))}>
            <span>🍊 小桔</span>
          </button>
        </div>
      </div>
      <div className="s3d-model-files s3d-planets">
        <div className="s3d-model-files-head">白色办公室 · 办公家具（真实尺寸，照片感；整套 = 白色影棚 + 家具 + 黑框眼镜球 + 中景机位）</div>
        <div className="s3d-planet-grid">
          <button
            type="button"
            className="s3d-planet s3d-lowpoly"
            title="白色无缝影棚（地面和背景融成一片白，地上只留投影）+ 办公桌、办公椅、笔记本电脑、咖啡杯、小盆栽 + 坐在桌后的黑框眼镜球，摄像机摆到中景"
            disabled={busy}
            onClick={() => void run(() => addOfficeSetToScene3d(timelineId))}
          >
            <span>🏢 整套白色办公室</span>
          </button>
          <button
            type="button"
            className="s3d-planet s3d-lowpoly"
            title="整套白色办公室，再在桌子左边放一块投屏大屏幕（讲教程用：大屏幕「屏幕」那一块的纹理节点，「画面」口接一张图 / 一段视频就是投屏内容）"
            disabled={busy}
            onClick={() => void run(() => addOfficeSetToScene3d(timelineId, true))}
          >
            <span>📽 整套 + 投屏大屏幕</span>
          </button>
          {OFFICE_MODELS.map((m) => (
            <button key={m.id} type="button" className="s3d-planet s3d-lowpoly" title={`${m.name}：${m.note}（${m.file}）`} disabled={busy} onClick={() => void run(() => importOfficeToScene3d(timelineId, m.file))}>
              <span>{m.name}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="s3d-model-files s3d-planets">
        <div className="s3d-model-files-head">内置天体 · 点一下加进场景（贴图 Solar System Scope，CC BY 4.0）</div>
        <div className="s3d-planet-grid">
          {EB7_BODIES.map((b) => (
            <button
              key={b.id}
              type="button"
              className="s3d-planet"
              title={`${b.cn}（builtin:planet-${b.id}）`}
              disabled={busy}
              onClick={() => void run(() => importModelToScene3d(timelineId, `builtin:planet-${b.id}`))}
            >
              <PlanetThumb id={b.id} />
              <span>{b.cn}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="s3d-model-files s3d-planets">
        <div className="s3d-model-files-head">三渲二 · 低多边形场景小件（点一下加进场景，渲染3D 自动切到卡通风格）</div>
        <div className="s3d-planet-grid">
          {LOWPOLY_MODELS.map((m) => (
            <button key={m.id} type="button" className="s3d-planet s3d-lowpoly" title={`${m.name}：${m.note}（${m.file}）`} disabled={busy} onClick={() => void run(() => importLowpolyToScene3d(timelineId, m.file))}>
              <span>{m.name}</span>
            </button>
          ))}
          {([
            { label: '简笔小人', params: {} },
            { label: '农夫', params: { mustache: true, shirtColor: '#e8d2a6' } },
            { label: '惊慌的人', params: { actions: '0 panic', expressions: '0 scared' } }
          ] as Array<{ label: string; params: Record<string, string | number | boolean> }>).map((v) => (
            <button
              key={v.label}
              type="button"
              className="s3d-planet s3d-lowpoly"
              title={`骨骼角色（${TOON_KID_FILE}）：动作、表情在属性面板里写时间轴`}
              disabled={busy}
              onClick={() => void run(async () => addRigToScene3d(timelineId, { file: TOON_KID_FILE, scale: 30, positionY: -220, ...v.params }, v.label))}
            >
              <span>🧍 {v.label}</span>
            </button>
          ))}
        </div>
      </div>
      <button type="button" className="s3d-primary" disabled={busy} onClick={() => void run(() => pickAndImportModel(timelineId))}>
        {busy ? '正在导入…' : '导入模型…'}
      </button>
      <p className="s3d-library-note">
        支持 glTF / GLB（Blender「导出 → glTF 2.0」，推荐）、Blender 工程 .blend（用本机的 Blender 自动转换）、FBX、OBJ。
        也可以从资源管理器直接把模型文件拖进视口或节点区。一个物体导进来是一个模型节点，多个物体导进来是一个节点组（双击进组改每一块）。
      </p>
      <div className="s3d-blender">
        <span className={blender?.found ? 'ok' : 'warn'}>{blender ? (blender.found ? `Blender：${blender.path}` : '没找到 Blender（导入 .blend 要用）') : '正在找 Blender…'}</span>
        <div className="s3d-blender-actions">
          <button
            type="button"
            onClick={() =>
              void run(async () => {
                const path = await window.desktop.pickPath({ type: 'file', title: '找到 blender.exe', filters: [{ name: 'Blender', extensions: ['exe'] }] })
                if (path) setBlender(await window.desktop.scene3dSetBlenderPath(path))
              })
            }
          >
            指定 Blender…
          </button>
          {blender?.custom ? (
            <button type="button" onClick={() => void run(async () => setBlender(await window.desktop.scene3dSetBlenderPath('')))}>
              改回自动找
            </button>
          ) : null}
        </div>
      </div>
      {files.length ? (
        <div className="s3d-model-files">
          <div className="s3d-model-files-head">这个 3D合成里用到的模型（点一下再导入一份）</div>
          {files.map(([file, count]) => (
            <button key={file} type="button" className="s3d-model-file" title={file} disabled={busy} onClick={() => void run(() => importModelToScene3d(timelineId, file))}>
              <b>{/^builtin:planet-/.test(file) ? (EB7_BODIES.find((b) => `builtin:planet-${b.id}` === file)?.cn ?? file) : (lowpolyName(file) ?? officeName(file) ?? file.split(/[\\/]/).pop())}</b>
              <span>{count} 块</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

/** 内置天体的小图（和效果窗口「三维动效」同一张示意图） */
function PlanetThumb({ id }: { id: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    let alive = true
    const S = 64
    const draw = (img: CanvasImageSource | null): void => {
      const ctx = thumbContext(ref.current)
      if (!ctx) return
      ctx.clearRect(0, 0, S, S)
      if (!img) {
        // 贴图还没读到：先画示意的渐变球
        paintEffectThumb(ctx, `fx-eb7-${id}`, S, S)
        return
      }
      // 真贴图：取等距圆柱图正中那一半裹成一个球（左上打光、右下压暗），土星加一圈环
      const r = id === 'saturn' ? S * 0.26 : S * 0.4
      const cx = S / 2
      const cy = S / 2
      if (id === 'saturn') {
        ctx.strokeStyle = 'rgba(214,196,150,0.85)'
        ctx.lineWidth = r * 0.34
        ctx.beginPath()
        ctx.ellipse(cx, cy, r * 1.8, r * 0.55, -0.35, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.save()
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.clip()
      const w = (img as HTMLImageElement).naturalWidth || (img as HTMLCanvasElement).width
      const h = (img as HTMLImageElement).naturalHeight || (img as HTMLCanvasElement).height
      ctx.drawImage(img, w * 0.25, 0, w * 0.5, h, cx - r, cy - r, r * 2, r * 2)
      if (id !== 'sun') {
        const g = ctx.createRadialGradient(cx - r * 0.45, cy - r * 0.45, r * 0.1, cx, cy, r * 1.05)
        g.addColorStop(0, 'rgba(255,255,255,0.12)')
        g.addColorStop(0.55, 'rgba(0,0,0,0)')
        g.addColorStop(1, 'rgba(0,0,0,0.78)')
        ctx.fillStyle = g
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2)
      }
      ctx.restore()
      if (id === 'sun') {
        ctx.save()
        ctx.globalCompositeOperation = 'destination-over'
        const halo = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, S * 0.5)
        halo.addColorStop(0, 'rgba(255,160,60,0.7)')
        halo.addColorStop(1, 'rgba(255,120,30,0)')
        ctx.fillStyle = halo
        ctx.fillRect(0, 0, S, S)
        ctx.restore()
      }
    }
    draw(null)
    const path = planetTexturePath(id)
    if (path) {
      void loadImageTexture(path).then((tex) => {
        if (alive) draw((tex?.image as CanvasImageSource | undefined) ?? null)
      })
    }
    return () => {
      alive = false
    }
  }, [id])
  return <canvas ref={ref} width={64} height={64} className="s3d-planet-thumb" />
}

/** 双击 = 放在画面正中（z=0，默认摄像机下就在画面中间） */
const CENTER: LayerPlacement = { kind: 'plane', position: [0, 0, 0] }
const THUMB_W = 212
const THUMB_H = 120
/** 一页最多铺多少张：自制贴纸多了以后不一次建几百块画布 */
const MAX_CARDS = 200

function report(result: AddResult): void {
  if (!result.ok) useEditor.getState().setStatus(result.message)
}

/** 透明素材的缩略图垫一层棋盘格，看得出哪里是透明的 */
function checker(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cell = Math.max(6, Math.round(Math.min(w, h) / 8))
  ctx.fillStyle = '#1c1f24'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#2a2e34'
  for (let y = 0; y < h; y += cell) {
    for (let x = 0; x < w; x += cell) {
      if ((((x / cell) | 0) + ((y / cell) | 0)) & 1) ctx.fillRect(x, y, cell, cell)
    }
  }
}

/** 缩略图画布用 CPU 画布：几十块 GPU 画布每一块都是一个合成层，会拖慢每一帧（见 MotionPanel 的 thumbContext） */
function thumbContext(canvas: HTMLCanvasElement | null): CanvasRenderingContext2D | null {
  return canvas?.getContext('2d', { willReadFrequently: true }) ?? null
}

/** 动效静帧：取入场完成、出场还没开始的那一刻（和动效面板一样） */
function MotionThumb({ id, aspect, rev }: { id: string; aspect: number; rev: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = thumbContext(canvas)
    if (!canvas || !ctx) return
    const paint = (): void => {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = '#14161a'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      const box = fitRect(canvas.width, canvas.height, aspect)
      ctx.save()
      ctx.beginPath()
      ctx.rect(box.x, box.y, box.w, box.h)
      ctx.clip()
      ctx.translate(box.x, box.y)
      checker(ctx, box.w, box.h)
      drawMotionAsset(ctx, id, motionAssetById(id)?.animated === false ? 0 : 0.72, box.w, box.h)
      ctx.restore()
    }
    paint()
    // 花字里的图片是异步加载的，到了之后补画一次
    return onMotionImagesChanged(paint)
  }, [id, aspect, rev])
  return <canvas ref={ref} width={THUMB_W} height={THUMB_H} className="s3d-asset-thumb" />
}

function StickerThumb({ id, rev }: { id: string; rev: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = thumbContext(canvas)
    if (!canvas || !ctx) return
    paintStickerThumb(ctx, id, canvas.width, canvas.height)
  }, [id, rev])
  return <canvas ref={ref} width={THUMB_W} height={THUMB_H} className="s3d-asset-thumb" />
}

/** 文字预设的缩略图：用成片同一套排版画出来再缩进卡片（内置字体注册完重画一次） */
function TextThumb({ preset }: { preset: TextPreset }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = thumbContext(canvas)
    if (!canvas || !ctx) return
    const paint = (): void => {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = '#14161a'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      const image = renderTextImage(textStyleAt({ id: preset.id, type: 'text', params: preset.params }, 0))
      if (!image) return
      const scale = Math.min((canvas.width - 20) / image.width, (canvas.height - 20) / image.height, 1)
      const w = image.width * scale
      const h = image.height * scale
      ctx.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h)
    }
    paint()
    return onEffectFontsLoaded(paint)
  }, [preset])
  return <canvas ref={ref} width={THUMB_W} height={THUMB_H} className="s3d-asset-thumb" />
}

function Card({
  title,
  name,
  badge,
  onDragStart,
  onDoubleClick,
  children
}: {
  title: string
  name: string
  badge?: string
  onDragStart: (event: DragEvent<HTMLDivElement>) => void
  onDoubleClick: () => void
  children: ReactNode
}) {
  return (
    <div className="s3d-asset" draggable title={title} onDragStart={onDragStart} onDoubleClick={onDoubleClick}>
      <div className="s3d-asset-pic">
        {children}
        {badge ? <span className="s3d-asset-dur">{badge}</span> : null}
      </div>
      <span className="s3d-asset-name">{name}</span>
    </div>
  )
}

const HOW = '拖进 3D 视口：在落点放一张平面\n拖进节点区：只加一个节点\n双击：放在画面正中'

/**
 * 「素材」页签：就是剪辑页的素材库（同一个组件、同一份素材和文件夹，导入 / 新建文件夹 / 改名 / 移动 / 移除 / 右键菜单都一样，
 * 哪边改了另一边立刻一样）。和剪辑页不同的只有：双击 = 放进 3D 场景正中；放不进 3D 的素材（字幕文件、效果链、
 * 会套成环的复合片段）变暗并在提示里说原因；当前打开的文件夹两边各记各的；不显示剪辑页的「.motion 模板」按钮。
 * 拖动和剪辑页写的是同一份数据：拖进视口 / 节点区由 dropIntoScene3d 接，多选的一起放。
 */
function MediaTab({ timelineId }: { timelineId: string }) {
  const folderId = useScene3d((s) => s.libraryFolderId)
  const setFolder = useScene3d((s) => s.setLibraryFolder)
  const folder = useMemo(() => ({ id: folderId, set: setFolder }), [folderId, setFolder])
  const unusableReason = useCallback((asset: Asset) => scene3dAssetProblem(useEditor.getState().project, timelineId, asset), [timelineId])
  const activate = useCallback((asset: Asset) => report(addLayerToScene3d(timelineId, asset.id, CENTER)), [timelineId])
  return (
    <div className="s3d-library-media">
      <MediaLibrary
        onActivate={activate}
        activateHint="双击放进 3D 场景正中；拖进视口在落点放一张平面，拖进节点区只加一个素材输入；音频只进内部时间线出声音"
        unusableReason={unusableReason}
        folder={folder}
        showMotionTemplates={false}
      />
      <div className="s3d-library-hint">
        <span>拖进 3D 视口：在落点放一张平面</span>
        <span>拖进节点区：只加一个节点</span>
      </div>
    </div>
  )
}

/** 3D 页的外部资产记自己的切换项 / 分类，不带走剪辑页外部资产窗口正在看的位置（和素材页签的当前文件夹一样） */
const EXTERNAL_VIEW_KEY = 'kb.externalAssets.view.scene3d.v1'

/**
 * 「外部资产」页签：就是剪辑页停靠区里的外部资产窗口（同一个组件、同一份文件和收藏、同样的搜索 / 试听 / 右键菜单）。
 * 剪辑页的停靠区在 3D 页被整块盖住，所以放在这里。和剪辑页不同的只有：双击 = 先导入成项目素材再放进 3D 场景正中；
 * 拖进视口 / 节点区由 dropIntoScene3d 接（同样先导入）；放不进 3D 的种类变暗并说原因。
 */
function ExternalTab({ timelineId }: { timelineId: string }) {
  const activate = useCallback((asset: Asset) => report(addLayerToScene3d(timelineId, asset.id, CENTER)), [timelineId])
  // 外部资产里的文件还不是项目素材：按种类问（视频、图像、音频都放得进；以后加了放不进的种类就会变暗）
  const unusableReason = useCallback(
    (kind: AssetKind) => scene3dAssetProblem(useEditor.getState().project, timelineId, { id: '', name: '', path: '', kind } as Asset),
    [timelineId]
  )
  return (
    <div className="s3d-library-media s3d-library-ext">
      <ExternalAssetsPanel
        onActivate={activate}
        activateLabel="放进 3D 场景正中"
        activateHint="双击放进 3D 场景正中 · 可拖进视口 / 节点区（音频只进内部时间线出声音）"
        unusableReason={unusableReason}
        viewKey={EXTERNAL_VIEW_KEY}
      />
      <div className="s3d-library-hint">
        <span>拖进 3D 视口：在落点放一张平面</span>
        <span>拖进节点区：只加一个节点</span>
        <span>先导入到素材库（原地引用，不复制）</span>
      </div>
    </div>
  )
}

/**
 * 左边的素材库：素材（和剪辑页同一个素材库）/ 外部资产（和剪辑页同一个外部资产窗口）/ 动效 / 贴纸 / 文字 / 模型。
 * 拖进视口 = 在落点放一张平面（接在合并3D 的输入 1，一样远时在最上面）；拖进节点区 = 只加一个素材输入 / 文字节点；双击 = 放在画面正中。
 * 视频、图片、复合片段、动效、贴纸会在 3D合成的子时间线里新开一条轨放这一层（音频开一条音频轨，只出声音）；文字不进时间线，就是一个文字节点。
 */
export function Scene3dLibrary() {
  const { timelineId, size } = useScene3dCtx()
  // 自定义动效 / 贴纸存在模块级注册表里，改了不会触发重渲染；订阅版本号才能跟着刷新
  const customRev = useEditor((s) => s.customAssetsRev)
  const [tab, setTab] = useState<Tab>('media')
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const aspect = size.width / Math.max(1, size.height)

  const motions = useMemo(() => {
    void customRev
    return enabledMotionAssets().filter((item) => !q || item.name.toLowerCase().includes(q) || item.id.includes(q))
  }, [customRev, q])
  const stickers = useMemo(() => {
    void customRev
    return allStickerAssets().filter(
      (item) => !q || item.name.toLowerCase().includes(q) || item.text.toLowerCase().includes(q) || (item.keywords ?? '').toLowerCase().includes(q)
    )
  }, [customRev, q])
  const texts = useMemo(() => TEXT_PRESETS.filter((item) => !q || item.name.toLowerCase().includes(q)), [q])

  let body: ReactNode = null
  if (tab === 'media' || tab === 'external') {
    // 素材 / 外部资产页签整块交给 MediaTab / ExternalTab（自带搜索、分类），见下面的 return
  } else if (tab === 'motion') {
    body = motions.length ? (
      <div className="s3d-asset-grid">
        {motions.slice(0, MAX_CARDS).map((item) => (
          <Card
            key={item.id}
            title={`${item.name}\n${HOW}\n（按动效自己的长度放在片段开头）`}
            name={item.name}
            onDragStart={(event) => writeMotionDrag(event.dataTransfer, item.id)}
            onDoubleClick={() => report(addMotionToScene3d(timelineId, item.id, CENTER))}
          >
            <MotionThumb id={item.id} aspect={aspect} rev={customRev} />
          </Card>
        ))}
      </div>
    ) : (
      <div className="s3d-empty-hint">{q ? '没有匹配的动效' : '还没有动效：在菜单栏「动效设计」或「手绘动画」里做好、存成动效，就会出现在这里'}</div>
    )
  } else if (tab === 'sticker') {
    body = stickers.length ? (
      <div className="s3d-asset-grid">
        {stickers.slice(0, MAX_CARDS).map((item) => (
          <Card
            key={item.id}
            title={`${item.name}\n${HOW}\n（按贴纸自己的长度放在片段开头）`}
            name={item.name}
            onDragStart={(event) => writeStickerDrag(event.dataTransfer, item.id)}
            onDoubleClick={() => report(addStickerToScene3d(timelineId, item.id, CENTER))}
          >
            <StickerThumb id={item.id} rev={customRev} />
          </Card>
        ))}
      </div>
    ) : (
      <div className="s3d-empty-hint">{q ? '没有匹配的贴纸' : '还没有贴纸：在菜单栏「动效设计」里做好、存成贴纸，就会出现在这里'}</div>
    )
  } else if (tab === 'model') {
    body = <ModelPanel />
  } else {
    body = texts.length ? (
      <div className="s3d-asset-grid">
        {texts.map((preset) => (
          <Card
            key={preset.id}
            title={`${preset.name}\n${HOW}\n放进来以后在右边节点属性里改文字、字体和颜色`}
            name={preset.name}
            onDragStart={(event) => writeS3dTextDrag(event.dataTransfer, preset.id)}
            onDoubleClick={() => report(addTextToScene3d(timelineId, preset, CENTER))}
          >
            <TextThumb preset={preset} />
          </Card>
        ))}
      </div>
    ) : (
      <div className="s3d-empty-hint">没有匹配的文字预设</div>
    )
  }

  const placeholder = tab === 'motion' ? '搜索动效' : tab === 'sticker' ? '搜索贴纸' : tab === 'model' ? '' : '搜索文字预设'
  return (
    <section className="s3d-panel s3d-library">
      <header className="s3d-panel-head">
        <span className="s3d-panel-title">素材库</span>
      </header>
      <div className="s3d-lib-tabs" role="tablist">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`s3d-lib-tab${tab === item.id ? ' on' : ''}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {tab === 'media' ? (
        <MediaTab timelineId={timelineId} />
      ) : tab === 'external' ? (
        <ExternalTab timelineId={timelineId} />
      ) : (
        <div className="s3d-library-body">
          {tab === 'model' ? null : <input className="s3d-search" placeholder={placeholder} value={query} onChange={(event) => setQuery(event.target.value)} />}
          {body}
          <div className="s3d-library-hint">
            <span>拖进 3D 视口：在落点放一张平面</span>
            <span>拖进节点区：只加一个节点</span>
          </div>
        </div>
      )}
    </section>
  )
}
