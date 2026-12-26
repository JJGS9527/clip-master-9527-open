/**
 * 贴纸「人物聚焦」分类（pk-eb1-）：配套的小贴纸，按《剪辑技巧整理》里「极简的线、箭头、圆点、红白字做示意」
 * 「补充的小字和贴纸淡淡放着，不抢画面」「可以用同一个贴纸串起全片」来画：
 * 白色手绘箭头（实线 / 虚线，描线生长）、红笔圈、圆点标注、闪烁星点、拍立得相框（中间透明，照片当贴纸用）、
 * 怒气符号、无语省略号、头顶小乌云、尴尬黑线、感叹号、冒小爱心、胶带标签，
 * 以及手作一组（会轻轻抖的蜡笔线，笔触在 ../eb1Craft.ts）：大汗滴、晕乎乎、犯困 Zzz、哼歌音符、头顶小花、纸飞机。
 *
 * 「加效果就配音效」：每张都自带 sounds（放上时间线时由桌面端合成挂到片段上）。
 * 坐标与时间约定见 kit.ts（100 单位 = 画面短边 30%，时间按秒）。
 */

import type { MotionSoundCue } from '../motionSound'
import type { StickerAssetDef } from '../stickers'
import { boilSeed, doodle, inkStrokes, strokePath, wobbleStrokes, type CraftPt } from '../eb1Craft'
import {
  F,
  PI,
  TAU,
  along,
  bez,
  circ,
  cloud,
  drop,
  ease,
  fill,
  glow,
  heart,
  lerp,
  lg,
  noShadow,
  noise,
  pColor,
  pRange,
  pSelect,
  pText,
  pToggle,
  pack,
  popScale,
  rgba,
  rnd,
  rrc,
  scaleAt,
  scribbleRing,
  seg,
  shade,
  spark,
  stroke,
  text,
  trim,
  wobble,
  type PackSpec,
  type S
} from './kit'

export const EB1_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>, sounds: MotionSoundCue[]): void => {
  EB1_STICKERS.push({ ...pack({ ...spec, cat: 'eb1' }), sounds })
}

/** 白线条压在画面上：先描一道半透明深色宽线垫底（亮背景上也看得见），再描本色 */
function inkLine(c: CanvasRenderingContext2D, color: string, w: number, under = 0.32): void {
  stroke(c, `rgba(20,22,26,${under})`, w + 3.5)
  stroke(c, color, w)
}

/** 箭头的两撇（tip 是尖，a 是前进方向） */
function arrowWings(c: CanvasRenderingContext2D, tip: { x: number; y: number; a: number }, len: number): void {
  c.beginPath()
  c.moveTo(tip.x + Math.cos(tip.a + PI * 0.8) * len, tip.y + Math.sin(tip.a + PI * 0.8) * len)
  c.lineTo(tip.x, tip.y)
  c.lineTo(tip.x + Math.cos(tip.a - PI * 0.8) * len, tip.y + Math.sin(tip.a - PI * 0.8) * len)
}

/** 入场弹出（0 → 1，带过冲），已经弹完返回 1 */
function popIn(s: S, dur = 0.32, delay = 0, from = 0.2, over = 2): number {
  return Math.max(0.001, popScale(s.in(dur, delay), from, over))
}

// ── 1. 白色手绘箭头 ────────────────────────────────────────────────

add(
  {
    id: 'pk-eb1-arrow',
    name: '白色手绘箭头',
    box: [160, 90],
    at: [0.62, 0.56],
    kw: '箭头 白色箭头 手绘 线条 生长 指向 示意 局部讲解 虚线',
    note: '一笔带弧度的白色手绘箭头，从尾到头描出来、到头再弹出箭尖。局部讲解时指向要看的地方；不要太大也不要太小，一屏一个',
    params: [
      pSelect('dir', '方向', 'right', [
        ['right', '指向右边'],
        ['left', '指向左边'],
        ['down', '指向下面'],
        ['up', '指向上面']
      ]),
      pSelect('line', '线型', 'solid', [
        ['solid', '实线'],
        ['dash', '虚线']
      ]),
      pColor('color', '颜色', '#FFFFFF')
    ],
    draw: (s) => {
      const c = s.c
      const col = s.col('color', '#FFFFFF')
      const dir = s.str('dir', 'right')
      c.save()
      if (dir === 'left') c.scale(-1, 1)
      else if (dir === 'down') c.rotate(PI / 2)
      else if (dir === 'up') c.rotate(-PI / 2)
      c.translate(0, s.osc(2.2) * 1.2)
      const pts = wobble(bez([-70, 26], [-34, -36], [18, -38], [64, -6], 40), 0.9, 7)
      const u = ease.out2(s.in(0.5))
      c.lineJoin = 'round'
      c.lineCap = 'round'
      if (s.str('line', 'solid') === 'dash') c.setLineDash([9, 8])
      trim(c, pts, u)
      inkLine(c, col, 5)
      c.setLineDash([])
      const kw = s.in(0.18, 0.42)
      if (kw > 0) {
        const tip = along(pts, 0.999)
        arrowWings(c, tip, 17 * popScale(kw, 0.3, 2.4))
        inkLine(c, col, 5)
      }
      c.restore()
    }
  },
  [{ at: 0.02, sfx: 'swipe-text', gain: -12 }]
)

// ── 2. 红笔圈 ──────────────────────────────────────────────────────

