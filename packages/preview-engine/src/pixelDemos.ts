/**
 * 像素卡片的 MG 演示动画 g01–g25。每张都有完整的一生：入场时分步长出来（柱子一格格长、勾一个个打、数字滚到目标值），
 * 停稳后一直有小动作（亮点沿箭头走、高亮在步骤间移动、光标闪、播放头往前走、指针轻晃），整块大小跟着所在的块走。
 * 「一步一格」的格子画法跟着风格走（card 平卡 / num 带 01 编号 / caption 下方带说明胶囊 / tag 左上小标签 / film 胶片齿孔）。
 */
import { drawPxDemoX, isPxDemoX } from './pixelDemosX'
import { drawPxIconC, type IconPal } from './pixelIcons'
import { clamp01, easeOut, fitSize, hash, inset, lerp, measure, prog, pxArrow, pxLine, pxPanel, pxText, shade, snap, sparkle, stepped, type Box, type Ctx, type Src } from './pixelKit'
import type { PxPalette, PxTheme } from './pixelThemes'

export const PX_DEMOS: Array<[string, string]> = [
  ['g01', '三步流程（图标格 → 箭头）'],
  ['g02', '柱状图'],
  ['g03', '增长柱 + 上升箭头'],
  ['g04', '分格进度条'],
  ['g05', '清单打勾'],
  ['g06', '环形占比'],
  ['g07', '时间轴'],
  ['g08', '左右对比 VS'],
  ['g09', '漏斗'],
  ['g10', '日历打卡'],
  ['g11', '时钟计时'],
  ['g12', '数字计数器'],
  ['g13', '排名领奖台'],
  ['g14', '搜索框打字'],
  ['g15', '聊天气泡'],
  ['g16', '剪辑时间线'],
  ['g17', '前后对照滑杆'],
  ['g18', '层级树'],
  ['g19', '路线地图'],
  ['g20', '仪表盘'],
  ['g21', '循环四步'],
  ['g22', '星级评分'],
  ['g23', '电池充能'],
  ['g24', '文件归类'],
  ['g25', '播放器预览'],
  // g26–g37：按 TED-Ed《好的引言的力量》字幕稿另做的专属零件
  ['g26', '开头钩子（第一句被选中、读者被勾住）'],
  ['g27', '名著开头翻牌（书名 + 第一句）'],
  ['g28', '三圆交集（意象 / 情节 / 情感）'],
  ['g29', '文章结构逐段长出'],
  ['g30', '顺序重排（阅读顺序 → 写作顺序）'],
  ['g31', '地基往上盖（论点打底）'],
  ['g32', '围着主题冒问题'],
  ['g33', '找模式（几条例子里同一个词连起来）'],
  ['g34', '象征等式（物件 → 象征 → 含义）'],
  ['g35', '修改稿（划掉、改写、版本往上跳）'],
  ['g36', '避免 vs 可以试试'],
  ['g37', '一只手的 27 块骨头']
]
export const PX_DEMO_IDS = PX_DEMOS.map(([id]) => id)
export type PxDemoData = { title?: string; items?: string[]; value?: string; a?: string; b?: string; note?: string; icons?: string[] }
export type DemoCtx = { g: Ctx; p: number; pal: PxPalette; ip: IconPal; font: string; th: PxTheme; t: number; pics?: Array<{ img: Src; iw: number; ih: number } | null> }

/** 每张卡没给内容时的示例（只在效果图 / 独立零件里出现；编排工具会填真内容） */
export const PX_DEMO_SAMPLES: Record<string, PxDemoData> = {
  g01: { items: ['提出思路', '展示过程', '得出结论'] },
  g02: { items: ['选题=42', '脚本=68', '拍摄=55', '剪辑=86'] },
  g03: { items: ['1月=20', '2月=45', '3月=80'] },
  g04: { value: '72', a: '完成度' },
  g05: { items: ['确定选题', '写好脚本', '拍摄素材', '剪辑发布'] },
  g06: { value: '68', a: '完播率' },
  g07: { items: ['第1周', '第2周', '第3周', '第4周'] },
  g08: { a: '以前', b: '现在', items: ['靠感觉', '凭数据'] },
  g09: { items: ['曝光', '点击', '看完', '关注'] },
  g10: { value: '21', a: '连续更新' },
  g11: { value: '3', a: '分钟' },
  g12: { value: '12800', a: '播放量' },
  g13: { items: ['选题', '标题', '封面'] },
  g14: { a: '短视频选题', items: ['选题怎么找', '选题清单', '爆款选题'] },
  g15: { items: ['这个怎么拍？', '先写三行脚本', '懂了！'] },
  g16: { items: ['口播', '素材', '字幕'] },
  g17: { a: '改之前', b: '改之后' },
  g18: { a: '内容策划', items: ['选题', '脚本', '拍摄'] },
  g19: { items: ['起点', '中途', '终点'] },
  g20: { value: '80', a: '完成度' },
  g21: { items: ['发布', '看数据', '复盘', '改进'] },
  g22: { value: '4', a: '推荐指数' },
  g23: { value: '75', a: '精力值' },
  g24: { items: ['图片', '视频', '音频'] },
  g25: { a: '预览演示' },
  g26: { a: '好故事的开头', items: ['第一句就抓住你', '想知道接下来', '继续读下去'] },
  g27: { items: ['杀死一只知更鸟：我的哥哥杰姆快 13 岁时摔断了手肘', '第五号屠宰场：这种事总会发生', '远大前程：我自称皮普'] },
  g28: { a: '想读下去', items: ['意象', '情节', '情感'] },
  g29: { items: ['引言', '论点陈述', '分析', '结论'] },
  g30: { a: '读的顺序', b: '写的顺序', items: ['引言', '论点', '分析', '结论'], value: '2,3,4,1' },
  g31: { a: '整篇论文', items: ['论点', '分析', '引言'] },
  g32: { a: '狄更斯', items: ['为什么写角色的手？', '名字为什么这样取？', '潘波趣？不是开玩笑吧？'] },
  g33: { a: '手', items: ['艾斯提拉嘲笑皮普的手', '贾各斯不断地洗手', '皮普烧伤了手', '乔伊太太一手带大皮普'] },
  g34: { a: '手', b: '社会阶层的不平等', items: ['象征'] },
  g35: { items: ['手很重要', '手象征阶层', '手象征社会阶层的不平等'] },
  g36: { a: '避免', b: '可以试试', items: ['名人名言', '字词定义', '夸张的问题', '历史背景', '趣闻轶事', '宏观见解'], value: '3' },
  g37: { value: '27', a: '块骨头', items: ['创造', '摧毁'] }
}
const STEP_ICONS = ['bulb', 'clipboard', 'laptop', 'chart', 'target', 'rocket', 'star', 'check']

