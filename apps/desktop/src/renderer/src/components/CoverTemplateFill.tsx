/**
 * 封面窗口右侧的「模板填空」：套用封面模板后自动打开，列出这张封面里能换的图（底图 + 图片图层）和能改的字。
 *
 * 换图三种来源：选文件 / 素材库 / 当前画面（按底栏选的取帧来源）。也可以把图片、素材直接拖到某一格上。
 * 换图时框不动（位置、大小、旋转、圆角、描边都留着），新图铺满框，取景在图层属性里调。
 */
import { useMemo, useState, type DragEvent, type ReactElement } from 'react'
import type { CoverSpec } from '../lib/coverDraw'
import { coverSourceFromPath, type CoverFrameSource } from '../lib/coverFrames'
import { openCoverMatte } from '../lib/coverMatte'
import {
  coverLayerCutoutable,
  coverSlotCutoutMode,
  coverSlots,
  cutoutCoverLayer,
  replaceCoverImage,
  replaceCoverImageFromAsset,
  replaceCoverImageFromFile,
  replaceCoverImageFromFrame
} from '../lib/coverTemplates'

/** 这一格抠什么（和 AI 的 cutout 同一条规则，见 coverTemplates.coverSlotCutoutMode） */
const cutoutModeOf = coverSlotCutoutMode
import { droppedFilePaths, readAssetId } from '../lib/dnd'
import { grantMedia } from '../lib/mediaGrant'
import { uiFail } from '../lib/uiLog'
import { useEditor } from '../store'
import { useCover } from '../store/coverStore'

function SlotThumb({ src }: { src: string }): ReactElement {
  const [failed, setFailed] = useState(false)
  const url = !src ? '' : /^(data|blob|https?):/i.test(src) ? src : window.desktop.toMediaUrl(src)
  if (!url || failed) return <div className="cover-fill__thumb cover-fill__thumb--empty">缺图</div>
  // crossOrigin 和封面图片缓存保持一致：混用两种加载方式会让后面的 CORS 请求拿到不透明的缓存响应
  return <img className="cover-fill__thumb" src={url} alt="" crossOrigin="anonymous" onError={() => setFailed(true)} />
}