add(
  {
    id: 'pk-eb1-circle',
    name: '红笔圈',
    box: [150, 100],
    at: [0.5, 0.5],
    kw: '圈 红圈 画圈 红笔 标注 重点 圈出来 手绘',
    note: '一笔红色手绘圈（起笔和落笔不重合），0.5 秒画完。把画面里要讲的东西圈出来，圈的宽高可以单独调',
    params: [
      pRange('rw', '圈的宽度', 136, 50, 220, 1),
      pRange('rh', '圈的高度', 84, 30, 180, 1),
      pRange('lw', '笔画粗细', 5, 2, 10, 0.5),
      pColor('color', '颜色', '#FF3B30')
    ],
    draw: (s) => {
      const c = s.c
      const col = s.col('color', '#FF3B30')
      const pts = scribbleRing(0, 0, s.num('rw', 136) / 2, s.num('rh', 84) / 2, 4, 1.14, 72)
      trim(c, pts, ease.out2(s.in(0.5)))
      c.save()
      drop(s, 0.28, 5, 1.5)
      stroke(c, col, s.num('lw', 5))
      c.restore()
    }
  },
  [{ at: 0.02, sfx: 'swipe-text', gain: -14, pitch: -2 }]
)

// ── 3. 圆点标注 ────────────────────────────────────────────────────

add(
  {
    id: 'pk-eb1-pin',
    name: '圆点标注',
    box: [180, 60],
    at: [0.6, 0.42],
    kw: '圆点 标注 示意 引线 说明 指示 局部 讲解 产品 标签',
    note: '红色圆点 + 一圈呼吸光圈，引出一条白线和一行白字。讲画面里某个局部时用，圆点对准那个东西（拖位置），字可以放左边或右边',
    params: [
      pText('text', '标注文字', '这里是重点'),
      pSelect('side', '文字在哪边', 'right', [
        ['right', '右边'],
        ['left', '左边']
      ]),
      pColor('color', '圆点颜色', '#FF4D4F')
    ],
    draw: (s) => {
      const c = s.c
      const col = s.col('color', '#FF4D4F')
      const dir = s.str('side', 'right') === 'left' ? -1 : 1
      const x0 = -72 * dir
      // 圆点 + 呼吸光圈
      const kd = popIn(s, 0.28, 0, 0.2, 2.4)
      const ph = s.still ? 0.4 : s.ph(1.4)
      c.save()
      c.globalAlpha *= (1 - ph) * 0.8
      circ(c, x0, 0, 7 + ph * 13)
      stroke(c, col, 2.2)
      c.restore()
      c.save()
      scaleAt(c, x0, 0, kd)
      drop(s, 0.35, 5, 1.5)
      circ(c, x0, 0, 7.5)
      fill(c, '#FFFFFF')
      noShadow(c)
      circ(c, x0, 0, 4.6)
      fill(c, col)
      c.restore()
      // 引线
      const kl = ease.out3(s.in(0.3, 0.16))
      if (kl > 0) {
        c.beginPath()
        c.moveTo(x0 + 11 * dir, 0)
        c.lineTo(x0 + (11 + 46 * kl) * dir, 0)
        inkLine(c, '#FFFFFF', 2.4, 0.26)
      }
      // 字
      const kt = s.in(0.3, 0.36)
      if (kt > 0) {
        const tx = x0 + 64 * dir
        text(s, s.str('text', '这里是重点'), tx - (1 - ease.out3(kt)) * 8 * dir, -1, {
          size: 19,
          weight: 800,
          fill: '#FFFFFF',
          align: dir > 0 ? 'left' : 'right',
          sh: ['rgba(0,0,0,0.55)', 6, 1.5],
          alpha: ease.out2(kt),
          maxW: 110
        })
      }
    }
  },
  [
    { at: 0.02, sfx: 'pop', gain: -12 },
    { at: 0.36, sfx: 'swipe-text', gain: -15 }
  ]
)

// ── 4. 闪烁星点 ────────────────────────────────────────────────────

add(
  {
    id: 'pk-eb1-twinkle',
    name: '闪烁星点',
    box: [130, 110],
    at: [0.74, 0.3],
    kw: '星星 闪光 闪烁 bling 装饰 亮晶晶 心形蒙版 vlog 氛围',
    note: '几颗大小不一的四角星轮流闪，旁边几粒小光点。心形 / 圆角蒙版的边上、好看的物件旁边放一组当装饰，淡淡的不抢画面',
    params: [pRange('count', '星星数量', 5, 3, 8, 1), pColor('color', '颜色', '#FFF4C2')],
    draw: (s) => {
      const c = s.c
      const col = s.col('color', '#FFF4C2')
      const n = Math.round(s.num('count', 5))
      const spots: Array<[number, number, number]> = [
        [-28, -18, 20],
        [30, -34, 12],
        [40, 20, 15],
        [-46, 30, 10],
        [2, 40, 8],
        [-6, -46, 7],
        [56, -8, 7],
        [-58, -2, 6]
      ]
      for (let i = 0; i < Math.min(n, spots.length); i += 1) {
        const [x, y, r] = spots[i]
        const k = popIn(s, 0.3, i * 0.07, 0, 2.6)
        const tw = s.still ? 0.85 : 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(s.t * 4.2 + i * 2.1))
        c.save()
        c.translate(x, y)
        c.scale(k * (0.55 + 0.45 * tw), k * (0.55 + 0.45 * tw))
        c.rotate((s.still ? 0 : s.t * 0.5) + i)
        glow(s, rgba(col, 0.9), 8)
        spark(c, 0, 0, r, 0.18)
        fill(c, col)
        noShadow(c)
        spark(c, 0, 0, r * 0.45, 0.3)
        fill(c, '#FFFFFF')
        c.restore()
      }
      // 小光点
      for (let i = 0; i < 6; i += 1) {
        const a = s.in(0.3, 0.2 + i * 0.05)
        if (a <= 0) continue
        const tw = s.still ? 0.8 : 0.5 + 0.5 * Math.sin(s.t * 5 + i * 1.7)
        circ(c, (rnd(i, 3) - 0.5) * 120, (rnd(i, 5) - 0.5) * 100, 1.6 + rnd(i, 7) * 1.4)
        fill(c, rgba(col, a * tw))
      }
    }
  },
  [{ at: 0.02, sfx: 'sparkle', gain: -14 }]
)

