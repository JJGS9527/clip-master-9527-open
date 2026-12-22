import { fontOptions } from '@kb/preview-engine'
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import {
  COVER_BLENDS,
  COVER_KIND_LABEL,
  COVER_SHAPE_LABEL,
  coverFreezeOf,
  coverImage,
  coverLayerBox,
  type CoverAssetLayer,
  type CoverBlend,
  type CoverBrushLayer,
  type CoverImageLayer,
  type CoverShapeLayer,
  type CoverSpecLayer,
  type CoverTextLayer
} from '../lib/coverDraw'
import { openCoverMatte } from '../lib/coverMatte'
import { useInstalledFontsRev } from '../lib/fontInstall'
import { coverLayerCutoutable, cutoutCoverLayer, replaceCoverImageFromFile } from '../lib/coverTemplates'
import { uiFail } from '../lib/uiLog'
import { useEditor } from '../store'
import { useCover } from '../store/coverStore'
import { ColorInput } from './ColorInput'

/**
 * 封面图层属性（图片 / 文字 / 形状 / 画笔 + 所有图层通用的名称、不透明度、混合、显示、锁定）。
 *
 * 封面窗口的图像编辑模式右侧、以及右边「属性」面板里共用这一份。
 * 贴纸 / 动效的样式参数仍由「属性」面板那套参数控件负责，这里只给它们通用项。
 *
 * 长度类数值都是「以短边 1080 为基准的像素」（见 coverDraw 的说明），界面上直接显示这个数。
 */

function hexOr(value: string | undefined, fallback: string): string {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback
}

function Row({ label, title, children }: { label: string; title?: string; children: ReactNode }): ReactElement {
  return (
    <label className="cover-prop" title={title}>
      <span>{label}</span>
      {children}
    </label>
  )
}

function Range({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  title,
  onChange
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  title?: string
  onChange: (value: number) => void
}): ReactElement {
  const shown = Number.isFinite(value) ? value : min
  return (
    <Row label={label} title={title}>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.max(min, Math.min(max, shown))}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <input
        className="cover-prop__num"
        type="number"
        min={min}
        max={max}
        step={step}
        value={Math.round(shown / step) * step}
        onChange={(event) => {
          const next = Number(event.target.value)
          if (Number.isFinite(next)) onChange(Math.max(min, Math.min(max, next)))
        }}
      />
      {unit ? <em>{unit}</em> : null}
    </Row>
  )
}

/** 颜色。optional=true 时多一个勾选框：不勾 = 不画这一层（描边、底板、渐变） */
function Color({
  label,
  value,
  fallback,
  optional,
  title,
  onChange
}: {
  label: string
  value: string | undefined
  fallback: string
  optional?: boolean
  title?: string
  onChange: (value: string | undefined) => void
}): ReactElement {
  const on = Boolean(value)
  return (
    <Row label={label} title={title}>
      {optional ? (
        <input
          type="checkbox"
          checked={on}
          aria-label={`${label}开关`}
          onChange={(event) => onChange(event.target.checked ? hexOr(value, fallback) : '')}
        />
      ) : null}
      <ColorInput value={hexOr(value, fallback)} disabled={optional && !on} onChange={onChange} />
    </Row>
  )
}

