/**
 * 3D合成页素材库「文字」页签里的预设：拖进视口 / 节点区就是一个文字节点（参数照预设填好）。
 *
 * 参数名、取值和文字节点一样（见 scene3dGraph.ts 的 text 节点、preview-engine scene3d/evaluate.ts 的 textStyleAt）。
 * 粗细存字符串（属性面板里是下拉框）；字体 `kb:` 开头的是随软件带的内置字体，换台电脑也一样。
 */
import type { Scene3dNode } from '@kb/project-schema'

export type TextPreset = {
  id: string
  name: string
  params: NonNullable<Scene3dNode['params']>
}

export const TEXT_PRESETS: readonly TextPreset[] = [
  { id: 'title', name: '大标题', params: { text: '大标题', font: 'kb:heavy', size: 170, color: '#ffffff' } },
  { id: 'subtitle', name: '副标题', params: { text: '副标题文字', font: 'sans', size: 72, weight: '500', color: '#e8eaed' } },
  { id: 'stroke', name: '描边大字', params: { text: '重点', font: 'kb:heavy', size: 220, color: '#ffe14d', strokeWidth: 12, strokeColor: '#111111' } },
  { id: 'douyin', name: '抖音体', params: { text: '抖音美好体', font: 'kb:douyin', size: 140, color: '#ffffff', strokeWidth: 6, strokeColor: '#ff2d55' } },
  { id: 'serif', name: '宋体标题', params: { text: '宋体标题', font: 'kb:serif', size: 150, color: '#f5e6c8' } },
  { id: 'kuaile', name: '快乐体', params: { text: '开心一下', font: 'kb:kuaile', size: 150, color: '#ffd23f', strokeWidth: 8, strokeColor: '#3a2a00' } },
  { id: 'hand', name: '手写感', params: { text: '手写一句话', font: 'kb:marker', size: 120, color: '#ffffff' } },
  { id: 'brush', name: '毛笔字', params: { text: '山高水长', font: 'kb:longcang', size: 180, color: '#ffffff' } },
  { id: 'english', name: '英文标题', params: { text: 'TITLE', font: 'kb:anton', size: 240, color: '#ffffff', letterSpacing: 8 } },
  {
    id: 'caption',
    name: '两行说明',
    params: { text: '第一行说明文字\n第二行说明文字', font: 'sans', size: 64, weight: '500', color: '#ffffff', align: 'left', lineHeight: 1.45 }
  }
]

export function textPresetById(id: string): TextPreset | undefined {
  return TEXT_PRESETS.find((item) => item.id === id)
}