// ── 5. 拍立得相框 ──────────────────────────────────────────────────

add(
  {
    id: 'pk-eb1-polaroid',
    name: '拍立得相框',
    box: [130, 150],
    at: [0.5, 0.42],
    kw: '拍立得 相框 照片 白边 相片 胶带 vlog 手账 照片当贴纸',
    note: '白边拍立得相框，中间是空的（下面的画面透出来），顶上一条胶带、底边一行手写字。把一张照片 / 一段画面缩小放进框里，就是「照片当贴纸」；落下来时歪一下',
    params: [
      pText('text', '底边手写字', 'good day'),
      pColor('tape', '胶带颜色', '#F3D9A4'),
      pRange('tilt', '歪斜角度', -6, -20, 20, 1, 'look', '°')
    ],
    draw: (s) => {
      const c = s.c
      const k = s.in(0.42)
      const e = ease.back(k, 1.6)
      const tilt = (s.num('tilt', -6) * PI) / 180
      c.save()
      c.translate(0, (1 - ease.out3(k)) * -26)
      c.rotate(lerp(tilt + 0.22, tilt, e))
      scaleAt(c, 0, 0, lerp(1.12, 1, ease.out3(k)))
      c.globalAlpha *= ease.out2(seg(k, 0, 0.4))
      // 外框（中间挖空：evenodd）
      const W = 112
      const H = 136
      const win = 94
      const wy = -H / 2 + 9 + win / 2
      c.beginPath()
      c.rect(-W / 2, -H / 2, W, H)
      c.rect(-win / 2, wy - win / 2, win, win)
      drop(s, 0.32, 10, 4)
      c.fillStyle = '#FBFAF6'
      c.fill('evenodd')
      noShadow(c)
      // 窗口内一道很淡的内阴影边，像相纸
      c.beginPath()
      c.rect(-win / 2, wy - win / 2, win, win)
      stroke(c, 'rgba(0,0,0,0.12)', 1.2)
      // 手写字
      text(s, s.str('text', 'good day'), 0, H / 2 - 17, { size: 15, font: F.hand, weight: 600, fill: '#4A4440', maxW: W - 20 })
      // 胶带
      c.save()
      c.translate(0, -H / 2 + 1)
      c.rotate(0.06)
      c.beginPath()
      const tw = 46
      const th = 15
      c.moveTo(-tw / 2, -th / 2)
      for (let i = 0; i <= 6; i += 1) c.lineTo(-tw / 2 + (tw * i) / 6, -th / 2 + (i % 2 ? 1.6 : 0))
      for (let i = 0; i <= 3; i += 1) c.lineTo(tw / 2 + (i % 2 ? -1.6 : 0), -th / 2 + (th * i) / 3)
      for (let i = 6; i >= 0; i -= 1) c.lineTo(-tw / 2 + (tw * i) / 6, th / 2 - (i % 2 ? 1.6 : 0))
      for (let i = 3; i >= 0; i -= 1) c.lineTo(-tw / 2 + (i % 2 ? 1.6 : 0), -th / 2 + (th * i) / 3)
      c.closePath()
      fill(c, rgba(s.col('tape', '#F3D9A4'), 0.82))
      c.restore()
      c.restore()
    }
  },
  [{ at: 0.04, sfx: 'shutter', gain: -10 }]
)

// ── 6. 怒气符号 ────────────────────────────────────────────────────

add(
  {
    id: 'pk-eb1-anger',
    name: '怒气符号',
    box: [90, 90],
    at: [0.68, 0.22],
    kw: '生气 愤怒 怒气 青筋 💢 暴躁 无语 剧情 网感',
    note: '漫画里的红色「💢」，弹出后一下一下地跳。剧情 / 搞笑口播里人物被气到时放在头的斜上方',
    params: [pColor('color', '颜色', '#FF3B30')],
    draw: (s) => {
      const c = s.c
      const col = s.col('color', '#FF3B30')
      const beat = s.still ? 0 : Math.pow(Math.max(0, Math.sin(s.t * TAU * 1.6)), 6)
      c.save()
      c.rotate(-0.12)
      scaleAt(c, 0, 0, popIn(s, 0.3, 0, 0.2, 2.6) * (1 + beat * 0.14))
      for (let q = 0; q < 4; q += 1) {
        c.save()
        c.rotate(PI / 4 + (q * PI) / 2)
        c.beginPath()
        c.moveTo(-17, -34)
        c.quadraticCurveTo(0, -5, 17, -34)
        c.lineJoin = 'round'
        c.lineCap = 'round'
        c.save()
        drop(s, 0.3, 6, 2)
        stroke(c, '#FFFFFF', 15)
        c.restore()
        stroke(c, col, 8.5)
        c.restore()
      }
      c.restore()
    }
  },
  [{ at: 0.02, sfx: 'bonk', gain: -10 }]
)

// ── 7. 无语省略号 ──────────────────────────────────────────────────

