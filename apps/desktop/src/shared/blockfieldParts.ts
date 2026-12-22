/**
 * 三维动效 风格2「方块心事」的零件库：一整片方块组成的平面（MG 工具包 resources/mg/kit/blockfield3d.js），
 * 方块升高 / 降低拼出图形，方块顶面印着字幕。这里是**零件的数据和清单**（主进程 / 渲染进程 / 自检都能 import，纯 TS）：
 *
 * - 图形（BF_SHAPES）：每个图形是一串绘制指令（ops），在 160×90 的设计坐标里画一张「高度图」：
 *   z = 1 升到最高、0 = 平、-1 = 沉到最低；后画的盖住先画的（脸先画一个圆顶，眼睛、嘴再往下挖）。
 *   a = 1 的部分同时标成「强调」（暖色、发光：一扇亮着的窗、一滴泪、一盏灯）。
 *   use = 引用别的图形（平移 / 缩放），拼出新图形。
 * - 运动（BF_MOTIONS）：从上一个图形变到这一个的方式（涟漪、波浪、随机、螺旋、塌下再升起…），代码在工具包里。
 * - 停留（BF_IDLES）：图形成形以后一直在动的方式（呼吸、心跳、下雨、泪滴、星光…）。
 * - 运镜（BF_CAMERAS）：俯拍、贴地滑行、升镜揭示、拉远（显出空旷）、推近、环绕…，镜头之间自动平滑飞过去。
 * - 色调（BF_MOODS）：夜、蓝调、纸、玫瑰、灰烬、黎明，一个镜头一个，换镜头时颜色渐变。
 *
 * 新图形：用户 / AI 用 blockfield_parts save 存进用户零件库（和内置的同一种 ops 格式，见 renderer/lib/blockfieldLibrary.ts），
 * 之后每次用这个风格都能直接按 id 用 —— 零件库越用越大，不用每次重新设计。
 */

// ── 绘制指令 ─────────────────────────────────────────────────────────

export type BfPt = [number, number]
/** 共有字段：z 高度（-1..1，默认 1）、a 强调（0..1）、blur 边缘柔化（设计单位） */
type Base = { z?: number; a?: number; blur?: number }
export type BfOp =
  | (Base & { o: 'circle'; x: number; y: number; r: number })
  | (Base & { o: 'ellipse'; x: number; y: number; rx: number; ry: number; rot?: number })
  | (Base & { o: 'ring'; x: number; y: number; r: number; w: number })
  | (Base & { o: 'rect'; x: number; y: number; wh: [number, number]; r?: number; rot?: number })
  | (Base & { o: 'line'; pts: BfPt[]; w: number; close?: boolean })
  | (Base & { o: 'poly'; pts: BfPt[] })
  | (Base & { o: 'arc'; x: number; y: number; r: number; a0: number; a1: number; w: number })
  | (Base & { o: 'path'; d: string; w?: number })
  | (Base & { o: 'text'; t: string; x: number; y: number; size: number; font?: 'serif' | 'sans' | 'hand'; weight?: number })
  | (Base & { o: 'heart'; x: number; y: number; s: number })
  | (Base & { o: 'star'; x: number; y: number; r: number; r2?: number; n?: number; rot?: number })
  /** 圆顶：中心 z、边上回到 0（圆润的头、山包） */
  | (Base & { o: 'dome'; x: number; y: number; r: number; ry?: number })
  /** 起伏：整片噪声地形（amp 振幅、scale 尺度） */
  | (Base & { o: 'noise'; amp: number; scale: number; seed?: number })
  /** 波纹：一道道平行的波（海面），dir 度 */
  | (Base & { o: 'waves'; amp: number; period: number; dir?: number })
  /** 引用别的图形：放到 (x, y)（它的中心 80,45 对到这里）、缩放 s、高度乘 zs */
  | { o: 'use'; id: string; x?: number; y?: number; s?: number; zs?: number; a?: number }

export type BfShape = {
  id: string
  name: string
  tags: string[]
  /** 整片底高（默认 0 = 平） */
  base?: number
  /** 边缘柔化（设计单位，默认 0.5） */
  soft?: number
  /** 这个图形最该看的地方（运镜推近 / 涟漪起点），设计坐标 */
  focus?: BfPt
  /** 泪滴 / 水滴从这些点往下淌（停留方式 drip 用） */
  drips?: BfPt[]
  /** 字默认印在哪（设计坐标）：图形周围没有空地、自动选位容易压到细线（光线、雨丝）时写；镜头表里写了 textPos 就以镜头表为准 */
  textPos?: BfPt
  ops: BfOp[]
}

/** 设计坐标：宽 160、高 90（和方块平面 16:9 对应），中心 (80, 45)；y 往下是离镜头近的一边 */
export const BF_W = 160
export const BF_H = 90

// ── 小工具（拼图形用）────────────────────────────────────────────────

const C = (x: number, y: number, r: number, z = 1, a?: number): BfOp => ({ o: 'circle', x, y, r, z, ...(a ? { a } : {}) })
const L = (pts: BfPt[], w: number, z = 1, a?: number): BfOp => ({ o: 'line', pts, w, z, ...(a ? { a } : {}) })
const R = (x: number, y: number, w: number, h: number, z = 1, r = 0, a?: number): BfOp => ({ o: 'rect', x, y, wh: [w, h], r, z, ...(a ? { a } : {}) })
const ARC = (x: number, y: number, r: number, a0: number, a1: number, w: number, z = 1, a?: number): BfOp => ({ o: 'arc', x, y, r, a0, a1, w, z, ...(a ? { a } : {}) })
const P = (d: string, z = 1, w?: number, a?: number): BfOp => ({ o: 'path', d, z, ...(w ? { w } : {}), ...(a ? { a } : {}) })

/** 一个小人（正面图标）：头 + 身子 + 两条腿；(x, y) = 头顶，s = 比例（1 ≈ 高 52） */
function person(x: number, y: number, s = 1, z = 0.85, a?: number): BfOp[] {
  const k = s
  return [
    C(x, y + 6.5 * k, 6.5 * k, z, a),
    R(x, y + 26 * k, 17 * k, 22 * k, z, 6 * k, a),
    L([[x - 4 * k, y + 36 * k], [x - 4.5 * k, y + 52 * k]], 5 * k, z, a),
    L([[x + 4 * k, y + 36 * k], [x + 4.5 * k, y + 52 * k]], 5 * k, z, a)
  ]
}

/** 脸的底：圆顶的头 */
const HEAD: BfOp[] = [{ o: 'dome', x: 80, y: 42, r: 30, z: 0.95 }, { o: 'ring', x: 80, y: 42, r: 30, w: 1.6, z: 0.35 }]
const EYES_DOT: BfOp[] = [C(68, 38, 3.6, -0.55), C(92, 38, 3.6, -0.55)]

// ── 内置图形 ─────────────────────────────────────────────────────────

