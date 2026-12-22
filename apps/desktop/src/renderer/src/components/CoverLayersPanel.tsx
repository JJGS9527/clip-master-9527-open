import { useState, type DragEvent, type ReactElement } from 'react'
import { COVER_KIND_LABEL, type CoverLayerKind } from '../lib/coverDraw'
import { openCoverMatte } from '../lib/coverMatte'
import { coverLayerCutoutable } from '../lib/coverTemplates'
import { useEditor } from '../store'
import { useCover } from '../store/coverStore'
import { ColorInput } from './ColorInput'
import { CoverLayerProps } from './CoverLayerProps'

const KIND_ICON: Record<CoverLayerKind, string> = {
  sticker: '★',
  motion: '✦',
  image: '🖼',
  text: 'T',
  shape: '▭',
  brush: '✎'
}

const LAYER_DND = 'text/kb-cover-layer'

/** 背景（底色 / 底图）的属性：选中「背景」那一行时显示 */
function BackgroundProps({ canvasW, canvasH }: { canvasW: number; canvasH: number }): ReactElement {
  const bgColor = useCover((state) => state.bgColor)
  const bgSrc = useCover((state) => state.bgSrc)
  const bgDataUrl = useCover((state) => state.bgDataUrl)
  const bgFit = useCover((state) => state.bgFit)
  const setBackground = useCover((state) => state.setBackground)
  const addLayer = useCover((state) => state.addLayer)
  const setStatus = useEditor((state) => state.setStatus)
  const hasImage = Boolean(bgSrc || bgDataUrl)
  return (
    <div className="cover-props">
      <div className="cover-props__group">
        <label className="cover-prop">
          <span>底色</span>
          <ColorInput value={bgColor} onChange={(color) => setBackground({ color })} />
        </label>
        {hasImage ? (
          <label className="cover-prop">
            <span>底图铺法</span>
            <select value={bgFit} onChange={(event) => setBackground({ fit: event.target.value === 'contain' ? 'contain' : 'cover' })}>
              <option value="cover">铺满裁切</option>
              <option value="contain">完整显示（露出底色）</option>
            </select>
          </label>
        ) : (
          <p className="cover-props__hint">还没有底图。用下方「取帧」或「导入图片」设一张，也可以把素材拖到画布上。</p>
        )}
        {hasImage ? (
          <div className="cover-props__actions">
            <button
              type="button"
              className="sub-mini"
              title="把底图变成一个可以移动、缩放、调透明度的图片图层"
              onClick={() => {
                const src = bgSrc || bgDataUrl
                setBackground({ src: '' })
                addLayer({ kind: 'image', src, x: 0.5, y: 0.5, w: 1, h: 1, fit: bgFit, name: '原底图' }, { index: 0 })
              }}
            >
              底图转为图层
            </button>
            <button
              type="button"
              className="sub-mini"
              disabled={!bgSrc || !coverLayerCutoutable({ src: bgSrc })}
              title={
                bgSrc && coverLayerCutoutable({ src: bgSrc })
                  ? '打开抠像窗口（AI 点选或套索 / 魔棒 / 画笔手动圈）：抠掉底图里不要的部分，透明的地方露出底色'
                  : '底图是预设里的示意图，先换成自己的照片再抠'
              }
              onClick={() => {
                const message = openCoverMatte({ kind: 'bg' })
                if (message) setStatus(message)
              }}
            >
              抠像…
            </button>
            <button type="button" className="sub-mini" onClick={() => setBackground({ src: '' })}>
              清除底图
            </button>
          </div>
        ) : null}
        <p className="cover-props__hint">
          画布 {canvasW}×{canvasH}。长度类数值（字号、描边、圆角）以短边 1080 为基准。
        </p>
      </div>
    </div>
  )
}

/**
 * 「提示词」页：给这张排版配一段文字提示词（纯文本）。
 *
 * 随工程保存；底栏「导出」时在图片旁边写一份同名 .txt。
 * 按键不会触发封面快捷键（面板根节点跳过输入框），Ctrl+Z 是输入框自己的撤销。
 */
