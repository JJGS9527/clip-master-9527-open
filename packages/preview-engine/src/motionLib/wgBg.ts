/**
 * 元件 · 背景（bgd-wg-）：视频效果「网感」分类里有特色的背景，单独做成动效窗口「背景」分类的整屏背景。
 * 和效果用同一个 `wgBackdrop`（fxWgKit）：渐变底 + 花纹，这里让花纹按时间走
 * （方格 / 点阵 / 网点斜向平移，波纹相位推进，皱纹纸的折痕受光慢慢转）。
 * 每个预设都能换花纹、改颜色和浓度。id 存进工程（kb-motion:<id>），发布后不能改名。
 */
import type { MotionAssetDef } from '../motion'
import { WG_BACKDROPS, wgBackdrop } from '../fxWgKit'
import { E, P, motion } from './kit'

type Preset = { id: string; name: string; kind: string; c1: string; c2: string; ink: string; dens: number; note: string }

const PRESETS: Preset[] = [
  {
    id: 'bgd-wg-purple-waves',
    name: '紫色等高波纹',
    kind: 'waves',
    c1: '#6a3aae',
    c2: '#150a26',
    ink: '#9a6fe0',
    dens: 0.42,
    note: '「网感 · 高级感」同款：深紫渐变底上一排错相位的细波纹线，缓缓起伏流动。高级感、产品种草、品牌介绍口播的整屏背景'
  },
  {
    id: 'bgd-wg-halftone',
    name: '暖橙网点纸',
    kind: 'halftone',
    c1: '#f8ddb4',
    c2: '#e8944a',
    ink: '#ffffff',
    dens: 0.3,
    note: '「网感 · 半调卡」同款：奶橙到橙的渐变底，叠一层越往下越大的白色半调网点，网点斜向慢慢平移。复古杂志感、干货清单、效率工具口播'
  },
  {
    id: 'bgd-wg-pink-dots',
    name: '粉色点阵',
    kind: 'dots',
    c1: '#ffffff',
    c2: '#fff6fa',
    ink: '#f0a8c8',
    dens: 0.9,
    note: '「网感 · 设计选区」同款：白底粉色小圆点阵，点阵斜向缓移。教程、设计、美妆种草的清爽底板'
  },
  {
    id: 'bgd-wg-light-grid',
    name: '浅灰方格',
    kind: 'grid',
    c1: '#ffffff',
    c2: '#fafafa',
    ink: '#e3e3e3',
    dens: 1,
    note: '「网感 · 头像簇」同款：白底浅灰细方格，像设计稿画布 / 笔记本，方格慢慢斜移。干货讲解、清单、对比类口播'
  },
  {
    id: 'bgd-wg-dark-grid',
    name: '暗格',
    kind: 'grid',
    c1: '#0e0e12',
    c2: '#08080a',
    ink: '#ffffff',
    dens: 0.08,
    note: '「网感 · 片尾卡 / 大标题」同款：近黑底上一层很淡的白色细方格，方格慢慢斜移。科技、金句大字、片尾关注的暗色底板'
  },
  {
    id: 'bgd-wg-paper',
    name: '米色皱纹纸',
    kind: 'paper',
    c1: '#f7e6da',
    c2: '#fdf7f2',
    ink: '#8a6a50',
    dens: 0.05,
    note: '「网感 · 茶叶图卡」同款：米杏色渐变底上一层很淡的揉纸折痕和纸纤维，折痕的受光慢慢变。茶饮、手作、生活方式口播的温柔底板'
  },
  {
    id: 'bgd-wg-dark-paper',
    name: '深蓝皱纹纸',
    kind: 'paper',
    c1: '#1e2734',
    c2: '#0f1318',
    ink: '#ffffff',
    dens: 0.045,
    note: '「网感 · 贴纸抠像」同款：深蓝灰皱纹纸底，揉纸折痕的受光慢慢变。配抠像人像、白描边贴纸、撕纸条的暗色底板'
  }
]

/** 花纹每秒走多少（× 短边）：方格 / 点阵 / 网点斜向平移，波纹推相位，皱纹纸转受光方向 */
const FLOW: Record<string, number> = { waves: 0.06, grid: 0.03, dots: 0.03, halftone: 0.03, paper: 0.03 }

function wgBg(p: Preset): MotionAssetDef {
  return motion({
    id: p.id,
    name: p.name,
    cat: 'bg',
    sec: 10,
    build: 0.8,
    note: p.note,
    params: [
      P.pick('pattern', '花纹', p.kind, WG_BACKDROPS),
      P.color('c1', '底色 1（上 / 中心）', p.c1),
      P.color('c2', '底色 2（下 / 外圈）', p.c2),
      P.color('ink', '花纹色', p.ink),
      P.num('dens', '花纹浓度', p.dens, 0, 1, 0.01),
      P.num('flow', '流动速度', 1, 0, 3, 0.1, '倍', 'anim')
    ],
    draw(m) {
      const kind = m.s('pattern', p.kind)
      const flow = m.n('flow', 1)
      const drift = m.t * flow * m.S * (FLOW[kind] ?? 0)
      m.alpha(m.k(0, 0.8, E.out2))
      wgBackdrop(m.c, m.w, m.h, kind, m.col('c1', p.c1), m.col('c2', p.c2), { drift, ink: m.col('ink', p.ink), inkAlpha: m.n('dens', p.dens) })
    }
  })
}

export const BG_WG: MotionAssetDef[] = PRESETS.map(wgBg)