export const BF_SHAPES: BfShape[] = [
  // 底子
  { id: 'flat', name: '平面（全部归零）', tags: ['基础'], ops: [] },
  { id: 'terrain', name: '起伏的地形', tags: ['基础', '自然'], ops: [{ o: 'noise', amp: 0.45, scale: 22, seed: 3 }] },
  { id: 'sea', name: '海面（一道道波）', tags: ['基础', '自然', '孤独'], ops: [{ o: 'waves', amp: 0.18, period: 14, dir: 8 }] },
  { id: 'dot-alone', name: '一块亮着的方块（偌大平面里只有一个）', tags: ['孤独', '符号'], focus: [80, 45], ops: [R(80, 45, 3, 3, 1, 0, 1)] },
  { id: 'ring-empty', name: '空心圆（空）', tags: ['符号', '孤独'], ops: [{ o: 'ring', x: 80, y: 45, r: 28, w: 2.4, z: 0.7 }] },

  // 脸
  { id: 'face-neutral', name: '脸·面无表情', tags: ['脸', '情绪'], focus: [80, 44], ops: [...HEAD, ...EYES_DOT, L([[68, 57], [92, 57]], 2.6, -0.5)] },
  { id: 'face-smile', name: '脸·微笑', tags: ['脸', '情绪', '快乐'], focus: [80, 44], ops: [...HEAD, ARC(68, 40, 4.5, 200, 340, 2.4, -0.55), ARC(92, 40, 4.5, 200, 340, 2.4, -0.55), ARC(80, 46, 13, 25, 155, 2.8, -0.6)] },
  { id: 'face-sad', name: '脸·难过', tags: ['脸', '情绪', '悲伤', '孤独'], focus: [80, 44], ops: [...HEAD, L([[61, 33], [72, 29]], 2.2, -0.45), L([[99, 33], [88, 29]], 2.2, -0.45), ...EYES_DOT, ARC(80, 68, 13, 220, 320, 2.8, -0.6)] },
  {
    id: 'face-cry',
    name: '脸·流泪（泪滴往下淌，配停留 drip）',
    tags: ['脸', '情绪', '悲伤', '孤独'],
    focus: [80, 44],
    drips: [[68, 43], [92, 43]],
    ops: [...HEAD, L([[61, 33], [72, 29]], 2.2, -0.45), L([[99, 33], [88, 29]], 2.2, -0.45), ...EYES_DOT, ARC(80, 68, 13, 220, 320, 2.8, -0.6), { o: 'ellipse', x: 67, y: 48, rx: 1.8, ry: 3, z: 1, a: 1 }, { o: 'ellipse', x: 93, y: 49, rx: 1.8, ry: 3, z: 1, a: 1 }]
  },
  { id: 'face-blank', name: '脸·只有眼睛（没有嘴，说不出话）', tags: ['脸', '情绪', '孤独'], focus: [80, 44], ops: [...HEAD, ...EYES_DOT] },
  { id: 'face-sleep', name: '脸·闭眼（累 / 睡着）', tags: ['脸', '情绪'], focus: [80, 44], ops: [...HEAD, ARC(68, 36, 4.5, 20, 160, 2.2, -0.5), ARC(92, 36, 4.5, 20, 160, 2.2, -0.5), L([[74, 58], [86, 58]], 2.4, -0.45), { o: 'text', t: 'z', x: 112, y: 22, size: 9, z: 0.8 }, { o: 'text', t: 'z', x: 121, y: 13, size: 6, z: 0.6 }] },
  { id: 'face-surprised', name: '脸·惊讶', tags: ['脸', '情绪'], focus: [80, 44], ops: [...HEAD, C(68, 37, 5, -0.5), C(92, 37, 5, -0.5), { o: 'ring', x: 80, y: 60, r: 6, w: 2.6, z: -0.6 }] },
  {
    id: 'face-mask',
    name: '笑脸面具（左边笑、右边哭：强颜欢笑）',
    tags: ['脸', '情绪', '孤独', '悲伤'],
    focus: [80, 44],
    drips: [[92, 43]],
    ops: [...HEAD, L([[80, 10], [80, 78]], 1.2, 0.1), ARC(68, 40, 4.5, 200, 340, 2.4, -0.55), ...[C(92, 38, 3.6, -0.55)], ARC(73, 46, 9, 25, 120, 2.6, -0.6), ARC(88, 66, 9, 225, 300, 2.6, -0.6), { o: 'ellipse', x: 93, y: 49, rx: 1.8, ry: 3, z: 1, a: 1 }]
  },
  { id: 'eye', name: '一只眼睛', tags: ['脸', '符号'], focus: [80, 45], ops: [P('M40 45 Q80 15 120 45 Q80 75 40 45 Z', 0.7), C(80, 45, 13, -0.35), C(80, 45, 6, 0.9), C(84, 41, 2, 1, 0.8)] },
  { id: 'eye-closed', name: '闭着的眼睛 + 睫毛', tags: ['脸', '符号'], ops: [ARC(80, 30, 34, 35, 145, 3, 0.8), ...[52, 66, 80, 94, 108].map((x, i) => L([[x, 58 - Math.abs(i - 2) * 2], [x + (i - 2) * 2, 66 - Math.abs(i - 2) * 2]], 2, 0.7))] },

  // 人
  { id: 'person-stand', name: '一个人站着', tags: ['人', '孤独'], focus: [80, 45], ops: person(80, 18, 1) },
  { id: 'person-small', name: '偌大平面中间一个小小的人', tags: ['人', '孤独'], focus: [80, 45], ops: person(80, 37, 0.32, 1, 1) },
  {
    id: 'person-sit',
    name: '一个人抱着膝盖坐着（侧面）',
    tags: ['人', '孤独', '悲伤'],
    focus: [78, 50],
    ops: [C(70, 24, 7, 0.9), L([[67, 34], [61, 50], [63, 64]], 10, 0.75), L([[64, 63], [88, 45]], 9, 0.8), L([[88, 45], [94, 67]], 7, 0.8), L([[93, 68], [102, 68]], 5, 0.8), L([[68, 38], [87, 47]], 5, 1), L([[50, 72], [112, 72]], 1.5, 0.3)]
  },
  { id: 'person-walk', name: '一个人往前走（侧面）', tags: ['人'], focus: [80, 45], ops: [C(82, 22, 6.5, 0.9), R(80, 42, 12, 22, 0.85, 5), L([[78, 52], [70, 70]], 5, 0.85), L([[82, 52], [92, 70]], 5, 0.85), L([[79, 34], [70, 46]], 4, 0.8), L([[82, 34], [90, 44]], 4, 0.8)] },
  { id: 'person-lying', name: '一个人躺着（失眠）', tags: ['人', '孤独'], focus: [80, 50], ops: [R(80, 55, 90, 12, 0.35, 3), C(46, 47, 6, 0.9), R(84, 47, 60, 10, 0.8, 5), C(52, 44, 1.6, -0.3)] },
  { id: 'two-apart', name: '两个人，离得很远', tags: ['人', '孤独', '关系'], focus: [80, 45], ops: [...person(34, 22, 0.85), ...person(126, 22, 0.85)] },
  { id: 'two-close', name: '两个人手牵手', tags: ['人', '温暖', '关系'], focus: [80, 45], ops: [...person(66, 20, 0.9), ...person(94, 20, 0.9), L([[71, 41], [89, 41]], 3.2, 0.8, 0.8)] },
  {
    id: 'crowd-one-apart',
    name: '一群人，有一个站在远处（热闹是他们的）',
    tags: ['人', '孤独'],
    focus: [136, 40],
    ops: [
      ...Array.from({ length: 15 }, (_, i) => person(14 + (i % 5) * 18 + ((Math.floor(i / 5) % 2) * 9), 10 + Math.floor(i / 5) * 25, 0.42, 0.75)).flat(),
      ...person(138, 26, 0.5, 1, 1)
    ]
  },
  { id: 'crowd', name: '一大群人', tags: ['人'], ops: Array.from({ length: 28 }, (_, i) => person(12 + (i % 7) * 22 + ((Math.floor(i / 7) % 2) * 11), 6 + Math.floor(i / 7) * 21, 0.36, 0.75)).flat() },
  { id: 'hands-reach', name: '两只手伸向对方，差一点碰到', tags: ['人', '关系', '孤独'], focus: [80, 45], ops: [L([[4, 54], [66, 47]], 10, 0.7), C(70, 46, 6.5, 0.85), L([[72, 42], [77, 39]], 2.6, 0.9), L([[156, 38], [94, 46]], 10, 0.7), C(90, 46, 6.5, 0.85), L([[88, 42], [83, 39]], 2.6, 0.9), C(80, 40, 1.4, 0.5, 1)] },
  { id: 'hug', name: '一个人抱住自己', tags: ['人', '孤独', '温暖'], focus: [80, 40], ops: [C(80, 22, 7, 0.9), R(80, 50, 26, 38, 0.8, 10), L([[68, 40], [92, 52]], 4.5, 1), L([[92, 40], [68, 52]], 4.5, 1)] },

  // 情绪符号
  { id: 'heart', name: '一颗心', tags: ['符号', '温暖', '关系'], focus: [80, 45], ops: [{ o: 'heart', x: 80, y: 46, s: 30, z: 0.9, a: 0.5 }] },
  { id: 'heart-broken', name: '碎掉的心', tags: ['符号', '悲伤', '孤独'], focus: [80, 45], ops: [{ o: 'heart', x: 80, y: 46, s: 30, z: 0.9 }, L([[80, 25], [74, 36], [86, 46], [76, 56], [82, 66], [80, 74]], 3.2, -0.6)] },
  { id: 'heart-small', name: '一颗很小的心', tags: ['符号', '温暖'], focus: [80, 45], ops: [{ o: 'heart', x: 80, y: 46, s: 8, z: 1, a: 1 }] },
  { id: 'question', name: '问号', tags: ['符号'], ops: [{ o: 'text', t: '?', x: 80, y: 47, size: 60, z: 0.9, weight: 900 }] },
  { id: 'exclaim', name: '感叹号', tags: ['符号'], ops: [{ o: 'text', t: '!', x: 80, y: 47, size: 60, z: 0.9, weight: 900 }] },
  { id: 'ellipsis', name: '省略号（说不出口的话）', tags: ['符号', '孤独'], ops: [C(56, 46, 5, 0.8), C(80, 46, 5, 0.8), C(104, 46, 5, 0.8)] },
  { id: 'chat-empty', name: '对话气泡·空的', tags: ['符号', '关系', '孤独'], focus: [80, 42], ops: [R(80, 40, 80, 46, 0.7, 10), { o: 'poly', pts: [[58, 60], [52, 76], [72, 62]], z: 0.7 }, R(80, 40, 72, 38, 0.15, 7)] },
  { id: 'chat-dots', name: '对话气泡·正在输入…（没有回音）', tags: ['符号', '关系', '孤独'], focus: [80, 42], ops: [{ o: 'use', id: 'chat-empty' }, C(64, 40, 3.6, 0.9), C(80, 40, 3.6, 0.9), C(96, 40, 3.6, 0.9)] },
  {
    id: 'phone-nomsg',
    name: '手机·发出去的消息没有回（屏幕亮着）',
    tags: ['物件', '关系', '孤独'],
    focus: [80, 45],
    ops: [R(80, 45, 40, 72, 0.75, 6), R(80, 44, 34, 60, 0.12, 2, 0.22), R(86, 26, 20, 8, 0.6, 3), R(86, 38, 16, 6, 0.6, 3), C(76, 52, 2, 0.6), C(81, 52, 2, 0.6), C(86, 52, 2, 0.6), C(80, 77, 2.4, 0.4)]
  },
  { id: 'clock', name: '钟（时间一点点过去）', tags: ['物件', '时间'], focus: [80, 45], ops: [{ o: 'ring', x: 80, y: 45, r: 30, w: 3.2, z: 0.85 }, ...Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return L([[80 + Math.cos(a) * 24, 45 + Math.sin(a) * 24], [80 + Math.cos(a) * 27, 45 + Math.sin(a) * 27]], 1.6, 0.6) }), L([[80, 45], [80, 27]], 2.6, 0.9), L([[80, 45], [93, 50]], 2.6, 0.9), C(80, 45, 2.4, 1, 1)] },
  { id: 'lock', name: '锁（把自己关起来）', tags: ['物件', '孤独'], focus: [80, 52], ops: [ARC(80, 38, 13, 180, 360, 4, 0.8), L([[67, 38], [67, 46]], 4, 0.8), L([[93, 38], [93, 46]], 4, 0.8), R(80, 58, 38, 28, 0.85, 4), C(80, 55, 3, -0.5), L([[80, 57], [80, 64]], 2.4, -0.5)] },
  { id: 'chair-empty', name: '一把空椅子', tags: ['物件', '孤独', '思念'], focus: [80, 50], ops: [R(80, 54, 34, 6, 0.8, 1.5), R(64, 37, 5, 36, 0.8, 1.5), L([[66, 57], [66, 76]], 3, 0.7), L([[94, 57], [94, 76]], 3, 0.7)] },
  { id: 'bench-alone', name: '长椅上坐着一个人', tags: ['物件', '人', '孤独'], focus: [112, 48], ops: [R(80, 60, 110, 5, 0.7, 1.5), R(80, 48, 110, 4, 0.6, 1.5), L([[32, 62], [32, 76]], 3, 0.6), L([[128, 62], [128, 76]], 3, 0.6), C(112, 36, 5, 0.95, 0.6), R(112, 50, 12, 14, 0.9, 4, 0.6)] },
  {
    id: 'window-lit',
    name: '一整面楼的窗，只有一扇亮着',
    tags: ['城市', '孤独'],
    focus: [88.5, 41],
    ops: [R(80, 37, 112, 62, 0.55, 1), ...Array.from({ length: 24 }, (_, i) => { const cx = 36 + (i % 6) * 17.5; const cy = 12.5 + Math.floor(i / 6) * 14.5; return i === 15 ? R(cx, cy, 10, 8, 0.85, 0.6, 1) : R(cx, cy, 10, 8, -0.25, 0.6) })]
  },
  { id: 'house-lit', name: '一座小房子，窗里亮着灯', tags: ['城市', '温暖', '孤独'], focus: [80, 52], ops: [{ o: 'poly', pts: [[48, 40], [80, 16], [112, 40]], z: 0.95 }, R(80, 56, 56, 34, 0.7, 1), R(68, 52, 12, 10, 0.95, 0.8, 1), R(94, 62, 12, 22, -0.3, 0.8)] },
  { id: 'city', name: '城市楼群（俯看像一格格街区）', tags: ['城市'], ops: Array.from({ length: 48 }, (_, i) => { const cx = 12 + (i % 8) * 19.5; const cy = 9 + Math.floor(i / 8) * 14.5; const k = ((i * 37) % 11) / 10; return R(cx, cy, 15, 11, 0.25 + k * 0.75, 1, i === 29 ? 1 : 0) }) },
  { id: 'door-ajar', name: '一扇虚掩的门，门缝透着光', tags: ['物件', '希望'], focus: [92, 45], ops: [R(80, 46, 40, 70, 0.75, 1), L([[99, 12], [99, 80]], 2.6, 1, 1), C(92, 48, 2, 0.2)] },
  {
    id: 'streetlamp',
    name: '路灯下一个人（灯是亮的）',
    tags: ['城市', '人', '孤独'],
    focus: [96, 48],
    ops: [{ o: 'ellipse', x: 96, y: 76, rx: 30, ry: 8, z: 0.12, a: 0.35, blur: 3 }, L([[66, 80], [66, 18], [74, 13], [90, 13]], 2.6, 0.75), { o: 'ellipse', x: 92, y: 16, rx: 5, ry: 3, z: 1, a: 1 }, ...person(98, 44, 0.6, 0.9)]
  },
  { id: 'umbrella', name: '一把伞', tags: ['物件', '雨'], focus: [80, 40], ops: [P('M42 44 Q80 0 118 44 Q108 38 99 44 Q90 38 80 44 Q70 38 61 44 Q52 38 42 44 Z', 0.85), L([[80, 44], [80, 72]], 2.6, 0.75), ARC(86, 72, 6, 0, 180, 2.6, 0.75)] },
  { id: 'rain', name: '雨（一道道斜线）', tags: ['自然', '雨', '孤独'], ops: Array.from({ length: 70 }, (_, i) => { const x = ((i * 47) % 160) + 2; const y = ((i * 29) % 82) + 4; return L([[x, y], [x - 3, y + 7]], 1.2, 0.55) }) },
  { id: 'cloud-rain', name: '一朵下雨的云', tags: ['自然', '雨', '悲伤'], focus: [80, 34], ops: [C(64, 32, 13, 0.8), C(82, 26, 16, 0.85), C(98, 33, 12, 0.8), R(81, 39, 50, 12, 0.8, 5), ...[62, 72, 82, 92, 100].flatMap((x, i) => [L([[x, 52 + (i % 2) * 4], [x - 2, 59 + (i % 2) * 4]], 1.4, 0.6), L([[x + 3, 66 + (i % 2) * 3], [x + 1, 73 + (i % 2) * 3]], 1.4, 0.6)])] },
  { id: 'moon', name: '一弯月亮', tags: ['自然', '夜', '孤独'], focus: [86, 38], ops: [C(84, 42, 22, 0.9, 0.55), C(96, 35, 20, 0)] },
  { id: 'moon-person', name: '月亮下坐着一个人', tags: ['自然', '夜', '人', '孤独'], focus: [60, 60], ops: [{ o: 'use', id: 'moon', x: 112, y: 30, s: 0.7 }, { o: 'use', id: 'person-sit', x: 58, y: 56, s: 0.55 }] },
  { id: 'sun-rise', name: '日出（半个太阳 + 光线）', tags: ['自然', '希望', '温暖'], focus: [80, 70], textPos: [80, 26], ops: [C(80, 82, 22, 0.9, 0.8), ...Array.from({ length: 9 }, (_, i) => { const a = Math.PI + (i + 1) * (Math.PI / 10); return L([[80 + Math.cos(a) * 28, 82 + Math.sin(a) * 28], [80 + Math.cos(a) * 40, 82 + Math.sin(a) * 40]], 2.4, 0.7, 0.5) }), L([[0, 82], [160, 82]], 1.2, 0.3)] },
  { id: 'star', name: '一颗星星', tags: ['符号', '夜', '希望'], ops: [{ o: 'star', x: 80, y: 46, r: 26, r2: 11, n: 5, z: 0.9, a: 0.6 }] },
  { id: 'stars', name: '满天的小星星（配停留 shimmer）', tags: ['自然', '夜'], ops: Array.from({ length: 40 }, (_, i) => C(((i * 61) % 156) + 2, ((i * 37) % 86) + 2, 0.9 + (i % 3) * 0.4, 0.5 + (i % 4) * 0.12, i % 5 === 0 ? 1 : 0.4)) },
  { id: 'tree-bare', name: '一棵光秃秃的树', tags: ['自然', '孤独'], focus: [80, 46], ops: [L([[80, 82], [80, 50]], 4, 0.8), L([[80, 56], [62, 38], [56, 26]], 2.6, 0.75), L([[62, 38], [52, 36]], 1.8, 0.7), L([[80, 52], [98, 32], [102, 18]], 2.6, 0.75), L([[98, 32], [110, 30]], 1.8, 0.7), L([[80, 50], [80, 20]], 2.4, 0.75), L([[80, 32], [72, 22]], 1.6, 0.7)] },
  { id: 'sprout', name: '一株发芽的小苗（希望）', tags: ['自然', '希望', '温暖'], focus: [80, 52], ops: [L([[80, 80], [80, 46]], 2.4, 0.8), { o: 'ellipse', x: 70, y: 46, rx: 10, ry: 5, rot: -25, z: 0.85, a: 0.5 }, { o: 'ellipse', x: 90, y: 40, rx: 11, ry: 5.5, rot: 25, z: 0.85, a: 0.5 }, L([[50, 81], [110, 81]], 1.6, 0.3)] },
  { id: 'island', name: '海中央的小岛，岛上一个人', tags: ['自然', '人', '孤独'], focus: [80, 45], ops: [{ o: 'use', id: 'sea' }, { o: 'dome', x: 80, y: 50, r: 16, ry: 10, z: 0.6 }, ...person(80, 31, 0.36, 1, 1)] },
  { id: 'mountains', name: '远山（几座山包）', tags: ['自然'], ops: [{ o: 'dome', x: 40, y: 55, r: 34, ry: 22, z: 0.7 }, { o: 'dome', x: 96, y: 48, r: 44, ry: 28, z: 0.95 }, { o: 'dome', x: 140, y: 58, r: 26, ry: 18, z: 0.55 }] },
  { id: 'footprints', name: '一串脚印走远', tags: ['人', '孤独', '时间'], focus: [80, 20], ops: Array.from({ length: 10 }, (_, i) => ({ o: 'ellipse' as const, x: 80 + (i % 2 ? 6 : -6) + Math.sin(i * 0.6) * 6, y: 84 - i * 8, rx: 2.4 - i * 0.12, ry: 4 - i * 0.2, z: 0.55 - i * 0.04 })) },
  { id: 'road', name: '一条弯弯的路通向远处，尽头一个人', tags: ['人', '孤独', '希望'], focus: [96, 14], ops: [P('M70 92 C 60 70, 110 58, 92 40 S 88 16, 96 6', -0.35, 8), ...person(96, 2, 0.22, 1, 1)] },
  { id: 'arrow-up', name: '向上的箭头', tags: ['符号', '希望'], ops: [{ o: 'poly', pts: [[80, 14], [104, 40], [90, 40], [90, 76], [70, 76], [70, 40], [56, 40]], z: 0.85 }] },

  // ── 喜欢一个人 / 暗恋 / 心动 ──
  {
    id: 'face-blush',
    name: '脸·害羞地笑（眯着眼、脸颊泛红）',
    tags: ['脸', '情绪', '喜欢', '快乐'],
    focus: [80, 42],
    ops: [...HEAD, ARC(68, 39, 4.5, 200, 340, 2.4, -0.55), ARC(92, 39, 4.5, 200, 340, 2.4, -0.55), ARC(80, 50, 7, 30, 150, 2.4, -0.6), { o: 'ellipse', x: 62, y: 50, rx: 6, ry: 3.2, z: 1, a: 0.85, blur: 0.8 }, { o: 'ellipse', x: 98, y: 50, rx: 6, ry: 3.2, z: 1, a: 0.85, blur: 0.8 }]
  },
  {
    id: 'face-shy',
    name: '脸·不敢看你（眼睛往下躲、脸红）',
    tags: ['脸', '情绪', '喜欢'],
    focus: [80, 42],
    ops: [...HEAD, ARC(69, 34, 6, 205, 335, 1.8, -0.4), ARC(91, 34, 6, 205, 335, 1.8, -0.4), C(66, 44, 2.8, -0.55), C(88, 44, 2.8, -0.55), L([[74, 57], [77, 55], [80, 57], [83, 55], [86, 57]], 1.8, -0.55), { o: 'ellipse', x: 62, y: 50, rx: 6, ry: 3.2, z: 1, a: 0.85, blur: 0.8 }, { o: 'ellipse', x: 98, y: 50, rx: 6, ry: 3.2, z: 1, a: 0.85, blur: 0.8 }]
  },
  { id: 'heart-two', name: '两颗心挨在一起', tags: ['符号', '喜欢', '关系', '温暖'], focus: [80, 46], ops: [{ o: 'heart', x: 68, y: 44, s: 20, z: 0.8 }, { o: 'heart', x: 94, y: 50, s: 18, z: 1, a: 0.7 }] },
  {
    id: 'heart-arrow',
    name: '一支箭穿过一颗心（心动了）',
    tags: ['符号', '喜欢'],
    focus: [80, 46],
    ops: [{ o: 'heart', x: 80, y: 46, s: 22, z: 0.85, a: 0.45 }, L([[34, 72], [124, 22]], 2.4, 1), { o: 'poly', pts: [[124, 22], [114, 23], [119, 31]], z: 1 }, L([[34, 72], [28, 70]], 1.6, 0.9), L([[34, 72], [33, 79]], 1.6, 0.9), L([[39, 69], [33, 67]], 1.6, 0.9), L([[39, 69], [38, 76]], 1.6, 0.9)]
  },
  {
    id: 'heart-beat',
    name: '心电图跳着跳着跳出一颗心（心跳加速）',
    tags: ['符号', '喜欢', '情绪'],
    focus: [104, 46],
    ops: [L([[6, 50], [44, 50], [50, 42], [56, 60], [64, 26], [72, 66], [78, 50], [92, 50]], 2.2, 0.8), { o: 'heart', x: 104, y: 47, s: 11, z: 1, a: 1 }, L([[116, 50], [154, 50]], 2.2, 0.8)]
  },
  {
    id: 'love-letter',
    name: '一封情书（信封 + 心形封口）',
    tags: ['物件', '喜欢', '思念'],
    focus: [80, 50],
    ops: [R(80, 48, 72, 46, 0.7, 2), L([[44, 25], [80, 52], [116, 25]], 2, 0.95), L([[44, 71], [70, 50]], 1.4, 0.5), L([[116, 71], [90, 50]], 1.4, 0.5), { o: 'heart', x: 80, y: 51, s: 7, z: 1, a: 1 }]
  },
  {
    id: 'phone-heart',
    name: '手机·收到 TA 的消息（气泡里一颗心）',
    tags: ['物件', '喜欢', '关系'],
    focus: [80, 42],
    ops: [R(80, 45, 40, 72, 0.75, 6), R(80, 44, 34, 60, 0.12, 2, 0.15), R(78, 26, 22, 9, 0.6, 3), R(84, 42, 22, 14, 0.65, 4), { o: 'heart', x: 84, y: 42, s: 4.6, z: 1, a: 1 }, C(80, 77, 2.4, 0.4)]
  },
  {
    id: 'umbrella-two',
    name: '两个人撑着同一把伞',
    tags: ['人', '喜欢', '关系', '雨', '温暖'],
    focus: [80, 44],
    ops: [{ o: 'use', id: 'umbrella', x: 80, y: 30, s: 0.95 }, ...person(66, 40, 0.58, 0.9), ...person(94, 40, 0.58, 0.9, 0.6), ...[24, 30, 130, 138, 20, 142].map((x, i) => L([[x, 30 + i * 8], [x - 2, 36 + i * 8]], 1.2, 0.5))]
  },
  {
    id: 'balloon-heart',
    name: '一个人牵着心形气球',
    tags: ['人', '喜欢', '温暖', '希望'],
    focus: [80, 36],
    ops: [{ o: 'heart', x: 78, y: 28, s: 15, z: 0.95, a: 0.65 }, L([[78, 42], [82, 52], [79, 62], [86, 66]], 1.2, 0.6), ...person(92, 58, 0.5, 0.85)]
  },
  {
    id: 'rose',
    name: '一枝玫瑰',
    tags: ['自然', '喜欢', '温暖'],
    focus: [80, 32],
    ops: [L([[80, 86], [80, 42]], 2.2, 0.75), { o: 'ellipse', x: 70, y: 62, rx: 9, ry: 4, rot: -30, z: 0.75 }, { o: 'ellipse', x: 90, y: 54, rx: 9, ry: 4, rot: 30, z: 0.75 }, C(80, 30, 13, 0.85, 0.6), { o: 'ring', x: 80, y: 30, r: 8, w: 1.4, z: 0.55 }, ARC(80, 30, 4, 0, 270, 1.4, 0.55), C(80, 30, 1.6, 1, 1)]
  },
  {
    id: 'star-wish',
    name: '一颗流星划过，一个人抬头许愿',
    tags: ['自然', '夜', '喜欢', '希望'],
    focus: [112, 24],
    ops: [{ o: 'star', x: 114, y: 22, r: 8, r2: 3.4, z: 1, a: 1 }, L([[108, 26], [80, 40]], 2.2, 0.8, 0.6), L([[80, 40], [56, 50]], 1.4, 0.5, 0.3), ...person(40, 52, 0.42, 0.85)]
  },
  { id: 'hearts-float', name: '满屏飘着大大小小的心', tags: ['符号', '喜欢', '快乐'], ops: Array.from({ length: 22 }, (_, i) => ({ o: 'heart' as const, x: ((i * 53) % 150) + 6, y: ((i * 31) % 78) + 7, s: 2.6 + (i % 4) * 1.6, z: 0.55 + (i % 3) * 0.15, a: i % 4 === 0 ? 1 : 0.35 })) },
  {
    id: 'look-from-afar',
    name: '远远看着一个人（头顶冒出一颗小心）',
    tags: ['人', '喜欢', '孤独', '关系'],
    focus: [40, 44],
    ops: [...person(40, 34, 0.55, 0.9), { o: 'heart', x: 40, y: 26, s: 4, z: 1, a: 1 }, ...person(118, 24, 0.75, 0.75)]
  },
  { id: 'heart-question', name: '心里一个问号（TA 喜不喜欢我？）', tags: ['符号', '喜欢', '情绪'], focus: [80, 46], ops: [{ o: 'heart', x: 80, y: 46, s: 28, z: 0.85 }, { o: 'text', t: '?', x: 80, y: 44, size: 24, z: -0.4, weight: 900 }] },
  { id: 'heart-lock', name: '一把心形的锁（把喜欢锁在心里）', tags: ['物件', '喜欢', '孤独'], focus: [80, 52], ops: [ARC(80, 36, 12, 180, 360, 4, 0.8), L([[68, 36], [68, 46]], 4, 0.8), L([[92, 36], [92, 46]], 4, 0.8), { o: 'heart', x: 80, y: 56, s: 20, z: 0.9 }, C(80, 54, 2.6, -0.5), L([[80, 56], [80, 62]], 2, -0.5)] },
  { id: 'two-close-heart', name: '两个人牵着手，中间一颗心', tags: ['人', '喜欢', '关系', '温暖'], focus: [80, 32], ops: [{ o: 'use', id: 'two-close' }, { o: 'heart', x: 80, y: 18, s: 7, z: 1, a: 1 }] },

  // ── 思念 / 异地 ──
  {
    id: 'same-moon',
    name: '隔着很远的两个人，头顶同一个月亮',
    tags: ['人', '思念', '夜', '关系'],
    focus: [80, 30],
    ops: [{ o: 'use', id: 'moon', x: 80, y: 26, s: 0.75 }, ...person(28, 44, 0.62, 0.85), ...person(132, 44, 0.62, 0.85), L([[8, 79], [58, 79]], 1.4, 0.35), L([[102, 79], [152, 79]], 1.4, 0.35)]
  },
  {
    id: 'distance-dots',
    name: '地图上两个点，一条虚线连着（异地）',
    tags: ['符号', '思念', '关系'],
    focus: [80, 40],
    ops: [
      { o: 'noise', amp: 0.12, scale: 18, seed: 3 },
      ...Array.from({ length: 18 }, (_, i) => {
        const q = (t: number): BfPt => [(1 - t) ** 2 * 30 + 2 * (1 - t) * t * 66 + t * t * 130, (1 - t) ** 2 * 64 + 2 * (1 - t) * t * 12 + t * t * 26]
        return L([q((i + 0.15) / 18), q((i + 0.6) / 18)], 1.6, 0.6, 0.35)
      }),
      { o: 'ring', x: 30, y: 64, r: 5.5, w: 1.6, z: 0.8 },
      C(30, 64, 2.4, 1, 1),
      { o: 'ring', x: 130, y: 26, r: 5.5, w: 1.6, z: 0.8 },
      C(130, 26, 2.4, 1, 1),
      { o: 'heart', x: 74, y: 30, s: 4, z: 0.9, a: 0.8 }
    ]
  },
  {
    id: 'calendar-cross',
    name: '日历一天天划掉，圈着见面的那天',
    tags: ['物件', '思念', '时间'],
    focus: [80, 60],
    ops: [
      R(80, 48, 92, 68, 0.35, 3),
      R(80, 19, 92, 10, 0.75, 3),
      C(62, 14, 2.4, 1),
      C(98, 14, 2.4, 1),
      ...Array.from({ length: 28 }, (_, k) => {
        const x = 44 + (k % 7) * 12
        const y = 32 + Math.floor(k / 7) * 12
        if (k < 19) return [R(x, y, 9, 9, 0.2, 1.5), L([[x - 3.4, y - 3.4], [x + 3.4, y + 3.4]], 1.3, 0.75), L([[x + 3.4, y - 3.4], [x - 3.4, y + 3.4]], 1.3, 0.75)]
        if (k === 24) return [R(x, y, 9, 9, 0.2, 1.5), { o: 'ring' as const, x, y, r: 6, w: 1.3, z: 0.9, a: 1 }, { o: 'heart' as const, x, y, s: 4.2, z: 1, a: 1 }]
        return [R(x, y, 9, 9, 0.65, 1.5)]
      }).flat()
    ]
  },
  {
    id: 'phone-call',
    name: '手机响了（TA 打来的电话）',
    tags: ['物件', '思念', '关系'],
    focus: [72, 45],
    ops: [R(64, 45, 36, 66, 0.75, 6), R(64, 44, 30, 54, 0.12, 2, 0.25), C(64, 31, 5, 0.7), R(64, 43, 14, 8, 0.65, 4), C(56, 62, 3.4, 0.85, 1), C(72, 62, 3.4, 0.6), ARC(86, 45, 10, -45, 45, 2, 0.85, 0.6), ARC(86, 45, 17, -45, 45, 2, 0.7, 0.4), ARC(86, 45, 24, -45, 45, 2, 0.55, 0.25)]
  },
  {
    id: 'photo-two',
    name: '一张两个人的合照',
    tags: ['物件', '思念', '关系', '回忆'],
    focus: [80, 40],
    ops: [R(80, 47, 76, 62, 0.75, 2), R(80, 43, 66, 46, 0.15, 1), ...person(68, 26, 0.62, 0.9), ...person(92, 26, 0.62, 0.9), { o: 'heart', x: 80, y: 25, s: 3.4, z: 1, a: 1 }]
  },
  {
    id: 'paper-plane',
    name: '一架纸飞机飞向远方（身后一路虚线）',
    tags: ['物件', '思念', '希望'],
    focus: [116, 30],
    ops: [
      ...Array.from({ length: 20 }, (_, i) => {
        const q = (t: number): BfPt => [(1 - t) ** 3 * 18 + 3 * (1 - t) ** 2 * t * 50 + 3 * (1 - t) * t * t * 70 + t ** 3 * 104, (1 - t) ** 3 * 76 + 3 * (1 - t) ** 2 * t * 40 + 3 * (1 - t) * t * t * 82 + t ** 3 * 32]
        return L([q((i + 0.1) / 20), q((i + 0.55) / 20)], 1.5, 0.55, 0.3)
      }),
      { o: 'poly', pts: [[134, 16], [100, 28], [112, 32]], z: 0.95 },
      { o: 'poly', pts: [[134, 16], [112, 32], [115, 43]], z: 0.7 },
      L([[134, 16], [112, 32]], 1, 0.5)
    ]
  },

  // ── 失眠 / 焦虑 ──
  {
    id: 'bed-awake',
    name: '躺在床上睁着眼（睡不着）',
    tags: ['人', '失眠', '夜'],
    focus: [52, 46],
    ops: [R(80, 60, 104, 8, 0.5, 2), L([[32, 64], [32, 72]], 3, 0.6), L([[128, 64], [128, 72]], 3, 0.6), R(30, 48, 5, 32, 0.8, 1.5), { o: 'ellipse', x: 44, y: 53, rx: 10, ry: 3.5, z: 0.65 }, C(48, 46, 6.5, 0.9), C(51, 45, 1.7, -0.5), R(92, 51, 72, 10, 0.75, 5), C(124, 49, 4, 0.78), { o: 'use', id: 'moon', x: 128, y: 18, s: 0.4 }]
  },
  {
    id: 'sheep-count',
    name: '数羊（一只只跳过栅栏）',
    tags: ['动物', '失眠', '夜'],
    focus: [80, 40],
    ops: [
      // 矮栅栏：两根桩 + 两道横杆
      L([[66, 54], [66, 74]], 2.4, 0.6),
      L([[94, 54], [94, 74]], 2.4, 0.6),
      L([[62, 59], [98, 59]], 2, 0.6),
      L([[62, 68], [98, 68]], 2, 0.6),
      // 三只羊：毛是一圈小圆鼓起来的「云」，脸是凸出去的一块暗色（压低），中间那只正跳过栅栏
      ...([[34, 64, 0], [80, 34, 1], [126, 64, 0]] as const).flatMap(([x, y, jump]) => [
        R(x, y, 18, 10, 0.9, 5),
        ...Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * Math.PI * 2; return C(x + Math.cos(a) * 9, y + Math.sin(a) * 5, 3.6, 0.9) }),
        { o: 'ellipse' as const, x: x + 14, y: y - 3, rx: 4.6, ry: 3.6, z: 0.3 },
        C(x + 15.5, y - 4, 0.9, -0.4),
        L(jump ? [[x - 6, y + 6], [x - 11, y + 11]] : [[x - 6, y + 6], [x - 6, y + 13]], 1.8, 0.45),
        L(jump ? [[x + 6, y + 6], [x + 11, y + 11]] : [[x + 6, y + 6], [x + 6, y + 13]], 1.8, 0.45)
      ])
    ]
  },
  {
    id: 'clock-digital',
    name: '闹钟上的 03:00（凌晨三点）',
    tags: ['物件', '失眠', '时间', '夜'],
    focus: [80, 46],
    ops: [R(80, 46, 96, 46, 0.7, 8), R(80, 46, 80, 32, 0.15, 4), { o: 'text', t: '03:00', x: 80, y: 47, size: 25, z: 1, a: 1, weight: 800 }, R(80, 21, 24, 4, 0.8, 2), R(52, 72, 10, 4, 0.6, 2), R(108, 72, 10, 4, 0.6, 2)]
  },
  {
    id: 'head-tangle',
    name: '脑子里一团乱麻（停不下来的念头）',
    tags: ['人', '失眠', '焦虑', '情绪'],
    focus: [80, 30],
    ops: [
      C(80, 62, 11, 0.85),
      R(80, 86, 48, 20, 0.8, 8),
      // 一根线绕来绕去（几个不同频率的正弦叠起来，像随手乱画的一团）
      L(Array.from({ length: 90 }, (_, i): BfPt => { const t = i * 0.24; return [80 + 20 * Math.sin(t) + 7 * Math.sin(t * 3.7 + 1), 28 + 10 * Math.cos(t * 1.3) + 4 * Math.cos(t * 4.1)] }), 1.3, 0.75),
      C(102, 16, 1.6, 1, 1)
    ]
  },

  // ── 治愈 / 和解 ──
  {
    id: 'heart-bandage',
    name: '贴着创可贴的心（伤口在好起来）',
    tags: ['符号', '治愈', '温暖'],
    focus: [80, 44],
    ops: [{ o: 'heart', x: 80, y: 46, s: 26, z: 0.85 }, L([[74, 24], [84, 36], [74, 46], [84, 60]], 1.4, -0.2), { o: 'rect', x: 80, y: 42, wh: [48, 13], r: 6, rot: -30, z: 1, a: 0.35 }, { o: 'rect', x: 80, y: 42, wh: [13, 11], r: 2, rot: -30, z: 0.8 }]
  },
  {
    id: 'flower-bloom',
    name: '一朵开了的花',
    tags: ['自然', '治愈', '希望', '温暖'],
    focus: [80, 32],
    ops: [
      L([[80, 86], [80, 44]], 2.2, 0.75),
      { o: 'ellipse', x: 70, y: 70, rx: 9, ry: 4, rot: -30, z: 0.75 },
      { o: 'ellipse', x: 90, y: 62, rx: 9, ry: 4, rot: 30, z: 0.75 },
      ...Array.from({ length: 6 }, (_, i) => { const a = (i * 60 - 90) * (Math.PI / 180); return { o: 'ellipse' as const, x: 80 + Math.cos(a) * 10, y: 32 + Math.sin(a) * 10, rx: 9, ry: 5.5, rot: i * 60 - 90, z: 0.85, a: 0.35 } }),
      C(80, 32, 5, 1, 1)
    ]
  },
  {
    id: 'birds-fly',
    name: '几只鸟飞向天边',
    tags: ['自然', '治愈', '希望', '自由'],
    focus: [100, 36],
    ops: [
      ...([[40, 66, 2.2], [64, 52, 1.8], [100, 56, 1.3], [92, 40, 1.5], [114, 30, 1.2], [132, 22, 1]] as const).map(([x, y, s]) => L([[x - 6 * s, y - 2 * s], [x - 3 * s, y - 3.4 * s], [x, y], [x + 3 * s, y - 3.4 * s], [x + 6 * s, y - 2 * s]], 1.6 * s, 0.85)),
      C(142, 14, 6, 0.7, 0.8)
    ]
  },
  {
    id: 'hands-heart',
    name: '双手捧着一颗心',
    tags: ['人', '治愈', '温暖', '关系'],
    focus: [80, 42],
    // 两只手掌斜着并在一起成一只碗（掌心中间一道缝），外沿四根手指，手腕往下出画；心坐在碗里
    ops: [
      { o: 'ellipse', x: 66, y: 60, rx: 17, ry: 9, rot: 28, z: 0.8 },
      { o: 'ellipse', x: 94, y: 60, rx: 17, ry: 9, rot: -28, z: 0.8 },
      ...[0, 1, 2, 3].flatMap((i) => [C(50 - i * 0.5 + i * 2.6, 47 + i * 3.6 - 3, 2.6, 0.85), C(110 + i * 0.5 - i * 2.6, 47 + i * 3.6 - 3, 2.6, 0.85)]),
      L([[72, 72], [66, 90]], 11, 0.72),
      L([[88, 72], [94, 90]], 11, 0.72),
      L([[80, 62], [80, 78]], 1.2, 0.35),
      { o: 'heart', x: 80, y: 44, s: 13, z: 1, a: 1 }
    ]
  },
  {
    id: 'hug-two',
    name: '两个人紧紧抱在一起',
    tags: ['人', '治愈', '温暖', '关系'],
    focus: [80, 34],
    // 两个人靠得很近（头分开、身子贴着），一只胳膊环过对方的背（亮一点才看得出来），中间一道浅缝分出两个人
    ops: [...person(69, 20, 0.95, 0.82), ...person(91, 20, 0.95, 0.82), L([[80, 32], [80, 68]], 1, 0.55), L([[62, 36], [80, 43], [99, 36]], 3.2, 1, 0.6), { o: 'heart', x: 80, y: 11, s: 5, z: 1, a: 1 }]
  },
  {
    id: 'rainbow',
    name: '雨停了，彩虹下站着一个人',
    tags: ['自然', '治愈', '希望'],
    focus: [80, 50],
    ops: [ARC(80, 80, 46, 180, 360, 4, 0.95, 0.6), ARC(80, 80, 40, 180, 360, 4, 0.8, 0.4), ARC(80, 80, 34, 180, 360, 4, 0.65, 0.2), C(30, 78, 7, 0.85), C(38, 74, 8, 0.9), C(46, 79, 6, 0.85), C(114, 79, 6, 0.85), C(122, 74, 8, 0.9), C(130, 78, 7, 0.85), ...person(80, 54, 0.46, 0.85)]
  }
]

