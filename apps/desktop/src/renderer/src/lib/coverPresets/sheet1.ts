/**
 * 封面预设 · 第一组（参考「排版参考1/封面」IcH4J：九种风格各一张 —— 暗调电影感、温柔治愈、霓虹燃系、
 * 极简留白、黑金奢华、清新知识、复古怀旧、前后对比、梦幻日落）。卡片下面那行英文风格名是合集标注，不做进封面。
 *
 * 坐标照参考卡量（宽 100 单位，ref = 这张卡的高），见 kit.ts。
 */
import { grain, scene } from './art'
import {
  band,
  bandPath,
  boardPx,
  brush,
  ellipse,
  filmD,
  full,
  fullImage,
  fullPath,
  icon,
  leafD,
  line,
  makeSpec,
  path,
  photo,
  slotPx,
  rect,
  ridgeD,
  text,
  textWidth,
  veinsD,
  type CoverPresetDef
} from './kit'

// 01 暗调电影感：满版暗色风景（山顶背影），上面两行白色毛笔大字 + 红色细线小字，底部一行白字
const darkCinema: CoverPresetDef = {
  id: 'cv-a01',
  name: '在黑暗中寻找光',
  style: '暗调电影感',
  tags: ['dark', 'story'],
  ref: 145,
  build: (b) =>
    makeSpec(b, {
      bg: '#15191e',
      photo: scene(
        {
          sky: ['#14181d', '#20262d', '#343538', '#2c2b2e'],
          glow: [
            { x: 0.8, y: 0.565, r: 0.6, sy: 0.16, color: 'rgba(222,70,42,0.9)' },
            { x: 0.7, y: 0.55, r: 0.5, sy: 0.5, color: 'rgba(150,60,50,0.35)' },
            { x: 0.25, y: 0.6, r: 0.45, sy: 0.4, color: 'rgba(140,150,160,0.3)' }
          ],
          clouds: { color: '#0b0e12', y: 0.46, n: 14, seed: 4, opacity: 0.9, spread: 0.18 },
          mountains: [
            { y: 0.67, amp: 0.05, color: '#596069', color2: '#454b53', seed: 3, jag: 0.6, haze: 'rgba(200,205,212,0.32)' },
            { y: 0.76, amp: 0.08, color: '#353b42', color2: '#262b31', seed: 8, jag: 0.6, haze: 'rgba(170,176,186,0.28)' }
          ],
          hills: [{ x: 0.44, y: 0.785, w: 0.26, color: '#1a1c20', color2: '#0b0c0e', seed: 5 }],
          figures: [{ kind: 'hood', x: 0.45, y: 0.795, h: 0.15, silhouette: '#0d0e11', rim: 'rgba(255,160,140,0.45)' }],
          vignette: 0.45
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 78, fill: 'rgba(8,10,14,0.62)', fill2: 'rgba(8,10,14,0)' }),
        band(b, { y: 112, y2: 145, a: 'b', fill: 'rgba(0,0,0,0)', fill2: 'rgba(0,0,0,0.6)' }),
        text(b, '在黑暗中\n寻找光', {
          name: '主标题',
          x: 49,
          y: 33,
          size: 19.5,
          fitW: 78,
          font: 'longcang',
          color: '#ffffff',
          stroke: '#ffffff',
          sw: 0.45,
          lh: 1.28,
          shadow: 2,
          shadowColor: 'rgba(0,0,0,0.6)'
        }),
        line(b, { x1: 18, y1: 63.5, x2: 24, y2: 63.5, color: '#e0473a', sw: 0.45 }),
        line(b, { x1: 75, y1: 63.5, x2: 81, y2: 63.5, color: '#e0473a', sw: 0.45 }),
        text(b, '治愈系情感短片', { name: '副标题', x: 49.5, y: 63.5, size: 5.2, fitW: 46, ls: 1.1, weight: 700, color: '#e0473a' }),
        text(b, '有些坚持，终会发光', { name: '底部文字', x: 46, y: 134.5, a: 'b', size: 6, fitW: 54, weight: 700, color: '#ffffff', shadow: 1.5 })
      ]
    })
}