function CoverPromptPane(): ReactElement {
  const prompt = useCover((state) => state.prompt)
  const setPrompt = useCover((state) => state.setPrompt)
  const setStatus = useEditor((state) => state.setStatus)
  const chars = prompt.trim().length
  return (
    <div className="cover-prompt">
      <textarea
        className="cover-prompt__input"
        value={prompt}
        spellCheck={false}
        placeholder={'写这张排版的提示词：主体、构图、文字位置、配色、风格……\n\n导出封面时会在图片旁边另存一份同名 .txt'}
        aria-label="排版提示词"
        onChange={(event) => setPrompt(event.target.value)}
      />
      <div className="cover-prompt__foot">
        <em>{chars ? `${prompt.length} 字 · 导出时附带 .txt` : '空：导出时不写 .txt'}</em>
        <span className="cover-side__gap" />
        <button
          type="button"
          className="sub-mini"
          disabled={!chars}
          title="复制提示词到剪贴板"
          onClick={() => {
            void navigator.clipboard.writeText(prompt).then(
              () => setStatus('已复制封面提示词'),
              () => setStatus('复制失败：剪贴板不可用')
            )
          }}
        >
          复制
        </button>
        <button
          type="button"
          className="sub-mini"
          disabled={!prompt}
          title="清空提示词（在输入框里 Ctrl+Z 可找回）"
          onClick={() => setPrompt('')}
        >
          清空
        </button>
      </div>
    </div>
  )
}

type SideTab = 'layers' | 'prompt'

/**
 * 图像编辑模式右侧：图层列表（上 = 最上层）+ 选中图层的属性；顶上可切到「提示词」页。
 *
 * 列表里可以拖动排序；眼睛 = 显示 / 隐藏，锁 = 锁定（画布上点不中）。
 */