// ── 运动（从上一个图形变到这一个） ─────────────────────────────────────

export const BF_MOTIONS: ReadonlyArray<{ id: string; name: string; note: string }> = [
  { id: 'ripple', name: '涟漪', note: '从焦点一圈圈扩散开去，带一点回弹（默认）' },
  { id: 'wave', name: '波浪横扫', note: '从左到右一列列翻过去' },
  { id: 'scan', name: '扫描', note: '从远到近一行行扫过来，扫过的那一行亮一下' },
  { id: 'random', name: '随机浮现', note: '方块各自随机变，像像素慢慢显影' },
  { id: 'spiral', name: '螺旋', note: '绕着焦点一圈圈转着变' },
  { id: 'rise', name: '一起升起', note: '整片一起慢慢升起 / 落下，最安静' },
  { id: 'collapse', name: '塌下再升起', note: '旧的图形先塌平，新的再升起来（适合转折）' },
  { id: 'bloom', name: '最高处先长', note: '越高的方块越先长出来，像花开' },
  { id: 'drop', name: '掉落回弹', note: '方块像被丢下来，落到位弹两下' },
  { id: 'pixel', name: '像素切换', note: '一块块瞬间跳过去（快，机械感）' }
]

// ── 停留（成形以后一直在动） ───────────────────────────────────────────