add(
  {
    id: 'pk-eb1-dots',
    name: '无语省略号',
    box: [130, 70],
    at: [0.68, 0.24],
    kw: '省略号 无语 沉默 尴尬 点点点 ... 内心 冷场',
    note: '三个点一个一个冒出来（可以套一个白色对话框）。说完一句冷场、人物无语、等对方反应时放在头边',
    params: [pColor('color', '点的颜色', '#FFFFFF'), pToggle('bubble', '套对话框', false)],
    draw: (s) => {
      const c = s.c
      const box = s.on('bubble', false)
      const col = s.col('color', '#FFFFFF')
      if (box) {
        const kb = popIn(s, 0.28, 0, 0.3, 2)
        c.save()
        scaleAt(c, -40, 22, kb)
        drop(s, 0.3, 8, 3)
        rrc(c, 0, 0, 112, 52, 26)
        c.moveTo(-34, 22)
        c.lineTo(-48, 36)
        c.lineTo(-18, 25)
        fill(c, '#FFFFFF')
        c.restore()
      }
      const ink = box ? (col.toUpperCase() === '#FFFFFF' ? '#3A3C44' : col) : col
      for (let i = 0; i < 3; i += 1) {
        const k = s.in(0.22, (box ? 0.18 : 0.04) + i * 0.24)
        if (k <= 0) continue
        const hop = s.still ? 0 : Math.max(0, Math.sin((s.t - i * 0.18) * TAU * 0.7)) * 3
        c.save()
        c.translate((i - 1) * 28, -hop)
        scaleAt(c, 0, 0, Math.max(0.001, popScale(k, 0, 2.6)))
        if (!box) drop(s, 0.45, 6, 1.5)
        circ(c, 0, 0, 8)
        fill(c, ink)
        c.restore()
      }
    }
  },
  [
    { at: 0.06, sfx: 'pop', gain: -16 },
    { at: 0.3, sfx: 'pop', gain: -16, pitch: 2 },
    { at: 0.54, sfx: 'pop', gain: -16, pitch: 4 }
  ]
)

// ── 8. 头顶小乌云 ──────────────────────────────────────────────────

add(
  {
    id: 'pk-eb1-raincloud',
    name: '头顶小乌云',
    box: [110, 110],
    at: [0.5, 0.12],
    kw: '乌云 下雨 丧 沮丧 失落 倒霉 emo 难过 头顶',
    note: '一朵灰色小乌云飘在头顶、下面一直下小雨（可以加一道小闪电）。翻车、倒霉、emo 的时候放在人物头上',
    params: [pColor('color', '云的颜色', '#7D8696'), pToggle('bolt', '加小闪电', false)],
    draw: (s) => {
      const c = s.c
      const col = s.col('color', '#7D8696')
      const k = s.in(0.4)
      c.save()
      c.translate(s.osc(2.6) * 2.5, (1 - ease.out3(k)) * -18)
      c.globalAlpha *= ease.out2(k)
      // 雨（静态贴纸停在随机的一刻）
      const base = c.globalAlpha
      for (let i = 0; i < 7; i += 1) {
        const x = -32 + i * 10.5 + (rnd(i, 2) - 0.5) * 4
        const u = s.still ? rnd(i, 9) : (s.t * 1.6 + rnd(i, 9)) % 1
        const y = 10 + u * 46
        c.globalAlpha = base * (1 - u) * 0.9
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x - 2.5, y + 9)
        stroke(c, '#A9C8EC', 2.6)
      }
      c.globalAlpha = base
      if (s.on('bolt', false)) {
        const flash = s.still ? 1 : (s.t % 1.6) < 0.18 ? 1 : 0.15
        c.save()
        c.globalAlpha *= flash
        c.beginPath()
        c.moveTo(4, 4)
        c.lineTo(-6, 22)
        c.lineTo(2, 22)
        c.lineTo(-6, 40)
        c.lineTo(12, 16)
        c.lineTo(4, 16)
        c.closePath()
        glow(s, 'rgba(255,220,80,0.8)', 8)
        fill(c, '#FFD84A')
        c.restore()
      }
      // 云
      drop(s, 0.25, 8, 3)
      cloud(c, 0, -10, 92, 46)
      fill(c, lg(c, 0, -34, 0, 12, shade(col, 0.22), shade(col, -0.12)))
      noShadow(c)
      c.restore()
    }
  },
  [{ at: 0.06, sfx: 'trombone', gain: -12 }]
)

// ── 9. 尴尬黑线 ────────────────────────────────────────────────────

add(
  {
    id: 'pk-eb1-blacklines',
    name: '尴尬黑线',
    box: [80, 90],
    at: [0.56, 0.2],
    kw: '黑线 尴尬 无语 汗 冷场 囧 动漫 漫画',
    note: '漫画里额头上的三道竖黑线，从上往下一道道垂下来。尴尬、被噎住、冷场时放在脑门上，配一声乌鸦叫',
    params: [pColor('color', '线的颜色', '#2B2F45'), pRange('weight', '线粗', 1, 0.5, 2, 0.05), pRange('len', '线长', 1, 0.6, 1.6, 0.05)],
    draw: (s) => {
      const c = s.c
      const col = s.col('color', '#2B2F45')
      const weight = s.num('weight', 1)
      const lens = [52, 64, 46]
      lens.forEach((len0, i) => {
        const k = ease.out3(s.in(0.32, i * 0.1))
        if (k <= 0) return
        const len = len0 * s.num('len', 1) * k
        const x = (i - 1) * 16
        const y0 = -36
        const sway = s.still ? 0 : noise(s.t * 2 + i * 3, 4) * 0.6
        // 漫画黑线：起笔粗、往下收尖
        const a = 4 * weight
        const b = 1.1 * weight
        const line = (): void => {
          c.beginPath()
          c.moveTo(x - a, y0)
          c.quadraticCurveTo(x - a * 0.55, y0 + len * 0.55, x + sway - b, y0 + len)
          c.arc(x + sway, y0 + len, b, Math.PI, 0, true)
          c.quadraticCurveTo(x + a * 0.55, y0 + len * 0.55, x + a, y0)
          c.arc(x, y0, a, 0, Math.PI, true)
          c.closePath()
        }
        line()
        stroke(c, 'rgba(255,255,255,0.75)', 3.6)
        line()
        fill(c, col)
      })
    }
  },
  [{ at: 0.1, sfx: 'crow', gain: -12 }]
)