function Select<T extends string>({
  label,
  value,
  options,
  onChange
}: {
  label: string
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (value: T) => void
}): ReactElement {
  return (
    <Row label={label}>
      <select value={value} onChange={(event) => onChange(event.target.value as T)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Row>
  )
}

/** 所有图层通用：名称、显示、锁定、不透明度、混合模式 */
export function CoverCommonProps({ layer }: { layer: CoverSpecLayer }): ReactElement {
  const update = useCover((state) => state.updateLayer)
  return (
    <div className="cover-props__group">
      <Row label="名称">
        <input
          type="text"
          value={layer.name ?? ''}
          placeholder={COVER_KIND_LABEL[layer.kind]}
          onChange={(event) => update(layer.key, { name: event.target.value })}
        />
      </Row>
      <div className="cover-prop cover-prop--checks">
        <label>
          <input
            type="checkbox"
            checked={layer.visible !== false}
            onChange={(event) => update(layer.key, { visible: event.target.checked })}
          />
          显示
        </label>
        <label title="锁定后在画布上点不中、拖不动，防止误移（这里仍能改属性）">
          <input
            type="checkbox"
            checked={Boolean(layer.locked)}
            onChange={(event) => update(layer.key, { locked: event.target.checked })}
          />
          锁定
        </label>
      </div>
      <Range
        label="不透明度"
        value={Math.round((layer.opacity ?? 1) * 100)}
        min={0}
        max={100}
        unit="%"
        onChange={(value) => update(layer.key, { opacity: value / 100 })}
      />
      <Select<CoverBlend>
        label="混合"
        value={layer.blend ?? 'normal'}
        options={COVER_BLENDS.map((item) => ({ value: item.id, label: item.label }))}
        onChange={(value) => update(layer.key, { blend: value })}
      />
    </div>
  )
}

function ImageProps({ layer, canvasW, canvasH }: { layer: CoverImageLayer; canvasW: number; canvasH: number }): ReactElement {
  const update = useCover((state) => state.updateLayer)
  const setStatus = useEditor((state) => state.setStatus)
  const setBackground = useCover((state) => state.setBackground)
  const remove = useCover((state) => state.remove)
  const resetAspect = (): void => {
    const image = coverImage(layer.src)
    if (!image) return
    const aspect = image.naturalWidth / Math.max(1, image.naturalHeight)
    // 保持宽度，按图片原比例重算高度（画布比例坐标下要换算一次）
    update(layer.key, { h: (layer.w * canvasW) / aspect / canvasH })
  }
  const replace = async (): Promise<void> => {
    // 框不动、取景回到居中（和「模板填空」、画布双击换图同一条路）
    const message = await replaceCoverImageFromFile(layer.key)
    if (message) setStatus(message)
  }
  const [cutting, setCutting] = useState(false)
  const cutout = (mode: 'person' | 'object'): void => {
    if (cutting) return
    setCutting(true)
    setStatus(mode === 'person' ? '正在抠人像…' : '正在抠主体…')
    void cutoutCoverLayer(layer.key, mode)
      .then((message) => setStatus(message))
      .catch((error: unknown) => setStatus(uiFail('cover', '封面抠图失败', error)))
      .finally(() => setCutting(false))
  }
  const canCut = coverLayerCutoutable(layer)
  const cover = (layer.fit ?? 'cover') === 'cover'
  const framed = (layer.focusX ?? 0.5) !== 0.5 || (layer.focusY ?? 0.5) !== 0.5 || (layer.zoom ?? 1) !== 1
  return (
    <div className="cover-props__group">
      <Select<'cover' | 'contain' | 'stretch'>
        label="铺法"
        value={layer.fit ?? 'cover'}
        options={[
          { value: 'cover', label: '铺满裁切' },
          { value: 'contain', label: '完整显示' },
          { value: 'stretch', label: '拉伸' }
        ]}
        onChange={(value) => update(layer.key, { fit: value })}
      />
      {cover ? (
        <>
          <Range
            label="取景左右"
            title="框里露出图片的哪一部分：0 = 最左边，50 = 居中，100 = 最右边（换了图把人脸摆进框里用它）"
            value={Math.round((layer.focusX ?? 0.5) * 100)}
            min={0}
            max={100}
            unit="%"
            onChange={(value) => update(layer.key, { focusX: value / 100 })}
          />
          <Range
            label="取景上下"
            title="0 = 最上面，50 = 居中，100 = 最下面"
            value={Math.round((layer.focusY ?? 0.5) * 100)}
            min={0}
            max={100}
            unit="%"
            onChange={(value) => update(layer.key, { focusY: value / 100 })}
          />
          <Range
            label="放大"
            title="在铺满框的基础上再放大（100% = 刚好铺满）"
            value={Math.round((layer.zoom ?? 1) * 100)}
            min={100}
            max={400}
            unit="%"
            onChange={(value) => update(layer.key, { zoom: value / 100 })}
          />
          {framed ? (
            <div className="cover-props__actions">
              <button type="button" className="sub-mini" onClick={() => update(layer.key, { focusX: 0.5, focusY: 0.5, zoom: 1 })}>
                取景复位
              </button>
            </div>
          ) : null}
        </>
      ) : null}
      <Range label="宽" value={Math.round(layer.w * 100)} min={1} max={300} unit="%" onChange={(value) => update(layer.key, { w: value / 100 })} />
      <Range label="高" value={Math.round(layer.h * 100)} min={1} max={300} unit="%" onChange={(value) => update(layer.key, { h: value / 100 })} />
      <Range label="旋转" value={Math.round(layer.rotate ?? 0)} min={-180} max={180} unit="°" onChange={(value) => update(layer.key, { rotate: value })} />
      <Range label="圆角" value={layer.radius ?? 0} min={0} max={400} onChange={(value) => update(layer.key, { radius: value })} />
      <Color label="描边" value={layer.stroke} fallback="#ffffff" optional onChange={(value) => update(layer.key, { stroke: value })} />
      {layer.stroke ? (
        <Range label="描边宽" value={layer.strokeWidth ?? 8} min={0} max={80} onChange={(value) => update(layer.key, { strokeWidth: value })} />
      ) : null}
      <Color
        label="贴纸白边"
        value={layer.edge}
        fallback="#ffffff"
        optional
        title="沿着图里不透明的轮廓包一圈边：抠好的透明人像 / 物件像剪下来的贴纸，普通照片是一圈圆角相纸边"
        onChange={(value) => update(layer.key, { edge: value || undefined, ...(value && !layer.edgeWidth ? { edgeWidth: 14 } : {}) })}
      />
      {layer.edge ? (
        <Range label="白边宽" value={layer.edgeWidth ?? 14} min={0} max={80} onChange={(value) => update(layer.key, { edgeWidth: value })} />
      ) : null}
      <Range label="投影" value={layer.shadow ?? 0} min={0} max={120} onChange={(value) => update(layer.key, { shadow: value })} />
      <div className="cover-prop cover-prop--checks">
        <label>
          <input type="checkbox" checked={Boolean(layer.flipX)} onChange={(event) => update(layer.key, { flipX: event.target.checked })} />
          水平翻转
        </label>
        <label title="纹理、插画这类装饰图：「模板填空」里不列出来，不算要换的图">
          <input type="checkbox" checked={Boolean(layer.deco)} onChange={(event) => update(layer.key, { deco: event.target.checked })} />
          装饰图
        </label>
      </div>
      <div className="cover-props__actions">
        <button type="button" className="sub-mini" onClick={resetAspect} title="保持宽度，按图片原比例重算高度">
          按原比例
        </button>
        <button type="button" className="sub-mini" onClick={() => void replace()}>
          换图…
        </button>
        <button
          type="button"
          className="sub-mini"
          disabled={cutting || !canCut}
          title={canCut ? '抠出人像，背景变透明（框不动；模型在 设置 → AI 抠像 下载，第一次要加载几秒）' : '先换成自己的照片再抠'}
          onClick={() => cutout('person')}
        >
          {cutting ? '抠图中…' : '抠人像'}
        </button>
        <button
          type="button"
          className="sub-mini"
          disabled={cutting || !canCut}
          title={canCut ? '抠出画面主体（物件、美食、宠物），背景变透明' : '先换成自己的照片再抠'}
          onClick={() => cutout('object')}
        >
          抠主体
        </button>
        <button
          type="button"
          className="sub-mini"
          disabled={cutting || !canCut}
          title={
            canCut
              ? '打开抠像窗口：AI 点选 / 框选主体（SAM 2.1），或者用套索、矩形、椭圆、魔棒、画笔手动圈（不用模型）；羽化、收缩边缘'
              : '先换成自己的照片再抠'
          }
          onClick={() => {
            const message = openCoverMatte({ kind: 'layer', key: layer.key })
            if (message) setStatus(message)
          }}
        >
          抠像…
        </button>
        <button
          type="button"
          className="sub-mini"
          title="把这张图设为封面底图，并删掉这个图层"
          onClick={() => {
            setBackground({ src: layer.src })
            remove(layer.key)
          }}
        >
          设为底图
        </button>
      </div>
    </div>
  )
}

/** 投影 / 发光（文字、形状共用）：模糊、颜色、偏移。偏移不写时引擎按模糊半径往下偏一点 */
function ShadowProps({
  layer,
  update,
  max
}: {
  layer: CoverTextLayer | CoverShapeLayer
  update: (key: string, patch: Record<string, unknown>) => void
  max: number
}): ReactElement {
  const blur = layer.shadow ?? 0
  const offset = layer.shadowX !== undefined || layer.shadowY !== undefined
  return (
    <>
      <Range label="投影" value={blur} min={0} max={max} onChange={(value) => update(layer.key, { shadow: value })} />
      {blur > 0 || offset ? (
        <>
          <Color
            label="投影色"
            value={layer.shadowColor}
            fallback="#000000"
            optional
            title="不勾 = 半透明黑；换成亮色、偏移归零就是发光"
            onChange={(value) => update(layer.key, { shadowColor: value || undefined })}
          />
          <Range
            label="投影右移"
            value={layer.shadowX ?? 0}
            min={-80}
            max={80}
            onChange={(value) => update(layer.key, { shadowX: value })}
          />
          <Range
            label="投影下移"
            title="0 = 四周均匀的发光；模糊给 0、偏移给大 = 硬投影（立体字的厚度）"
            value={layer.shadowY ?? Math.round(blur * (layer.kind === 'text' ? 0.3 : 0.25))}
            min={-80}
            max={80}
            onChange={(value) => update(layer.key, { shadowY: value })}
          />
        </>
      ) : null}
    </>
  )
}

function TextProps({
  layer,
  focusable,
  canvasW,
  canvasH
}: {
  layer: CoverTextLayer
  focusable: boolean
  canvasW: number
  canvasH: number
}): ReactElement {
  // 字体下拉的「（需下载）」标注读的是字体可用性缓存：字体注册完要跟着重画（见 useInstalledFontsRev）
  useInstalledFontsRev()
  const update = useCover((state) => state.updateLayer)
  const focusKey = useCover((state) => state.focusTextKey)
  const setFocusKey = useCover((state) => state.setFocusTextKey)
  const areaRef = useRef<HTMLTextAreaElement>(null)
  /**
   * 左 / 右对齐顺便把文字框钉在那一边（改字时那一边不动，往另一边长），居中就不钉；
   * x 跟着换算过去，画面上的位置不跳
   */
  const setAlign = (align: 'left' | 'center' | 'right'): void => {
    const box = coverLayerBox(layer, canvasW, canvasH)
    const pin = align === 'left' ? 'left' : align === 'right' ? 'right' : undefined
    const edge = pin === 'left' ? box.cx - box.hw : pin === 'right' ? box.cx + box.hw : box.cx
    update(layer.key, { align, pin, x: edge / Math.max(1, canvasW) })
  }
  const plate = layer.bgShape ?? 'rect'
  useEffect(() => {
    // 同一个图层可能同时显示在封面窗口右侧和「属性」面板里，只让其中一处接焦点
    if (!focusable || focusKey !== layer.key) return
    const area = areaRef.current
    if (area) {
      area.focus()
      area.select()
    }
    setFocusKey(null)
  }, [focusKey, focusable, layer.key, setFocusKey])
  return (
    <div className="cover-props__group">
      <label className="cover-prop cover-prop--text">
        <span>文字</span>
        <textarea
          ref={areaRef}
          rows={3}
          value={layer.text}
          onChange={(event) => update(layer.key, { text: event.target.value })}
        />
      </label>
      <Select<string>
        label="字体"
        value={layer.font ?? 'sans'}
        options={fontOptions()}
        onChange={(value) => update(layer.key, { font: value })}
      />
      <Range label="字号" value={Math.round(layer.size)} min={12} max={600} onChange={(value) => update(layer.key, { size: value })} />
      <Select<string>
        label="粗细"
        value={String(layer.weight ?? 800)}
        options={[
          { value: '400', label: '常规' },
          { value: '600', label: '中粗' },
          { value: '700', label: '粗' },
          { value: '800', label: '特粗' },
          { value: '900', label: '最粗' }
        ]}
        onChange={(value) => update(layer.key, { weight: Number(value) })}
      />
      <Color label="颜色" value={layer.color} fallback="#ffffff" onChange={(value) => update(layer.key, { color: value || '#ffffff' })} />
      <Color
        label="渐变到"
        value={layer.color2}
        fallback="#ffd84a"
        optional
        title="勾上 = 从上到下渐变到这个颜色"
        onChange={(value) => update(layer.key, { color2: value })}
      />
      <Color label="描边" value={layer.stroke} fallback="#000000" optional onChange={(value) => update(layer.key, { stroke: value })} />
      {layer.stroke ? (
        <Range label="描边宽" value={layer.strokeWidth ?? 6} min={0} max={60} onChange={(value) => update(layer.key, { strokeWidth: value })} />
      ) : null}
      <Color
        label="外描边"
        value={layer.stroke2}
        fallback="#ffffff"
        optional
        title="描边外面再包一圈（白字黑边外再加一圈白边）"
        onChange={(value) => update(layer.key, { stroke2: value, ...(value && !layer.strokeWidth2 ? { strokeWidth2: 6 } : {}) })}
      />
      {layer.stroke2 ? (
        <Range label="外描边宽" value={layer.strokeWidth2 ?? 6} min={0} max={60} onChange={(value) => update(layer.key, { strokeWidth2: value })} />
      ) : null}
      <ShadowProps layer={layer} update={update} max={80} />
      <Color label="底板" value={layer.bg} fallback="#e11d48" optional onChange={(value) => update(layer.key, { bg: value })} />
      {layer.bg ? (
        <>
          <Select<'rect' | 'brush' | 'hex'>
            label="底板形状"
            value={plate}
            options={[
              { value: 'rect', label: '圆角矩形' },
              { value: 'brush', label: '笔刷' },
              { value: 'hex', label: '六边形' }
            ]}
            onChange={(value) => update(layer.key, { bgShape: value === 'rect' ? undefined : value })}
          />
          <Range label="底板边距" value={layer.bgPad ?? 24} min={0} max={160} onChange={(value) => update(layer.key, { bgPad: value })} />
          {plate === 'brush' ? (
            <Range
              label="毛边样子"
              title="换一个数就换一种毛边"
              value={layer.bgSeed ?? 1}
              min={1}
              max={50}
              onChange={(value) => update(layer.key, { bgSeed: value })}
            />
          ) : (
            <Range label="底板圆角" value={layer.bgRadius ?? 16} min={0} max={200} onChange={(value) => update(layer.key, { bgRadius: value })} />
          )}
          {plate === 'rect' ? (
            <Range
              label="底板斜切"
              title="平行四边形底板：正 = 上边往右错"
              value={layer.bgSkew ?? 0}
              min={-45}
              max={45}
              unit="°"
              onChange={(value) => update(layer.key, { bgSkew: value })}
            />
          ) : null}
          <Color
            label="底板描边"
            value={layer.bgStroke}
            fallback="#ffffff"
            optional
            onChange={(value) => update(layer.key, { bgStroke: value, ...(value && !layer.bgStrokeWidth ? { bgStrokeWidth: 3 } : {}) })}
          />
          {layer.bgStroke ? (
            <Range label="底板描边宽" value={layer.bgStrokeWidth ?? 3} min={0} max={30} onChange={(value) => update(layer.key, { bgStrokeWidth: value })} />
          ) : null}
        </>
      ) : null}
      <Select<'left' | 'center' | 'right'>
        label="对齐"
        value={layer.align ?? 'center'}
        options={[
          { value: 'left', label: '左对齐' },
          { value: 'center', label: '居中' },
          { value: 'right', label: '右对齐' }
        ]}
        onChange={setAlign}
      />
      <Range label="行高" value={Math.round((layer.lineHeight ?? 1.2) * 100)} min={70} max={250} unit="%" onChange={(value) => update(layer.key, { lineHeight: value / 100 })} />
      <Range label="字距" value={layer.letterSpacing ?? 0} min={-20} max={120} onChange={(value) => update(layer.key, { letterSpacing: value })} />
      <Range
        label="弧形"
        title="字沿圆弧排：正数往上拱（彩虹），负数往下弯，0 = 直排。弯的时候居中排、不画底板"
        value={Math.round(layer.arc ?? 0)}
        min={-180}
        max={180}
        unit="°"
        onChange={(value) => update(layer.key, { arc: value || undefined })}
      />
      <Range label="旋转" value={Math.round(layer.rotate ?? 0)} min={-180} max={180} unit="°" onChange={(value) => update(layer.key, { rotate: value })} />
      <div className="cover-prop cover-prop--checks">
        <label>
          <input type="checkbox" checked={Boolean(layer.italic)} onChange={(event) => update(layer.key, { italic: event.target.checked })} />
          斜体
        </label>
      </div>
    </div>
  )
}

function ShapeProps({ layer }: { layer: CoverShapeLayer }): ReactElement {
  const update = useCover((state) => state.updateLayer)
  const isLine = layer.shape === 'line' || layer.shape === 'arrow'
  const isPath = layer.shape === 'path'
  return (
    <div className="cover-props__group">
      {isPath ? (
        <Row label="形状" title="预设图形（图标、笔刷、花纹）：可以改颜色、渐变、大小、旋转">
          <output className="cover-prop__static">{COVER_SHAPE_LABEL.path}（预设）</output>
        </Row>
      ) : (
        <Select<CoverShapeLayer['shape']>
          label="形状"
          value={layer.shape}
          // 预设图形要有路径数据才画得出来，不能从别的形状切过去
          options={(Object.keys(COVER_SHAPE_LABEL) as Array<CoverShapeLayer['shape']>)
            .filter((value) => value !== 'path')
            .map((value) => ({ value, label: COVER_SHAPE_LABEL[value] }))}
          onChange={(value) => update(layer.key, { shape: value })}
        />
      )}
      {isLine ? null : (
        <>
          <Color label="填充" value={layer.fill} fallback="#ffffff" optional onChange={(value) => update(layer.key, { fill: value })} />
          {layer.fill ? (
            <Color
              label="渐变到"
              value={layer.fill2}
              fallback="#000000"
              optional
              title="勾上 = 从填充色渐变到这个颜色"
              onChange={(value) => update(layer.key, { fill2: value || undefined })}
            />
          ) : null}
          {layer.fill && layer.fill2 ? (
            <>
              {layer.gradRadial ? null : (
                <Range
                  label="渐变方向"
                  title="0° = 从上到下，90° = 从左到右，-90° = 从右到左"
                  value={Math.round(layer.gradAngle ?? 0)}
                  min={-180}
                  max={180}
                  unit="°"
                  onChange={(value) => update(layer.key, { gradAngle: value })}
                />
              )}
              <div className="cover-prop cover-prop--checks">
                <label title="从中心往四周渐变">
                  <input type="checkbox" checked={Boolean(layer.gradRadial)} onChange={(event) => update(layer.key, { gradRadial: event.target.checked })} />
                  径向渐变
                </label>
              </div>
            </>
          ) : null}
        </>
      )}
      <Color label={isLine ? '颜色' : '描边'} value={layer.stroke} fallback="#ffffff" optional={!isLine} onChange={(value) => update(layer.key, { stroke: value })} />
      <Range label={isLine ? '粗细' : '描边宽'} value={layer.strokeWidth ?? 8} min={0} max={120} onChange={(value) => update(layer.key, { strokeWidth: value })} />
      {layer.shape === 'rect' ? (
        <Range label="圆角" value={layer.radius ?? 0} min={0} max={400} onChange={(value) => update(layer.key, { radius: value })} />
      ) : null}
      <ShadowProps layer={layer} update={update} max={120} />
      <Range label={isLine ? '长度' : '宽'} value={Math.round(layer.w * 100)} min={1} max={300} unit="%" onChange={(value) => update(layer.key, { w: value / 100 })} />
      {isLine ? null : (
        <Range label="高" value={Math.round(layer.h * 100)} min={1} max={300} unit="%" onChange={(value) => update(layer.key, { h: value / 100 })} />
      )}
      <Range label="旋转" value={Math.round(layer.rotate ?? 0)} min={-180} max={180} unit="°" onChange={(value) => update(layer.key, { rotate: value })} />
    </div>
  )
}

function BrushProps({ layer }: { layer: CoverBrushLayer }): ReactElement {
  const update = useCover((state) => state.updateLayer)
  return (
    <div className="cover-props__group">
      <Color label="颜色" value={layer.color} fallback="#ffffff" onChange={(value) => update(layer.key, { color: value || '#ffffff' })} />
      <Range label="笔宽" value={layer.width} min={1} max={200} onChange={(value) => update(layer.key, { width: value })} />
    </div>
  )
}

/**
 * 贴纸动画 / 动效：它们本身会动。画布上按循环播放（导出 GIF 动图就这样动），
 * 导出 PNG / JPG 取「静帧时刻」那一刻 —— 拖这个滑块时画布自动定格，所见即导出。
 */
function AssetAnimProps({ layer }: { layer: CoverAssetLayer }): ReactElement {
  const update = useCover((state) => state.updateLayer)
  const setAnimPreview = useCover((state) => state.setAnimPreview)
  return (
    <div className="cover-props__group">
      <Range
        label="静帧时刻"
        value={Math.round(coverFreezeOf(layer) * 100)}
        min={0}
        max={100}
        unit="%"
        title="导出 PNG / JPG 时取动画的哪一刻（0 = 刚开始入场，100 = 快退场）。GIF 动图按循环播放，不受这里影响"
        onChange={(value) => {
          // 调静帧时要看到那一帧：画布先停下来
          setAnimPreview(false)
          update(layer.key, { freeze: value / 100 })
        }}
      />
      <p className="cover-props__hint">
        样式参数（文字、颜色、花样）在右侧「属性」面板里调；画布上可以直接拖动、缩放、旋转。画布右上角可在「播放 / 定格」之间切换。
      </p>
    </div>
  )
}

/** 某个图层的全部属性（种类专属 + 通用） */
export function CoverLayerProps({
  layer,
  canvasW,
  canvasH,
  focusable = true
}: {
  layer: CoverSpecLayer
  canvasW: number
  canvasH: number
  /** 新建文字后要不要把焦点放到这里的文字输入框（同屏两处显示时只给一处） */
  focusable?: boolean
}): ReactElement {
  return (
    <div
      className="cover-props"
      onKeyDown={(event) => {
        // 下拉框里的按键不冒泡到全局快捷键（双保险：全局分发器现在自己也跳过 <select>，以前不跳过时 Delete 会删掉时间线上选中的片段）
        if ((event.target as HTMLElement).tagName === 'SELECT') event.stopPropagation()
      }}
    >
      {layer.kind === 'image' ? <ImageProps layer={layer} canvasW={canvasW} canvasH={canvasH} /> : null}
      {layer.kind === 'text' ? <TextProps layer={layer} focusable={focusable} canvasW={canvasW} canvasH={canvasH} /> : null}
      {layer.kind === 'shape' ? <ShapeProps layer={layer} /> : null}
      {layer.kind === 'brush' ? <BrushProps layer={layer} /> : null}
      {layer.kind === 'sticker' || layer.kind === 'motion' ? <AssetAnimProps layer={layer} /> : null}
      <CoverCommonProps layer={layer} />
    </div>
  )
}