export const BF_IDLES: ReadonlyArray<{ id: string; name: string; note: string }> = [
  { id: 'still', name: '静止', note: '不动' },
  { id: 'breathe', name: '呼吸', note: '图形慢慢起伏，像在呼吸（默认）' },
  { id: 'float', name: '漂浮', note: '每块方块轻轻上下漂' },
  { id: 'heartbeat', name: '心跳', note: '凸起的部分跟着心跳「咚咚」两下一组跳' },
  { id: 'rain', name: '下雨', note: '平面上随机落雨，一滴一圈涟漪' },
  { id: 'drip', name: '泪滴', note: '从图形的 drips 点往下淌（脸·流泪 / 面具）' },
  { id: 'shimmer', name: '星光闪烁', note: '强调色的方块一闪一闪' },
  { id: 'tide', name: '潮汐', note: '整片像海面一样一道道波过去' },
  { id: 'fade', name: '慢慢沉下去', note: '停留期间整个图形一点点矮下去（消逝、遗忘）' }
]

// ── 运镜 ─────────────────────────────────────────────────────────────

export const BF_CAMERAS: ReadonlyArray<{ id: string; name: string; note: string }> = [
  { id: 'top', name: '俯拍慢推', note: '正上方往下看，图形最完整，慢慢推近一点（默认）' },
  { id: 'tilt', name: '斜俯慢推', note: '约 55° 斜着看，看得出方块的高低，慢慢推近' },
  { id: 'low', name: '贴地滑行', note: '贴着方块表面横着滑，凸起的像一座座楼，字是透视的' },
  { id: 'crane', name: '升镜揭示', note: '从贴地升到正上方，图形一点点显出来' },
  { id: 'pullout', name: '拉远', note: '从焦点很近的地方拉到很高很远（显出空旷、渺小）' },
  { id: 'pushin', name: '推近', note: '从高处推到焦点跟前（聚焦一个细节）' },
  { id: 'orbit', name: '环绕', note: '斜着绕焦点转半圈' },
  { id: 'macro', name: '微距滑过', note: '贴得很近，从焦点旁边慢慢滑过（细节、私密）' },
  { id: 'dutch', name: '倾斜不安', note: '镜头歪着慢慢转（失衡、不安）' },
  { id: 'drift', name: '高处漂', note: '高处斜看，像悬着一样慢慢漂' }
]