// ── 10. 感叹号 ─────────────────────────────────────────────────────

add(
  {
    id: 'pk-eb1-exclaim',
    name: '感叹号',
    box: [100, 110],
    at: [0.66, 0.2],
    kw: '感叹号 惊讶 震惊 ！ 注意 突然 发现 网感',
    note: '黄色粗感叹号弹出来、左右两边三道惊吓短线一闪一闪。人物突然发现 / 被吓到的那一下放在头边，可以换成两个',
    params: [pColor('color', '颜色', '#FFD23A'), pToggle('double', '两个感叹号', false)],
    draw: (s) => {
      const c = s.c
      const col = s.col('color', '#FFD23A')
      const two = s.on('double', false)
      const shake = s.still ? 0 : Math.sin(s.t * 40) * 3 * (1 - seg(s.t, 0.3, 0.7))
      const one = (x: number, rot: number): void => {
        c.save()
        c.translate(x, 0)
        c.rotate(rot)
        c.beginPath()
        c.moveTo(-9, -40)
        c.lineTo(9, -40)
        c.lineTo(5, 12)
        c.lineTo(-5, 12)
        c.closePath()
        c.moveTo(7, 28)
        c.arc(0, 28, 7, 0, TAU)
        c.lineJoin = 'round'
        drop(s, 0.3, 6, 2)
        stroke(c, '#1E1E24', 7)
        noShadow(c)
        fill(c, col)
        c.restore()
      }
      c.save()
      c.translate(shake, 0)
      scaleAt(c, 0, 10, popIn(s, 0.3, 0, 0.2, 2.8))
      if (two) {
        one(-12, -0.12)
        one(14, 0.1)
      } else one(0, 0.08)
      c.restore()
      // 惊吓短线
      const kl = s.in(0.2, 0.18)
      if (kl > 0) {
        const blink = s.still ? 1 : 0.55 + 0.45 * Math.sin(s.t * 12)
        c.save()
        c.globalAlpha *= kl * blink
        for (const side of [-1, 1]) {
          for (let i = 0; i < 3; i += 1) {
            const a = (-0.5 + i * 0.5) * 0.9
            const x0 = side * ((two ? 40 : 28) + 4)
            c.beginPath()
            c.moveTo(x0 + side * Math.cos(a) * 4, -12 + Math.sin(a) * 18)
            c.lineTo(x0 + side * Math.cos(a) * 18, -12 + Math.sin(a) * 30)
            stroke(c, 'rgba(20,20,24,0.45)', 6)
            stroke(c, '#FFFFFF', 3.2)
          }
        }
        c.restore()
      }
    }
  },
  [{ at: 0.02, sfx: 'emphasis-ding', gain: -10 }]
)

// ── 11. 冒小爱心 ───────────────────────────────────────────────────

add(
  {
    id: 'pk-eb1-hearts',
    name: '冒小爱心',
    box: [100, 130],
    at: [0.7, 0.3],
    kw: '爱心 心动 喜欢 冒爱心 上升 甜 可爱 vlog 好物',
    note: '一串小爱心从下往上冒、左右轻轻飘、越往上越淡（低饱和粉色）。说到喜欢的东西、心动的那一下放在旁边',
    params: [pColor('color', '爱心颜色', '#FF7A9C')],
    draw: (s) => {
      const c = s.c
      const col = s.col('color', '#FF7A9C')
      const n = 6
      const k0 = s.in(0.3)
      for (let i = 0; i < n; i += 1) {
        const life = 1.5 + rnd(i, 2) * 0.6
        const u = s.still ? 0.15 + (i / n) * 0.7 : ((s.t + (i / n) * life) / life) % 1
        if (!s.still && s.t < (i / n) * 0.9) continue
        const y = 50 - u * 110
        const x = (rnd(i, 4) - 0.5) * 50 + Math.sin(u * TAU + i) * 9
        const sz = 7 + rnd(i, 6) * 7
        const a = k0 * Math.min(1, u * 6) * (1 - ease.in2(u))
        if (a <= 0.01) continue
        c.save()
        c.globalAlpha *= a
        c.translate(x, y)
        c.rotate((rnd(i, 8) - 0.5) * 0.6)
        scaleAt(c, 0, 0, 0.6 + Math.min(1, u * 4) * 0.4)
        drop(s, 0.2, 5, 1.5)
        heart(c, 0, 0, sz)
        fill(c, i % 3 === 1 ? shade(col, 0.35) : i % 3 === 2 ? shade(col, -0.08) : col)
        noShadow(c)
        c.globalAlpha *= 0.6
        circ(c, -sz * 0.42, -sz * 0.32, sz * 0.18)
        fill(c, '#FFFFFF')
        c.restore()
      }
    }
  },
  [{ at: 0.04, sfx: 'bling', gain: -14 }]
)

// ── 12. 胶带标签 ───────────────────────────────────────────────────

/** 胶带的锯齿边路径（宽 w 高 h，中心定位） */
function tapePath(c: CanvasRenderingContext2D, w: number, h: number): void {
  const teeth = 5
  c.beginPath()
  c.moveTo(-w / 2, -h / 2)
  c.lineTo(w / 2, -h / 2)
  for (let i = 1; i <= teeth; i += 1) c.lineTo(w / 2 + (i % 2 ? -3 : 0), -h / 2 + (h * i) / teeth)
  c.lineTo(-w / 2, h / 2)
  for (let i = teeth - 1; i >= 0; i -= 1) c.lineTo(-w / 2 + (i % 2 ? 3 : 0), -h / 2 + (h * i) / teeth)
  c.closePath()
}

