/**
 * 蓝阶实验室（简约演示 风格 9）新一批动效：6 类 × 20 款（立体标题卡 / 层叠结构 / 倾斜对照 / 依赖接力 / 立体数据 / 技术图解）。
 * 组件表在 project-schema 的 editorR1AiDepthCatalog.ts，画法在 preview-engine 的 fxAd*.ts。
 */
import { AD_GROUPS, AD_PRESETS, type AdGroup, type AdPreset } from '@kb/project-schema'
import type { MotionParamDef } from '../motionParams'
import { sceneOf, type Scene } from '../fxAdScene'
import { drawTitle } from '../fxAdTitle'
import { titleParams } from '../fxAdTitleCopy'
import { drawLayer } from '../fxAdLayer'
import { layerParams } from '../fxAdLayerKit'
import { drawCompare } from '../fxAdCompare'
import { compareParams } from '../fxAdCompareKit'
import { drawFlow } from '../fxAdFlow'
import { flowParams } from '../fxAdFlowKit'
import { drawData } from '../fxAdData'
import { dataParams } from '../fxAdDataKit'
import { drawDiagram, diagramParams } from '../fxAdDiagram'
import { motion } from './kit'

type MotionGroup = 'title' | 'layer' | 'compare' | 'flow' | 'data' | 'diagram'

const CAT = { title: 'adtitle', layer: 'adlayer', compare: 'adcompare', flow: 'adflow', data: 'addata', diagram: 'addiagram' } as const
const PARAMS: Record<MotionGroup, (p: AdPreset) => MotionParamDef[]> = {
  title: titleParams, layer: layerParams, compare: compareParams, flow: flowParams, data: dataParams, diagram: diagramParams
}
const DRAW: Record<MotionGroup, (s: Scene, p: AdPreset) => void> = {
  title: drawTitle, layer: drawLayer, compare: drawCompare, flow: drawFlow, data: drawData, diagram: drawDiagram
}
const HOW: Record<MotionGroup, string> = {
  title: '标题 / 说明 / 眉题各是一段字。',
  layer: 'items 从最底层写起：「名称:说明」用 | 分开，3–6 层；hot 高亮第几层。',
  compare: 'items 写对照的两三项：「名称:说明」用 | 分开。',
  flow: 'items 按先后顺序写步骤：「名称:说明」用 | 分开。',
  data: 'items 写「名称:数值」用 | 分开，只写有出处的数字；note 写出处；百分比款只填 0–100。',
  diagram: '标题是技术名词，note 一句话解释；glyph 可以换成别的图解。'
}

const isMotion = (g: AdGroup): g is MotionGroup => AD_GROUPS[g].kind === 'motion'

export const AD_MOTIONS = AD_PRESETS.flatMap((p) => {
  const group = p.group
  if (!isMotion(group)) return []
  const params = PARAMS[group](p)
  const yaw0 = Number(params.find((x) => x.key === 'yaw')?.default ?? 22)
  const pitch0 = Number(params.find((x) => x.key === 'pitch')?.default ?? 8)
  return [motion({
    id: p.id,
    name: p.name,
    cat: CAT[group],
    sec: AD_GROUPS[group].sec,
    build: group === 'layer' || group === 'flow' ? 1.5 : 1.2,
    exit: 0.4,
    exitMode: 'self',
    note: `蓝阶实验室 · ${AD_GROUPS[group].use}。淡蓝 + 白的直角切边立体卡，字和图跟着卡面倾斜。${HOW[group]}构图 stage：host 放在口播一侧（side 选左右），studio 在演示台上居中铺开。`,
    params,
    draw: (m) => DRAW[group](sceneOf({ c: m.c, w: m.w, h: m.h, t: m.t, T: m.T, D: m.D, v: m.v }, yaw0, pitch0), p)
  })]
})