// ── 色调 ─────────────────────────────────────────────────────────────

export type BfMood = {
  id: string
  name: string
  bg: string
  /** 平的方块 / 升到最高 / 沉下去的颜色 */
  low: string
  high: string
  sink: string
  /** 强调色（亮着的窗、泪滴、灯） */
  accent: string
  /** 印在方块上的字 */
  ink: string
  sky: string
  ground: string
  key: string
  keyI: number
  hemiI: number
  fog: number
  exposure: number
}

export const BF_MOODS: ReadonlyArray<BfMood> = [
  { id: 'night', name: '夜（冷灰 + 一点暖光，默认）', bg: '#05070c', low: '#1d2432', high: '#a7b2c6', sink: '#0b0e15', accent: '#ffb35c', ink: '#e9eef7', sky: '#8ea2c8', ground: '#0b0d12', key: '#dfe7ff', keyI: 2.2, hemiI: 0.55, fog: 0.0052, exposure: 1.0 },
  { id: 'blue', name: '蓝调时刻（深蓝 + 月光）', bg: '#08132a', low: '#1f3256', high: '#a8c2ea', sink: '#0a1430', accent: '#ffd28a', ink: '#f4f7ff', sky: '#9fb9ef', ground: '#0a1226', key: '#cfe0ff', keyI: 2.1, hemiI: 0.6, fog: 0.005, exposure: 1.0 },
  { id: 'paper', name: '纸（米白 + 红）', bg: '#e7e2d8', low: '#d6d0c4', high: '#fbf8f2', sink: '#b9b2a5', accent: '#d9472b', ink: '#2b2622', sky: '#ffffff', ground: '#a9a395', key: '#fff6e8', keyI: 2.4, hemiI: 0.9, fog: 0.003, exposure: 1.0 },
  { id: 'rose', name: '玫瑰（暗粉，思念）', bg: '#160d12', low: '#3a2430', high: '#e8bcc8', sink: '#1c1016', accent: '#ff7a86', ink: '#fff0f3', sky: '#e6a9bb', ground: '#140a0f', key: '#ffe3ea', keyI: 2.0, hemiI: 0.55, fog: 0.0055, exposure: 1.0 },
  { id: 'ash', name: '灰烬（黑白）', bg: '#0e0e10', low: '#2a2a2e', high: '#cfcfd4', sink: '#121214', accent: '#ffffff', ink: '#f2f2f2', sky: '#c8c8cc', ground: '#0e0e10', key: '#ffffff', keyI: 2.2, hemiI: 0.5, fog: 0.005, exposure: 1.0 },
  { id: 'peach', name: '蜜桃（浅粉亮色，心动 / 甜）', bg: '#e9d0cb', low: '#d8b4ae', high: '#fffaf8', sink: '#a7807b', accent: '#ff4f73', ink: '#5a2633', sky: '#ffe9e4', ground: '#8f6762', key: '#fff3ec', keyI: 2.9, hemiI: 0.5, fog: 0.003, exposure: 0.95 },
  { id: 'dawn', name: '黎明（暖，希望）', bg: '#1d1712', low: '#3e3229', high: '#f2d6b2', sink: '#1a140f', accent: '#ffcf7a', ink: '#fff4e4', sky: '#ffd9a8', ground: '#1a140f', key: '#ffe6c2', keyI: 2.4, hemiI: 0.7, fog: 0.004, exposure: 1.05 }
]