add(
  {
    id: 'pk-eb1-tape',
    name: '胶带标签',
    box: [180, 60],
    at: [0.3, 0.16],
    kw: '胶带 和纸胶带 标签 手账 vlog 标题 日期 地点 小标题 串场',
    note: '一条半透明的和纸胶带从左往右贴上去，上面一行手写感的字。vlog 的日期 / 地点 / 小标题，全片用同一条胶带串起来，风格就统一了',
    params: [pText('text', '文字', '今日份记录'), pColor('color', '胶带颜色', '#F6C9A8'), pColor('ink', '字色', '#5A4636')],
    draw: (s) => {
      const c = s.c
      const str = s.str('text', '今日份记录')
      const W = 168
      const H = 42
      const k = ease.out3(s.in(0.45))
      c.save()
      c.rotate(-0.05)
      // 从左往右揭开
      c.beginPath()
      c.rect(-W / 2 - 6, -H, (W + 12) * k, H * 2)
      c.clip()
      tapePath(c, W, H)
      c.save()
      drop(s, 0.18, 4, 1.5)
      fill(c, rgba(s.col('color', '#F6C9A8'), 0.9))
      c.restore()
      // 和纸纹理：斜细条
      c.save()
      tapePath(c, W, H)
      c.clip()
      c.strokeStyle = 'rgba(255,255,255,0.22)'
      c.lineWidth = 3
      for (let x = -W / 2 - H; x < W / 2 + H; x += 10) {
        c.beginPath()
        c.moveTo(x, H / 2)
        c.lineTo(x + H, -H / 2)
        c.stroke()
      }
      c.restore()
      text(s, str, 0, 1, { size: 21, font: F.kai, weight: 700, fill: s.col('ink', '#5A4636'), maxW: W - 26, alpha: ease.out2(seg(k, 0.4, 1)) })
      c.restore()
    }
  },
  [{ at: 0.02, sfx: 'swipe', gain: -14 }]
)

// ── 手作一组：蜡笔线条，静态贴纸也保留一点手抖 ─────────────────────

/** 当前这一帧的手抖种子（静态贴纸固定） */
const boilOf = (s: S): number => (s.still ? 0 : boilSeed(s.t))

// ── 13. 大汗滴 ─────────────────────────────────────────────────────

add(
  {
    id: 'pk-eb1-sweat',
    name: '大汗滴',
    box: [90, 110],
    at: [0.66, 0.24],
    kw: '汗 汗滴 尴尬 紧张 无语 冷汗 囧 心虚 漫画',
    note: '漫画里额头边那一大滴汗：浅蓝水滴弹出来、慢慢往下滑一点，旁边两道小短线一闪一闪。尴尬、心虚、被问住的时候放在头的斜上方，可以左右翻',
    params: [pColor('color', '汗滴颜色', '#A9D8F5'), pSelect('side', '短线在哪边', 'left', [['left', '左边'], ['right', '右边']])],
    draw: (s) => {
      const c = s.c
      const col = s.col('color', '#A9D8F5')
      const flip = s.str('side', 'left') === 'right' ? -1 : 1
      const seed = boilOf(s)
      const slide = s.still ? 0 : Math.min(1, Math.max(0, s.t - 0.4) / 2.2) * 8
      const k = popIn(s, 0.32, 0, 0.2, 2.4)
      c.save()
      c.translate(0, slide)
      scaleAt(c, 0, 20, k, k * (1 + (s.still ? 0 : Math.sin(s.t * 5) * 0.025)))
      const body = wobbleStrokes(doodle('drop', 0, 4, 78), 0.8, seed + 1)
      c.save()
      drop(s, 0.25, 6, 2)
      strokePath(c, body[0])
      fill(c, lg(c, 0, -34, 0, 40, shade(col, 0.45), col))
      c.restore()
      inkStrokes(c, body, 1, '#2E3A55', 4.2, { crayon: true, seed })
      // 高光
      c.beginPath()
      c.moveTo(-10, 2)
      c.quadraticCurveTo(-13, 14, -6, 22)
      stroke(c, 'rgba(255,255,255,0.95)', 4.5)
      c.restore()
      const kl = s.in(0.2, 0.25)
      if (kl > 0) {
        const blink = s.still ? 1 : 0.55 + 0.45 * Math.sin(s.t * 9)
        c.save()
        c.globalAlpha *= kl * blink
        const lines: CraftPt[][] = [
          [
            [-30 * flip, -18],
            [-42 * flip, -26]
          ],
          [
            [-32 * flip, -4],
            [-46 * flip, -6]
          ]
        ]
        inkStrokes(c, lines, 1, '#FFFFFF', 3.4, { under: 'rgba(20,22,26,0.35)' })
        c.restore()
      }
    }
  },
  [{ at: 0.04, sfx: 'drip', gain: -12 }]
)

// ── 14. 晕乎乎 ─────────────────────────────────────────────────────

