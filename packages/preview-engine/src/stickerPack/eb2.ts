/**
 * 贴纸「人像排版」分类（pk-eb2-）：配套的贴纸动画，照口播排版参考图里反复出现的小元件画：
 * 红色圆形对勾、鼠标点击、立体红色感叹号、手绘问号、小皇冠、接缝胶囊标签、黄色波浪下划线、红印章、
 * 漂浮科技几何、粉色虚线圈、荧光笔划过、时间轴月份牌。
 *
 * 和「人物聚焦」的贴纸（手绘箭头、红笔圈、情绪符号这类淡淡的手绘示意）分开：这里是排版件 —— 实心、立体、成套。
 * 每张都自带 sounds（放上时间线时由桌面端合成挂到片段上）。坐标与时间约定见 kit.ts（100 单位 = 画面短边 30%，时间按秒）。
 */

import type { MotionSoundCue } from '../motionSound'
import type { StickerAssetDef } from '../stickers'
import {
  F,
  PI,
  TAU,
  checkPts,
  circ,
  drop,
  ease,
  fill,
  glow,
  lerp,
  lg,
  noShadow,
  pColor,
  pRange,
  pSelect,
  pText,
  pack,
  popScale,
  rr,
  rrc,
  ring,
  scaleAt,
  seg,
  shade,
  spark,
  stroke,
  text,
  trim,
  wobble,
  bez,
  type PackSpec,
  type S
} from './kit'

export const EB2_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>, sounds: MotionSoundCue[]): void => {
  EB2_STICKERS.push({ ...pack({ ...spec, cat: 'eb2' }), sounds })
}

/** 入场弹出（0 → 1，带过冲） */
function popIn(s: S, dur = 0.32, delay = 0, from = 0.2, over = 2): number {
  return Math.max(0.001, popScale(s.in(dur, delay), from, over))
}

// ── 1. 红色圆形对勾 ────────────────────────────────────────────────

add(
  {
    id: 'pk-eb2-check',
    name: '红色圆形对勾',
    box: [80, 80],
    at: [0.72, 0.3],
    kw: '对勾 打勾 勾选 正确 完成 清单 红色',
    note: '清单每一条后面弹一个：红色圆底 + 白边，白色对勾一笔画出来。和动效「清单打勾面板」同款，单独贴在任意一行后面',
    params: [pColor('color', '圆底颜色', '#E8343A')],
    draw: (s) => {
      const c = s.c
      const k = popIn(s, 0.3)
      scaleAt(c, 0, 0, k)
      circ(c, 0, 0, 38)
      drop(s, 0.3, 8, 3)
      fill(c, '#FFFFFF')
      noShadow(c)
      circ(c, 0, 0, 32)
      fill(c, lg(c, 0, -32, 0, 32, shade(s.col('color', '#E8343A'), 0.12), s.col('color', '#E8343A')))
      trim(c, checkPts(0, 2, 34), ease.out2(s.in(0.25, 0.15)))
      stroke(c, '#FFFFFF', 7)
      ring(s, 0, 0, 0.12, 36, 60, 'rgba(255,255,255,0.8)', 3, 0.4)
    }
  },
  [{ at: 0.12, sfx: 'correct', gain: -12 }]
)

// ── 2. 鼠标点击 ────────────────────────────────────────────────────