// 02 温柔治愈：暖色窗光静物（花瓶 + 茶杯），左上两行深棕楷体大字 + 线稿枝叶 + 一行小字，底部描边小牌子
const softWarm: CoverPresetDef = {
  id: 'cv-a02',
  name: '慢下来，生活很温柔',
  style: '温柔治愈',
  tags: ['warm'],
  ref: 145.5,
  build: (b) =>
    makeSpec(b, {
      bg: '#efe3d2',
      photo: scene(
        {
          sky: ['#f7eee2', '#f1dfc8', '#e6cba8'],
          glow: [{ x: 0.72, y: 0.3, r: 0.75, color: 'rgba(255,250,240,0.95)' }],
          rays: { color: 'rgba(255,253,246,0.6)', n: 4, seed: 7, angle: 32 },
          ground: { y: 0.69, top: '#dcb990', bottom: '#b9895a' },
          things: [
            { kind: 'vase', x: 0.14, y: 0.895, h: 0.46, color: '#eef3f4', color2: '#aab8bc', accent: '#fcf8ef' },
            { kind: 'cup', x: 0.78, y: 0.885, h: 0.16, color: '#fdfcf9', color2: '#d8d1c6', accent: '#a65a20' }
          ]
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 72, fill: 'rgba(250,244,234,0.55)', fill2: 'rgba(250,244,234,0)' }),
        text(b, '慢下来，\n生活很温柔', {
          name: '主标题',
          x: 12,
          y: 37.5,
          pin: 'left',
          size: 14.6,
          fitW: 74,
          // 原来是楷体（kai），但霞鹜文楷要在设置里下载，没装的机器上回退成系统楷体，换台机器就变样；
          // 用随程序带的思源宋体（粗），笔锋、分量最接近（cv-a09 同理）
          font: 'serif',
          weight: 800,
          color: '#4b2a17',
          stroke: '#4b2a17',
          sw: 0.25,
          lh: 1.3
        }),
        icon(b, 'leafSprig', { name: '枝叶', cx: 89, cy: 39.5, size: 25, color: '#6e4a31', sw: 0.38, opacity: 0.85 }),
        text(b, '治愈日常 · 温暖治愈 · 记录美好', { name: '副标题', x: 12, y: 63, pin: 'left', size: 4.6, fitW: 72.5, weight: 600, color: '#3d342c' }),
        text(b, '每天5分钟  给心灵放个假', {
          name: '底部标签',
          x: 49,
          y: 133,
          a: 'b',
          size: 4.9,
          fitW: 58,
          font: 'serif',
          weight: 800,
          color: '#3f2a1a',
          bg: 'rgba(255,250,242,0.42)',
          pad: 2.1,
          r: 1.4,
          bgStroke: 'rgba(92,70,50,0.75)',
          bgSw: 0.28
        })
      ]
    })
}

/**
 * 霓虹光条：朝 (cx, cy) 汇聚的几十道光条（版面单位；一条路径，描边 + 发光）。
 * 中间留空给大字，两侧和四角最密（像高速冲出去的光轨）
 */
function neonD(seed: number, cx: number, cy: number, n: number, near: number, far: number): string {
  let a = seed
  const rnd = (): number => {
    a = (a * 9301 + 49297) % 233280
    return a / 233280
  }
  const segs: string[] = []
  for (let i = 0; i < n; i += 1) {
    // 角度偏向左右两侧
    const side = rnd() < 0.5 ? 0 : Math.PI
    const ang = side + (rnd() - 0.5) * Math.PI * (rnd() < 0.7 ? 0.75 : 1.6)
    const r0 = near + rnd() * (far - near) * 0.5
    const r1 = r0 + 8 + rnd() * (far - near)
    segs.push(
      `M${(cx + Math.cos(ang) * r0).toFixed(1)} ${(cy + Math.sin(ang) * r0).toFixed(1)}L${(cx + Math.cos(ang) * r1).toFixed(1)} ${(cy + Math.sin(ang) * r1).toFixed(1)}`
    )
  }
  return segs.join('')
}