/**
 * 主题 → 推荐零件：AI 换主题时先看这里挑图形 / 色调走向 / 停留，再按文案排镜头。
 * 都是建议，不限死：一个主题里缺的图形照样可以自己设计、存进零件库，再补到这张表里。
 */
export const BF_THEMES: ReadonlyArray<{ id: string; name: string; moods: string; shapes: string[]; idles: string[]; arc: string }> = [
  {
    id: 'lonely',
    name: '孤独',
    moods: 'night → blue → rose → dawn',
    shapes: ['dot-alone', 'person-small', 'crowd-one-apart', 'phone-nomsg', 'face-mask', 'face-cry', 'window-lit', 'person-sit', 'moon-person', 'chair-empty', 'streetlamp', 'island', 'road', 'heart-broken'],
    idles: ['breathe', 'rain', 'drip', 'shimmer'],
    arc: '铺垫（夜、人群散去）→ 具体的孤独时刻（没回的消息、亮着的一扇窗）→ 最低处（哭、心碎）→ 转（孤独不是坏事）→ 收（晚安）'
  },
  {
    id: 'crush',
    name: '喜欢一个人 / 暗恋 / 心动',
    moods: 'peach → rose → night → dawn / peach',
    shapes: ['heart-small', 'heart-arrow', 'look-from-afar', 'phone-heart', 'face-shy', 'face-blush', 'heart-beat', 'umbrella-two', 'heart-question', 'heart-lock', 'love-letter', 'star-wish', 'balloon-heart', 'rose', 'heart-two', 'two-close-heart', 'hearts-float'],
    idles: ['heartbeat', 'float', 'shimmer', 'breathe'],
    arc: '心动的瞬间（一眼看到你）→ 小心翼翼（反复看消息、不敢看你、心跳）→ 想靠近（同一把伞）→ 犹豫（不敢说、锁在心里、没寄出的信）→ 许愿 / 鼓起勇气 → 两颗心'
  },
  {
    id: 'miss',
    name: '思念 / 异地 / 想念一个人',
    moods: 'rose → blue → night → dawn',
    shapes: ['two-apart', 'distance-dots', 'same-moon', 'hands-reach', 'phone-call', 'phone-nomsg', 'photo-two', 'calendar-cross', 'paper-plane', 'love-letter', 'moon', 'clock', 'chair-empty', 'footprints', 'road', 'heart-two', 'hug-two'],
    idles: ['breathe', 'shimmer', 'fade'],
    arc: '隔着距离（地图上两个点）→ 同一个月亮 → 想念的具体样子（合照、电话、空椅子）→ 时间一天天划掉 → 还是会再见（拥抱）'
  },
  {
    id: 'insomnia',
    name: '失眠 / 焦虑',
    moods: 'night → ash → blue',
    shapes: ['bed-awake', 'clock-digital', 'sheep-count', 'head-tangle', 'person-lying', 'clock', 'face-sleep', 'eye', 'question', 'ellipsis', 'window-lit', 'rain', 'moon', 'sun-rise'],
    idles: ['float', 'rain', 'heartbeat', 'still'],
    arc: '夜深（凌晨三点、睁着眼）→ 脑子停不下来（乱麻、问号、钟、雨）→ 数羊也没用 → 和自己说没关系 → 天快亮了'
  },
  {
    id: 'healing',
    name: '治愈 / 和解 / 新的开始',
    moods: 'blue → dawn → paper',
    shapes: ['cloud-rain', 'heart-broken', 'heart-bandage', 'hug', 'hands-heart', 'sprout', 'flower-bloom', 'door-ajar', 'rainbow', 'birds-fly', 'sun-rise', 'arrow-up', 'star', 'house-lit', 'two-close', 'hug-two'],
    idles: ['breathe', 'heartbeat', 'shimmer'],
    arc: '受过的伤（下雨、碎心）→ 慢慢在好（创可贴、抱抱自己、捧住自己的心）→ 发芽 / 开花 / 门缝的光 → 雨停了（彩虹、飞鸟）→ 日出'
  }
]