add(
  {
    id: 'pk-eb1-dizzy',
    name: '晕乎乎（螺旋 + 绕圈小星星）',
    box: [130, 90],
    at: [0.5, 0.14],
    kw: '晕 头晕 晕乎乎 转圈 懵 脑子转不过来 迷糊 星星 螺旋',
    note: '头顶一个慢慢转的手绘螺旋，三颗小星星绕着头转圈（转到后面变小变淡）。被绕晕、信息量太大、脑子转不过来的时候放在头顶',
    params: [pColor('color', '螺旋颜色', '#FFFFFF'), pColor('star', '星星颜色', '#FFE08A')],
    draw: (s) => {
      const c = s.c
      const seed = boilOf(s)
      const k = s.in(0.4)
      const spin = s.still ? 0 : s.t * 2.4
      // 后面的星星先画（被螺旋压住）
      const stars = (front: boolean): void => {
        for (let i = 0; i < 3; i += 1) {
          const a = spin * 0.8 + (i * Math.PI * 2) / 3
          const depth = Math.sin(a)
          if (front !== depth >= 0) continue
          const x = Math.cos(a) * 54
          const y = 18 + depth * 12
          const sc = (0.75 + depth * 0.25) * popScale(s.in(0.3, 0.12 + i * 0.08), 0, 2)
          if (sc <= 0.01) continue
          c.save()
          c.globalAlpha *= 0.65 + depth * 0.35
          c.translate(x, y)
          c.scale(sc, sc)
          inkStrokes(c, wobbleStrokes(doodle('star', 0, 0, 20), 0.5, seed + i), 1, s.col('star', '#FFE08A'), 3.2, { under: 'rgba(20,22,26,0.3)' })
          c.restore()
        }
      }
      stars(false)
      c.save()
      c.translate(0, -6)
      c.rotate(spin)
      inkStrokes(c, wobbleStrokes(doodle('swirl', 0, 0, 62), 0.6, seed + 4), ease.out2(k), s.col('color', '#FFFFFF'), 4.4, { crayon: true, under: 'rgba(20,22,26,0.3)', seed })
      c.restore()
      stars(true)
    }
  },
  [{ at: 0.04, sfx: 'dizzy', gain: -12 }]
)

// ── 15. 犯困 Zzz ───────────────────────────────────────────────────

add(
  {
    id: 'pk-eb1-zzz',
    name: '犯困 Zzz',
    box: [110, 110],
    at: [0.7, 0.22],
    kw: '困 犯困 睡觉 Zzz 打瞌睡 无聊 累 熬夜 早起',
    note: '三个手绘「Z」由小到大一个个冒出来，往右上飘、越飘越淡再重新冒。犯困、无聊、熬夜、早起没睡醒的时候放在头的斜上方',
    params: [pColor('color', '颜色', '#CFE3F5')],
    draw: (s) => {
      const c = s.c
      const col = s.col('color', '#CFE3F5')
      const seed = boilOf(s)
      const zPts = (x: number, y: number, h: number): CraftPt[] => [
        [x - h * 0.42, y - h * 0.5],
        [x + h * 0.42, y - h * 0.48],
        [x - h * 0.44, y + h * 0.5],
        [x + h * 0.46, y + h * 0.48]
      ]
      for (let i = 0; i < 3; i += 1) {
        const life = 2.4
        const u = s.still ? 0.5 : (((s.t - i * 0.35) / life) % 1 + 1) % 1
        if (!s.still && s.t < i * 0.35) continue
        const draw = s.still ? 1 : Math.min(1, u * 5)
        const a = s.still ? 1 : Math.min(1, u * 6) * (1 - ease.in2(u))
        if (a <= 0.01) continue
        const h = 16 + i * 9
        const x = -30 + i * 26 + u * 10
        const y = 30 - i * 28 - u * 16
        c.save()
        c.globalAlpha *= a
        c.translate(x, y)
        c.rotate(-0.12 + i * 0.06)
        inkStrokes(c, wobbleStrokes([zPts(0, 0, h)], 0.5, seed + i), draw, col, 3.6 + i * 0.6, { crayon: true, under: 'rgba(20,22,26,0.3)', seed })
        c.restore()
      }
    }
  },
  [{ at: 0.04, sfx: 'bubble', gain: -15 }]
)

// ── 16. 哼歌音符 ───────────────────────────────────────────────────

add(
  {
    id: 'pk-eb1-notes',
    name: '哼歌音符',
    box: [110, 130],
    at: [0.7, 0.28],
    kw: '音符 哼歌 唱歌 开心 心情好 音乐 轻快 BGM 哼哼',
    note: '几个手绘小音符从下往上飘、左右晃，颜色在低饱和里轮换。心情好、哼着歌、说到喜欢的歌 / BGM 的时候放在头旁边',
    params: [pColor('color', '主色', '#FFFFFF'), pRange('count', '音符数量', 4, 2, 6, 1)],
    draw: (s) => {
      const c = s.c
      const seed = boilOf(s)
      const n = Math.round(s.num('count', 4))
      const cols = [s.col('color', '#FFFFFF'), '#F6C9A8', '#BCD8E8', '#F3E3A3', '#F6D3DC', '#CFE9DC']
      for (let i = 0; i < n; i += 1) {
        const life = 2 + rnd(i, 3) * 0.6
        const u = s.still ? 0.2 + (i / n) * 0.6 : (((s.t + (i / n) * life) / life) % 1 + 1) % 1
        if (!s.still && s.t < (i / n) * 0.8) continue
        const a = s.still ? 1 : Math.min(1, u * 5) * (1 - ease.in2(u))
        if (a <= 0.01) continue
        const x = -26 + (rnd(i, 5) - 0.5) * 40 + u * 34 + Math.sin(u * Math.PI * 2 + i) * 8
        const y = 50 - u * 110
        const sz = 30 + rnd(i, 7) * 14
        const col = cols[i % cols.length]
        c.save()
        c.globalAlpha *= a
        c.translate(x, y)
        c.rotate(Math.sin((s.still ? 0 : s.t) * 3 + i) * 0.18)
        const st = wobbleStrokes(doodle('note', 0, 0, sz), 0.5, seed + i)
        strokePath(c, st[0])
        fill(c, col)
        inkStrokes(c, st, 1, col, 3.8, { under: 'rgba(20,22,26,0.45)' })
        c.restore()
      }
    }
  },
  [{ at: 0.04, sfx: 'music-box', gain: -15 }]
)