export function CoverLayersPanel({ canvasW, canvasH }: { canvasW: number; canvasH: number }): ReactElement {
  const [tab, setTab] = useState<SideTab>('layers')
  const hasPrompt = useCover((state) => state.prompt.trim().length > 0)
  const focusTextKey = useCover((state) => state.focusTextKey)
  // 画布上新建 / 双击了文字：属性面板要聚焦文字输入框，人在「提示词」页时先切回图层页。
  // 在渲染期间切（不用 effect）：子组件的聚焦 effect 先于父组件跑，等 effect 切过来时输入框还是隐藏的
  if (focusTextKey && tab !== 'layers') setTab('layers')
  const layers = useCover((state) => state.layers)
  const selectedKey = useCover((state) => state.selectedKey)
  const bgColor = useCover((state) => state.bgColor)
  const bgSrc = useCover((state) => state.bgSrc)
  const select = useCover((state) => state.select)
  const updateLayer = useCover((state) => state.updateLayer)
  const reorder = useCover((state) => state.reorder)
  const duplicate = useCover((state) => state.duplicate)
  const remove = useCover((state) => state.remove)
  const [dropKey, setDropKey] = useState<string | null>(null)
  const selected = layers.find((layer) => layer.key === selectedKey) ?? null

  const onDrop = (event: DragEvent<HTMLLIElement>, targetKey: string): void => {
    const key = event.dataTransfer.getData(LAYER_DND)
    setDropKey(null)
    if (!key || key === targetKey) return
    event.preventDefault()
    const index = layers.findIndex((layer) => layer.key === targetKey)
    if (index >= 0) reorder(key, index)
  }

  return (
    <aside className="cover-side" aria-label="封面图层">
      <div className="cover-side__head">
        <div className="cover-side__tabs" role="tablist" aria-label="图层 / 提示词">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'layers'}
            className={`cover-side__tab${tab === 'layers' ? ' is-on' : ''}`}
            onClick={() => setTab('layers')}
          >
            图层<em>{layers.length}</em>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'prompt'}
            className={`cover-side__tab${tab === 'prompt' ? ' is-on' : ''}`}
            title="排版提示词：导出封面时一起存成同名 .txt"
            onClick={() => setTab('prompt')}
          >
            提示词{hasPrompt ? <i className="cover-side__dot" aria-label="已填写" /> : null}
          </button>
        </div>
        <span className="cover-side__gap" />
        {tab === 'layers' ? (
          <>
            <button type="button" className="sub-mini" disabled={!selected} title="上移一层" onClick={() => selected && reorder(selected.key, 'up')}>
              ↑
            </button>
            <button type="button" className="sub-mini" disabled={!selected} title="下移一层" onClick={() => selected && reorder(selected.key, 'down')}>
              ↓
            </button>
            <button type="button" className="sub-mini" disabled={!selected} title="复制（Ctrl+D）" onClick={() => selected && duplicate(selected.key)}>
              复制
            </button>
            <button type="button" className="sub-mini" disabled={!selected} title="删除（Delete）" onClick={() => selected && remove(selected.key)}>
              删除
            </button>
          </>
        ) : null}
      </div>
      {tab === 'prompt' ? <CoverPromptPane /> : null}
      <ul hidden={tab !== 'layers'} className="cover-layers" role="listbox" aria-label="图层列表（上面的在最上层）">
        {[...layers].reverse().map((layer) => (
          <li
            key={layer.key}
            role="option"
            aria-selected={layer.key === selectedKey}
            tabIndex={0}
            draggable
            className={[
              layer.key === selectedKey ? 'is-on' : '',
              layer.visible === false ? 'is-hidden' : '',
              dropKey === layer.key ? 'is-drop' : ''
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={() => select(layer.key)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                // 不冒泡：空格在全局是「播放 / 暂停」
                event.stopPropagation()
                select(layer.key)
              }
            }}
            onDragStart={(event) => {
              event.dataTransfer.setData(LAYER_DND, layer.key)
              event.dataTransfer.effectAllowed = 'move'
            }}
            onDragOver={(event) => {
              if (!Array.from(event.dataTransfer.types).includes(LAYER_DND)) return
              event.preventDefault()
              if (dropKey !== layer.key) setDropKey(layer.key)
            }}
            onDragLeave={() => setDropKey(null)}
            onDrop={(event) => onDrop(event, layer.key)}
          >
            <button
              type="button"
              className="cover-layers__icon"
              title={layer.visible === false ? '显示' : '隐藏'}
              aria-label={layer.visible === false ? '显示图层' : '隐藏图层'}
              onClick={(event) => {
                event.stopPropagation()
                updateLayer(layer.key, { visible: layer.visible === false })
              }}
            >
              {layer.visible === false ? '◌' : '👁'}
            </button>
            <span className="cover-layers__kind" title={COVER_KIND_LABEL[layer.kind]}>
              {KIND_ICON[layer.kind]}
            </span>
            <span className="cover-layers__name">{layer.name || COVER_KIND_LABEL[layer.kind]}</span>
            <button
              type="button"
              className={`cover-layers__icon${layer.locked ? ' is-locked' : ''}`}
              title={layer.locked ? '解锁' : '锁定（画布上点不中、拖不动）'}
              aria-label={layer.locked ? '解锁图层' : '锁定图层'}
              onClick={(event) => {
                event.stopPropagation()
                updateLayer(layer.key, { locked: !layer.locked })
              }}
            >
              {layer.locked ? '🔒' : '🔓'}
            </button>
          </li>
        ))}
        <li
          role="option"
          aria-selected={!selected}
          tabIndex={0}
          className={`cover-layers__bg${!selected ? ' is-on' : ''}`}
          onClick={() => select(null)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              event.stopPropagation()
              select(null)
            }
          }}
        >
          <span className="cover-layers__swatch" style={{ background: bgColor }} />
          <span className="cover-layers__name">背景{bgSrc ? '（有底图）' : ''}</span>
        </li>
      </ul>
      <div hidden={tab !== 'layers'} className="cover-side__props">
        {selected ? (
          <CoverLayerProps layer={selected} canvasW={canvasW} canvasH={canvasH} />
        ) : (
          <BackgroundProps canvasW={canvasW} canvasH={canvasH} />
        )}
      </div>
    </aside>
  )
}