add(
  {
    id: 'pk-eb2-cursor',
    name: '鼠标指针点击',
    box: [100, 100],
    at: [0.66, 0.62],
    kw: '鼠标 指针 点击 选中 光标 操作 教程',
    note: '鼠标指针从右下滑过来、点一下（按下缩一点 + 一圈波纹）。配字幕动画「选中高亮」或贴在要点的按钮上；指针尖在贴纸中心',
    params: [
      pSelect('from', '从哪滑进来', 'br', [
        ['br', '右下'],
        ['r', '右边'],
        ['b', '下面']
      ]),
      pColor('color', '指针颜色', '#FFFFFF')
    ],
    draw: (s) => {
      const c = s.c
      const from = s.str('from', 'br')
      const k = ease.out3(s.in(0.45))
      const [fx, fy] = from === 'r' ? [70, 0] : from === 'b' ? [0, 70] : [55, 55]
      const press = s.in(0.12, 0.5)
      const down = press > 0 && press < 1 ? Math.sin(press * PI) : 0
      ring(s, 0, 0, 0.55, 6, 34, 'rgba(255,255,255,0.9)', 3, 0.45)
      c.save()
      c.translate(lerp(fx, 0, k), lerp(fy, 0, k))
      scaleAt(c, 0, 0, 1 - down * 0.15)
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(0, 42)
      c.lineTo(10, 32)
      c.lineTo(18, 49)
      c.lineTo(25, 46)
      c.lineTo(17, 30)
      c.lineTo(30, 29)
      c.closePath()
      drop(s, 0.4, 6, 3)
      c.lineJoin = 'round'
      fill(c, s.col('color', '#FFFFFF'))
      noShadow(c)
      stroke(c, '#111111', 3)
      c.restore()
    }
  },
  [{ at: 0.52, sfx: 'mouse-click', gain: -10 }]
)

// ── 3. 立体红色感叹号 ──────────────────────────────────────────────

add(
  {
    id: 'pk-eb2-alert',
    name: '立体红色感叹号（双）',
    box: [110, 150],
    at: [0.24, 0.42],
    kw: '感叹号 立体 红色 警示 注意 重点 震惊',
    note: '两个立体红色感叹号一前一后弹出来、斜着抖一下：讲到「注意」「千万别」「重点来了」时贴在头侧。和人物聚焦 的黄色手绘感叹号是两种风格',
    params: [pColor('color', '颜色', '#F22B2B')],
    draw: (s) => {
      const c = s.c
      const col = s.col('color', '#F22B2B')
      const one = (x: number, y: number, h: number, rot: number, delay: number): void => {
        const k = popIn(s, 0.32, delay, 0.1, 2.4)
        const shake = s.t > delay + 0.3 ? Math.sin(s.t * 26) * 0.03 * Math.max(0, 1 - (s.t - delay - 0.3) / 0.5) : 0
        c.save()
        c.translate(x, y)
        c.rotate(rot + shake)
        scaleAt(c, 0, 0, k)
        const w = h * 0.3
        // 往右下叠 6 层暗色当厚度，最上面一层是受光的正面
        for (let depth = 6; depth >= 0; depth -= 1) {
          const dx = depth * 1.3
          const dy = depth * 1.1
          c.beginPath()
          c.moveTo(-w / 2 + dx, -h / 2 + dy)
          c.lineTo(w / 2 + dx, -h / 2 + dy)
          c.lineTo(w * 0.28 + dx, h * 0.18 + dy)
          c.lineTo(-w * 0.28 + dx, h * 0.18 + dy)
          c.closePath()
          c.moveTo(w * 0.33 + dx, h * 0.38 + dy)
          c.arc(dx, h * 0.38 + dy, w * 0.33, 0, TAU)
          if (depth === 0) fill(c, lg(c, -w / 2, -h / 2, w / 2, h / 2, shade(col, 0.25), col))
          else {
            if (depth === 6) drop(s, 0.35, 8, 4)
            fill(c, shade(col, -0.45))
            noShadow(c)
          }
        }
        c.restore()
      }
      one(-26, 6, 110, -0.32, 0.08)
      one(28, -10, 130, -0.12, 0)
    }
  },
  [{ at: 0.02, sfx: 'shock', gain: -12 }]
)

// ── 4. 手绘问号 ────────────────────────────────────────────────────