// ── 17. 头顶小花 ───────────────────────────────────────────────────

add(
  {
    id: 'pk-eb1-flower',
    name: '头顶小花（长出来 + 摇摆）',
    box: [130, 100],
    at: [0.5, 0.12],
    kw: '小花 开花 头顶开花 开心 美滋滋 治愈 可爱 春天 花',
    note: '头顶「长」出三朵手绘小花：花茎先画出来，花一朵朵开，然后跟着轻轻左右摇。美滋滋、被夸、心情很好的时候放在头顶（贴着头发）',
    params: [pColor('petal', '花瓣颜色', '#FFFFFF'), pColor('heart', '花心颜色', '#FFD978'), pColor('stem', '花茎颜色', '#9CCB8E')],
    draw: (s) => {
      const c = s.c
      const seed = boilOf(s)
      const flowers: Array<[number, number, number, number]> = [
        [-34, -18, 26, -0.25],
        [0, -36, 32, 0],
        [34, -14, 24, 0.28]
      ]
      flowers.forEach(([fx, fy, size, lean], i) => {
        const ks = ease.out2(s.in(0.3, i * 0.1))
        if (ks <= 0) return
        const sway = s.still ? 0 : Math.sin(s.t * 2.4 + i * 1.3) * 0.12
        c.save()
        c.translate(fx * 0.25, 40)
        c.rotate(lean * 0.4 + sway)
        const tipX = fx * 0.75
        const tipY = fy - 40
        const stem: CraftPt[] = []
        for (let j = 0; j <= 10; j += 1) {
          const u = j / 10
          stem.push([tipX * u + Math.sin(u * Math.PI) * 4 * (i - 1 || 1), tipY * u])
        }
        inkStrokes(c, wobbleStrokes([stem], 0.4, seed + i), ks, s.col('stem', '#9CCB8E'), 3.6, { under: 'rgba(20,22,26,0.25)' })
        if (i !== 1) inkStrokes(c, wobbleStrokes(doodle('leaf', tipX * 0.5 + (i ? 7 : -7), tipY * 0.5, 12), 0.4, seed + i + 3), ks, s.col('stem', '#9CCB8E'), 2.8, {})
        const kf = popScale(s.in(0.3, 0.25 + i * 0.12), 0, 2.2)
        if (kf > 0.01) {
          c.save()
          c.translate(tipX, tipY)
          c.scale(kf, kf)
          c.rotate(s.still ? 0 : s.t * 0.6 * (i % 2 ? -1 : 1))
          const fl = wobbleStrokes(doodle('flower', 0, 0, size), 0.4, seed + i + 6)
          c.save()
          drop(s, 0.25, 5, 1.5)
          strokePath(c, fl[0])
          fill(c, s.col('petal', '#FFFFFF'))
          c.restore()
          inkStrokes(c, [fl[0]], 1, 'rgba(90,70,60,0.55)', 2, {})
          circ(c, 0, 0, size * 0.13)
          fill(c, s.col('heart', '#FFD978'))
          c.restore()
        }
        c.restore()
      })
    }
  },
  [
    { at: 0.25, sfx: 'pop', gain: -16 },
    { at: 0.5, sfx: 'sparkle', gain: -16 }
  ]
)

// ── 18. 纸飞机 ─────────────────────────────────────────────────────

add(
  {
    id: 'pk-eb1-plane',
    name: '纸飞机（带虚线轨迹飞过去）',
    box: [210, 110],
    at: [0.5, 0.3],
    kw: '纸飞机 出发 旅行 飞 发送 梦想 vlog 去远方 轨迹 虚线',
    note: '一只白色纸飞机沿着弯弯的手绘虚线飞过去、最后停在右上角轻轻上下飘。vlog 里「出发 / 去旅行」、口播里「把想法发出去」、换话题的时候用',
    params: [pColor('color', '纸飞机颜色', '#FFFFFF'), pToggle('trail', '虚线轨迹', true)],
    draw: (s) => {
      const c = s.c
      const col = s.col('color', '#FFFFFF')
      const path = bez([-96, 38], [-40, 54], [-10, -40], [86, -28], 48)
      const u = ease.io2(s.in(1.0))
      if (s.on('trail', true)) {
        c.save()
        c.setLineDash([7, 8])
        trim(c, path, Math.max(0, u - 0.04))
        stroke(c, 'rgba(20,22,26,0.28)', 5.2)
        stroke(c, col, 2.8)
        c.restore()
      }
      const tip = along(path, Math.max(0.001, u))
      const bob = s.still ? 0 : Math.sin(s.t * 3) * 2.5 * Math.min(1, Math.max(0, s.t - 1))
      c.save()
      c.translate(tip.x, tip.y + bob)
      c.rotate(tip.a)
      scaleAt(c, 0, 0, popIn(s, 0.25, 0, 0.4, 1.6))
      // 上翼（亮）+ 下折（暗）
      c.save()
      drop(s, 0.3, 6, 3)
      c.beginPath()
      c.moveTo(24, 0)
      c.lineTo(-20, -14)
      c.lineTo(-8, 2)
      c.closePath()
      fill(c, col)
      c.restore()
      c.beginPath()
      c.moveTo(24, 0)
      c.lineTo(-8, 2)
      c.lineTo(-14, 12)
      c.closePath()
      fill(c, shade(col, -0.18))
      c.beginPath()
      c.moveTo(24, 0)
      c.lineTo(-20, -14)
      c.lineTo(-8, 2)
      c.lineTo(-14, 12)
      c.closePath()
      stroke(c, 'rgba(60,64,80,0.55)', 1.6)
      c.restore()
    }
  },
  [{ at: 0.04, sfx: 'whoosh-up', gain: -14 }]
)