// 03 霓虹燃系：深紫底 + 放射的粉蓝霓虹光条，两行斜着的特粗大字（白 + 粉），紫色斜切横幅，底部白字
const neonFire: CoverPresetDef = {
  id: 'cv-a03',
  name: '全力冲刺 打破极限',
  style: '霓虹燃系',
  tags: ['fire'],
  ref: 143,
  build: (b) => {
    const cy = b.H * 0.52
    return makeSpec(b, {
      bg: '#0b0820',
      layers: [
        full(b, { fill: 'rgba(66,24,120,0.55)', fill2: 'rgba(8,6,24,0)', radial: true, name: '中心紫光' }),
        fullPath(b, neonD(31, 55, cy, 60, 30, 95), {
          name: '霓虹光条（蓝紫）',
          stroke: '#6f5cff',
          sw: 0.45,
          shadow: 2.6,
          shadowColor: '#5d4bff',
          sy: 0,
          opacity: 0.85
        }),
        fullPath(b, neonD(7, 55, cy, 52, 34, 100), { name: '霓虹光条（粉）', stroke: '#ff48bd', sw: 0.85, shadow: 3.4, shadowColor: '#ff2fa8', sy: 0 }),
        fullPath(b, neonD(77, 55, cy, 16, 42, 105), { name: '霓虹光条（亮）', stroke: '#ffe0f4', sw: 0.35, shadow: 2, shadowColor: '#ff7ad0', sy: 0 }),
        text(b, '全力冲刺', {
          name: '主标题',
          x: 50,
          y: 40,
          size: 19.5,
          fitW: 84,
          weight: 900,
          italic: true,
          color: '#ffffff',
          rot: -6,
          shadow: 1.2,
          sx: 0.8,
          sy: 1,
          shadowColor: 'rgba(40,10,80,0.9)'
        }),
        text(b, '打破极限！', {
          name: '第二行',
          x: 50,
          y: 63.5,
          size: 19.5,
          fitW: 90,
          weight: 900,
          italic: true,
          color: '#ff4fc2',
          color2: '#ff1f8e',
          rot: -6,
          shadow: 1.2,
          sx: 0.8,
          sy: 1,
          shadowColor: 'rgba(60,0,60,0.9)'
        }),
        text(b, '今天比昨天更强', {
          name: '横幅',
          x: 52.5,
          y: 89.5,
          size: 7.6,
          fitW: 60,
          weight: 900,
          color: '#ffffff',
          rot: -8,
          bg: '#7a2fe0',
          pad: 3.8,
          r: 0.6,
          skew: -18,
          bgStroke: 'rgba(200,160,255,0.75)',
          bgSw: 0.3,
          shadow: 2.5,
          sy: 0,
          shadowColor: 'rgba(122,47,224,0.8)'
        }),
        text(b, '3分钟燃志短视频', { name: '底部文字', x: 50, y: 132, a: 'b', size: 6.2, fitW: 50, weight: 800, color: '#ffffff', shadow: 1.5 })
      ]
    })
  }
}

/** 右上角伸进来的一枝嫩叶（局部视框 50 × 32） */
const BRANCH_STEM = 'M50 0Q41 9 29 14.5Q18 19 6 20.5M36 11Q33 6 33.5 1M24 16.5Q20 12 15.5 9.5M29 14.5Q35 22 40 30M44 5.5Q47.5 11 46 18'
const BRANCH_LEAVES = [
  leafD(33.5, 2, 7, 3.4, -115),
  leafD(33.5, 5.5, 6, 3, -35),
  leafD(15.5, 9.5, 7, 3.4, -150),
  leafD(20, 12.5, 6, 3, -75),
  leafD(7, 20.5, 7, 3.4, 175),
  leafD(12, 19, 6, 3, 125),
  leafD(40, 29.5, 7, 3.4, 70),
  leafD(36, 24.5, 6, 3, 5),
  leafD(46, 17.5, 6.5, 3, 85),
  leafD(44.5, 10, 6, 3, 15)
].join('')