add(
  {
    id: 'pk-eb2-qmark',
    name: '手绘问号（白色空心大问号 + 小问号）',
    box: [110, 120],
    at: [0.7, 0.32],
    kw: '问号 疑问 手绘 白色 思考 为什么 没思路',
    note: '一大一小两个白色手绘空心问号，描线画出来后一直轻轻晃。说「为什么」「没思路」「怎么办」时贴在头侧',
    params: [pColor('color', '颜色', '#FFFFFF')],
    draw: (s) => {
      const c = s.c
      const col = s.col('color', '#FFFFFF')
      const q = (x: number, y: number, sc: number, delay: number, rot: number): void => {
        c.save()
        c.translate(x, y + s.osc(1.8, delay) * 2)
        c.rotate(rot + s.osc(2.4, delay) * 0.06)
        c.scale(sc, sc)
        const pts = wobble(bez([-18, -18], [-14, -44], [26, -44], [20, -16], 20).concat(bez([20, -16], [16, -2], [0, 0], [0, 14], 14)), 0.6, 5 + delay * 10)
        trim(c, pts, ease.out2(s.in(0.45, delay)))
        stroke(c, '#1a1a1a', 14)
        trim(c, pts, ease.out2(s.in(0.45, delay)))
        stroke(c, col, 8)
        const kd = s.in(0.15, delay + 0.4)
        if (kd > 0) {
          circ(c, 0, 30, 6 * popScale(kd, 0.2, 2))
          fill(c, col)
          c.lineWidth = 3
          c.strokeStyle = '#1a1a1a'
          c.stroke()
        }
        c.restore()
      }
      q(-12, 10, 1.4, 0, -0.12)
      q(38, 22, 0.8, 0.25, 0.2)
    }
  },
  [{ at: 0.05, sfx: 'question', gain: -11 }]
)

// ── 5. 小皇冠 ──────────────────────────────────────────────────────

add(
  {
    id: 'pk-eb2-crown',
    name: '小皇冠（金色，戴在头像上）',
    box: [100, 80],
    at: [0.66, 0.2],
    kw: '皇冠 金色 王者 第一 头像 冠军 博主',
    note: '歪戴在圆头像 / 人物头顶的小金皇冠，弹下来落定后闪一下光。博主自我介绍、排名第一、「王者」时用',
    params: [pRange('tilt', '歪的角度', 18, -40, 40, 1, 'look', '°')],
    draw: (s) => {
      const c = s.c
      const k = s.in(0.4)
      const drop0 = (1 - ease.bounce(k)) * -40
      c.save()
      c.translate(0, drop0)
      c.rotate((s.num('tilt', 18) * PI) / 180)
      c.beginPath()
      c.moveTo(-40, 24)
      c.lineTo(-44, -14)
      c.lineTo(-22, 4)
      c.lineTo(0, -28)
      c.lineTo(22, 4)
      c.lineTo(44, -14)
      c.lineTo(40, 24)
      c.closePath()
      drop(s, 0.35, 6, 3)
      fill(c, lg(c, 0, -28, 0, 24, '#FFF3B0', '#F2C230', '#B8801C'))
      noShadow(c)
      stroke(c, '#7A4E10', 3)
      rrc(c, 0, 26, 84, 12, 5)
      fill(c, lg(c, 0, 20, 0, 32, '#F6D25A', '#A9741A'))
        ;[-44, 0, 44].forEach((x, i) => {
          circ(c, x, i === 1 ? -30 : -16, 6)
          fill(c, i === 1 ? '#FF4D6D' : '#5EC8FF')
        })
      const g = seg(s.t, 0.45, 0.9)
      if (g > 0 && g < 1) {
        c.save()
        glow(s, '#FFFFFF', 10)
        spark(c, 30, -20, 12 * Math.sin(g * PI), 0.2, g)
        fill(c, '#FFFFFF')
        c.restore()
      }
      c.restore()
    }
  },
  [{ at: 0.3, sfx: 'bling', gain: -12 }]
)

// ── 6. 接缝胶囊标签 ────────────────────────────────────────────────

