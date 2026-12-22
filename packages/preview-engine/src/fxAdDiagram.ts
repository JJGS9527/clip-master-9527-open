/**
 * 技术图解（蓝阶实验室 diagram-01…20）：每款默认一个技术名词的动态小图（fxAdGlyphs），四种版式轮换。
 */
import type { AdPreset } from '@kb/project-schema'
import { mixColor, P, rgba } from './motionLib/kit'
import { numParam, strParam, type MotionParamDef } from './motionParams'
import { write } from './fxAdKit'
import { GLYPH_KINDS, GLYPH_OPTIONS, glyph } from './fxAdGlyphs'
import { card, commonParams, gridFace, pose, shown, stackText, type Scene } from './fxAdScene'

type Def = { note: string; kicker: string; points: string }
const DEFS: Def[] = [
  { note: 'AI 的第一层：一切计算都从电开始', kicker: 'ENERGY', points: '发电|输电|送到机柜' },
  { note: 'GPU 把电力变成大规模并行计算', kicker: 'CHIPS', points: '上万个核心|同时计算|专为 AI 设计' },
  { note: '紧贴芯片的内存，持续给算力喂数据', kicker: 'HBM', points: '贴着芯片|带宽极高|喂饱算力' },
  { note: '成千上万块 GPU 装进机柜协同工作', kicker: 'RACK SCALE', points: '整柜设计|统一供电|统一调度' },
  { note: '芯片之间要用高速网络连成一台大电脑', kicker: 'INTERCONNECT', points: '芯片互连|机柜互连|数据中心互连' },
  { note: '算得越多发热越多，用液体把热量带走', kicker: 'COOLING', points: '冷液流入|吸收热量|热液流出' },
  { note: '一层层计算单元连接成模型', kicker: 'NEURAL NET', points: '输入层|隐藏层|输出层' },
  { note: '读每个词时，模型会看向和它相关的词', kicker: 'ATTENTION', points: '找相关的词|分配权重|汇总信息' },
  { note: '文字被切成 Token，再一个个生成出来', kicker: 'TOKENS', points: '切分|编码|逐个生成' },
  { note: '意思相近的词，在空间里离得更近', kicker: 'EMBEDDING', points: '把词变成数字|算距离|找相似' },
  { note: '训练越久，误差越低，直到接近目标', kicker: 'TRAINING', points: '喂数据|算误差|调参数' },
  { note: '你的提问进入模型，答案逐字返回', kicker: 'INFERENCE', points: '接收请求|模型计算|返回结果' },
  { note: '你写下的问题，就是模型的输入', kicker: 'PROMPT', points: '说清目标|给出背景|指定格式' },
  { note: '模型从海量数据里学会规律', kicker: 'DATA', points: '收集|清洗|标注' },
  { note: '理解、规划、行动、检查，一轮又一轮', kicker: 'AGENT', points: '理解目标|调用工具|检查结果' },
  { note: '图片、声音、文字放在一起理解', kicker: 'MULTIMODAL', points: '看图|听声音|读文字' },
  { note: '输入电力和数据，持续产出 Token', kicker: 'AI FACTORY', points: '输入电力|生产 Token|输出智能' },
  { note: '最上层：用户真正接触到的产品', kicker: 'APPLICATIONS', points: '对话助手|编程工具|行业软件' },
  { note: 'AI 走进工厂、仓库和道路', kicker: 'ROBOTICS', points: '感知|决策|动作' },
  { note: '公开权重，任何人都能下载和改进', kicker: 'OPEN MODELS', points: '公开权重|社区改进|本地部署' }
]

const usesPoints = (i: number): boolean => i % 4 >= 2

export function diagramParams(p: AdPreset): MotionParamDef[] {
  const i = p.index
  const d = DEFS[i]!
  return [
    P.text('title', '标题', GLYPH_OPTIONS[i]![1]),
    P.text('note', '一句话解释', d.note),
    P.text('kicker', '英文 / 眉题', d.kicker),
    ...(usesPoints(i) ? [P.text('points', '要点（用 | 分开，最多 3 条，留空不显示）', d.points)] : []),
    P.pick('glyph', '图解', GLYPH_KINDS[i]!, GLYPH_OPTIONS),
    P.num('glyphSpeed', '图解动画速度（0 = 静止）', 1, 0, 3, 0.05),
    P.num('glyphSize', '图解大小', 1, 0.5, 1.3, 0.02),
    ...(i % 4 === 0 || i % 4 === 2 ? [P.num('grid', '图解底纹密度（0 = 不要）', 8, 0, 20, 1)] : []),
    ...commonParams({ yaw: 22, pitch: i % 4 === 1 ? 10 : 6, multi: i % 4 === 0 || i % 4 === 2, enter: ['flip', 'rise', 'slide', 'unfold'][i % 4] })
  ]
}