// 04 极简留白：米白纸底、右上一枝嫩叶，左边两行宋体黑字 + 英文小字 + 红印章，右下淡橙太阳和一层层水墨远山
const zenMinimal: CoverPresetDef = {
  id: 'cv-a04',
  name: '静寂之中 自有力量',
  style: '极简留白',
  tags: ['zen'],
  ref: 139.5,
  build: (b) =>
    makeSpec(b, {
      bg: '#f1ede5',
      layers: [
        fullImage(grain(540, Math.round((540 * b.H) / 100), { alpha: 0.16, freq: 0.85 }), { name: '纸纹', blend: 'multiply' }),
        ellipse(b, { name: '太阳', x: 64.5, y: 93.5, w: 15, a: 'b', fill: '#f4cfa8', fill2: '#ebb68b', angle: 0 }),
        bandPath(b, ridgeD({ h: 32, top: 9, amp: 6, seed: 11, peaks: 3, soft: 0.6 }), {
          name: '远山（淡）',
          y: 96,
          y2: 128,
          a: 'b',
          fill: 'rgba(150,150,150,0.5)',
          fill2: 'rgba(205,205,200,0)'
        }),
        bandPath(b, ridgeD({ h: 30, top: 10, amp: 7, seed: 4, peaks: 3, soft: 0.5 }), {
          name: '远山（中）',
          y: 103,
          y2: 133,
          a: 'b',
          fill: 'rgba(118,118,118,0.62)',
          fill2: 'rgba(180,180,175,0)'
        }),
        bandPath(b, ridgeD({ h: 26, top: 8, amp: 5, seed: 23, peaks: 2, soft: 0.7 }), {
          name: '近山',
          y: 113.5,
          y2: 139.5,
          a: 'b',
          fill: 'rgba(86,86,86,0.72)',
          fill2: 'rgba(160,160,155,0.05)'
        }),
        fullPath(
          b,
          [0, 1, 2, 3, 4]
            .map((i) => {
              const y = b.H - 12 + i * 2.2
              return `M${8 + i * 7} ${y.toFixed(1)}H${46 - i * 3}M${58 + i * 2} ${(y + 1).toFixed(1)}H${90 - i * 4}`
            })
            .join(''),
          { name: '水面', stroke: 'rgba(120,120,120,0.35)', sw: 0.25 }
        ),
        path(b, BRANCH_STEM, { name: '枝条', x: 50, y: 0, w: 50, h: 32, vb: [50, 32], stroke: '#3e332a', sw: 0.45 }),
        path(b, BRANCH_LEAVES, { name: '叶子', x: 50, y: 0, w: 50, h: 32, vb: [50, 32], fill: '#93b55f', fill2: '#5f8a3a', angle: 30 }),
        text(b, '静寂之中\n自有力量', {
          name: '主标题',
          x: 13,
          y: 54,
          pin: 'left',
          size: 15.5,
          fitW: 63,
          font: 'serif',
          weight: 600,
          color: '#1c1c1c',
          lh: 1.27
        }),
        text(b, '极简 minimalist 生活美学', { name: '副标题', x: 14.5, y: 80, pin: 'left', size: 4.4, fitW: 62.5, weight: 500, color: '#2c2c2c' }),
        icon(b, 'seal', { name: '印章', cx: 18, cy: 93, size: 8, color: '#b3322b' })
      ]
    })
}

/** 金色回纹角花（局部视框 8 × 8，左上角那一个；别的角旋转 90° 的倍数） */
const FRET = 'M0 8V0H8M2 8V2H8M4 8V4H8'