add(
  {
    id: 'pk-eb2-seam-tag',
    name: '接缝胶囊标签（白边彩色胶囊）',
    box: [210, 64],
    at: [0.5, 0.5],
    kw: '标签 胶囊 接缝 分屏 小标题 主标题 绿色',
    note: '压在上下两块画面接缝上的小标题牌：彩色胶囊 + 粗白边 + 白字，弹出来。上下分屏、条带排版的分界线上用',
    params: [pText('text', '文字', '主标题内容'), pColor('color', '底色', '#1D9A5B'), pColor('ink', '字色', '#FFFFFF')],
    draw: (s) => {
      const c = s.c
      const str = s.str('text', '主标题内容')
      const k = popIn(s, 0.32)
      scaleAt(c, 0, 0, k)
      c.font = `900 30px ${F.hei}`
      const w = Math.min(200, c.measureText(str).width + 46)
      rrc(c, 0, 0, w, 52, 26)
      drop(s, 0.35, 8, 3)
      fill(c, '#FFFFFF')
      noShadow(c)
      rrc(c, 0, 0, w - 10, 42, 21)
      fill(c, lg(c, 0, -21, 0, 21, shade(s.col('color', '#1D9A5B'), 0.15), s.col('color', '#1D9A5B')))
      text(s, str, 0, 1, { size: 26, weight: 900, fill: s.col('ink', '#FFFFFF'), maxW: w - 34 })
    }
  },
  [{ at: 0.02, sfx: 'pop', gain: -12 }]
)

// ── 7. 黄色波浪下划线 ──────────────────────────────────────────────

add(
  {
    id: 'pk-eb2-wave',
    name: '黄色波浪下划线',
    box: [220, 40],
    at: [0.6, 0.78],
    kw: '波浪线 下划线 黄色 强调 封面 重点',
    note: '封面大字 / 重点词底下的一笔黄色波浪线，从左往右画出来。贴在字下面（宽度用「大小」调）',
    params: [pColor('color', '颜色', '#FFD84A'), pRange('waves', '波数', 4, 2, 8, 1)],
    draw: (s) => {
      const c = s.c
      const n = Math.round(s.num('waves', 4))
      const pts: Array<[number, number]> = []
      for (let i = 0; i <= 80; i += 1) {
        const u = i / 80
        pts.push([-100 + 200 * u, Math.sin(u * n * TAU) * 7])
      }
      trim(c, pts, ease.out2(s.in(0.45)))
      stroke(c, 'rgba(0,0,0,0.35)', 12)
      trim(c, pts, ease.out2(s.in(0.45)))
      stroke(c, s.col('color', '#FFD84A'), 8)
    }
  },
  [{ at: 0.02, sfx: 'swipe-text', gain: -13 }]
)

// ── 8. 红印章 ──────────────────────────────────────────────────────

add(
  {
    id: 'pk-eb2-seal',
    name: '红印章（盖章落下）',
    box: [100, 100],
    at: [0.22, 0.24],
    kw: '印章 盖章 红色 国风 书法 判决 认证',
    note: '方形朱红印章「啪」地盖下来（由大到小 + 一圈压痕），字可改 1–4 个。国风标题、判决结果、「官方认证」时用',
    params: [pText('text', '印章字（1–4 个）', '剪辑'), pColor('color', '印泥颜色', '#C62828')],
    draw: (s) => {
      const c = s.c
      const list = Array.from(s.str('text', '剪辑').replace(/\s+/g, '')).slice(0, 4)
      const u = s.in(0.22)
      const k = u >= 1 ? 1 : 1.8 - 0.8 * ease.in2(u)
      const col = s.col('color', '#C62828')
      c.save()
      c.globalAlpha *= Math.min(1, u * 3)
      c.rotate(-0.06)
      scaleAt(c, 0, 0, k)
      rr(c, -42, -42, 84, 84, 8)
      fill(c, col)
      // 印泥不匀：几块浅斑
      c.save()
      rr(c, -42, -42, 84, 84, 8)
      c.clip()
      for (let i = 0; i < 18; i += 1) {
        circ(c, -40 + ((i * 37) % 80), -40 + ((i * 53) % 80), 3 + (i % 4))
        fill(c, 'rgba(255,240,230,0.18)')
      }
      c.restore()
      rr(c, -36, -36, 72, 72, 4)
      stroke(c, 'rgba(255,244,236,0.9)', 3)
      const n = list.length
      const cols = n > 2 ? 2 : 1
      const rows = Math.ceil(n / cols)
      list.forEach((ch, i) => {
        const col0 = cols === 2 ? (i < rows ? 1 : 0) : 0
        const row = cols === 2 ? i % rows : i
        const x = cols === 2 ? (col0 === 1 ? 15 : -15) : 0
        const y = (row - (rows - 1) / 2) * (60 / rows)
        text(s, ch, x, y, { size: n === 1 ? 52 : 30, font: F.kai, weight: 900, fill: '#FFF4EC' })
      })
      c.restore()
      if (u >= 1) ring(s, 0, 0, 0.22, 44, 70, 'rgba(198,40,40,0.5)', 3, 0.35)
    }
  },
  [{ at: 0.2, sfx: 'stamp', gain: -10 }]
)