export function drawDiagram(s: Scene, p: AdPreset): void {
  const i = p.index
  const d = DEFS[i]!
  const sk = s.sk
  const b = s.box
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const kind = strParam(s.v, 'glyph', GLYPH_KINDS[i]!)
  const t = s.t * Math.max(0, numParam(s.v, 'glyphSpeed', 1))
  const gs = numParam(s.v, 'glyphSize', 1)
  const cp = { kicker: strParam(s.v, 'kicker', d.kicker), title: strParam(s.v, 'title', GLYPH_OPTIONS[i]![1]), note: strParam(s.v, 'note', d.note) }
  const points = usesPoints(i) ? strParam(s.v, 'points', d.points).split('|').map((x) => x.trim()).filter(Boolean).slice(0, 3) : []
  const grid = numParam(s.v, 'grid', 8)
  const art = (g: CanvasRenderingContext2D, w: number, h: number): void => {
    if (grid > 0 && (i % 4 === 0 || i % 4 === 2)) gridFace(g, w, h, sk.accent, grid, 0.16)
    const m = Math.min(w, h) * (1 - 0.82 * gs) / 2
    glyph(g, kind, m, m, w - m * 2, h - m * 2, t, sk)
  }
  const W = Math.min(b.w * 0.96, b.h * 2.1)
  switch (i % 4) {
    case 0: {
      const side = Math.min(b.h * 0.86, W * 0.44)
      const tw = W - side - W * 0.04
      const x0 = cx - W / 2
      card(s, 0, pose(s, x0 + side / 2, cy, side, side, { yaw: 1, depth: 1.6 }), art, { face: mixColor(sk.face, sk.accent2, 0.16) })
      card(s, 1, pose(s, x0 + side + W * 0.04 + tw / 2, cy, tw, Math.min(b.h * 0.7, side * 0.9), { yaw: -1 }), (g, w, h) => stackText(g, w, h, sk, cp, { bar: true, size: 0.24, lines: 3 }))
      return
    }
    case 1: {
      const ch = b.h * 0.96
      const cw = Math.min(W * 0.62, ch * 0.82)
      card(s, 0, pose(s, cx, cy, cw, ch, { depth: 1.4 }), (g, w, h) => {
        g.fillStyle = rgba(sk.accent2, 0.16)
        g.fillRect(0, 0, w, h * 0.6)
        const side = Math.min(w * 0.8, h * 0.52) * gs
        glyph(g, kind, (w - side) / 2, h * 0.3 - side / 2, side, side, t, sk)
        stackText(g, w, h, sk, cp, { align: 'center', top: h * 0.6, size: 0.3, lines: 2 })
      })
      return
    }
    case 2: {
      const side = Math.min(b.h * 0.8, W * 0.46)
      const gx = cx - W * 0.25
      card(s, 0, pose(s, gx, cy - b.h * 0.04, side, side, { yaw: 0.8, depth: 1.8 }), art, { face: mixColor(sk.face, sk.accent2, 0.16) })
      const a = shown(s, 0.2)
      const c = s.c
      c.save()
      c.globalAlpha *= a
      const tx = cx + W * 0.04
      const titleH = Math.min(b.h * 0.16, W * 0.1) * sk.titleScale
      write(c, cp.kicker, tx, b.y + b.h * 0.1, titleH * 0.42, W * 0.45, sk.accent, 700, 'left', sk.font)
      write(c, cp.title, tx, b.y + b.h * 0.1 + titleH * 0.9, titleH, W * 0.46, sk.ink, 800, 'left', sk.font)
      write(c, cp.note, tx, b.y + b.h * 0.1 + titleH * 1.75, titleH * 0.38, W * 0.46, sk.sub, 600, 'left', sk.font)
      c.restore()
      const ch = Math.min(b.h * 0.13, W * 0.09)
      const rows = points
      rows.forEach((pt, k) => {
        const y = b.y + b.h * 0.58 + k * ch * 1.3
        card(s, k + 1, pose(s, tx + W * 0.22, y, W * 0.44, ch, { yaw: -0.6, depth: 0.8 }), (g, w, h) => {
          g.fillStyle = sk.accent
          g.fillRect(0, 0, h * 0.14, h)
          write(g, pt, h * 0.4, h / 2, h * 0.42, w - h * 0.55, sk.ink, 700, 'left', sk.font)
        }, { delay: 0.3 + k * s.stagger })
      })
      return
    }
    default: {
      const ch = Math.min(b.h * 0.86, W * 0.56)
      card(s, 0, pose(s, cx, cy, W, ch, { yaw: s.F * 0.6 }), (g, w, h) => {
        const side = Math.min(h * 0.82, w * 0.4)
        g.fillStyle = rgba(sk.accent2, 0.16)
        g.fillRect(0, 0, side + w * 0.06, h)
        const gsz = side * gs
        glyph(g, kind, w * 0.03 + (side - gsz) / 2, (h - gsz) / 2 - (points.length ? h * 0.06 : 0), gsz, gsz, t, sk)
        const off = side + w * 0.06
        g.save(); g.translate(off, 0)
        stackText(g, w - off, points.length ? h * 0.74 : h, sk, cp, { size: 0.26, lines: 2 })
        g.restore()
        const tagH = h * 0.12
        let x = off + w * 0.04
        points.forEach((pt) => {
          g.font = `700 ${tagH * 0.5}px sans-serif`
          const tw = Math.min((w - off) * 0.3, g.measureText(pt).width + tagH * 1.2, w * 0.97 - x)
          if (tw < tagH * 1.5) return
          g.fillStyle = rgba(sk.accent, 0.14)
          g.fillRect(x, h * 0.8, tw, tagH)
          write(g, pt, x + tw / 2, h * 0.8 + tagH / 2, tagH * 0.5, tw * 0.9, sk.accent, 700, 'center', sk.font)
          x += tw + w * 0.015
        })
      })
    }
  }
}
