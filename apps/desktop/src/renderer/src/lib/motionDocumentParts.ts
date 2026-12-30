import type { MotionDoc, MotionDocLayer, MotionValues } from '@kb/preview-engine'

type Wrap = (layer: MotionDocLayer) => MotionDocLayer
const names: Record<string,string> = {
  text: '文字', shape: '图形', image: '图片', rect: '矩形', circle: '圆形', line: '线条',
  particles: '粒子', burst: '放射点缀', background: '背景', path: '路径', group: '组合'
}

/** Separate authored layers while preserving their original nested transforms.
 * The numeric index is part of both the random seed and the stagger delay.
 * Keeping empty invisible siblings preserves centre/end stagger timing, too. */
export function motionDocumentParts(source: MotionDoc, params: MotionValues) {
  const result: {index:number; label:string; doc:MotionDoc}[] = []
  const defaults = new Map(source.params.map(p => [p.key, p.default]))
  function walk(layer:MotionDocLayer, index:number, wrap:Wrap):void {
    const children = layer.children
    if (layer.type === 'group' && children?.length) {
      children.forEach((child, slot) => walk(child, index, selected => wrap({
        ...layer,
        children: children.map((_, i):MotionDocLayer => i === slot ? selected : {type:'group', props:{visible:false}})
      })))
      return
    }
    const root = wrap(layer)
    const text = layer.props?.text
    const field = text && typeof text === 'object' && 'param' in text ? String(text.param) : ''
    const value = field ? params[field] ?? defaults.get(field) : text
    const label = layer.id || (typeof value === 'string' && value.trim()) ||
      (names[layer.type] ?? layer.type) + ' ' + (result.length + 1)
    // Shared animation and layout parameters still affect this child. Hide
    // unused text bindings so two adjacent labels cannot be edited by mistake.
    const encoded = JSON.stringify(root)
    const bindings = source.params.filter(p => p.type !== 'text' || encoded.includes(JSON.stringify(p.key)))
    result.push({index, label, doc:{...source, params:bindings, layers:[root], sounds:undefined}})
  }
  source.layers.forEach((layer, index) => walk(layer, index, child => child))
  return result
}