// ── 9. 漂浮科技几何 ────────────────────────────────────────────────

add(
  {
    id: 'pk-eb2-geo',
    name: '漂浮科技几何（三角 / 方块 / 叉 / 播放键）',
    box: [240, 180],
    at: [0.5, 0.3],
    kw: '科技 几何 漂浮 三角 方块 装饰 背景 粒子',
    note: '一小团漂浮的线框几何（三角、方块、叉、播放键）慢慢往上飘、忽明忽暗：暗色科技版面里人物周围点缀用，放大了也可以铺半屏',
    params: [pColor('color', '颜色', '#D8E6FF'), pRange('count', '数量', 18, 6, 40, 1)],
    draw: (s) => {
      const c = s.c
      const n = Math.round(s.num('count', 18))
      const col = s.col('color', '#D8E6FF')
      const k = s.in(0.5)
      for (let i = 0; i < n; i += 1) {
        const h1 = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1
        const h2 = Math.abs(Math.sin(i * 78.233) * 12345.678) % 1
        const kind = Math.floor(h1 * 4)
        const size = 6 + h2 * 10
        const x = -110 + ((h1 * 997) % 1) * 220 + Math.sin(s.t * 0.7 + i) * 4
        const y = 80 - ((((h2 * 731) % 1) * 160 + s.t * (6 + h1 * 10)) % 160)
        const a = k * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(s.t * 2.2 + i * 1.7)))
        c.save()
        c.globalAlpha *= a
        c.translate(x, y)
        c.rotate(h2 * TAU + s.t * 0.3 * (h1 - 0.5))
        c.beginPath()
        if (kind === 0) {
          c.moveTo(-size * 0.5, -size * 0.6)
          c.lineTo(size * 0.6, 0)
          c.lineTo(-size * 0.5, size * 0.6)
          c.closePath()
        } else if (kind === 1) c.rect(-size / 2, -size / 2, size, size)
        else if (kind === 2) {
          c.moveTo(-size / 2, -size / 2)
          c.lineTo(size / 2, size / 2)
          c.moveTo(size / 2, -size / 2)
          c.lineTo(-size / 2, size / 2)
        } else {
          c.moveTo(-size * 0.6, 0)
          c.lineTo(size * 0.6, 0)
        }
        stroke(c, col, 2)
        c.restore()
      }
    }
  },
  [{ at: 0.05, sfx: 'hologram', gain: -18 }]
)

// ── 10. 粉色虚线圈 ─────────────────────────────────────────────────

add(
  {
    id: 'pk-eb2-dash-ring',
    name: '虚线圈（转着画出来）',
    box: [170, 170],
    at: [0.5, 0.4],
    kw: '虚线 圆圈 圈出来 头像 蒙版 粉色 转动',
    note: '一圈虚线绕着画出来、之后慢慢转：套在圆形人像窗 / 圆头像外面，或者圈住画面里的东西。颜色默认粉，参考图里也常用白',
    params: [pColor('color', '颜色', '#FF8FAB'), pRange('lw', '线粗', 5, 2, 10, 0.5), pRange('rw', '半径', 76, 30, 84, 1)],
    draw: (s) => {
      const c = s.c
      const r = s.num('rw', 76)
      const k = ease.out2(s.in(0.6))
      c.save()
      c.rotate(s.t * 0.4)
      c.setLineDash([16, 11])
      c.beginPath()
      c.arc(0, 0, r, -PI / 2, -PI / 2 + TAU * k)
      drop(s, 0.25, 4, 1)
      stroke(c, s.col('color', '#FF8FAB'), s.num('lw', 5), 'butt')
      c.restore()
    }
  },
  [{ at: 0.02, sfx: 'swipe', gain: -14 }]
)