// 05 黑金奢华：黑色大理石纹底 + 双金线框和回纹角花，金色皇冠、两行金色宋体大字、细线小字、盾牌 V 字徽章、底部金字
const luxGold: CoverPresetDef = {
  id: 'cv-a05',
  name: '奢华选择 定义品味',
  style: '黑金奢华',
  tags: ['lux'],
  ref: 140.2,
  build: (b) => {
    const gold = '#d9b25e'
    const corner = (x: number, y: number, a: 't' | 'b', rot: number): ReturnType<typeof path> =>
      path(b, FRET, { name: '角花', x, y, w: 8, h: 8, a, vb: [8, 8], stroke: gold, sw: 0.3, rot, locked: true })
    return makeSpec(b, {
      bg: '#0a0a0a',
      layers: [
        full(b, { fill: 'rgba(48,46,42,0.55)', fill2: 'rgba(0,0,0,0)', radial: true, name: '中心微光' }),
        fullPath(b, veinsD(17, 7, b.H), { name: '大理石纹', stroke: 'rgba(170,170,170,0.16)', sw: 0.3 }),
        fullPath(b, veinsD(5, 9, b.H), { name: '金色裂纹', stroke: 'rgba(214,170,90,0.42)', sw: 0.16 }),
        rect(b, { name: '外框', x: 3.5, y: 3.5, w: 93, y2: b.ref - 3.5, a2: 'b', stroke: '#c9a24e', sw: 0.35 }),
        rect(b, { name: '内框', x: 5.6, y: 5.6, w: 88.8, y2: b.ref - 5.6, a2: 'b', stroke: '#b8913f', sw: 0.2 }),
        corner(3.5, 3.5, 't', 0),
        corner(88.5, 3.5, 't', 90),
        corner(88.5, b.ref - 11.5, 'b', 180),
        corner(3.5, b.ref - 11.5, 'b', -90),
        icon(b, 'crown', { name: '皇冠', cx: 50, cy: 18.5, size: 19, color: '#f6dc8e', color2: '#b98a35' }),
        text(b, '奢华选择\n定义品味', {
          name: '主标题',
          x: 50,
          y: 51,
          size: 17.7,
          fitW: 71,
          font: 'serif',
          weight: 900,
          color: '#f7e3a4',
          color2: '#c38f36',
          lh: 1.1,
          shadow: 1,
          shadowColor: 'rgba(0,0,0,0.6)'
        }),
        line(b, { x1: 14.5, y1: 79.5, x2: 19.5, y2: 79.5, color: gold, sw: 0.35 }),
        line(b, { x1: 80.5, y1: 79.5, x2: 85.5, y2: 79.5, color: gold, sw: 0.35 }),
        text(b, '高级 · 稀缺 · 尊贵', { name: '副标题', x: 50, y: 79.5, size: 5.4, fitW: 55, weight: 700, color: '#e3bf6c' }),
        icon(b, 'shieldRing', { name: '盾牌', cx: 50, cy: 103, a: 'c', size: 24, color: '#f0d184', color2: '#b5873a' }),
        text(b, 'V', { name: '徽章字母', x: 50, y: 103.5, a: 'c', size: 13, font: 'serif', weight: 900, color: '#f2d68c', color2: '#b9893a' }),
        text(b, '高端生活方式短视频', { name: '底部文字', x: 50, y: 125, a: 'b', size: 6.4, fitW: 61, weight: 800, color: '#ecc97a', color2: '#c79a42' })
      ]
    })
  }
}