function kv(s: string): [string, number] {
  const m = /^(.*?)[=＝:：]\s*(-?[\d.]+)/.exec(s)
  return m ? [m[1]!.trim(), Number(m[2])] : [s, NaN]
}
const num = (s: string | undefined, d: number): number => {
  const v = Number(String(s ?? '').replace(/[^\d.-]/g, ''))
  return Number.isFinite(v) && String(s ?? '').trim() !== '' ? v : d
}
const txt = (c: DemoCtx, s: string, x: number, y: number, fs: number, color: string, align: CanvasTextAlign = 'center', maxW?: number, weight = 800): number =>
  pxText(c.g, s, x, y, fs, { family: c.font, weight, color, align, maxW })

/** 一步一格：按风格画格子，返回放图标 / 字的内框 */
function stepCell(c: DemoCtx, b: Box, i: number, label: string, on: boolean): Box {
  const { g, p, pal, th } = c
  const line = pal.panelLine
  const fill = on ? shade(pal.accentSoft, 0.2) : pal.panel
  if (th.step === 'film') {
    const inner = pxPanel(g, b, p, { fill: pal.capBg, line, shadow: pal.shadow, notch: 0 })
    g.save()
    g.fillStyle = pal.card
    for (let x = inner.x + p * 2; x < inner.x + inner.w - p * 2; x += p * 4) {
      g.fillRect(x, inner.y + p, p * 2, p * 2)
      g.fillRect(x, inner.y + inner.h - p * 3, p * 2, p * 2)
    }
    g.restore()
    const r = inset(inner, p * 2, p * 4.5)
    pxPanel(g, r, p, { fill, notch: 0 })
    return r
  }
  if (th.step === 'caption') {
    const capH = Math.min(b.h * 0.24, p * 12)
    const body = { x: b.x, y: b.y, w: b.w, h: b.h - capH - p * 2 }
    const inner = pxPanel(g, body, p, { fill, line, shadow: pal.shadow, notch: 2, dashed: true })
    const cb = { x: b.x + b.w * 0.08, y: b.y + b.h - capH, w: b.w * 0.84, h: capH }
    const ci = pxPanel(g, cb, p, { fill: pal.accentSoft, line: pal.accentDark, notch: 2 })
    const d = ci.h * 0.7
    pxPanel(g, { x: ci.x + p, y: ci.y + (ci.h - d) / 2, w: d, h: d }, p, { fill: pal.accentDark, notch: 1 })
    txt(c, String(i + 1), ci.x + p + d / 2, ci.y + ci.h / 2, d * 0.7, '#FFFFFF')
    txt(c, label, ci.x + p * 2 + d + (ci.w - d - p * 2) / 2, ci.y + ci.h / 2, ci.h * 0.6, pal.ink, 'center', ci.w - d - p * 4)
    return inner
  }
  const inner = pxPanel(g, b, p, { fill, line, shadow: pal.shadow, notch: th.notch })
  if (th.step === 'num') {
    const tb = { x: inner.x, y: inner.y, w: Math.min(inner.w * 0.32, p * 12), h: Math.min(inner.h * 0.2, p * 8) }
    pxPanel(g, tb, p, { fill: on ? pal.accent : pal.tab, notch: 0 })
    txt(c, String(i + 1).padStart(2, '0'), tb.x + tb.w / 2, tb.y + tb.h / 2, tb.h * 0.7, on ? '#FFFFFF' : pal.ink)
  } else if (th.step === 'tag') {
    const tb = { x: inner.x + p, y: inner.y + p, w: Math.min(inner.w * 0.5, p * 18), h: Math.min(inner.h * 0.18, p * 7) }
    pxPanel(g, tb, p, { fill: pal.accent2, notch: 1 })
    txt(c, 'STEP ' + (i + 1), tb.x + tb.w / 2, tb.y + tb.h / 2, tb.h * 0.6, pal.ink)
  }
  return inner
}

