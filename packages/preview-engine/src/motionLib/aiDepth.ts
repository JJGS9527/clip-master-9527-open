import { AI_DEPTH_CARDS } from '@kb/project-schema'
import { aiDepthParams, drawAiDepthCard } from '../fxAiDepth'
import { motion } from './kit'

export const AI_DEPTH_MOTIONS = AI_DEPTH_CARDS.map((def) => motion({
  id: 'er1-s9-' + def.id,
  name: def.name,
  cat: 'aidepth',
  sec: def.mode === 'tower' || def.mode === 'recap' ? 5 : 4.7,
  build: .85,
  exit: .22,
  note: '蓝阶实验室。真实立体投影、卡面厚度、标题与图形随卡面旋转。画面可贴口播，也可作为演示台主体。',
  params: aiDepthParams(def),
  draw: (m) => drawAiDepthCard({
    c:m.c, w:m.w, h:m.h, t:m.t, p:m.k(0,m.n('inSec',.68),(p)=>p), v:m.v
  },def)
}))