// 06 清新知识：满版明亮照片（天空、绿叶、书本、笔筒），左上两行深蓝特粗字（「3分钟」橙色），蓝色斜切横幅，底部深蓝字
const freshKnowledge: CoverPresetDef = {
  id: 'cv-a06',
  name: '每天3分钟 知识变强大',
  style: '清新知识',
  tags: ['know'],
  ref: 137.8,
  build: (b) => {
    const navy = '#14244c'
    const size = 15.6
    const first = textWidth('每天', size, 'sans', 900)
    return makeSpec(b, {
      bg: '#dcecf6',
      photo: scene(
        {
          sky: ['#bcdcf3', '#dcedf8', '#f1f6f2'],
          bokeh: [
            { colors: ['#7fb85a', '#5f9c3e', '#a8d080'], n: 22, seed: 3, r: [0.04, 0.1], x: [0, 0.35], y: [0, 0.3], blur: 14, opacity: 0.9 },
            { colors: ['#86bf62', '#6aa64a', '#b5da8c'], n: 18, seed: 8, r: [0.04, 0.09], x: [0.7, 1], y: [0, 0.4], blur: 14, opacity: 0.85 },
            { colors: ['#9fca7a', '#cfe6b8'], n: 14, seed: 15, r: [0.03, 0.07], x: [0, 1], y: [0.45, 0.7], blur: 22, opacity: 0.6 }
          ],
          ground: { y: 0.8, top: '#efe3d0', bottom: '#dcc6a8' },
          things: [
            { kind: 'books', x: 0.69, y: 0.88, h: 0.28, color: '#2f5d8a', color2: '#3d7bb0' },
            { kind: 'pencils', x: 0.92, y: 0.86, h: 0.3, color: '#f4efe6', color2: '#d8cfc0' }
          ]
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 70, fill: 'rgba(255,255,255,0.6)', fill2: 'rgba(255,255,255,0)' }),
        band(b, { y: 112, y2: b.ref, a: 'b', fill: 'rgba(255,255,255,0)', fill2: 'rgba(255,252,246,0.78)' }),
        text(b, '每天', { name: '主标题（前半）', x: 10, y: 37, pin: 'left', size, weight: 900, color: navy }),
        text(b, '3分钟', { name: '主标题（强调）', x: 10.6 + first, y: 37, pin: 'left', size, weight: 900, color: '#f2a516' }),
        text(b, '知识变强大', { name: '主标题（第二行）', x: 10, y: 56.5, pin: 'left', size, weight: 900, color: navy }),
        text(b, '碎片时间 · 系统学习 · 终身成长', {
          name: '横幅',
          x: 49,
          y: 73.5,
          size: 5.6,
          fitW: 72,
          weight: 800,
          color: '#ffffff',
          rot: -6,
          bg: '#1f62c0',
          pad: 2.2,
          r: 0.4,
          skew: -14,
          shadow: 1.5,
          shadowColor: 'rgba(15,40,90,0.45)'
        }),
        text(b, '知识干货 · 每周更新', { name: '底部文字', x: 44.5, y: 129, a: 'b', size: 6.6, fitW: 59, weight: 900, color: navy })
      ]
    })
  }
}

// 07 复古怀旧：老照片满版（暖棕色调 + 纸纹），橙红笔刷斜带、黑色胶片条，上面两行斜着的深棕粗宋 + 小字，底部深色字条
const retroFilm: CoverPresetDef = {
  id: 'cv-a07',
  name: '复古的温度 时光的味道',
  style: '复古怀旧',
  tags: ['zen'],
  ref: 140.8,
  build: (b) =>
    makeSpec(b, {
      bg: '#d9b27c',
      photo: scene(
        {
          sky: ['#ead0a4', '#ddb37c', '#c99560'],
          things: [{ kind: 'camera', x: 0.27, y: 0.99, h: 0.52, color: '#2a221c', color2: '#6b5a48' }],
          vignette: 0.35
        },
        ...boardPx(b)
      ),
      layers: [
        full(b, { name: '复古色调', fill: '#c98c4a', blend: 'multiply', opacity: 0.32 }),
        fullImage(grain(540, Math.round((540 * b.H) / 100), { alpha: 0.42, freq: 0.7, seed: 9 }), { name: '纸纹', blend: 'multiply', opacity: 0.85 }),
        band(b, { y: 0, y2: 64, fill: 'rgba(236,206,160,0.86)', fill2: 'rgba(236,206,160,0)' }),
        brush(b, { name: '橙色笔刷', x: 28, y: 57, w: 88, h: 30, rot: -22, fill: '#d55a2b', fill2: '#b8441c', angle: 90, seed: 4, opacity: 0.92 }),
        path(b, filmD(92, 17, 4), { name: '胶片条', x: 14, y: 96, w: 92, h: 17, vb: [92, 17], rot: -24, fill: '#17120e', rule: 'evenodd' }),
        text(b, '复古的温度\n时光的味道', {
          name: '主标题',
          x: 50,
          y: 28,
          size: 15.8,
          fitW: 79,
          font: 'serif',
          weight: 900,
          color: '#2b1a10',
          rot: -5,
          lh: 1.18
        }),
        text(b, '老胶片 · 老故事 · 老时光', { name: '副标题', x: 55, y: 53, size: 5, fitW: 63, weight: 800, color: '#3a2414', rot: -5 }),
        text(b, '怀旧 · 记忆 · 故事短视频', {
          name: '底部字条',
          x: 46.5,
          y: 132.5,
          a: 'b',
          size: 5.6,
          fitW: 69,
          weight: 800,
          color: '#f5e7cb',
          bg: 'rgba(30,20,12,0.84)',
          pad: 2.2,
          r: 0.8
        })
      ]
    })
}