export function drawPxDemo(c: DemoCtx, id: string, b0: Box, data0: PxDemoData): void {
  const { g, p, pal } = c
  const T = c.t
  const S = Math.min(b0.w, b0.h)
  const sample = PX_DEMO_SAMPLES[id] ?? {}
  const items = data0.items?.length ? data0.items : sample.items ?? []
  const data: PxDemoData = { ...sample, ...data0, items }
  const line = pal.panelLine
  let b = b0
  if (data.title) {
    const th = Math.min(b0.h * 0.16, p * 11)
    txt(c, data.title, b0.x + b0.w / 2, b0.y + th * 0.55, th * 0.8, pal.ink, 'center', b0.w * 0.95, 900)
    b = { x: b0.x, y: b0.y + th * 1.2, w: b0.w, h: b0.h - th * 1.2 }
  }
  const fsS = Math.max(p * 4, Math.min(b.h * 0.13, b.w * 0.075))
  if (isPxDemoX(id)) return drawPxDemoX(c, id, b, { ...data, items })
  switch (id) {
    case 'g02':
    case 'g03': {
      const rows = items.map(kv)
      const max = Math.max(1, ...rows.map((r) => (Number.isFinite(r[1]) ? r[1] : 0)))
      const n = Math.max(1, rows.length)
      const area = inset(b, b.w * 0.04, b.h * 0.04)
      const base = area.y + area.h - fsS * 1.4
      const bw = Math.min((area.w / n) * 0.55, p * 30)
      rows.forEach(([name, v], i) => {
        const cx = area.x + (area.w * (i + 0.5)) / n
        const val = Number.isFinite(v) ? v : ((i + 1) / n) * max
        const full = (base - area.y - fsS * 1.6) * (val / max)
        const k = stepped(easeOut(prog(T, 0.15 + i * 0.15, 0.6)), 10)
        const h = Math.max(p, snap(full * k, p))
        const top = i === n - 1 && id === 'g03'
        pxPanel(g, { x: cx - bw / 2, y: base - h, w: bw, h }, p, { fill: top ? pal.accent2 : i % 2 ? pal.accent : shade(pal.accent, 0.25), line, notch: 0, shadow: pal.shadow })
        if (k >= 1 && Number.isFinite(v)) txt(c, String(v), cx, base - h - fsS * 0.7, fsS * 0.9, pal.ink)
        txt(c, name, cx, base + fsS * 0.8, fsS * 0.85, pal.mute, 'center', area.w / n)
      })
      pxLine(g, area.x, base, area.x + area.w, base, p, line)
      if (id === 'g03') {
        const k = stepped(prog(T, 0.6, 0.6), 12)
        const x0 = area.x + area.w * 0.08,
          y0 = base - (base - area.y) * 0.25,
          x1 = area.x + area.w * 0.92,
          y1 = area.y + fsS
        const xe = lerp(x0, x1, k),
          ye = lerp(y0, y1, k)
        g.save()
        g.fillStyle = pal.accent2Dark
        const st = Math.max(1, Math.round(Math.hypot(xe - x0, ye - y0) / p))
        for (let s = 0; s <= st; s += 1) g.fillRect(snap(lerp(x0, xe, s / st), p), snap(lerp(y0, ye, s / st), p), p * 2, p * 2)
        g.restore()
        if (k >= 1) sparkle(g, x1 + p * 3, y1 - p * 2, p, pal.accent2, 1 + Math.round(1.5 + Math.sin(T * 5) * 1.5))
      }
      return
    }
    case 'g04':
    case 'g23': {
      const v = clamp01(num(data.value, 70) / 100)
      const segs = 10
      const battery = id === 'g23'
      const bw = b.w * 0.84,
        bh = Math.min(b.h * 0.34, bw * 0.28)
      const r = { x: b.x + (b.w - bw) / 2, y: b.y + b.h * 0.42 - bh / 2, w: bw, h: bh }
      const inner = pxPanel(g, r, p, { fill: pal.panel, line, shadow: pal.shadow, notch: battery ? 1 : 2 })
      if (battery) pxPanel(g, { x: r.x + r.w, y: r.y + r.h * 0.3, w: p * 3, h: r.h * 0.4 }, p, { fill: line, notch: 0 })
      const fill = stepped(easeOut(prog(T, 0.2, 1.1)), segs) * v
      const sw = (inner.w - p * (segs + 1)) / segs
      for (let i = 0; i < segs; i += 1) {
        if (i / segs >= fill - 1e-6) break
        const on = i / segs < fill
        g.fillStyle = on ? (battery && v < 0.3 ? '#E2574C' : i % 2 ? pal.accent : shade(pal.accent, 0.15)) : pal.panel
        g.fillRect(snap(inner.x + p + i * (sw + p), p), snap(inner.y + p, p), snap(sw, p), snap(inner.h - p * 2, p))
      }
      // 停稳后亮光从左往右扫
      const sweep = ((T * 0.7) % 1.4) - 0.2
      if (fill >= v - 1e-6 && sweep > 0 && sweep < 1) {
        g.fillStyle = 'rgba(255,255,255,0.55)'
        g.fillRect(snap(inner.x + inner.w * v * sweep, p), inner.y + p, p * 2, inner.h - p * 2)
      }
      txt(c, Math.round(fill * 100) + '%', b.x + b.w / 2, r.y + r.h + fsS * 1.4, fsS * 1.6, pal.ink, 'center', b.w, 900)
      if (data.a) txt(c, data.a, b.x + b.w / 2, r.y - fsS * 1.1, fsS * 1.05, pal.mute, 'center', b.w)
      return
    }
    case 'g05': {
      const n = Math.max(1, Math.min(6, items.length))
      const rh = b.h / n
      const fs = Math.min(rh * 0.42, b.w * 0.08)
      items.slice(0, 6).forEach((s, i) => {
        const y = b.y + rh * (i + 0.5)
        const k = prog(T, 0.2 + i * 0.35, 0.2)
        const bx = { x: b.x + b.w * 0.08, y: y - fs * 0.7, w: fs * 1.4, h: fs * 1.4 }
        pxPanel(g, bx, p, { fill: pal.panel, line, notch: 1 })
        if (k >= 1) drawPxIconC(g, 'check', bx.x + bx.w / 2, bx.y + bx.h / 2, bx.w, c.ip)
        txt(c, s, bx.x + bx.w + fs * 0.6, y, fs, k >= 1 ? pal.ink : pal.mute, 'left', b.w * 0.78, 800)
        if (k >= 1) pxLine(g, bx.x + bx.w + fs * 0.6, y + fs * 0.75, bx.x + bx.w + fs * 0.6 + measure(g, s, fs, 800, c.font) * stepped(prog(T, 0.4 + i * 0.35, 0.3), 6), y + fs * 0.75, p, pal.accent2)
      })
      // 光标闪
      const cur = Math.min(n - 1, Math.floor(clamp01((T - 0.2) / (0.35 * n)) * n))
      if (Math.floor(T * 3) % 2 === 0) g.fillRect(snap(b.x + b.w * 0.03, p), snap(b.y + rh * (cur + 0.5) - p, p), p * 2, p * 2)
      return
    }
    case 'g06': {
      const v = clamp01(num(data.value, 68) / 100)
      const R = Math.min(b.w, b.h) * 0.36
      const cx = b.x + b.w / 2,
        cy = b.y + b.h * 0.46
      const k = easeOut(prog(T, 0.15, 1)) * v
      const ring = Math.max(p * 2, snap(R * 0.28, p))
      const step = p * 2
      g.save()
      for (let y = cy - R; y <= cy + R; y += step)
        for (let x = cx - R; x <= cx + R; x += step) {
          const d = Math.hypot(x - cx, y - cy)
          if (d > R || d < R - ring) continue
          const a = (Math.atan2(x - cx, -(y - cy)) / (Math.PI * 2) + 1) % 1
          g.fillStyle = a <= k ? (a > k - 0.02 ? pal.accent2 : pal.accent) : shade(pal.panel, -0.08)
          g.fillRect(snap(x, p), snap(y, p), step, step)
        }
      g.restore()
      txt(c, Math.round(k * 100) + '%', cx, cy, R * 0.5, pal.ink, 'center', R * 1.3, 900)
      if (data.a) txt(c, data.a, cx, b.y + b.h - fsS * 0.8, fsS * 1.05, pal.mute, 'center', b.w)
      return
    }
    case 'g07':
    case 'g19': {
      const n = Math.max(2, Math.min(6, items.length))
      const y = b.y + b.h * 0.5
      const x0 = b.x + b.w * 0.08,
        x1 = b.x + b.w * 0.92
      const map = id === 'g19'
      if (map) {
        g.save()
        g.fillStyle = shade(pal.accentSoft, 0.2)
        g.fillRect(b.x, b.y, b.w, b.h)
        g.fillStyle = shade(pal.accentSoft, -0.08)
        for (let x = b.x; x < b.x + b.w; x += p * 8) g.fillRect(snap(x, p), b.y, p, b.h)
        for (let yy = b.y; yy < b.y + b.h; yy += p * 8) g.fillRect(b.x, snap(yy, p), b.w, p)
        g.restore()
      }
      // 块是竖的：时间轴竖着排
      const vert = !map && b.h > b.w * 1.1
      const ptAt = (i: number): [number, number] => (vert ? [b.x + b.w * 0.3, lerp(b.y + b.h * 0.08, b.y + b.h * 0.92, i / (n - 1))] : [lerp(x0, x1, i / (n - 1)), map ? y + Math.sin(i * 1.9) * b.h * 0.22 : y])
      const k = stepped(prog(T, 0.1, 1.2), 24)
      for (let i = 0; i < n - 1; i += 1) {
        const [ax, ay] = ptAt(i),
          [bx, by] = ptAt(i + 1)
        const seg = clamp01(k * (n - 1) - i)
        if (seg <= 0) continue
        const st = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / (p * (map ? 3 : 1))))
        g.fillStyle = map ? pal.accentDark : line
        for (let s = 0; s <= st * seg; s += 1) g.fillRect(snap(lerp(ax, bx, s / st), p), snap(lerp(ay, by, s / st), p), p * (map ? 2 : 1), p * (map ? 2 : 1))
      }
      items.slice(0, n).forEach((s, i) => {
        const [x, yy] = ptAt(i)
        if (k * (n - 1) < i - 0.01) return
        if (map) drawPxIconC(g, 'pin', x, yy - fsS * 0.9, fsS * 1.8, c.ip)
        else pxPanel(g, { x: x - p * 3, y: yy - p * 3, w: p * 6, h: p * 6 }, p, { fill: i % 2 ? pal.accent2 : pal.accent, line, notch: 1 })
        if (vert) txt(c, s, x + fsS * 1.2, yy, fsS * 1.1, pal.ink, 'left', b.w * 0.6)
        else txt(c, s, x, yy + (i % 2 && !map ? -fsS * 1.6 : fsS * 1.6), fsS, pal.ink, 'center', (b.w / n) * 1.1)
      })
      // 走动的小点
      const run = (T * 0.25) % 1
      const fi = run * (n - 1),
        i0 = Math.floor(fi)
      const [ax, ay] = ptAt(i0),
        [bx, by] = ptAt(Math.min(n - 1, i0 + 1))
      if (k >= 1) sparkle(g, lerp(ax, bx, fi - i0), lerp(ay, by, fi - i0), p, pal.accent2, 1)
      return
    }
    case 'g08':
    case 'g17': {
      const half = (b.w - p * 6) / 2
      const L: Box = { x: b.x, y: b.y + fsS * 1.6, w: half, h: b.h - fsS * 1.6 }
      const R: Box = { x: b.x + half + p * 6, y: L.y, w: half, h: L.h }
      txt(c, data.a ?? 'A', L.x + L.w / 2, b.y + fsS * 0.7, fsS * 1.1, pal.mute, 'center', half, 900)
      txt(c, data.b ?? 'B', R.x + R.w / 2, b.y + fsS * 0.7, fsS * 1.1, pal.accentDark, 'center', half, 900)
      const kl = stepped(prog(T, 0.1, 0.35), 5),
        kr = stepped(prog(T, 0.35, 0.35), 5)
      if (id === 'g17') {
        const pic = c.pics?.find(Boolean) ?? null
        for (const [box, k, after] of [[L, kl, false], [R, kr, true]] as const) {
          if (k <= 0) continue
          const inner = pxPanel(g, box, p, { fill: after ? pal.accentSoft : shade(pal.panel, -0.06), line, notch: 1 })
          if (pic) {
            g.save()
            g.beginPath()
            g.rect(inner.x, inner.y, inner.w, inner.h)
            g.clip()
            const s = Math.max(inner.w / pic.iw, inner.h / pic.ih)
            if (!after) g.filter = 'grayscale(1) brightness(0.9)'
            g.drawImage(pic.img, inner.x + (inner.w - pic.iw * s) / 2, inner.y + (inner.h - pic.ih * s) / 2, pic.iw * s, pic.ih * s)
            g.restore()
          } else drawPxIconC(g, after ? 'star' : 'image', inner.x + inner.w / 2, inner.y + inner.h / 2, Math.min(inner.w, inner.h) * 0.5, c.ip)
        }
        return
      }
      const rows = items.length ? items : ['A', 'B']
      for (const [box, k, side] of [[L, kl, 0], [R, kr, 1]] as const) {
        if (k <= 0) continue
        const inner = pxPanel(g, box, p, { fill: side ? pal.accentSoft : pal.panel, line, shadow: pal.shadow, notch: 2 })
        const own = rows.length >= 2 ? [rows[side] ?? ''] : rows
        own.forEach((s, i) => txt(c, s, inner.x + inner.w / 2, inner.y + inner.h * ((i + 0.5) / own.length), Math.min(inner.h * 0.3, fitSize(g, s, inner.w * 0.85, inner.h * 0.3, 900, c.font)), side ? pal.accentDark : pal.ink, 'center', inner.w * 0.9, 900))
      }
      const vs = { x: b.x + b.w / 2 - fsS * 1.3, y: L.y + L.h / 2 - fsS, w: fsS * 2.6, h: fsS * 2 }
      const bob = Math.round(Math.sin(T * 4)) * p
      pxPanel(g, { ...vs, y: vs.y + bob }, p, { fill: pal.accent2, line, notch: 1, shadow: pal.shadow })
      txt(c, 'VS', vs.x + vs.w / 2, vs.y + bob + vs.h / 2, vs.h * 0.6, pal.ink, 'center', undefined, 900)
      return
    }
    case 'g09': {
      const n = Math.max(2, Math.min(5, items.length))
      const rh = (b.h - p * 2 * (n - 1)) / n
      items.slice(0, n).forEach((s, i) => {
        const k = stepped(prog(T, 0.1 + i * 0.18, 0.3), 5)
        const w = b.w * (0.95 - (i * 0.55) / n) * k
        if (w <= 0) return
        const r = { x: b.x + (b.w - w) / 2, y: b.y + i * (rh + p * 2), w, h: rh }
        const inner = pxPanel(g, r, p, { fill: i % 2 ? pal.accent : shade(pal.accent, 0.2 + i * 0.1), line, notch: 1 })
        if (k >= 1) txt(c, s, inner.x + inner.w / 2, inner.y + inner.h / 2, Math.min(inner.h * 0.55, fsS * 1.2), '#FFFFFF', 'center', inner.w * 0.9)
      })
      return
    }
    case 'g10': {
      const v = Math.max(1, Math.min(31, Math.round(num(data.value, 21))))
      const cols = 7,
        rows = 5
      const gw = b.w * 0.9,
        top = fsS * 1.8
      const cw = Math.min(gw / cols, (b.h - top - fsS * 1.6) / rows)
      const x0 = b.x + (b.w - cw * cols) / 2,
        y0 = b.y + top
      pxPanel(g, { x: x0 - p * 2, y: y0 - top * 0.8, w: cw * cols + p * 4, h: top * 0.7 }, p, { fill: '#E2574C', line, notch: 0 })
      if (data.a) txt(c, data.a, x0 + (cw * cols) / 2, y0 - top * 0.45, top * 0.45, '#FFFFFF', 'center', cw * cols)
      const k = Math.floor(easeOut(prog(T, 0.2, 1.4)) * v)
      for (let d = 0; d < cols * rows; d += 1) {
        const r = { x: x0 + (d % cols) * cw + p, y: y0 + Math.floor(d / cols) * cw + p, w: cw - p * 2, h: cw - p * 2 }
        const on = d < k
        pxPanel(g, r, p, { fill: on ? pal.accent : pal.panel, line: on ? pal.accentDark : shade(pal.panel, -0.15), notch: 0 })
        if (on && d === k - 1) drawPxIconC(g, 'check', r.x + r.w / 2, r.y + r.h / 2, r.w * 0.8, { ...c.ip, a: '#FFFFFF' })
      }
      txt(c, `${k} / ${v}`, b.x + b.w / 2, b.y + b.h - fsS * 0.7, fsS * 1.2, pal.ink, 'center', b.w, 900)
      return
    }
    case 'g11': {
      const R = Math.min(b.w, b.h) * 0.36
      const cx = b.x + b.w / 2,
        cy = b.y + b.h * 0.45
      drawPxIconC(g, 'clock', cx, cy, R * 2, c.ip)
      const a = (Math.floor(T * 2) / 12) * Math.PI * 2
      pxLine(g, cx, cy, cx + Math.sin(a) * R * 0.6, cy - Math.cos(a) * R * 0.6, p, '#E2574C')
      txt(c, `${num(data.value, 3)} ${data.a ?? '分钟'}`, cx, b.y + b.h - fsS * 0.8, fsS * 1.3, pal.ink, 'center', b.w, 900)
      return
    }
    case 'g12': {
      const v = num(data.value, 12800)
      const k = easeOut(prog(T, 0.1, 1.3))
      const s = Math.round(v * k).toLocaleString('en-US')
      const chars = [...s]
      const n = chars.length
      const cw = Math.min((b.w * 0.92) / n, b.h * 0.42)
      const x0 = b.x + (b.w - cw * n) / 2,
        y0 = b.y + b.h * 0.42 - cw * 0.65
      chars.forEach((ch, i) => {
        const r = { x: x0 + i * cw + p, y: y0, w: cw - p * 2, h: cw * 1.3 }
        if (ch === ',') {
          txt(c, ',', r.x + r.w / 2, r.y + r.h * 0.8, cw * 0.6, pal.ink)
          return
        }
        const inner = pxPanel(g, r, p, { fill: pal.capBg, line, notch: 1, shadow: pal.shadow })
        g.fillStyle = shade(pal.capBg, 0.2)
        g.fillRect(inner.x, inner.y + inner.h / 2, inner.w, p)
        txt(c, ch, r.x + r.w / 2, r.y + r.h / 2, cw * 0.85, k >= 1 && Math.floor(T * 2) % 2 === 0 && i === n - 1 ? pal.accent2 : '#FFFFFF')
      })
      if (data.a) txt(c, data.a, b.x + b.w / 2, y0 + cw * 1.3 + fsS * 1.3, fsS * 1.2, pal.mute, 'center', b.w)
      return
    }
    case 'g13': {
      const names = [items[1] ?? '', items[0] ?? '', items[2] ?? '']
      const hs = [0.55, 0.8, 0.4]
      const cw = b.w / 3.3
      const base = b.y + b.h - fsS * 0.4
      names.forEach((s, i) => {
        const k = stepped(easeOut(prog(T, 0.15 + [0.3, 0, 0.6][i]!, 0.5)), 8)
        const h = (b.h - fsS * 4) * hs[i]! * k
        const x = b.x + (b.w - cw * 3) / 2 + i * cw
        const inner = pxPanel(g, { x, y: base - h, w: cw - p, h: Math.max(p * 2, h) }, p, { fill: i === 1 ? pal.accent2 : i === 0 ? shade(pal.mute, 0.5) : shade(pal.accent2Dark, 0.3), line, notch: 0 })
        if (k >= 1) {
          txt(c, String([2, 1, 3][i]), inner.x + inner.w / 2, inner.y + Math.min(inner.h * 0.35, fsS * 1.6), Math.min(fsS * 2, inner.h * 0.4), pal.ink, 'center', undefined, 900)
          txt(c, s, x + cw / 2, base - h - fsS * 0.9, fsS, pal.ink, 'center', cw)
          if (i === 1) drawPxIconC(g, 'trophy', x + cw / 2, base - h - fsS * 2.8, fsS * 2.2, c.ip)
        }
      })
      return
    }
    case 'g14': {
      const bar = { x: b.x + b.w * 0.04, y: b.y + p * 2, w: b.w * 0.92, h: Math.min(b.h * 0.24, p * 16) }
      const inner = pxPanel(g, bar, p, { fill: '#FFFFFF', line, notch: 2, shadow: pal.shadow })
      drawPxIconC(g, 'search', inner.x + inner.h * 0.6, inner.y + inner.h / 2, inner.h * 0.8, c.ip)
      const q = data.a ?? ''
      const nchar = Math.floor(clamp01((T - 0.1) / 0.9) * q.length)
      const shown = [...q].slice(0, nchar).join('')
      const fs = inner.h * 0.5
      const w = txt(c, shown, inner.x + inner.h * 1.3, inner.y + inner.h / 2, fs, pal.ink, 'left', inner.w - inner.h * 1.6)
      if (Math.floor(T * 3) % 2 === 0) g.fillRect(snap(inner.x + inner.h * 1.3 + w + p, p), inner.y + inner.h * 0.25, p, inner.h * 0.5)
      const res = items.slice(0, 4)
      const rh = (b.y + b.h - (bar.y + bar.h + p * 3)) / Math.max(1, res.length)
      res.forEach((s, i) => {
        const k = prog(T, 1.1 + i * 0.2, 0.2)
        if (k <= 0) return
        const r = { x: bar.x, y: bar.y + bar.h + p * 3 + i * rh, w: bar.w * (0.9 - i * 0.08), h: rh - p * 2 }
        const ri = pxPanel(g, r, p, { fill: i === 0 ? pal.accentSoft : pal.panel, line: shade(pal.panel, -0.2), notch: 1 })
        txt(c, s, ri.x + p * 3, ri.y + ri.h / 2, Math.min(ri.h * 0.55, fsS), pal.ink, 'left', ri.w - p * 6, 700)
      })
      return
    }
    case 'g15': {
      const n = Math.max(1, Math.min(4, items.length))
      const rh = b.h / n
      items.slice(0, n).forEach((s, i) => {
        const k = prog(T, 0.15 + i * 0.6, 0.25)
        const right = i % 2 === 1
        const fs = Math.min(rh * 0.34, fsS * 1.2)
        const tw = Math.min(b.w * 0.7, measure(g, s, fs, 800, c.font) + fs * 1.4)
        const r = { x: right ? b.x + b.w - tw - b.w * 0.1 : b.x + b.w * 0.1, y: b.y + i * rh + rh * 0.15, w: tw, h: rh * 0.65 }
        drawPxIconC(g, 'user', right ? b.x + b.w * 0.05 + b.w * 0.9 - p * 2 : b.x + b.w * 0.05, r.y + r.h / 2, Math.min(rh * 0.5, b.w * 0.08), { ...c.ip, a: right ? c.ip.a : c.ip.y })
        if (k <= 0) {
          // 正在输入的三个点
          if (T > 0.15 + i * 0.6 - 0.5) for (let d = 0; d < 3; d += 1) if (Math.floor(T * 6 + d) % 3 !== 0) g.fillRect(snap(r.x + p * 3 + d * p * 3, p), snap(r.y + r.h / 2, p), p * 2, p * 2)
          return
        }
        const inner = pxPanel(g, r, p, { fill: right ? pal.accentSoft : '#FFFFFF', line, notch: 2, shadow: pal.shadow })
        txt(c, s, inner.x + inner.w / 2, inner.y + inner.h / 2, fs, pal.ink, 'center', inner.w * 0.92)
      })
      return
    }
    case 'g16': {
      const tracks = items.length ? items.slice(0, 4) : ['口播', '素材', '字幕']
      const n = tracks.length
      const lw = b.w * 0.2
      const th = (b.h - p * 2 * (n + 1)) / (n + 0.6)
      // 时间刻度
      for (let x = b.x + lw; x < b.x + b.w; x += p * 6) g.fillRect(snap(x, p), b.y, p, x % (p * 24) < p * 6 ? p * 3 : p * 2)
      tracks.forEach((s, i) => {
        const y = b.y + th * 0.6 + p * 2 + i * (th + p * 2)
        txt(c, s, b.x + lw * 0.45, y + th / 2, Math.min(th * 0.5, fsS), pal.ink, 'center', lw * 0.9, 700)
        let x = b.x + lw
        let j = 0
        while (x < b.x + b.w - p * 2) {
          const w = (b.w - lw) * (0.18 + hash(i * 7 + j) * 0.3)
          const k = prog(T, 0.1 + i * 0.15 + j * 0.12, 0.2)
          if (k > 0) pxPanel(g, { x, y, w: Math.min(w, b.x + b.w - x) * stepped(k, 4) - p, h: th }, p, { fill: [pal.accent, pal.accent2, '#8EC6EA', '#E28FA0'][i % 4]!, line, notch: 0 })
          x += w
          j += 1
        }
      })
      const ph = b.x + lw + ((T * 0.18) % 1) * (b.w - lw)
      g.fillStyle = '#E2574C'
      g.fillRect(snap(ph, p), b.y, p, b.h)
      g.fillRect(snap(ph - p, p), b.y, p * 3, p * 2)
      return
    }
    case 'g18': {
      const kids = items.slice(0, 4)
      const root = { x: b.x + b.w * 0.3, y: b.y + p, w: b.w * 0.4, h: Math.min(b.h * 0.26, p * 16) }
      const rk = stepped(prog(T, 0.05, 0.3), 5)
      if (rk > 0) {
        const ri = pxPanel(g, root, p, { fill: pal.accent2, line, notch: 2, shadow: pal.shadow, alpha: rk })
        txt(c, data.a ?? '', ri.x + ri.w / 2, ri.y + ri.h / 2, ri.h * 0.5, pal.ink, 'center', ri.w * 0.9, 900)
      }
      const n = Math.max(1, kids.length)
      const kw = (b.w - p * 3 * (n - 1)) / n
      const ky = b.y + b.h * 0.62
      kids.forEach((s, i) => {
        const k = stepped(prog(T, 0.35 + i * 0.15, 0.3), 5)
        if (k <= 0) return
        const x = b.x + i * (kw + p * 3)
        pxLine(g, root.x + root.w / 2, root.y + root.h, root.x + root.w / 2, (root.y + root.h + ky) / 2, p, line)
        pxLine(g, root.x + root.w / 2, (root.y + root.h + ky) / 2, x + kw / 2, (root.y + root.h + ky) / 2, p, line)
        pxLine(g, x + kw / 2, (root.y + root.h + ky) / 2, x + kw / 2, ky, p, line)
        const r = { x, y: ky, w: kw, h: Math.min(b.h * 0.3, p * 16) }
        const inner = pxPanel(g, r, p, { fill: pal.accentSoft, line: pal.accentDark, notch: 2 })
        txt(c, s, inner.x + inner.w / 2, inner.y + inner.h / 2, inner.h * 0.5, pal.accentDark, 'center', inner.w * 0.9, 800)
      })
      return
    }
    case 'g20': {
      const v = clamp01(num(data.value, 80) / 100)
      const R = Math.min(b.w * 0.42, b.h * 0.7)
      const cx = b.x + b.w / 2,
        cy = b.y + b.h * 0.78
      const step = p * 2
      g.save()
      for (let y = cy - R; y <= cy; y += step)
        for (let x = cx - R; x <= cx + R; x += step) {
          const d = Math.hypot(x - cx, y - cy)
          if (d > R || d < R * 0.7) continue
          const a = Math.atan2(cy - y, x - cx) / Math.PI
          g.fillStyle = a > 0.66 ? '#E2574C' : a > 0.33 ? pal.accent2 : pal.accent
          g.fillRect(snap(x, p), snap(y, p), step, step)
        }
      g.restore()
      const k = easeOut(prog(T, 0.2, 1)) * v + Math.sin(T * 3) * 0.01
      const a = Math.PI * (1 - k)
      pxLine(g, cx, cy, cx + Math.cos(a) * R * 0.85, cy - Math.sin(a) * R * 0.85, p, pal.panelLine)
      pxPanel(g, { x: cx - p * 3, y: cy - p * 3, w: p * 6, h: p * 6 }, p, { fill: line, notch: 1 })
      txt(c, Math.round(clamp01(k) * 100) + (data.a ? ' ' + data.a : ''), cx, b.y + fsS, fsS * 1.2, pal.ink, 'center', b.w, 900)
      return
    }
    case 'g21': {
      const n = Math.max(3, Math.min(4, items.length))
      const pts: Array<[number, number]> = n === 3 ? [[0.5, 0.18], [0.82, 0.78], [0.18, 0.78]] : [[0.25, 0.22], [0.75, 0.22], [0.75, 0.78], [0.25, 0.78]]
      const nw = b.w * 0.34,
        nh = Math.min(b.h * 0.26, p * 16)
      const run = (T * 0.4) % 1
      for (let i = 0; i < n; i += 1) {
        const [ax, ay] = pts[i]!,
          [bx, by] = pts[(i + 1) % n]!
        const x0 = b.x + ax * b.w,
          y0 = b.y + ay * b.h,
          x1 = b.x + bx * b.w,
          y1 = b.y + by * b.h
        if (prog(T, 0.3 + i * 0.2, 0.2) > 0) {
          const st = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / (p * 3)))
          g.fillStyle = pal.mute
          for (let s = 1; s < st; s += 1) g.fillRect(snap(lerp(x0, x1, s / st), p), snap(lerp(y0, y1, s / st), p), p, p)
          const f = (run * n - i + n) % n
          if (f < 1) sparkle(g, lerp(x0, x1, f), lerp(y0, y1, f), p, pal.accent2, 1)
        }
      }
      items.slice(0, n).forEach((s, i) => {
        const k = stepped(prog(T, 0.1 + i * 0.2, 0.25), 4)
        if (k <= 0) return
        const [ax, ay] = pts[i]!
        const r = { x: b.x + ax * b.w - nw / 2, y: b.y + ay * b.h - nh / 2, w: nw, h: nh }
        const hot = Math.floor(run * n) === i
        const inner = pxPanel(g, r, p, { fill: hot ? pal.accent2 : pal.accentSoft, line, notch: 2, shadow: pal.shadow })
        txt(c, s, inner.x + inner.w / 2, inner.y + inner.h / 2, inner.h * 0.5, pal.ink, 'center', inner.w * 0.9)
      })
      return
    }
    case 'g22': {
      const v = clamp01(num(data.value, 4) / 5)
      const sz = Math.min(b.w / 5.6, b.h * 0.42)
      const x0 = b.x + (b.w - sz * 5.4) / 2
      const k = easeOut(prog(T, 0.1, 1.2)) * v * 5
      for (let i = 0; i < 5; i += 1) {
        const on = i < Math.floor(k + 0.001)
        const cx = x0 + sz * (i * 1.1 + 0.5),
          cy = b.y + b.h * 0.42 + (on && i === Math.floor(k) - 1 ? -Math.round(Math.abs(Math.sin(T * 4))) * p : 0)
        drawPxIconC(g, 'star', cx, cy, sz, on ? c.ip : { ...c.ip, y: shade(pal.panel, -0.12) })
      }
      txt(c, `${(Math.min(k, 5)).toFixed(1)} / 5${data.a ? '  ' + data.a : ''}`, b.x + b.w / 2, b.y + b.h - fsS * 0.8, fsS * 1.2, pal.ink, 'center', b.w, 900)
      return
    }
    case 'g24': {
      const cats = items.slice(0, 3)
      const n = Math.max(1, cats.length)
      const fw = b.w / n
      const icons = ['image', 'film', 'music', 'book']
      cats.forEach((s, i) => {
        const cx = b.x + fw * (i + 0.5)
        const fy = b.y + b.h * 0.68
        drawPxIconC(g, 'folder', cx, fy, Math.min(fw * 0.6, b.h * 0.4), c.ip)
        txt(c, s, cx, b.y + b.h - fsS * 0.6, fsS, pal.ink, 'center', fw * 0.95)
        // 文件一个个落进文件夹
        for (let j = 0; j < 2; j += 1) {
          const k = prog(T, 0.2 + i * 0.3 + j * 0.5, 0.5)
          if (k <= 0 || k >= 1) continue
          const sx = b.x + b.w / 2,
            sy = b.y + fsS
          drawPxIconC(g, icons[i % icons.length]!, lerp(sx, cx, stepped(k, 6)), lerp(sy, fy - fsS, stepped(k, 6)), fsS * 1.6, c.ip)
        }
      })
      return
    }
    case 'g25': {
      const r = inset(b, b.w * 0.06, b.h * 0.06)
      const inner = pxPanel(g, r, p, { fill: pal.capBg, line, notch: 2, shadow: pal.shadow })
      const pic = c.pics?.find(Boolean) ?? null
      const scr = { x: inner.x + p, y: inner.y + p, w: inner.w - p * 2, h: inner.h - p * 8 }
      if (pic) {
        g.save()
        g.beginPath()
        g.rect(scr.x, scr.y, scr.w, scr.h)
        g.clip()
        const s = Math.max(scr.w / pic.iw, scr.h / pic.ih)
        g.drawImage(pic.img, scr.x + (scr.w - pic.iw * s) / 2, scr.y + (scr.h - pic.ih * s) / 2, pic.iw * s, pic.ih * s)
        g.restore()
      } else {
        g.fillStyle = shade(pal.capBg, 0.12)
        g.fillRect(scr.x, scr.y, scr.w, scr.h)
      }
      const pulse = 1 + Math.round(Math.sin(T * 4)) * 0.06
      drawPxIconC(g, 'play', scr.x + scr.w / 2, scr.y + scr.h / 2, Math.min(scr.w, scr.h) * 0.4 * pulse, c.ip)
      const bar = { x: inner.x + p * 3, y: inner.y + inner.h - p * 5, w: inner.w - p * 6, h: p * 2 }
      g.fillStyle = shade(pal.capBg, 0.3)
      g.fillRect(bar.x, bar.y, bar.w, bar.h)
      g.fillStyle = pal.accent
      const pr = (T * 0.15) % 1
      g.fillRect(bar.x, bar.y, snap(bar.w * pr, p), bar.h)
      g.fillStyle = '#FFFFFF'
      g.fillRect(snap(bar.x + bar.w * pr - p, p), bar.y - p, p * 3, p * 4)
      if (data.a) {
        const lb = { x: r.x + r.w - Math.min(r.w * 0.45, p * 40), y: r.y - p * 2, w: Math.min(r.w * 0.45, p * 40), h: p * 9 }
        const li = pxPanel(g, lb, p, { fill: pal.accentSoft, line: pal.accentDark, notch: 2 })
        txt(c, data.a, li.x + li.w / 2, li.y + li.h / 2, li.h * 0.6, pal.accentDark, 'center', li.w * 0.9)
      }
      return
    }
  }
  // g01（默认）：参考图同款——几步图标格，中间箭头，箭头上走一个亮点；当前步一跳一跳
  const n = Math.max(2, Math.min(4, items.length || 3))
  const gapW = Math.min(b.w * 0.07, p * 12)
  const cw = (b.w - gapW * (n - 1)) / n
  const ch = Math.min(b.h, cw * 1.05)
  const y0 = b.y + (b.h - ch) / 2
  const hot = Math.floor(T / 1.2) % n
  for (let i = 0; i < n; i += 1) {
    const k = stepped(prog(T, 0.1 + i * 0.22, 0.3), 5)
    if (k <= 0) continue
    const x = b.x + i * (cw + gapW)
    const on = i === hot && T > 0.1 + n * 0.22
    const bob = on ? -Math.round(Math.abs(Math.sin(T * 5))) * p : 0
    const cell = { x, y: y0 + bob + snap((1 - k) * p * 6, p), w: cw, h: ch }
    g.save()
    g.globalAlpha *= Math.min(1, k * 2)
    const inner = stepCell(c, cell, i, items[i] ?? '', on)
    const lab = c.th.step === 'caption' ? '' : items[i] ?? ''
    const iconB = lab ? { ...inner, h: inner.h * 0.68 } : inner
    const ic = (c.pal && data.icons?.[i]) || STEP_ICONS[i % STEP_ICONS.length]!
    drawPxIconC(g, ic, iconB.x + iconB.w / 2, iconB.y + iconB.h / 2 + (c.th.step === 'num' ? p * 2 : 0), Math.min(iconB.w, iconB.h) * 0.8, c.ip)
    if (lab) txt(c, lab, inner.x + inner.w / 2, inner.y + inner.h * 0.84, Math.min(inner.h * 0.2, inner.w * 0.17), pal.ink, 'center', inner.w * 0.92, 800)
    // 停稳后的小光点
    if (on) sparkle(g, inner.x + inner.w - p * 3, inner.y + p * 3, p, pal.accent2, 1 + (Math.floor(T * 6) % 2))
    g.restore()
    if (i < n - 1 && prog(T, 0.25 + i * 0.22, 0.2) > 0) {
      const ax = x + cw + gapW * 0.15,
        ay = y0 + ch / 2
      pxArrow(g, ax, ay, p, pal.panelLine, Math.max(2, Math.round((gapW * 0.7) / p)))
      const run = (T * 1.5 + i * 0.4) % 1
      g.fillStyle = pal.accent2
      g.fillRect(snap(ax + run * gapW * 0.5, p), snap(ay - p * 2, p), p, p)
    }
  }
  void S
}