export function CoverTemplateFill({ frameSource, frameLabel }: { frameSource: CoverFrameSource; frameLabel: string }): ReactElement {
  const fill = useCover((state) => state.templateFill)
  const setTemplateFill = useCover((state) => state.setTemplateFill)
  const layers = useCover((state) => state.layers)
  const bgSrc = useCover((state) => state.bgSrc)
  const bgDataUrl = useCover((state) => state.bgDataUrl)
  const selectedKey = useCover((state) => state.selectedKey)
  const select = useCover((state) => state.select)
  const updateLayer = useCover((state) => state.updateLayer)
  const assets = useEditor((state) => state.project.assets)
  const setStatus = useEditor((state) => state.setStatus)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [dropKey, setDropKey] = useState<string | null>(null)

  const { images, texts } = useMemo(
    () => coverSlots({ aspect: 'auto', bgColor: '', bgSrc, bgDataUrl, layers } as CoverSpec),
    [bgDataUrl, bgSrc, layers]
  )
  const library = useMemo(() => assets.filter((asset) => asset.kind === 'image' || asset.kind === 'video'), [assets])

  const run = (key: string, job: () => Promise<string>): void => {
    if (busyKey) return
    setBusyKey(key)
    void job()
      .then((message) => {
        if (message) setStatus(message)
      })
      .catch((error: unknown) => setStatus(uiFail('cover', '换图失败', error)))
      .finally(() => setBusyKey(null))
  }

  const dropOn = (event: DragEvent<HTMLDivElement>, key: string): void => {
    event.preventDefault()
    event.stopPropagation()
    setDropKey(null)
    const assetId = readAssetId(event.dataTransfer)
    if (assetId) {
      run(key, () => replaceCoverImageFromAsset(key, assetId))
      return
    }
    const path = droppedFilePaths(event.dataTransfer)[0]
    if (!path) return
    run(key, async () => {
      // 资源管理器拖进来的文件不在可读目录里，先放行这一个文件
      await grantMedia([path])
      return replaceCoverImage(key, await coverSourceFromPath(path))
    })
  }

  return (
    <aside className="cover-side cover-fill" aria-label="模板填空">
      <div className="cover-side__head">
        <strong>模板填空</strong>
        {fill?.name ? <em title={fill.name}>{fill.name}</em> : null}
        <span className="cover-side__gap" />
        <button type="button" className="cover-layers__icon" title="收起（底栏「填空」可以再打开）" aria-label="收起模板填空" onClick={() => setTemplateFill(null)}>
          ×
        </button>
      </div>
      <div className="cover-fill__body">
        <p className="cover-props__hint">换图时框不动，新图铺满框；也可以把图片 / 素材直接拖到这里的某一格，或拖到画布上那张图上、双击那张图。</p>
        <div className="cover-fill__group">图片 {images.length ? `（${images.length}）` : ''}</div>
        {images.length === 0 ? <p className="cover-props__hint">这张封面里没有图片。</p> : null}
        {images.map((slot) => (
          <div
            key={slot.key}
            className={`cover-fill__slot${selectedKey === slot.key ? ' is-on' : ''}${dropKey === slot.key ? ' is-drop' : ''}`}
            onClick={() => (slot.key === 'background' ? select(null) : select(slot.key))}
            onDragOver={(event) => {
              event.preventDefault()
              event.dataTransfer.dropEffect = 'copy'
              if (dropKey !== slot.key) setDropKey(slot.key)
            }}
            onDragLeave={() => setDropKey(null)}
            onDrop={(event) => dropOn(event, slot.key)}
          >
            <SlotThumb src={slot.src} />
            <div className="cover-fill__meta">
              <span className="cover-fill__name" title={slot.label}>
                {slot.label}
              </span>
              <div className="cover-fill__actions">
                <button type="button" className="sub-mini" disabled={Boolean(busyKey)} onClick={() => run(slot.key, () => replaceCoverImageFromFile(slot.key))}>
                  {busyKey === slot.key ? '…' : '换图'}
                </button>
                <button
                  type="button"
                  className="sub-mini"
                  disabled={Boolean(busyKey)}
                  title={`用当前画面替换（${frameLabel}，底栏可以换取帧来源）`}
                  onClick={() => run(slot.key, () => replaceCoverImageFromFrame(slot.key, frameSource))}
                >
                  当前画面
                </button>
                {slot.layer ? (
                  <button
                    type="button"
                    className="sub-mini"
                    disabled={Boolean(busyKey) || !coverLayerCutoutable(slot.layer)}
                    title={
                      coverLayerCutoutable(slot.layer)
                        ? `${cutoutModeOf(slot.label) === 'object' ? '抠出主体' : '抠出人像'}，框不动、背景变透明（模型在 设置 → AI 抠像 下载；第一次要加载几秒）`
                        : '先换成自己的照片再抠（预设里的示意图不能抠）'
                    }
                    onClick={() => {
                      const key = slot.key
                      const mode = cutoutModeOf(slot.label)
                      setStatus(mode === 'object' ? '正在抠主体…' : '正在抠人像…')
                      run(key, () => cutoutCoverLayer(key, mode))
                    }}
                  >
                    抠图
                  </button>
                ) : null}
                <button
                  type="button"
                  className="sub-mini"
                  disabled={Boolean(busyKey) || !slot.src || !coverLayerCutoutable({ src: slot.src })}
                  title={
                    slot.src && coverLayerCutoutable({ src: slot.src })
                      ? '抠像窗口：AI 点选 / 框选主体，或者用套索、矩形、魔棒、画笔手动圈（不用下载模型），羽化、收缩边缘'
                      : '先换成自己的照片再抠（预设里的示意图不能抠）'
                  }
                  onClick={() => {
                    const message = openCoverMatte(slot.key === 'background' ? { kind: 'bg' } : { kind: 'layer', key: slot.key })
                    if (message) setStatus(message)
                  }}
                >
                  抠像…
                </button>
                <select
                  className="sub-select"
                  value=""
                  disabled={Boolean(busyKey) || library.length === 0}
                  title={library.length ? '用素材库里的图片 / 视频（取一帧）替换' : '素材库里还没有图片或视频'}
                  aria-label={`从素材库给「${slot.label}」换图`}
                  onChange={(event) => {
                    const id = event.target.value
                    if (id) run(slot.key, () => replaceCoverImageFromAsset(slot.key, id))
                  }}
                >
                  <option value="">素材库…</option>
                  {library.map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {asset.kind === 'video' ? '🎞 ' : '🖼 '}
                      {asset.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        ))}
        <div className="cover-fill__group">文字 {texts.length ? `（${texts.length}）` : ''}</div>
        {texts.length === 0 ? <p className="cover-props__hint">这张封面里没有文字。</p> : null}
        {texts.map((slot) => (
          <label key={slot.key} className={`cover-fill__text${selectedKey === slot.key ? ' is-on' : ''}`}>
            <span>{slot.label}</span>
            <textarea
              value={slot.layer.text}
              rows={Math.min(4, Math.max(1, slot.layer.text.split('\n').length))}
              onFocus={() => select(slot.key)}
              onChange={(event) => updateLayer(slot.key, { text: event.target.value })}
            />
          </label>
        ))}
      </div>
    </aside>
  )
}