// 08 前后对比：左右两张照片（左边黑白压暗），顶上 BEFORE / AFTER 小牌子，两边各一段字（左灰、右绿），底部白色大字 + 黑色斜切字条
const beforeAfter: CoverPresetDef = {
  id: 'cv-a08',
  name: 'BEFORE AFTER 21天蜕变',
  style: '强对比前后',
  tags: ['vs'],
  ref: 141.3,
  build: (b) => {
    const green = '#2c8a3c'
    return makeSpec(b, {
      bg: '#111111',
      // 两张照片不重叠：「现在」垫在下面，「模板填空」里（从上往下列）就是先「以前」后「现在」
      layers: [
        photo(
          b,
          scene(
            {
              sky: ['#8ccaf0', '#cfe8f4', '#a8cf86'],
              bokeh: { colors: ['#6aa64a', '#8cc068', '#4f8a36'], n: 24, seed: 5, r: [0.05, 0.12], y: [0.35, 0.95], blur: 16, opacity: 0.9 },
              figures: [{ kind: 'bustMale', x: 0.5, y: 1.0, h: 0.43, tone: ['#5d6c78', '#2f3a44'], rim: 'rgba(255,255,255,0.6)' }]
            },
            ...slotPx(b, { x: 49.5, y: 0, w: 50.5, y2: b.ref, a2: 'b' })
          ),
          { name: '现在（右边照片）', x: 49.5, y: 0, w: 50.5, y2: b.ref, a2: 'b' }
        ),
        photo(
          b,
          scene(
            {
              sky: ['#3d3d3d', '#2b2b2b', '#1e1e1e'],
              figures: [{ kind: 'bustMale', x: 0.5, y: 1.0, h: 0.44, tone: ['#6b6b6b', '#262626'], rim: 'rgba(255,255,255,0.18)' }]
            },
            ...slotPx(b, { x: 0, y: 0, w: 49.5, y2: b.ref, a2: 'b' })
          ),
          { name: '以前（左边照片）', x: 0, y: 0, w: 49.5, y2: b.ref, a2: 'b' }
        ),
        rect(b, { name: '黑白（左）', x: 0, y: 0, w: 49.5, y2: b.ref, a2: 'b', fill: '#808080', blend: 'saturation' }),
        rect(b, { name: '压暗（左）', x: 0, y: 0, w: 49.5, y2: b.ref, a2: 'b', fill: 'rgba(0,0,0,0.25)' }),
        rect(b, { name: '分隔线', x: 49.2, y: 0, w: 0.6, y2: b.ref, a2: 'b', fill: '#ffffff' }),
        band(b, { y: 92, y2: b.ref, a: 'b', fill: 'rgba(0,0,0,0)', fill2: 'rgba(0,0,0,0.62)' }),
        text(b, 'BEFORE 之前', { name: '左牌子', x: 24, y: 10.5, size: 5.6, fitW: 33, weight: 800, color: '#ffffff', bg: '#141414', pad: 2.2, r: 1 }),
        text(b, 'AFTER 之后', { name: '右牌子', x: 76, y: 10.5, size: 5.6, fitW: 30, weight: 800, color: '#ffffff', bg: '#1d7a37', pad: 2.2, r: 1 }),
        text(b, '迷茫 / 低效 /\n身材走样', { name: '左边文字', x: 25, y: 31, size: 6, fitW: 37, weight: 700, color: '#d6d6d6', lh: 1.45, shadow: 1.2 }),
        text(b, '自信\n高效', {
          name: '右边大字',
          x: 76,
          y: 31,
          size: 7.3,
          fitW: 14.6,
          weight: 900,
          color: green,
          lh: 1.22,
          shadow: 1.6,
          sy: 0,
          shadowColor: 'rgba(255,255,255,0.85)'
        }),
        text(b, '更好版本的自己', {
          name: '右边小字',
          x: 76,
          y: 45.5,
          size: 5.2,
          fitW: 37,
          weight: 800,
          color: green,
          shadow: 1.4,
          sy: 0,
          shadowColor: 'rgba(255,255,255,0.85)'
        }),
        text(b, '改变，从今天开始！', {
          name: '底部大字',
          x: 50,
          y: 105.5,
          a: 'b',
          size: 9.3,
          fitW: 84,
          weight: 900,
          color: '#ffffff',
          shadow: 2,
          shadowColor: 'rgba(0,0,0,0.75)'
        }),
        text(b, '21天蜕变计划', {
          name: '底部字条',
          x: 49.5,
          y: 122,
          a: 'b',
          size: 8,
          fitW: 50,
          weight: 900,
          color: '#ffffff',
          bg: 'rgba(16,16,16,0.86)',
          pad: 3,
          skew: -14,
          bgStroke: 'rgba(255,255,255,0.22)',
          bgSw: 0.2
        })
      ]
    })
  }
}