/** 字幕印在平面的哪里（设计坐标里那一行字的中心） */
export const BF_TEXT_POS: Record<string, BfPt> = { bottom: [80, 84], top: [80, 11], center: [80, 45], left: [36, 45], right: [124, 45], 'bottom-left': [42, 80], 'bottom-right': [118, 80] }

// ── 解析：图形 id / 内联 ops / text:字 → 展平的 ops ────────────────────

export const shapeById = (list: ReadonlyArray<BfShape>, id: string): BfShape | undefined => list.find((s) => s.id === id)

/** use 展开（平移缩放到目标位置，高度乘 zs），最多 4 层；找不到的 id 收进 missing */
export function flattenShape(shape: BfShape, lib: ReadonlyArray<BfShape>, missing: string[] = [], depth = 0): BfOp[] {
  const out: BfOp[] = []
  for (const op of shape.ops) {
    if (op.o !== 'use') {
      out.push(op)
      continue
    }
    const sub = shapeById(lib, op.id)
    if (!sub || depth > 4) {
      missing.push(op.id)
      continue
    }
    const s = op.s ?? 1
    const dx = (op.x ?? 80) - 80 * s
    const dy = (op.y ?? 45) - 45 * s
    const zs = op.zs ?? 1
    for (const o of flattenShape(sub, lib, missing, depth + 1)) out.push(transformOp(o, s, dx, dy, zs, op.a))
  }
  return out
}