// ── 11. 荧光笔划过 ─────────────────────────────────────────────────

add(
  {
    id: 'pk-eb2-marker',
    name: '荧光笔划过（半透明色条从左往右）',
    box: [240, 44],
    at: [0.5, 0.5],
    kw: '荧光笔 高亮 划重点 标记 文件 报纸 文章',
    note: '在文件 / 报纸 / 文章素材上划重点：一条半透明的荧光色条从左往右划过去（两头有点毛边）。贴在要高亮的那一行上，宽度用「大小」调',
    params: [
      pSelect('tone', '颜色', 'blue', [
        ['blue', '天蓝'],
        ['yellow', '亮黄'],
        ['orange', '橙'],
        ['pink', '粉']
      ]),
      pRange('alpha', '浓度', 0.55, 0.2, 0.9, 0.01)
    ],
    draw: (s) => {
      const c = s.c
      const tone = ({ blue: '#4FC3FF', yellow: '#FFE24A', orange: '#FF8A2A', pink: '#FF6FB0' } as Record<string, string>)[s.str('tone', 'blue')] ?? '#4FC3FF'
      const k = ease.out2(s.in(0.45))
      const end = lerp(-110, 110, k)
      c.save()
      c.globalAlpha *= s.num('alpha', 0.55)
      c.beginPath()
      c.moveTo(-112, -14)
      for (let x = -112; x <= end; x += 8) c.lineTo(x, -15 + Math.sin(x * 0.3) * 1.4)
      c.lineTo(end + 3, 0)
      c.lineTo(end, 15)
      for (let x = end; x >= -112; x -= 8) c.lineTo(x, 15 + Math.sin(x * 0.27 + 1) * 1.4)
      c.closePath()
      fill(c, tone)
      c.restore()
    }
  },
  [{ at: 0.02, sfx: 'swipe-text', gain: -13, pitch: 3 }]
)

// ── 12. 时间轴月份牌 ───────────────────────────────────────────────

add(
  {
    id: 'pk-eb2-month',
    name: '时间轴月份牌（黄线 + 菱形牌）',
    box: [260, 54],
    at: [0.5, 0.86],
    kw: '时间轴 月份 日期 菱形 黄线 时间线 七月',
    note: '画面底部一条黄色时间线从中间往两边拉开，正中一块菱形牌写月份 / 日期（「七月」「Day 3」）。按时间顺序讲事情时每段换一个字',
    params: [pText('text', '牌子上的字', '七月'), pColor('color', '线和牌的颜色', '#FFE24A'), pColor('ink', '字色', '#1A1A1A')],
    draw: (s) => {
      const c = s.c
      const col = s.col('color', '#FFE24A')
      const kl = ease.out3(s.in(0.45))
      c.save()
      c.fillStyle = col
      c.fillRect(-125 * kl, -2.5, 250 * kl, 5)
      c.restore()
      const kt = popIn(s, 0.3, 0.15)
      scaleAt(c, 0, 0, kt)
      c.beginPath()
      c.moveTo(-44, 0)
      c.lineTo(-30, -18)
      c.lineTo(30, -18)
      c.lineTo(44, 0)
      c.lineTo(30, 18)
      c.lineTo(-30, 18)
      c.closePath()
      drop(s, 0.3, 6, 2)
      fill(c, col)
      noShadow(c)
      text(s, s.str('text', '七月'), 0, 1, { size: 22, weight: 900, fill: s.col('ink', '#1A1A1A'), italic: true, maxW: 66 })
    }
  },
  [{ at: 0.15, sfx: 'ding', gain: -13 }]
)