// 09 梦幻日落：满版紫粉日落湖景（远山、太阳倒影、岸边坐着的人），两行白色楷体大字 + 一行小字，底部描边小牌子
const dreamySunset: CoverPresetDef = {
  id: 'cv-a09',
  name: '日落之前 写给未来的你',
  style: '梦幻日落',
  tags: ['story'],
  ref: 139,
  build: (b) =>
    makeSpec(b, {
      bg: '#4a2f6a',
      photo: scene(
        {
          sky: ['#3f2a72', '#6c4590', '#b4618a', '#ea8761', '#f4b06c'],
          sun: { x: 0.59, y: 0.648, r: 0.035, color: '#fff2c6', halo: 'rgba(255,196,120,0.6)' },
          clouds: { color: '#8b5b9b', y: 0.47, n: 10, seed: 9, opacity: 0.55 },
          mountains: [
            { y: 0.665, amp: 0.09, color: '#6d4080', color2: '#58346a', seed: 12, jag: 0.4, dip: [0.59, 0.14] },
            { y: 0.675, amp: 0.045, color: '#4c2d5e', color2: '#3e2550', seed: 4, dip: [0.59, 0.12] }
          ],
          water: { y: 0.665, top: '#e58f86', bottom: '#4a2f62', shine: 'rgba(255,222,168,0.85)', sunX: 0.59 },
          hills: [{ x: 0.74, y: 0.83, w: 0.95, color: '#2b1a32', color2: '#120a16', drop: 0.35 }],
          figures: [{ kind: 'sit', x: 0.79, y: 0.855, h: 0.17, silhouette: '#1d1324' }]
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 62, fill: 'rgba(40,22,72,0.5)', fill2: 'rgba(40,22,72,0)' }),
        text(b, '日落之前', { name: '主标题', x: 51, y: 19.5, size: 16.5, fitW: 66, font: 'serif', weight: 800, color: '#ffffff', stroke: '#ffffff', sw: 0.2, shadow: 1.5 }),
        text(b, '写给未来的你', { name: '第二行', x: 49.5, y: 39, size: 14.2, fitW: 85, font: 'serif', weight: 800, color: '#ffffff', stroke: '#ffffff', sw: 0.2, shadow: 1.5 }),
        text(b, '一个关于梦想，勇气和坚持的故事', { name: '副标题', x: 49, y: 54.5, size: 4.6, fitW: 78, weight: 700, color: '#ffffff', shadow: 1 }),
        text(b, '治愈系故事短视频', {
          name: '底部标签',
          x: 50.5,
          y: 132,
          a: 'b',
          size: 5.6,
          fitW: 51,
          weight: 800,
          color: '#ffffff',
          bg: 'rgba(30,20,40,0.55)',
          pad: 2.4,
          r: 1.6,
          bgStroke: 'rgba(255,255,255,0.85)',
          bgSw: 0.3
        })
      ]
    })
}

export const SHEET1: CoverPresetDef[] = [darkCinema, softWarm, neonFire, zenMinimal, luxGold, freshKnowledge, retroFilm, beforeAfter, dreamySunset]