function transformOp(op: BfOp, s: number, dx: number, dy: number, zs: number, a?: number): BfOp {
  const X = (x: number): number => x * s + dx
  const Y = (y: number): number => y * s + dy
  const z = op.o === 'use' ? undefined : (op.z ?? 1) * zs
  const base = { ...op, ...(z !== undefined ? { z } : {}), ...(a !== undefined ? { a } : {}), ...('blur' in op && op.blur ? { blur: op.blur * s } : {}) } as BfOp
  switch (base.o) {
    case 'circle':
    case 'dome':
      return { ...base, x: X(base.x), y: Y(base.y), r: base.r * s, ...(base.o === 'dome' && base.ry ? { ry: base.ry * s } : {}) } as BfOp
    case 'ellipse':
      return { ...base, x: X(base.x), y: Y(base.y), rx: base.rx * s, ry: base.ry * s }
    case 'ring':
      return { ...base, x: X(base.x), y: Y(base.y), r: base.r * s, w: base.w * s }
    case 'rect':
      return { ...base, x: X(base.x), y: Y(base.y), wh: [base.wh[0] * s, base.wh[1] * s], r: (base.r ?? 0) * s }
    case 'line':
      return { ...base, pts: base.pts.map(([x, y]) => [X(x), Y(y)] as BfPt), w: base.w * s }
    case 'poly':
      return { ...base, pts: base.pts.map(([x, y]) => [X(x), Y(y)] as BfPt) }
    case 'arc':
      return { ...base, x: X(base.x), y: Y(base.y), r: base.r * s, w: base.w * s }
    case 'text':
      return { ...base, x: X(base.x), y: Y(base.y), size: base.size * s }
    case 'heart':
      return { ...base, x: X(base.x), y: Y(base.y), s: base.s * s }
    case 'star':
      return { ...base, x: X(base.x), y: Y(base.y), r: base.r * s, ...(base.r2 ? { r2: base.r2 * s } : {}) }
    case 'path':
      // 路径交给工具包按 (s, dx, dy) 变换画
      return { ...base, d: `@${s},${dx},${dy}|${base.d}`, ...(base.w ? { w: base.w * s } : {}) }
    default:
      return base
  }
}

/** 检查一个（用户）图形：字段对不对、数值在不在范围里；返回问题清单（空 = 没问题） */
export function validateShape(shape: unknown, lib: ReadonlyArray<BfShape>): string[] {
  const errs: string[] = []
  const s = shape as Partial<BfShape> | null
  if (!s || typeof s !== 'object') return ['不是对象']
  if (typeof s.id !== 'string' || !/^[a-z0-9][a-z0-9-]{1,40}$/.test(s.id)) errs.push('id 要是 2–41 位的小写字母 / 数字 / 短横线（比如 face-shy、cat-sleep）')
  if (typeof s.name !== 'string' || !s.name.trim()) errs.push('name（中文名，一句话说它是什么）要写')
  if (!Array.isArray(s.ops) || !s.ops.length) errs.push('ops 是空的')
  const kinds = new Set(['circle', 'ellipse', 'ring', 'rect', 'line', 'poly', 'arc', 'path', 'text', 'heart', 'star', 'dome', 'noise', 'waves', 'use'])
  const num = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v)
    ; (s.ops ?? []).forEach((op, i) => {
      const o = op as unknown as Record<string, unknown>
      if (!o || !kinds.has(String(o.o))) {
        errs.push(`ops[${i}]：o 要是 ${[...kinds].join(' / ')}`)
        return
      }
      if (o.z !== undefined && (!num(o.z) || Math.abs(o.z as number) > 1)) errs.push(`ops[${i}]：z 要在 -1..1`)
      if (o.a !== undefined && (!num(o.a) || (o.a as number) < 0 || (o.a as number) > 1)) errs.push(`ops[${i}]：a 要在 0..1`)
      const need: Record<string, string[]> = {
        circle: ['x', 'y', 'r'], ellipse: ['x', 'y', 'rx', 'ry'], ring: ['x', 'y', 'r', 'w'], rect: ['x', 'y'], arc: ['x', 'y', 'r', 'a0', 'a1', 'w'],
        text: ['x', 'y', 'size'], heart: ['x', 'y', 's'], star: ['x', 'y', 'r'], dome: ['x', 'y', 'r'], noise: ['amp', 'scale'], waves: ['amp', 'period']
      }
      for (const k of need[String(o.o)] ?? []) if (!num(o[k])) errs.push(`ops[${i}]（${String(o.o)}）：${k} 要是数字`)
      if (o.o === 'rect' && !(Array.isArray(o.wh) && o.wh.length === 2 && o.wh.every(num))) errs.push(`ops[${i}]（rect）：wh 要是 [宽, 高]`)
      if ((o.o === 'line' || o.o === 'poly') && !(Array.isArray(o.pts) && o.pts.length >= 2 && o.pts.every((p) => Array.isArray(p) && p.length === 2 && p.every(num)))) errs.push(`ops[${i}]（${String(o.o)}）：pts 要是 [[x,y], …] 至少两个点`)
      if (o.o === 'line' && !num(o.w)) errs.push(`ops[${i}]（line）：w 线宽要是数字`)
      if (o.o === 'path' && (typeof o.d !== 'string' || !/^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/.test(o.d))) errs.push(`ops[${i}]（path）：d 要是 SVG 路径（M / L / C / Q / A / Z…）`)
      if (o.o === 'text' && (typeof o.t !== 'string' || !o.t)) errs.push(`ops[${i}]（text）：t 是要写的字`)
      if (o.o === 'use' && (typeof o.id !== 'string' || !shapeById(lib, o.id))) errs.push(`ops[${i}]（use）：没有图形「${String(o.id)}」`)
    })
  return errs
}

/** 一句话的字数（标点不算） */
export const bfChars = (s: string): number => [...s.replace(/[\s/|，。、；：！？,.;:!?…「」“”"'（）()—-]/g, '')].length
