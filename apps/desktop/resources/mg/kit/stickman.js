/**
 * MGKit.stickman —— 火柴人 / 卡通小人：骨骼 + 姿势库 + 走 / 跑 / 跳 + 表情 + 说话气泡 + 手里拿东西 + 现成角色和换装。依赖 GSAP。
 * 两种画法：线条火柴人（默认）；描边卡通人（给 role 或任一部件就是它：圆头大脸、身体四肢有轮廓、手套手、脚丫，白底黑线铅笔风）。
 *
 *   <script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>
 *   <script src="kb-mg://lib/mg/kit/stickman.js"></script>
 *
 *   const S = MGKit.stickman
 *   const bob = S.create('#stage', { x: 400, y: 900, size: 320, color: '#1d1a17', pose: 'stand', face: 'smile' })
 *     x, y = 脚底（地面）位置；size = 身高像素；facing 1 朝右 / -1 朝左；width 线宽；headFill 头的填充；rough 线条抖动
 *
 * 卡通人（现成角色，一行一个；1080p 里 size 380–460 合适，头占身高 1/3）：
 *   const amy = S.create('#stage', { x: 500, y: 960, size: 420, role: 'lady', face: 'happy' })
 *   角色 role：office 上班族（领带）/ nerd 眼镜男（格子衬衫 + 深色裤）/ lady 长发女生（吊带裙 + 高跟鞋）/ bob 短发女生（直筒连衣裙）/
 *     hiphop 嘻哈（侧戴棒球帽 + 眼镜 + 卫衣 + 金链子 + 运动鞋）/ student 女学生（齐刘海 + 水手服 + 百褶裙）/ grandpa 老爷爷（大胡子 + 马甲）/
 *     business 西装男（侧分头 + 西装领带 + 皮鞋）/ chef 厨师（厨师帽 + 围裙）/ muscle 肌肉男（寸头 + 背心短裤）/ plain 素人；也认中文名（上班族、厨师、老板…）
 *   单项（覆盖角色预设，也可以不给 role 自己搭）：
 *     build 体型 regular / female / muscle / child / chubby；hair 发型 none / long / bob / bangs / side / curly / crew / fringe / ponytail / spiky；
 *     hat 帽子 none / cap（侧戴）/ cap-front / chef / beanie / hardhat；glasses 眼镜 none / square / round / sun；beard 胡子 none / full / mustache；
 *     top 上衣 none / shirt / tee / tank / hoodie / sailor / vest / suit / apron / dress（dress: 'tank' 吊带 | 'shift' 直筒）；sleeves 袖子 auto / none / cap / short / long / rolled；
 *     pattern 上衣花纹 none / plaid 格子 / stripes 条纹；bottom 下装 none / pants / baggy / shorts / skirt / pleated；shoes 鞋 none / shoes / heels / sneakers；
 *     tie none / tie / bow；chain 金链子；ears 耳朵；lashes 睫毛；blush 腮红（都是 true / false）
 *     colors 颜色 { skin, hair, top, bottom, shoes, tie, hat, glasses, shirt, accent }：默认全是白底黑线（像参考图）；
 *       'dark' = 铅笔排线深灰（西裤、马甲那种），'mid' = 浅灰排线；也可以给任意颜色，例如 { top: '#4a7bd0', skin: '#f6d6c0', hair: '#6b4a32' }
 *   卡通人的动作、表情、说话、走 / 跑 / 跳、拿东西和火柴人用法完全一样；走路 / 跑步时自动转成半侧身（身体变窄、两腿并拢、远侧胳膊到身后、脸朝前进方向），停下转回正面
 *   amy.outfit(tl, { top: 'suit', hat: 'none' }, { at: 3 })  换装（换衣服、戴 / 摘帽子眼镜、改颜色；也可以 { role: 'chef' } 整套换；体型换不了）
 *   S.roles 角色清单，S.parts 部件清单
 *   bob.pose(tl, 'wave', { at: 0.5, duration: 0.4 })   换姿势（所有关节补间过去；也可以传 { armR: 150, … } 自定义）
 *   bob.wave(tl, { at: 1, times: 3 })                 挥手；bob.nod / bob.shake 点头 / 摇头
 *   bob.walk(tl, { to: 1200, at: 2, duration: 3 })     走到 x=1200（自动算步子、起伏、摆臂，走完回到原姿势）；bob.run 跑
 *   bob.jump(tl, { at, height: 120 })                   跳（下蹲 → 起跳 → 落地缓冲）
 *   bob.face(tl, 'surprised', { at })                   换表情；bob.say(tl, '你好！', { at, duration: 2 }) 说话（气泡 + 嘴动）
 *   bob.think(tl, '……', { at, duration })              想法气泡；bob.turn(tl, -1, { at }) 转身；bob.moveTo(tl, x, y, { at, duration })
 *   bob.hold(元素, 'R')                                 把 SVG 元素挂在右手上（元素自己的原点 = 握住的点）
 *   bob.set({ armR: 120 }) / bob.j（关节数值，GSAP 可以直接补间：tl.to(bob.j, { armR: 90 })）
 * 姿势：stand / relax / wave / point / cheer / think / shrug / hips / facepalm / clap / sit / kneel / bow / run / jump / crouch / fall / lie / present / hug / scared / victory
 * 表情：smile / happy / laugh / neutral / sad / cry / angry / surprised / think / wink / sleepy / worried / shy / smirk
 *   （卡通人默认 happy = 参考图那种张嘴大笑露白牙；smile = 闭嘴微笑；有大胡子时嘴藏在胡子里，说话时胡子一动一动）
 * 关节（角度，度）：body 身体前倾，head 低头，armL/armR 上臂（0 = 垂下，90 = 向前平举，180 = 举过头顶），elbowL/elbowR 小臂相对上臂的弯曲，
 *   legL/legR 大腿（0 = 竖直，正 = 向前），kneeL/kneeR 小腿相对大腿（负 = 往后弯），rot 整个人旋转，lift 离地高度（身高 100 制），look 眼睛朝向 -1..1
 *   L = 远侧（后面那条胳膊 / 腿），R = 近侧；正面站立时 L 在画面左边、R 在右边（朝右时）
 */
; (function () {
  'use strict'
  const K = (window.MGKit = window.MGKit || {})
  const NS = 'http://www.w3.org/2000/svg'
  const G = () => {
    if (!window.gsap) throw new Error('MGKit.stickman 要先引入 GSAP：<script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>')
    return window.gsap
  }
  const el = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag)
    for (const k in attrs || {}) if (attrs[k] !== undefined && attrs[k] !== null) n.setAttribute(k, attrs[k])
    if (parent) parent.appendChild(n)
    return n
  }
  const rad = (d) => (d * Math.PI) / 180
  const dir = (deg) => [Math.sin(rad(deg)), Math.cos(rad(deg))]
  const f2 = (v) => v.toFixed(2)

  // 身高 100 制
  const THIGH = 24
  const SHIN = 24
  const TORSO = 30
  const UPPER = 17
  const FORE = 16
  const HEAD_R = 10
  const NECK = 2

  const BASE = { body: 0, head: 0, armL: -14, elbowL: 6, armR: 14, elbowR: 6, legL: -7, kneeL: 0, legR: 7, kneeR: 0, rot: 0, lift: 0, look: 0, x: 0 }
  const POSES = {
    stand: {},
    relax: { armL: -6, elbowL: 4, armR: 6, elbowR: 4, legL: -4, legR: 4 },
    wave: { armR: 125, elbowR: 35, armL: -12, head: -4 },
    point: { armR: 88, elbowR: 0, armL: -10, body: 3, look: 1 },
    present: { armR: 62, elbowR: 38, armL: -12, look: 0.6 },
    cheer: { armL: -125, elbowL: -15, armR: 125, elbowR: 15, head: -8 },
    victory: { armL: -10, armR: 140, elbowR: 12, head: -6, legL: -10, legR: 10 },
    think: { armR: 58, elbowR: 118, armL: -30, elbowL: 95, head: -8, look: 0.5 },
    shrug: { armL: -55, elbowL: -85, armR: 55, elbowR: 85, head: 6 },
    hips: { armL: -38, elbowL: 95, armR: 38, elbowR: -95, legL: -10, legR: 10 },
    facepalm: { armR: 42, elbowR: 128, armL: -8, head: 14, body: 4 },
    clap: { armL: -40, elbowL: 110, armR: 40, elbowR: -110 },
    hug: { armL: 78, elbowL: 34, armR: 82, elbowR: 30, body: 6 },
    scared: { armL: 120, elbowL: 60, armR: 128, elbowR: 58, body: -8, head: -6, legL: -12, legR: 14, kneeL: -10, kneeR: -12 },
    sit: { legL: 84, kneeL: -84, legR: 90, kneeR: -90, armL: 30, elbowL: 40, armR: 36, elbowR: 42, body: -2 },
    kneel: { legL: 90, kneeL: -90, legR: -6, kneeR: -84, armL: 10, elbowL: 20, armR: 20, elbowR: 30, body: 4 },
    crouch: { legL: 60, kneeL: -110, legR: 66, kneeR: -114, body: 22, armL: 30, elbowL: 20, armR: 40, elbowR: 20 },
    bow: { body: 55, head: 10, armL: 6, elbowL: 4, armR: 10, elbowR: 4 },
    run: { body: 12, armL: -45, elbowL: 95, armR: 55, elbowR: 95, legL: -30, kneeL: -40, legR: 50, kneeR: -70 },
    jump: { armL: -130, elbowL: -20, armR: 130, elbowR: 20, legL: -14, kneeL: -30, legR: 18, kneeR: -40 },
    fall: { rot: -70, armL: -120, elbowL: -30, armR: 130, elbowR: 30, legL: -20, legR: 25, head: -10 },
    lie: { rot: -90, armL: -20, armR: 20, legL: -3, legR: 3 }
  }
  const poseOf = (p) => Object.assign({}, BASE, typeof p === 'string' ? POSES[p] || {} : p || {})

  // ── 表情（头部坐标：圆心 0,0，半径 10） ──
  const EYES = (lx, rx, y) => [['circle', { cx: lx, cy: y, r: 1.35, 'data-fill': 1 }], ['circle', { cx: rx, cy: y, r: 1.35, 'data-fill': 1 }]]
  const FACES = {
    smile: () => [...EYES(-3.6, 3.6, -1.6), ['path', { d: 'M-4 3.2 Q0 7 4 3.2' }]],
    happy: () => [...EYES(-3.6, 3.6, -1.8), ['path', { d: 'M-4.6 2.6 Q0 9.2 4.6 2.6 Z', 'data-fill': 1 }]],
    laugh: () => [['path', { d: 'M-5.6 -1.2 Q-3.6 -4 -1.6 -1.2' }], ['path', { d: 'M1.6 -1.2 Q3.6 -4 5.6 -1.2' }], ['path', { d: 'M-5 2.2 Q0 10 5 2.2 Z', 'data-fill': 1 }]],
    neutral: () => [...EYES(-3.6, 3.6, -1.6), ['path', { d: 'M-3.4 4.4 L3.4 4.4' }]],
    sad: () => [...EYES(-3.6, 3.6, -1.2), ['path', { d: 'M-4 6.2 Q0 2.6 4 6.2' }], ['path', { d: 'M-6 -4.4 L-2 -5.4', 'stroke-width-k': 0.7 }], ['path', { d: 'M6 -4.4 L2 -5.4', 'stroke-width-k': 0.7 }]],
    cry: () => [['path', { d: 'M-5.6 -1.6 Q-3.6 -0.2 -1.6 -1.6' }], ['path', { d: 'M1.6 -1.6 Q3.6 -0.2 5.6 -1.6' }], ['path', { d: 'M-4 6.4 Q0 2.4 4 6.4' }], ['path', { d: 'M-4.2 0.8 Q-5.4 3.6 -4.2 4.6 Q-3 3.6 -4.2 0.8 Z', fill: '#4da3ff', stroke: '#4da3ff', 'stroke-width-k': 0.4 }], ['path', { d: 'M4.2 0.8 Q3 3.6 4.2 4.6 Q5.4 3.6 4.2 0.8 Z', fill: '#4da3ff', stroke: '#4da3ff', 'stroke-width-k': 0.4 }]],
    angry: () => [...EYES(-3.4, 3.4, -0.8), ['path', { d: 'M-6.2 -5.2 L-1.6 -2.8' }], ['path', { d: 'M6.2 -5.2 L1.6 -2.8' }], ['path', { d: 'M-3.8 6 Q0 3.2 3.8 6' }]],
    surprised: () => [['circle', { cx: -3.6, cy: -2, r: 1.9 }], ['circle', { cx: 3.6, cy: -2, r: 1.9 }], ['circle', { cx: 0, cy: 4.6, r: 2.3 }]],
    think: () => [...EYES(-2.2, 4.4, -3), ['path', { d: 'M-2 5.2 Q1.2 4 4 5.6' }]],
    wink: () => [['path', { d: 'M-5.4 -1.4 Q-3.6 -3.2 -1.8 -1.4' }], ['circle', { cx: 3.6, cy: -1.6, r: 1.35, 'data-fill': 1 }], ['path', { d: 'M-4 3.2 Q0 7 4 3.2' }]],
    sleepy: () => [['path', { d: 'M-5.4 -1.2 L-1.8 -1.2' }], ['path', { d: 'M1.8 -1.2 L5.4 -1.2' }], ['circle', { cx: 0.6, cy: 5, r: 1.3 }]],
    worried: () => [...EYES(-3.6, 3.6, -1.2), ['path', { d: 'M-6 -4 L-2 -5.6', 'stroke-width-k': 0.7 }], ['path', { d: 'M6 -4 L2 -5.6', 'stroke-width-k': 0.7 }], ['path', { d: 'M-3.6 5.6 Q-1.8 4.2 0 5.6 Q1.8 7 3.6 5.6' }]],
    shy: () => [...EYES(-3.6, 3.6, -0.8), ['path', { d: 'M-2.6 4 Q0 5.8 2.6 4' }], ['ellipse', { cx: -6, cy: 2.2, rx: 1.6, ry: 0.9, fill: '#f4a6a6', stroke: 'none' }], ['ellipse', { cx: 6, cy: 2.2, rx: 1.6, ry: 0.9, fill: '#f4a6a6', stroke: 'none' }]],
    smirk: () => [...EYES(-3.6, 3.6, -1.6), ['path', { d: 'M-3 4.6 Q1 5.6 4 2.8' }]]
  }

  // ════════════════════════════════════════════════════════════════════
  // 描边卡通人（参考「十个卡通角色」那张图）：圆头大脸、身体四肢是有轮廓的白色管子、手套手、脚丫、白底黑线。
  // 身高 100 制：头半径 16、躯干 32.4、腿 32 + 脚底 2。经典火柴人的代码一行不动，只在 this.fig 时走这里。
  // ════════════════════════════════════════════════════════════════════
  const BUILDS = {
    regular: { headR: 16, neck: 1, torso: 33, thigh: 16, shin: 16, sole: 2, upper: 15, fore: 14.2, S: 6.9, W: 6, H: 5.9, armW: 3.8, legW: 4.8, legOff: 3.1, neckW: 3.4, hand: 1, foot: 1, fist: false, cover: 1, bulk: false },
    female: { headR: 16, neck: 1, torso: 33, thigh: 16, shin: 16, sole: 2, upper: 14.6, fore: 13.8, S: 6.1, W: 4.7, H: 6.4, armW: 2.9, legW: 3.9, legOff: 2.6, neckW: 2.8, hand: 0.88, foot: 0.85, fist: false, cover: 1, bulk: false },
    muscle: { headR: 14, neck: 3.5, torso: 35.5, thigh: 16, shin: 15, sole: 2, upper: 15.5, fore: 14.5, S: 12, W: 8.2, H: 8.6, armW: 5.4, legW: 7, legOff: 4.6, neckW: 7.4, hand: 1.3, foot: 1.3, fist: true, cover: 0, bulk: true },
    child: { headR: 18, neck: 1.2, torso: 30.8, thigh: 15, shin: 15, sole: 2, upper: 13.2, fore: 12.4, S: 6.6, W: 6.3, H: 6.6, armW: 3, legW: 4.4, legOff: 2.8, neckW: 3, hand: 0.9, foot: 0.9, fist: false, cover: 1, bulk: false },
    chubby: { headR: 16, neck: 1.4, torso: 32.6, thigh: 16, shin: 16, sole: 2, upper: 15, fore: 14.2, S: 8.4, W: 11.8, H: 10.2, armW: 3.9, legW: 5.6, legOff: 3.9, neckW: 4.2, hand: 1.05, foot: 1.05, fist: false, cover: 1, bulk: false }
  }
  // 卡通人站姿：胳膊贴着身体垂下、两腿并拢一点（参考图的站法）；姿势库里的角度照用，只有几个按大头身改了手的位置
  const FIG_BASE = { armL: -8, elbowL: 3, armR: 8, elbowR: 3, legL: -3, legR: 3, side: 0 }
  const FIG_POSES = {
    // 大头身胳膊短：托腮、捂脸、叉腰要换个角度手才到位
    think: { armR: 53, elbowR: 169 },
    facepalm: { armR: 118, elbowR: 122 },
    hips: { armL: -45, elbowL: 80, armR: 45, elbowR: -80 }
  }

  const v2 = {
    add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1]],
    len: (v) => Math.hypot(v[0], v[1]),
    unit: (v) => {
      const l = Math.hypot(v[0], v[1]) || 1
      return [v[0] / l, v[1] / l]
    },
    mix: (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
  const pd = (pts) => (pts.length < 2 ? '' : 'M' + pts.map((p) => `${f2(p[0])} ${f2(p[1])}`).join(' L'))
  /** 折线上沿线长从 a 到 b 的一段 */
  function cut(pts, a, b) {
    const out = []
    let s = 0
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i]
      const q = pts[i + 1]
      const l = v2.len(v2.sub(q, p))
      if (s + l >= a && s <= b) {
        if (!out.length) out.push(v2.mix(p, q, l ? clamp((a - s) / l, 0, 1) : 0))
        out.push(v2.mix(p, q, l ? clamp((b - s) / l, 0, 1) : 0))
      }
      s += l
    }
    return out
  }
  /** 两端各往外伸一点：平头线帽的描边比填充长一截，袖口 / 裤脚才有一道边 */
  function extend(pts, a, b) {
    if (pts.length < 2) return pts
    const out = pts.slice()
    if (a) out[0] = v2.add(pts[0], v2.unit(v2.sub(pts[0], pts[1])), a)
    if (b) {
      const n = pts.length
      out[n - 1] = v2.add(pts[n - 1], v2.unit(v2.sub(pts[n - 1], pts[n - 2])), b)
    }
    return out
  }
  /** 过点平滑曲线（Catmull-Rom）：从 pts[0] 起的 C 段，不含 M */
  function crSeg(pts) {
    let d = ''
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)]
      const p1 = pts[i]
      const p2 = pts[i + 1]
      const p3 = pts[Math.min(pts.length - 1, i + 2)]
      d += ` C${f2(p1[0] + (p2[0] - p0[0]) / 6)} ${f2(p1[1] + (p2[1] - p0[1]) / 6)} ${f2(p2[0] - (p3[0] - p1[0]) / 6)} ${f2(p2[1] - (p3[1] - p1[1]) / 6)} ${f2(p2[0])} ${f2(p2[1])}`
    }
    return d
  }
  /** 躯干半宽（躯干局部坐标：髋 = 0，往上为负，肩顶 = -torso） */
  const cornerR = (dm) => Math.min(4.6, dm.S * 0.62)
  function profile(dm) {
    const T = dm.torso
    const top = -T + cornerR(dm)
    const wy = -T * 0.42
    const sm = (k) => k * k * (3 - 2 * k)
    return (y) => {
      if (y <= top) return dm.S
      if (y <= wy) return dm.S + (dm.W - dm.S) * sm((y - top) / (wy - top))
      return dm.W + (dm.H - dm.W) * sm(clamp((y - wy) / -wy, 0, 1))
    }
  }
  /** 一块左右对称的身体形状：两侧沿 wf(y)，上下四个圆角 */
  function bodyD(wf, y0, y1, rT, rB, n = 8) {
    const R = []
    for (let i = 0; i <= n; i++) {
      const y = y0 + rT + (y1 - rB - y0 - rT) * (i / n)
      R.push([wf(y), y])
    }
    const wT = R[0][0]
    const wB = R[n][0]
    let d = `M${f2(-(wT - rT))} ${f2(y0)} L${f2(wT - rT)} ${f2(y0)} Q${f2(wT)} ${f2(y0)} ${f2(wT)} ${f2(y0 + rT)}`
    d += crSeg(R)
    d += ` Q${f2(wB)} ${f2(y1)} ${f2(wB - rB)} ${f2(y1)} L${f2(-(wB - rB))} ${f2(y1)} Q${f2(-wB)} ${f2(y1)} ${f2(-wB)} ${f2(y1 - rB)}`
    d += crSeg(R.slice().reverse().map(([x, y]) => [-x, y]))
    d += ` Q${f2(-wT)} ${f2(y0)} ${f2(-(wT - rT))} ${f2(y0)} Z`
    return d
  }

  // 手套手（手局部坐标：原点 = 手腕，+y 顺着小臂往外，拇指在 +x 侧）
  const MITTEN = {
    palm: 'M-1.5 -0.6 C-2.5 0.6 -2.8 3.2 -2.6 4.8 C-2.4 6.6 -1.2 7.4 0.2 7.4 C1.6 7.4 2.5 6.4 2.5 4.8 C2.5 3.6 2.3 2.2 2 1 L1.5 -0.6 Z',
    thumb: 'M1.6 1.2 C2.6 0.6 3.8 1.4 3.9 2.8 C4 4.2 3.2 5.2 2.3 5 Z',
    lines: ['M1.9 1.8 Q2.2 3.4 1.8 4.6']
  }
  const FIST = {
    palm: 'M-2.6 -0.4 C-3.3 1.2 -3.3 4.4 -2.5 5.8 C-1.7 6.9 1.7 6.9 2.5 5.8 C3.3 4.4 3.3 1.2 2.6 -0.4 Z',
    thumb: '',
    lines: ['M-1.5 5.7 L-1.3 4.4', 'M0 6 L0.1 4.6', 'M1.5 5.7 L1.3 4.4', 'M-2.3 2.4 Q0 3.6 2.2 2.7']
  }
  // 脚（脚局部坐标：原点 = 脚踝，+x = 脚尖，脚底在 y = 2）
  const FOOT = 'M-2 -0.4 C-2.6 1.2 -1.6 2 0 2 L5.2 2 C7 2 7.6 0.8 6.6 -0.2 C5.4 -1.2 2.6 -1.6 0.6 -1.6 C-0.6 -1.6 -1.6 -1.2 -2 -0.4 Z'
  // 鞋（和脚同一套坐标）：皮鞋深灰、高跟鞋 / 运动鞋白色（参考图）
  const SHOES = {
    shoes: { color: '#4b4b4b', shapes: ['M-2.4 -0.3 C-2.9 1.2 -1.9 2 -0.2 2 L5.7 2 C7.5 2 8.1 0.9 7.1 -0.2 C5.9 -1.3 2.9 -1.9 0.6 -1.9 C-0.8 -1.9 -2 -1.2 -2.4 -0.3 Z'], lines: [] },
    heels: {
      color: '#ffffff',
      shapes: ['M-1.3 -1 C0.6 -1.6 3 -0.9 4.6 0.3 C5.6 1 6.4 1.6 6.9 2 L3.8 2 C2.6 1.5 1.2 1.1 -0.2 1.1 L-1.5 0.7 Z', 'M-1.4 0.6 L-0.3 0.9 L-0.65 2 L-1.05 2 Z'],
      lines: []
    },
    sneakers: {
      color: '#ffffff',
      shapes: ['M-2.6 -0.6 C-2.8 -2 -1.4 -3 0.6 -2.8 C2.8 -2.6 4.6 -1.6 6.4 -0.6 C7.8 0.2 8.4 0.8 8.2 1 L-2.6 1 Z', 'M-3 0.6 L8.5 0.6 C8.9 0.6 9 1.4 8.6 2 L-2.6 2 C-3.1 2 -3.2 1 -3 0.6 Z'],
      lines: ['M1 -2.4 L2.6 -1', 'M2.4 -2.4 L1.2 -0.9', 'M3.4 -1.9 L4.6 -0.7', 'M5.6 -0.4 Q6.6 0.2 7 0.8']
    }
  }
  // 裤子：比腿宽多少、长度（缺省 = 到脚踝）、裤脚收口、膝盖褶
  const PANTS = { pants: { slack: 1 }, baggy: { slack: 2.6, cuff: true, fold: true }, shorts: { slack: 1.6, len: 8.6 } }
  /** 背心 / 吊带：两根肩带 + 大袖窿 + 领口（躯干局部坐标） */
  function tankD(wf, y0, sIn, sOut, dip, armY, yEnd, k, rB) {
    const n = 6
    const R = []
    for (let i = 0; i <= n; i++) {
      const y = y0 + armY + (yEnd - rB - y0 - armY) * (i / n)
      R.push([wf(y) + k, y])
    }
    const Lp = R.map(([x, y]) => [-x, y])
    const wB = R[n][0]
    let d = `M${f2(-sIn)} ${f2(y0)} L${f2(-sOut)} ${f2(y0)}`
    d += ` C${f2(-sOut - 0.3)} ${f2(y0 + armY * 0.55)} ${f2(Lp[0][0] + 0.6)} ${f2(y0 + armY * 0.8)} ${f2(Lp[0][0])} ${f2(Lp[0][1])}`
    d += crSeg(Lp)
    d += ` Q${f2(-wB)} ${f2(yEnd)} ${f2(-wB + rB)} ${f2(yEnd)} L${f2(wB - rB)} ${f2(yEnd)} Q${f2(wB)} ${f2(yEnd)} ${f2(wB)} ${f2(yEnd - rB)}`
    d += crSeg(R.slice().reverse())
    d += ` C${f2(R[0][0] - 0.6)} ${f2(y0 + armY * 0.8)} ${f2(sOut + 0.3)} ${f2(y0 + armY * 0.55)} ${f2(sOut)} ${f2(y0)}`
    d += ` L${f2(sIn)} ${f2(y0)} Q0 ${f2(y0 + dip)} ${f2(-sIn)} ${f2(y0)} Z`
    return d
  }

  // ── 卡通脸（头局部坐标：圆心 0,0，半径 10）：眉毛小弧 + 竖椭圆眼 + 大 D 形张嘴露白牙（参考图的笑脸）──
  const TE = (dx = 0, dy = 0, rx = 0.95, ry = 1.5) => [
    ['ellipse', { cx: -3.8 + dx, cy: -0.4 + dy, rx, ry, 'data-fill': 1, 'data-eye': 1, stroke: 'none' }],
    ['ellipse', { cx: 3.8 + dx, cy: -0.4 + dy, rx, ry, 'data-fill': 1, 'data-eye': 1, stroke: 'none' }]
  ]
  const BROWS = {
    normal: ['M-5.3 -3.5 Q-3.8 -4.7 -2.3 -3.7', 'M2.3 -3.7 Q3.8 -4.7 5.3 -3.5'],
    high: ['M-5.4 -4.6 Q-3.8 -6 -2.2 -4.9', 'M2.2 -4.9 Q3.8 -6 5.4 -4.6'],
    flat: ['M-5.2 -3.8 L-2.4 -3.9', 'M2.4 -3.9 L5.2 -3.8'],
    sad: ['M-5.4 -3.2 Q-3.6 -3.6 -2.3 -4.6', 'M2.3 -4.6 Q3.6 -3.6 5.4 -3.2'],
    angry: ['M-5.4 -4.6 Q-3.8 -4 -2.2 -2.9', 'M2.2 -2.9 Q3.8 -4 5.4 -4.6'],
    think: ['M-5.3 -3.6 L-2.4 -3.8', 'M2.2 -4.8 Q3.8 -6.2 5.4 -4.9']
  }
  const TB = (k) => BROWS[k].map((d) => ['path', { d, 'stroke-width-k': 0.85 }])
  const GRIN = (s = 1) => [
    ['path', { d: `M${-4.6 * s} 2.9 Q0 ${2.9 + 1.2 * s} ${4.6 * s} 2.9 Q${4.3 * s} ${2.9 + 4.8 * s} 0 ${2.9 + 4.8 * s} Q${-4.3 * s} ${2.9 + 4.8 * s} ${-4.6 * s} 2.9 Z`, 'data-fill': 1, 'data-mouth': 1 }],
    ['path', { d: `M${-3.9 * s} ${2.9 + 0.6 * s} Q0 ${2.9 + 1.7 * s} ${3.9 * s} ${2.9 + 0.6 * s} Q${3.7 * s} ${2.9 + 1.7 * s} ${3.2 * s} ${2.9 + 2.1 * s} Q0 ${2.9 + 2.7 * s} ${-3.2 * s} ${2.9 + 2.1 * s} Q${-3.7 * s} ${2.9 + 1.7 * s} ${-3.9 * s} ${2.9 + 0.6 * s} Z`, fill: '#ffffff', stroke: 'none', 'data-mouth': 1 }]
  ]
  const TOON_FACES = {
    smile: () => [...TB('normal'), ...TE(), ['path', { d: 'M-3.9 3.6 Q0 7.2 3.9 3.6', 'data-mouth': 1 }]],
    happy: () => [...TB('normal'), ...TE(), ...GRIN()],
    laugh: () => [...TB('high'), ['path', { d: 'M-5.2 0.4 Q-3.8 -2.4 -2.4 0.4' }], ['path', { d: 'M2.4 0.4 Q3.8 -2.4 5.2 0.4' }], ...GRIN(1.12)],
    neutral: () => [...TB('flat'), ...TE(), ['path', { d: 'M-2.8 4.8 L2.8 4.8', 'data-mouth': 1 }]],
    sad: () => [...TB('sad'), ...TE(0, 0.4), ['path', { d: 'M-3.4 6.4 Q0 3.6 3.4 6.4', 'data-mouth': 1 }]],
    cry: () => [
      ...TB('sad'),
      ['path', { d: 'M-5.2 -0.8 Q-3.8 0.8 -2.4 -0.8' }],
      ['path', { d: 'M2.4 -0.8 Q3.8 0.8 5.2 -0.8' }],
      ['path', { d: 'M-3.4 6.2 Q0 3.2 3.4 6.2 Q0 7.4 -3.4 6.2 Z', 'data-fill': 1, 'data-mouth': 1 }],
      ['path', { d: 'M-4.6 0.9 Q-5.8 3.6 -4.6 4.7 Q-3.4 3.6 -4.6 0.9 Z', fill: '#4da3ff', stroke: '#4da3ff', 'stroke-width-k': 0.4 }],
      ['path', { d: 'M4.6 0.9 Q3.4 3.6 4.6 4.7 Q5.8 3.6 4.6 0.9 Z', fill: '#4da3ff', stroke: '#4da3ff', 'stroke-width-k': 0.4 }]
    ],
    angry: () => [...TB('angry'), ...TE(0, 0.3, 0.95, 1.3), ['path', { d: 'M-3.4 6.2 Q0 3.8 3.4 6.2', 'data-mouth': 1 }]],
    surprised: () => [...TB('high'), ...TE(0, -0.2, 1.25, 1.9), ['ellipse', { cx: 0, cy: 5.4, rx: 1.8, ry: 2.2, 'data-fill': 1, 'data-mouth': 1 }]],
    think: () => [...TB('think'), ...TE(0.9, -0.6), ['path', { d: 'M-0.6 5 Q1.4 4.4 3 5.2', 'data-mouth': 1 }]],
    wink: () => [...TB('normal'), ['path', { d: 'M-5.2 -0.2 Q-3.8 -1.8 -2.4 -0.2' }], ['ellipse', { cx: 3.8, cy: -0.4, rx: 0.95, ry: 1.5, 'data-fill': 1, 'data-eye': 1, stroke: 'none' }], ...GRIN(0.85)],
    sleepy: () => [...TB('flat'), ['path', { d: 'M-5.2 -0.2 Q-3.8 0.8 -2.4 -0.2' }], ['path', { d: 'M2.4 -0.2 Q3.8 0.8 5.2 -0.2' }], ['ellipse', { cx: 0.5, cy: 5.2, rx: 1.1, ry: 1.3, 'data-fill': 1, 'data-mouth': 1 }]],
    worried: () => [...TB('sad'), ...TE(), ['path', { d: 'M-3.2 5.4 Q-1.6 4.2 0 5.4 Q1.6 6.6 3.2 5.4', 'data-mouth': 1 }]],
    shy: () => [
      ...TB('normal'),
      ...TE(0, 0.5),
      ['path', { d: 'M-2.4 4.4 Q0 6.2 2.4 4.4', 'data-mouth': 1 }],
      ['ellipse', { cx: -6, cy: 2.6, rx: 1.7, ry: 0.95, fill: '#f4a6a6', stroke: 'none', opacity: 0.8 }],
      ['ellipse', { cx: 6, cy: 2.6, rx: 1.7, ry: 0.95, fill: '#f4a6a6', stroke: 'none', opacity: 0.8 }]
    ],
    smirk: () => [...TB('think'), ...TE(), ['path', { d: 'M-2.6 5 Q1.2 6.2 3.8 3.4', 'data-mouth': 1 }]]
  }
  // ── 发型（头局部坐标，r = 10）：front 盖在脸上，back 在身体后面（长发披肩），blobs = 一串小圆并成一团（卷发），lines = 发丝 ──
  const HAIR = {
    long: {
      back: ['M-9.8 -3.4 C-12 0 -11.8 4.4 -11.4 7.6 C-11.2 9.6 -12.4 11.2 -11.8 12.8 C-10.4 12.2 -9.2 12.6 -8.2 13.2 C-6 11.6 -3.2 11 0 11 C3.2 11 6 11.6 8.2 13.2 C9.2 12.6 10.4 12.2 11.8 12.8 C12.4 11.2 11.2 9.6 11.4 7.6 C11.8 4.4 12 0 9.8 -3.4 Z'],
      front: ['M3.4 -10.6 C8.4 -9.6 11.4 -5.6 11.1 -0.2 C10.9 3.2 11.2 6 11.8 8.4 C12.2 10 11.8 11.6 12.6 12.8 C10.8 13 9.6 11.6 9.4 9.8 C9.2 7.4 9.6 4.6 8.9 1.4 C8.4 -1.8 7.2 -4.6 5.4 -6.6 C4.4 -5.4 3.2 -4.8 2 -4.9 C2.8 -6.2 3 -7.4 2.8 -8.4 C-0.8 -5.8 -4.8 -3.6 -8.5 -0.6 C-9.1 2.4 -9 5.4 -9.4 7.8 C-9.8 9.8 -10.6 11.4 -11.8 12.6 C-11.8 10.8 -12.2 9.2 -12.1 7.4 C-12 4.8 -12.4 1.2 -11.6 -2.2 C-10.3 -7.6 -5.4 -11.3 3.4 -10.6 Z'],
      lines: ['M-1.6 -9.4 C-5.2 -7.8 -8.4 -4.6 -9.8 -0.4', 'M5.8 -9.2 C8.8 -6.8 10 -3.4 10.2 0.6', 'M-10.6 3.4 C-11 6.4 -10.6 8.8 -11.2 11', 'M10.4 3.4 C10.6 6.4 10.4 8.8 11 10.8']
    },
    bob: {
      front: ['M-11 7.6 C-12.4 0.6 -11.4 -6.6 -7.2 -9.8 C-3.6 -12.4 3.6 -12.4 7.2 -9.8 C11.4 -6.6 12.4 0.6 11 7.6 C10.2 8.2 9 8 8.4 7.2 C9 4 9.2 0 8.4 -3.4 C6 -3.6 4 -5 2.8 -7.2 C0.6 -4.4 -3.8 -3 -8.2 -2.6 C-9 0.6 -9 4.2 -8.4 7.2 C-9 8 -10.2 8.2 -11 7.6 Z'],
      lines: ['M2.8 -7.2 C0.2 -9.4 -4 -9.8 -7.4 -7.6', 'M-10 0 C-10.6 3 -10.2 5.6 -9.6 7.4', 'M10 0 C10.6 3 10.2 5.6 9.6 7.4']
    },
    bangs: {
      front: ['M-11.2 10.2 C-12.4 1 -11.6 -6.6 -7.4 -10 C-3.6 -12.8 3.6 -12.8 7.4 -10 C11.6 -6.6 12.4 1 11.2 10.2 L8.6 10.2 C9 5.6 9.2 0.6 8.8 -3.6 C8.2 -3.9 7.6 -4 7 -3.8 L6.3 -5.2 L5.6 -3.6 C3.8 -3.4 2 -3.4 0.4 -3.6 L-0.3 -5.1 L-1 -3.6 C-2.8 -3.4 -4.6 -3.4 -6 -3.6 L-6.7 -5 L-7.3 -3.7 C-7.8 -3.8 -8.4 -3.8 -8.8 -3.6 C-9.2 0.6 -9 5.6 -8.6 10.2 Z'],
      lines: ['M-3.6 -10.8 C-4.6 -8.6 -4.8 -6.2 -4.4 -3.8', 'M3.4 -10.8 C4.4 -8.6 4.6 -6.2 4.2 -3.8', 'M-10.2 1 L-10 9.6', 'M10.2 1 L10 9.6']
    },
    side: {
      front: ['M-10.6 -0.4 C-11.8 -6.4 -8.6 -11.8 -2.4 -12.4 C2.6 -13.2 8.6 -11.4 10.6 -6.6 C11.4 -4.4 11.2 -2 10.6 -0.2 C10 -2.4 9.4 -4 8.4 -5.2 C5.8 -4.6 2.2 -5.4 -0.4 -7.4 C-0.2 -6 -0.8 -4.8 -1.8 -4.2 C-2 -5.4 -2.6 -6.4 -3.6 -7 C-6.4 -5.4 -8.8 -3.4 -10.6 -0.4 Z'],
      lines: ['M-0.4 -7.4 C1.6 -9.6 5 -10.8 8.6 -9.6', 'M-3.6 -7 C-5.2 -9 -7.6 -9.6 -9.6 -8.4', 'M2.4 -11.6 C4.6 -10.2 6.8 -9.4 9.2 -8.8']
    },
    crew: {
      front: ['M-10.3 -2.6 C-10.8 -7 -10 -11 -7 -12.3 C-3 -13.2 3 -13.2 7 -12.3 C10 -11 10.8 -7 10.3 -2.6 C9.4 -4.4 8.4 -6 7.2 -6.6 C3 -6 -3 -6 -7.2 -6.6 C-8.4 -6 -9.4 -4.4 -10.3 -2.6 Z'],
      lines: ['M-6 -11.6 L-5.6 -7.4', 'M-2 -12.4 L-1.8 -7', 'M2 -12.4 L1.8 -7', 'M6 -11.6 L5.6 -7.4']
    },
    fringe: {
      front: ['M-9.4 -4.6 C-11.4 -4.6 -12.6 -2.2 -12 0 C-12.8 1.2 -12.4 3.2 -10.8 3.8 C-10 1.4 -9.6 -1.6 -9.4 -4.6 Z', 'M9.4 -4.6 C11.4 -4.6 12.6 -2.2 12 0 C12.8 1.2 12.4 3.2 10.8 3.8 C10 1.4 9.6 -1.6 9.4 -4.6 Z'],
      lines: ['M-10.8 -2.4 L-11.4 -0.4', 'M10.8 -2.4 L11.4 -0.4']
    },
    curly: {
      front: ['M-10.4 2 C-11 -6 -6 -10.8 0 -10.8 C6 -10.8 11 -6 10.4 2 C8 -4 4 -6.4 0 -6.6 C-4 -6.4 -8 -4 -10.4 2 Z'],
      blobs: [[-10.2, 4.2, 2.2], [-10.9, 0.8, 2.3], [-10.4, -2.8, 2.3], [-9, -6, 2.3], [-6.6, -8.6, 2.3], [-3.4, -10.2, 2.3], [0, -10.7, 2.3], [3.4, -10.2, 2.3], [6.6, -8.6, 2.3], [9, -6, 2.3], [10.4, -2.8, 2.3], [10.9, 0.8, 2.3], [10.2, 4.2, 2.2], [-5.4, -6.4, 2.1], [-1.8, -7.2, 2.1], [2, -7.2, 2.1], [5.6, -6.4, 2]],
      lines: ['M-11.4 0.4 Q-10.4 -0.6 -9.8 0.8', 'M9.8 0.8 Q10.4 -0.6 11.4 0.4', 'M-2.4 -7.6 Q-1.4 -8.4 -0.8 -7.2', 'M4.8 -6.8 Q5.8 -7.4 6.2 -6.2']
    },
    ponytail: {
      back: ['M-7.8 -8.6 C-12.6 -9.6 -15.6 -6 -15.2 -1 C-14.8 4 -16.4 8 -14.6 11.4 C-13.4 8.6 -11.6 6.4 -11.6 2.6 C-11.6 -1.4 -10.6 -5 -7.8 -8.6 Z'],
      front: ['M-10.6 2.4 C-11.6 -4 -9.6 -10.4 -3.6 -12 C1 -13 7.4 -11.4 10 -7 C11.2 -4.8 11.2 -1.6 10.6 2.4 C9.8 -0.6 8.8 -3.4 7.2 -5 C3.6 -4.4 -0.6 -5.4 -3 -7.6 C-5.6 -5.6 -8.4 -3 -10.6 2.4 Z'],
      lines: ['M-3 -7.6 C-4.6 -9.8 -7.4 -10.4 -9.6 -8.8', 'M-13.4 -2 C-13.6 2 -14.2 6 -14.4 9']
    },
    spiky: {
      front: ['M-10.4 -1 L-12.6 -5.2 L-9.6 -6.2 L-10.8 -10.6 L-6.4 -9.2 L-5.4 -13.6 L-1.8 -10.8 L0.8 -14.4 L2.6 -10.6 L6.4 -12.8 L6.6 -8.8 L10.8 -9.2 L9.6 -5.6 L12.6 -4.4 L10.4 -1 C8.6 -4.4 5 -6.6 0 -6.6 C-5 -6.6 -8.6 -4.4 -10.4 -1 Z'],
      lines: []
    }
  }
  // ── 帽子（头局部坐标）：shapes 从后往前画，dark 那块是帽檐背面的排线 ──
  const HATS = {
    cap: {
      shapes: [
        ['M-5.6 -4.6 C-10.4 -7.2 -17.8 -6.8 -21 -3.6 C-21.8 -2.6 -20.6 -1.2 -17.6 -1.2 C-13.4 -1.2 -9.6 -2.2 -6.4 -2.4 Z', 'hat'],
        ['M-6.4 -2.4 C-9.6 -2.2 -13.4 -1.2 -17.6 -1.2 C-20.6 -1.2 -21.8 -2.6 -21 -3.6 C-17 -2.8 -11 -3.4 -6.6 -3.8 Z', 'dark'],
        ['M-10.8 -2.6 C-11.4 -10.4 -6.4 -14.8 0 -14.8 C6.4 -14.8 11.4 -10.4 10.8 -2.6 C7.2 -4 -7.2 -4 -10.8 -2.6 Z', 'hat']
      ],
      lines: ['M0 -14.8 C-1.6 -10.6 -1.6 -6.8 -0.8 -3.6', 'M0 -14.8 C3.8 -11.6 5.4 -8 5.8 -3.4', 'M0 -14.8 C-4.4 -11.6 -6.2 -8 -6.6 -3.4', 'M-10.4 -4.6 C-6.8 -5.8 6.8 -5.8 10.4 -4.6'],
      dots: [[0, -15, 1]]
    },
    'cap-front': {
      shapes: [
        ['M-10.6 -5.2 C-11.2 -12.4 -6.2 -16.6 0 -16.6 C6.2 -16.6 11.2 -12.4 10.6 -5.2 Z', 'hat'],
        ['M-10 -6 C-5 -4.4 5 -4.4 10 -6 C11.8 -5.2 11.6 -3.4 10 -2.8 C5 -1.2 -5 -1.2 -10 -2.8 C-11.6 -3.4 -11.8 -5.2 -10 -6 Z', 'hat']
      ],
      lines: ['M0 -16.6 C-1.4 -12.4 -1.4 -8.8 -0.8 -5.6', 'M0 -16.6 C3.6 -13.6 5 -10 5.4 -5.6', 'M0 -16.6 C-4.2 -13.6 -5.8 -10 -6.2 -5.6'],
      dots: [[0, -16.8, 1]]
    },
    chef: {
      blobs: [[-6.8, -15.6, 4.4], [-2.2, -18.2, 4.8], [3, -17.8, 4.6], [7.2, -15, 4]],
      shapes: [
        ['M-9.6 -16 L9.6 -16 L9.8 -12.4 L-9.8 -12.4 Z', 'hat', true],
        ['M-9.2 -5.6 L-9.8 -12.8 L9.8 -12.8 L9.2 -5.6 C3 -4.6 -3 -4.6 -9.2 -5.6 Z', 'hat']
      ],
      lines: ['M-3.6 -13.2 Q-4.6 -16 -3.6 -19', 'M1.2 -13.2 Q1.8 -16.6 0.8 -20', 'M5.6 -13.2 Q6.6 -15.6 6 -17.6', 'M-5.4 -7.4 L-5.6 -11.4', 'M0 -6.8 L0 -11.4', 'M5.4 -7.4 L5.6 -11.4']
    },
    beanie: {
      shapes: [
        ['M-10.6 -3.6 C-11 -11 -6 -14.6 0 -14.6 C6 -14.6 11 -11 10.6 -3.6 Z', 'hat'],
        ['M-11.2 -1.4 L-10.8 -5.4 C-4 -6.8 4 -6.8 10.8 -5.4 L11.2 -1.4 C4 -2.8 -4 -2.8 -11.2 -1.4 Z', 'hat']
      ],
      lines: ['M-8 -2.6 L-8.1 -5.6', 'M-4 -2.2 L-4 -6.2', 'M0 -2.1 L0 -6.3', 'M4 -2.2 L4 -6.2', 'M8 -2.6 L8.1 -5.6'],
      dots: [[0, -15.4, 2.6]]
    },
    hardhat: {
      shapes: [
        ['M-10.8 -4.8 C-11 -12 -6 -15.4 0 -15.4 C6 -15.4 11 -12 10.8 -4.8 Z', 'hat'],
        ['M-12.6 -3 C-12.4 -4.4 -11.2 -5.2 -10 -5.2 L10 -5.2 C11.2 -5.2 12.4 -4.4 12.6 -3 Z', 'hat'],
        ['M-1.6 -15.3 L1.6 -15.3 L1.4 -5.2 L-1.4 -5.2 Z', 'hat']
      ],
      lines: []
    }
  }
  // 眼镜（跟着脸转；r = 10 头坐标）
  const GLASSES = {
    square: { frames: ['M-6.9 -2.9 L-0.9 -2.9 Q-0.5 -2.9 -0.5 -2.4 L-0.7 1.4 Q-0.8 2 -1.4 2 L-6.3 2 Q-6.9 2 -7 1.4 L-7.3 -2.3 Q-7.3 -2.9 -6.9 -2.9 Z', 'M6.9 -2.9 L0.9 -2.9 Q0.5 -2.9 0.5 -2.4 L0.7 1.4 Q0.8 2 1.4 2 L6.3 2 Q6.9 2 7 1.4 L7.3 -2.3 Q7.3 -2.9 6.9 -2.9 Z'], bridge: 'M-0.5 -1.4 Q0 -2 0.5 -1.4', temples: ['M-7.2 -1.8 L-9.7 -2.4', 'M7.2 -1.8 L9.7 -2.4'], w: 1 },
    round: { frames: ['M-0.9 -0.4 A3 3 0 1 1 -6.9 -0.4 A3 3 0 1 1 -0.9 -0.4 Z', 'M6.9 -0.4 A3 3 0 1 1 0.9 -0.4 A3 3 0 1 1 6.9 -0.4 Z'], bridge: 'M-0.9 -0.8 Q0 -1.6 0.9 -0.8', temples: ['M-6.9 -1 L-9.7 -1.8', 'M6.9 -1 L9.7 -1.8'], w: 0.75 },
    sun: { frames: ['M-6.9 -2.6 L-0.9 -2.6 Q-0.5 -2.6 -0.5 -2.1 L-0.9 1.2 Q-1.6 2.8 -3.8 2.8 Q-6.2 2.8 -6.9 1.2 L-7.3 -2 Q-7.3 -2.6 -6.9 -2.6 Z', 'M6.9 -2.6 L0.9 -2.6 Q0.5 -2.6 0.5 -2.1 L0.9 1.2 Q1.6 2.8 3.8 2.8 Q6.2 2.8 6.9 1.2 L7.3 -2 Q7.3 -2.6 6.9 -2.6 Z'], bridge: 'M-0.5 -1.6 Q0 -2.2 0.5 -1.6', temples: ['M-7.2 -1.6 L-9.7 -2.2', 'M7.2 -1.6 L9.7 -2.2'], w: 0.9, dark: true }
  }
  // 胡子：full = 大胡子（参考老爷爷，脸下半张一大团 + 八字翘胡），mustache = 只有翘胡
  const MUSTACHE = 'M0 3 C-1.6 1.6 -4.4 1.8 -6 3 C-7 3.8 -8.4 3.6 -8.8 2.2 C-9.2 3.8 -8.2 5.4 -6.4 5.2 C-4.4 5 -2 4.4 0 4.6 C2 4.4 4.4 5 6.4 5.2 C8.2 5.4 9.2 3.8 8.8 2.2 C8.4 3.6 7 3.8 6 3 C4.4 1.8 1.6 1.6 0 3 Z'
  const BEARD = 'M-9.6 0 C-10.4 6 -7 13.6 0 14.6 C7 13.6 10.4 6 9.6 0 C7 4.2 3.6 5.6 0 5.6 C-3.6 5.6 -7 4.2 -9.6 0 Z'

  // 说话时张开的嘴（D 形 + 上排白牙）
  const TALK_MOUTH = [
    ['path', { d: 'M-3.4 3.3 Q0 4.3 3.4 3.3 Q3.3 7.6 0 7.6 Q-3.3 7.6 -3.4 3.3 Z', 'data-fill': 1 }],
    ['path', { d: 'M-2.9 3.8 Q0 4.7 2.9 3.8 Q2.6 4.9 0 5.2 Q-2.6 4.9 -2.9 3.8 Z', fill: '#ffffff', stroke: 'none' }]
  ]
  const FIG_KEYS = ['build', 'hair', 'hat', 'glasses', 'beard', 'top', 'bottom', 'shoes', 'tie', 'chain', 'ears', 'lashes', 'blush', 'dress', 'sleeves', 'pattern', 'colors']
  // 部件清单（role 预设和单项覆盖都按这里校验）
  const PARTS = {
    build: Object.keys(BUILDS),
    hair: ['none', 'long', 'bob', 'bangs', 'side', 'curly', 'crew', 'fringe', 'ponytail', 'spiky'],
    hat: ['none', 'cap', 'cap-front', 'chef', 'beanie', 'hardhat'],
    glasses: ['none', 'square', 'round', 'sun'],
    beard: ['none', 'full', 'mustache'],
    top: ['none', 'shirt', 'tee', 'tank', 'hoodie', 'sailor', 'vest', 'suit', 'apron', 'dress'],
    bottom: ['none', 'pants', 'baggy', 'shorts', 'skirt', 'pleated'],
    shoes: ['none', 'shoes', 'heels', 'sneakers'],
    tie: ['none', 'tie', 'bow'],
    dress: ['tank', 'shift'],
    sleeves: ['auto', 'none', 'cap', 'short', 'long', 'rolled'],
    pattern: ['none', 'plaid', 'stripes']
  }
  // 参考图里的十个角色（白底黑线；'dark' = 铅笔排线的深灰）
  const ROLES = {
    plain: {},
    office: { tie: 'tie' },
    nerd: { glasses: 'square', top: 'shirt', pattern: 'plaid', sleeves: 'rolled', bottom: 'pants', colors: { bottom: 'dark' } },
    lady: { build: 'female', hair: 'long', lashes: true, top: 'dress', dress: 'tank', shoes: 'heels' },
    bob: { build: 'female', hair: 'bob', top: 'dress', dress: 'shift' },
    hiphop: { hat: 'cap', glasses: 'square', top: 'hoodie', chain: true, bottom: 'baggy', shoes: 'sneakers' },
    student: { build: 'female', hair: 'bangs', top: 'sailor', bottom: 'pleated' },
    grandpa: { hair: 'fringe', beard: 'full', top: 'vest', bottom: 'pants', colors: { top: 'dark', bottom: 'dark' } },
    business: { hair: 'side', ears: true, top: 'suit', tie: 'tie', bottom: 'pants', shoes: 'shoes' },
    chef: { hair: 'curly', hat: 'chef', top: 'apron', bottom: 'pants', face: 'smile' },
    muscle: { build: 'muscle', hair: 'crew', ears: true, top: 'tank', bottom: 'shorts' }
  }
  const ROLE_ALIAS = {
    素人: 'plain', 普通人: 'plain', 上班族: 'office', 打工人: 'office', 职员: 'office', 眼镜男: 'nerd', 程序员: 'nerd', 格子衫: 'nerd',
    长发女生: 'lady', 女生: 'lady', 女孩: 'lady', 短发女生: 'bob', 嘻哈: 'hiphop', 说唱: 'hiphop', 潮男: 'hiphop', 学生: 'student', 女学生: 'student',
    老爷爷: 'grandpa', 爷爷: 'grandpa', 老人: 'grandpa', 西装男: 'business', 商务: 'business', 老板: 'business', 厨师: 'chef', 肌肉男: 'muscle', 健身: 'muscle'
  }
  function resolveLook(given) {
    let role = given.role
    if (role !== undefined && ROLE_ALIAS[role]) role = ROLE_ALIAS[role]
    if (role !== undefined && !ROLES[role]) throw new Error(`MGKit.stickman：没有角色「${given.role}」。有：${Object.keys(ROLES).join(' / ')}`)
    const base = role ? ROLES[role] : {}
    const look = Object.assign({ build: 'regular', hair: 'none', hat: 'none', glasses: 'none', beard: 'none', top: 'none', bottom: 'none', shoes: 'none', tie: 'none', chain: false, ears: false, lashes: false, blush: false, dress: 'tank', sleeves: 'auto', pattern: 'none' }, base)
    look.colors = Object.assign({}, base.colors || {})
    for (const k of FIG_KEYS) if (k !== 'colors' && given[k] !== undefined) look[k] = given[k]
    if (given.colors) Object.assign(look.colors, given.colors)
    for (const k of Object.keys(PARTS)) {
      if (look[k] === false || look[k] === null) look[k] = 'none'
      if (k === 'tie' && look[k] === true) look[k] = 'tie'
      if (!PARTS[k].includes(look[k])) throw new Error(`MGKit.stickman：${k} 没有「${look[k]}」。有：${PARTS[k].join(' / ')}`)
    }
    look.chain = !!look.chain
    look.ears = !!look.ears
    look.lashes = !!look.lashes
    look.blush = !!look.blush
    look.role = role || 'custom'
    return look
  }

  let uid = 0

  class Stickman {
    constructor(target, opts) {
      const o = Object.assign({ x: 400, y: 900, size: 320, color: '#1d1a17', width: null, facing: 1, pose: 'stand', face: 'smile', headFill: 'none', feet: false, rough: false, blink: true, font: '"Noto Sans SC","Microsoft YaHei",sans-serif' }, opts)
      let svg = typeof target === 'string' ? document.querySelector(target) : target
      if (!svg) throw new Error('MGKit.stickman.create：找不到舞台 ' + target)
      if (!(svg instanceof SVGSVGElement)) {
        // 给的是 HTML 容器：在里面铺一张全尺寸 SVG
        const host = svg
        svg = el('svg', { width: MG.config.width, height: MG.config.height, viewBox: `0 0 ${MG.config.width} ${MG.config.height}` })
        Object.assign(svg.style, { position: 'absolute', left: '0', top: '0', overflow: 'visible' })
        host.appendChild(svg)
      }
      this.svg = svg
      this.o = o
      this.id = ++uid
      this.x = o.x
      this.y = o.y
      this.facing = o.facing < 0 ? -1 : 1
      this.u = o.size / 100
      this.sw = (o.width || Math.max(2.5, o.size * 0.034)) / this.u
      // 描边卡通人：给了角色 / 任一部件 / style: 'figure'（style: 'line' 强制经典火柴人）
      const given = opts || {}
      this.fig = o.style === 'figure' || (o.style !== 'line' && (given.role !== undefined || FIG_KEYS.some((k) => given[k] !== undefined)))
      if (this.fig) {
        this.look = resolveLook(given)
        this.dim = BUILDS[this.look.build]
        this.ow = (o.width || Math.max(1.6, o.size * 0.0078)) / this.u
        this.figRev = 0
        if (given.face === undefined) o.face = this.look.face || 'happy'
      }
      this.j = this._poseOf(o.pose)
      this.plan = { x: o.x, y: o.y, facing: this.facing }
      this.faceName = o.face
      this.talk = []
      this.props = []
      this.bubbles = []
      this.root = el('g', { class: 'mg-stickman' }, svg)
      this.bodyG = el('g', {}, this.root)
      if (this.fig) {
        this.propG = el('g', {}, this.bodyG)
        this._buildFig()
        if (o.rough) this._boil()
        this._face(o.face)
        MG.onRender((t) => this.render(t))
        this.render(0)
        return
      }
      const line = { fill: 'none', stroke: o.color, 'stroke-width': this.sw, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }
      this.parts = {
        legL: el('path', line, this.bodyG),
        armL: el('path', line, this.bodyG),
        spine: el('path', line, this.bodyG),
        legR: el('path', line, this.bodyG),
        armR: el('path', line, this.bodyG)
      }
      this.headG = el('g', {}, this.bodyG)
      this.headC = el('circle', { r: HEAD_R, fill: o.headFill, stroke: o.color, 'stroke-width': this.sw }, this.headG)
      this.faceG = el('g', {}, this.headG)
      this.mouthOpen = el('ellipse', { cx: 0, cy: 4.6, rx: 2.6, ry: 2.2, fill: o.color, stroke: 'none', visibility: 'hidden' }, this.headG)
      // 手里的东西挂在最上面
      this.propG = el('g', {}, this.bodyG)
      if (o.rough) this._boil()
      this._face(o.face)
      MG.onRender((t) => this.render(t))
      this.render(0)
    }

    _boil() {
      const id = `mgsmboil${this.id}`
      const defs = el('defs', {}, this.svg)
      const f = el('filter', { id, x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs)
      const turb = el('feTurbulence', { type: 'fractalNoise', baseFrequency: 0.035, numOctaves: 2, seed: 1, result: 'n' }, f)
      el('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: 3.2, xChannelSelector: 'R', yChannelSelector: 'G' }, f)
      this.root.setAttribute('filter', `url(#${id})`)
      MG.onFrame((t, frame) => turb.setAttribute('seed', 1 + (Math.floor(frame / 3) % 6)))
    }

    _face(name) {
      if (this.fig) return this._faceFig(name)
      const make = FACES[name] || FACES.smile
      this.faceName = FACES[name] ? name : 'smile'
      while (this.faceG.firstChild) this.faceG.firstChild.remove()
      const sw = this.sw * 0.55
      this.eyes = []
      for (const [tag, a] of make()) {
        const attrs = Object.assign({}, a)
        const filled = attrs['data-fill']
        const k = attrs['stroke-width-k'] || 1
        delete attrs['data-fill']
        delete attrs['stroke-width-k']
        const n = el(tag, Object.assign({ fill: filled ? this.o.color : 'none', stroke: this.o.color, 'stroke-width': sw * k, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, attrs), this.faceG)
        if (tag === 'circle' && filled && a.r < 1.6) this.eyes.push(n)
      }
      // 张嘴说话时用的嘴：位置按表情的嘴大概在哪
      this.mouths = [...this.faceG.children].filter((n) => !this.eyes.includes(n) && (n.getAttribute('d') || '').match(/^M-?[\d.]+ [2-7]/))
    }

    // ── 描边卡通人：搭建（静态部分；换装时整个重搭）──────────────────────
    _buildFig() {
      const o = this.o
      const dm = this.dim
      const look = this.look
      const ink = o.color
      const ow = this.ow
      if (this.F && this.F.root) this.F.root.remove()
      const pre = `mgf${this.id}r${++this.figRev}`
      const id = (k) => pre + k
      const root = el('g', { class: 'mg-figure' })
      this.bodyG.insertBefore(root, this.propG)
      const defs = el('defs', {}, root)
      const F = (this.F = { root, defs, legs: {}, arms: {} })
      // 铅笔排线（深灰 / 浅灰）：颜色写 'dark' / 'mid' 时用
      const hatch = (key, base, a, b) => {
        const p = el('pattern', { id: id(key), patternUnits: 'userSpaceOnUse', width: 1.5, height: 1.5, patternTransform: 'rotate(38)' }, defs)
        el('rect', { width: 1.5, height: 1.5, fill: base }, p)
        el('path', { d: 'M0 0.4 H1.5', stroke: a, 'stroke-width': 0.55 }, p)
        el('path', { d: 'M0 1.15 H1.5', stroke: b, 'stroke-width': 0.3 }, p)
      }
      hatch('hd', '#707070', '#3c3c3c', '#585858')
      hatch('hm', '#cfcfcf', '#a2a2a2', '#bababa')
      const C = look.colors
      const paint = (c, d) => {
        const v = c === undefined || c === null || c === '' ? d : c
        return v === 'dark' ? `url(#${id('hd')})` : v === 'mid' ? `url(#${id('hm')})` : v
      }
      const K = {
        dm,
        look,
        ink,
        ow,
        id,
        defs,
        paint,
        skin: paint(C.skin, '#ffffff'),
        hair: paint(C.hair, '#ffffff'),
        // 一个部位：先画全部轮廓（o）、再画全部填充（f）、最后细节线（d）—— 管子和形状拼在一起只有外轮廓
        U: (parent, attrs) => {
          const g = el('g', attrs || {}, parent)
          return { g, o: el('g', {}, g), f: el('g', {}, g), d: el('g', { fill: 'none', stroke: ink, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g) }
        },
        tube: (u, fill, w, cap = 'round', ext = [0, 0]) => ({
          o: el('path', { fill: 'none', stroke: ink, 'stroke-width': w + 2 * ow, 'stroke-linecap': cap, 'stroke-linejoin': 'round' }, u.o),
          f: el('path', { fill: 'none', stroke: fill, 'stroke-width': w, 'stroke-linecap': cap, 'stroke-linejoin': 'round' }, u.f),
          ext
        }),
        shape: (u, d, fill, k = 1) => ({
          o: el('path', { d, fill: ink, stroke: ink, 'stroke-width': 2 * ow * k, 'stroke-linejoin': 'round' }, u.o),
          f: el('path', { d, fill }, u.f)
        }),
        oval: (u, fill, k = 1) => ({ o: el('ellipse', { fill: ink, stroke: ink, 'stroke-width': 2 * ow * k }, u.o), f: el('ellipse', { fill }, u.f) }),
        line: (parent, d, wk = 0.7, extra) => el('path', Object.assign({ d, fill: 'none', stroke: ink, 'stroke-width': ow * wk, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, extra || {}), parent),
        solid: (parent, d, fill, k = 1, extra) => el('path', Object.assign({ d, fill, stroke: ink, 'stroke-width': ow * k, 'stroke-linejoin': 'round' }, extra || {}), parent)
      }
      this.K = K
      // 层次：远侧胳膊（侧身时）→ 后发 → 两条腿 → 脖子 → 躯干底 → 裙摆 → 上衣 → 胳膊 → 肩头补盖 → 头 → 手挡脸 → 道具
      F.useArmLBack = el('use', { href: '#' + id('armL'), visibility: 'hidden' }, root)
      F.hairBack = el('g', {}, root)
      for (const s of ['L', 'R']) F.legs[s] = this._buildLeg(root, K)
      const nu = K.U(root)
      F.neck = K.tube(nu, K.skin, dm.neckW)
      F.torsoBase = el('g', { id: id('tb') }, root)
      F.skirtG = el('g', {}, root)
      F.torsoTop = el('g', { id: id('tt') }, root)
      this._buildTorso(K)
      for (const s of ['L', 'R']) F.arms[s] = this._buildArm(defs, s, K, id('arm' + s))
      F.useArmL = el('use', { href: '#' + id('armL') }, root)
      F.useArmR = el('use', { href: '#' + id('armR') }, root)
      if (dm.cover) {
        // 肩头：把躯干在肩膀那一小圈再画一遍，盖住胳膊根 —— 胳膊像从身体 / 衣服里伸出来，没有一道接缝
        const cp = el('clipPath', { id: id('csh') }, defs)
        F.clipShL = el('ellipse', { rx: 0, ry: 0 }, cp)
        F.clipShR = el('ellipse', { rx: 0, ry: 0 }, cp)
        const cg = el('g', { 'clip-path': `url(#${id('csh')})` }, root)
        el('use', { href: '#' + id('tb') }, cg)
        el('use', { href: '#' + id('tt') }, cg)
      }
      F.head = el('g', {}, root)
      this._buildHead(K)
      // 手挡在脸前（托腮、捂脸、捂嘴）：胳膊在头那一圈里再画一遍
      const ch = el('clipPath', { id: id('chd') }, defs)
      F.clipHead = el('circle', { r: 0 }, ch)
      const hg = el('g', { 'clip-path': `url(#${id('chd')})` }, root)
      F.useArmLHead = el('use', { href: '#' + id('armL') }, hg)
      F.useArmRHead = el('use', { href: '#' + id('armR') }, hg)
    }

    _buildLeg(parent, K) {
      const { dm, U, tube, shape, line, look, paint, ow } = K
      const L = { g: el('g', {}, parent) }
      const u = U(L.g)
      L.skin = tube(u, K.skin, dm.legW)
      if (dm.bulk) {
        L.thighB = K.oval(u, K.skin)
        L.calfB = K.oval(u, K.skin)
      }
      L.fo = el('g', {}, u.o)
      L.ff = el('g', {}, u.f)
      shape({ o: L.fo, f: L.ff }, FOOT, K.skin)
      // 鞋（脚局部坐标，和脚同一个变换）
      const shoe = SHOES[look.shoes]
      if (shoe) {
        const su = U(L.g)
        L.shoeG = su.g
        const fill = paint(look.colors.shoes, shoe.color)
        for (const d of shoe.shapes) shape(su, d, fill)
        for (const d of shoe.lines) line(su.d, d, 0.5)
      }
      // 裤子：裤腿一根管子盖在腿上（平头，裤脚有一道边）
      const pants = PANTS[look.bottom]
      if (pants) {
        const pu = U(L.g)
        const fill = paint(look.colors.bottom, '#ffffff')
        L.pants = tube(pu, fill, dm.legW + pants.slack, 'butt', [0, ow])
        L.pantsLen = pants.len
        if (pants.cuff) {
          const cu = U(L.g)
          L.cuff = tube(cu, fill, dm.legW + pants.slack - 0.8, 'butt', [ow, ow])
        }
        if (pants.fold) L.fold = line(pu.d, '', 0.55)
      }
      return L
    }

    _buildArm(defs, s, K, gid) {
      const { dm, U, tube, shape, line, ow } = K
      const A = { g: el('g', { id: gid }, defs), thumb: s === 'R' ? -1 : 1 }
      const u = U(A.g)
      A.skin = tube(u, K.skin, dm.armW)
      if (dm.bulk) {
        // 肌肉：三角肌、二头肌、小臂各一个椭圆，和胳膊并成一个轮廓
        A.delt = K.oval(u, K.skin)
        A.bicep = K.oval(u, K.skin)
        A.foreB = K.oval(u, K.skin)
        A.mline = line(u.d, '', 0.55)
      }
      // 手（手局部坐标，每帧整组变换）
      A.ho = el('g', {}, u.o)
      A.hf = el('g', {}, u.f)
      A.hd = el('g', {}, u.d)
      const hand = dm.fist ? FIST : MITTEN
      shape({ o: A.ho, f: A.hf }, hand.palm, K.skin)
      if (hand.thumb) shape({ o: A.ho, f: A.hf }, hand.thumb, K.skin)
      for (const d of hand.lines) line(A.hd, d, 0.6)
      // 袖子（衬衫袖口 → 袖子 → 卷边 / 罗纹）
      const sl = this.F.sleeve
      if (sl) {
        const reach = dm.upper + dm.fore
        const end = { cap: dm.upper * 0.24, short: dm.upper * 0.5, long: reach - 0.5, rolled: dm.upper + dm.fore * 0.55 }[sl.kind]
        if (sl.cuff === 'shirt') {
          const cu = U(A.g)
          A.shirtCuff = tube(cu, sl.shirt, dm.armW + 0.5, 'butt', [0, ow])
          A.shirtCuffAt = [end - 2.6, reach - 0.15]
        }
        const su = U(A.g)
        A.sleeve = tube(su, sl.fill, dm.armW + sl.slack, 'butt', [0, ow])
        A.sleeveEnd = sl.cuff === 'shirt' ? end - 1.3 : end
        if (sl.cuff === 'roll' || sl.cuff === 'rib') {
          const cu = U(A.g)
          A.cuff = tube(cu, sl.fill, dm.armW + sl.slack + (sl.cuff === 'roll' ? 0.9 : -0.3), 'butt', [ow, ow])
          A.cuffAt = [end - 2.2, end]
        }
      }
      return A
    }

    _buildTorso(K) {
      const { dm, look, solid, line, paint, ink, ow, id, defs } = K
      const F = this.F
      const T = dm.torso
      const y0 = -T
      const yB = -T * 0.33
      const wf = profile(dm)
      const rT = cornerR(dm)
      const wk = (d) => (y) => wf(y) + d
      F.wf = wf
      const C = look.colors
      const top = look.top
      const bottom = look.bottom
      const band = !!PANTS[bottom]
      const skirtLike = bottom === 'skirt' || bottom === 'pleated' || top === 'dress' || top === 'apron'
      const TB = F.torsoBase
      const TT = F.torsoTop
      const topC = paint(C.top, top === 'vest' ? 'dark' : '#ffffff')
      const botC = paint(C.bottom, '#ffffff')
      const shirtC = paint(C.shirt, '#ffffff')
      const tieC = paint(C.tie, ink)
      const accC = paint(C.accent, '#ffffff')
      // 花纹（格子 / 条纹）：底色用上衣颜色
      let topFill = topC
      if (look.pattern !== 'none' && (top === 'shirt' || top === 'tee' || top === 'dress')) {
        const base = C.top && C.top !== 'dark' && C.top !== 'mid' ? C.top : '#ffffff'
        const p = el('pattern', { id: id('pt'), patternUnits: 'userSpaceOnUse', width: 2.6, height: 2.6 }, defs)
        el('rect', { width: 2.6, height: 2.6, fill: base }, p)
        if (look.pattern === 'plaid') {
          el('path', { d: 'M0 0.35 H2.6 M0.35 0 V2.6', stroke: '#7d7d7d', 'stroke-width': 0.34 }, p)
          el('path', { d: 'M0 1.55 H2.6 M1.55 0 V2.6', stroke: '#a9a9a9', 'stroke-width': 0.2 }, p)
        } else el('path', { d: 'M0.6 0 V2.6 M1.9 0 V2.6', stroke: '#8f8f8f', 'stroke-width': 0.3 }, p)
        topFill = `url(#${id('pt')})`
      }
      // 躯干底：皮肤（有裤子 / 裙子时只到腰），裤子的腰臀那一截
      solid(TB, bodyD(wf, y0, band || skirtLike ? yB : 0, rT, band || skirtLike ? 0.6 : 1.4), K.skin)
      if (band) solid(TB, bodyD(wk(0.25), yB - 0.4, 0, 0.5, 1.4), botC)
      // 下摆不描边（连衣裙、围裙上下一体）：把下摆那一截的描边裁掉
      let hc = 0
      const noHem = (d, fill, yEnd) => {
        const cid = id('hc' + ++hc)
        const cp = el('clipPath', { id: cid }, defs)
        el('rect', { x: -60, y: -140, width: 120, height: 140 + yEnd - 0.9 }, cp)
        el('path', { d, fill }, TT)
        el('path', { d, fill: 'none', stroke: ink, 'stroke-width': ow, 'stroke-linejoin': 'round', 'clip-path': `url(#${cid})` }, TT)
      }
      const shirt = (fill, collarFill, buttons) => {
        solid(TT, bodyD(wk(0.45), y0 - 0.1, 0.9, rT + 0.2, 1.2), fill)
        for (const s of [-1, 1]) solid(TT, `M${0.2 * s} ${y0 + 1.9} L${1.8 * s} ${y0 - 0.6} L${3.9 * s} ${y0 - 0.1} L${2.6 * s} ${y0 + 3.6} Z`, collarFill)
        if (buttons) {
          line(TT, `M0.6 ${y0 + 2.4} L0.6 0.8`, 0.55)
          for (let i = 0; i < 5; i++) el('circle', { cx: -0.2, cy: f2(y0 + 5.2 + i * 5.3), r: 0.42, fill: ink }, TT)
        }
      }
      const neckline = (w, dip) => {
        el('path', { d: `M${-w} ${y0 - 0.3} L${w} ${y0 - 0.3} Q0 ${y0 + dip} ${-w} ${y0 - 0.3} Z`, fill: K.skin }, TT)
        line(TT, `M${-w} ${y0 - 0.1} Q0 ${y0 + dip} ${w} ${y0 - 0.1}`, 1)
      }
      const drawTie = () => {
        if (look.tie === 'tie') {
          solid(TT, `M-1.1 ${y0 + 0.4} L1.1 ${y0 + 0.4} L0.75 ${y0 + 2.5} L-0.75 ${y0 + 2.5} Z`, tieC)
          solid(TT, `M-0.85 ${y0 + 2.3} L0.85 ${y0 + 2.3} L2 ${y0 + 15.5} L0 ${y0 + 18} L-2 ${y0 + 15.5} Z`, tieC)
        } else if (look.tie === 'bow') {
          solid(TT, `M0 ${y0 + 1.6} L-3.2 ${y0 + 0.2} L-3.2 ${y0 + 3.2} Z M0 ${y0 + 1.6} L3.2 ${y0 + 0.2} L3.2 ${y0 + 3.2} Z`, tieC)
          solid(TT, `M-0.8 ${y0 + 0.8} L0.8 ${y0 + 0.8} L0.8 ${y0 + 2.4} L-0.8 ${y0 + 2.4} Z`, tieC)
        }
      }
      switch (top) {
        case 'shirt':
          shirt(topFill, topFill, true)
          break
        case 'tee':
          solid(TT, bodyD(wk(0.5), y0 - 0.05, 0.9, rT + 0.3, 1.2), topFill)
          neckline(2.7, 2.6)
          break
        case 'tank':
          solid(TT, dm.bulk ? tankD(wf, y0, 4.4, 7.6, 7, 10, yB + 0.6, 0.3, 0.8) : tankD(wf, y0, 2.8, 4.6, 5.5, 8, 0.9, 0.35, 1.2), topC)
          break
        case 'hoodie': {
          const hw = wf(0) + 1.2
          solid(TT, bodyD(wk(1.1), y0 + 0.2, 2.2, rT + 0.6, 1.4), topC)
          solid(TT, `M${f2(-hw)} -0.6 L${f2(hw)} -0.6 L${f2(hw - 0.1)} 2.2 L${f2(-hw + 0.1)} 2.2 Z`, topC)
          for (let x = -hw + 0.8; x < hw - 0.4; x += 0.95) line(TT, `M${f2(x)} -0.1 L${f2(x)} 1.8`, 0.4)
          solid(TT, 'M-4.9 -1.4 L-3.9 -10 L3.9 -10 L4.9 -1.4 Z', topC)
          line(TT, 'M-4.7 -3.2 Q-3 -5.2 -3.6 -9.2', 0.6)
          line(TT, 'M4.7 -3.2 Q3 -5.2 3.6 -9.2', 0.6)
          // 帽子堆在脖子一圈（头盖住上半，露出来的是一圈厚领子）
          solid(TT, `M-7.2 ${y0 + 4.2} C-8.2 ${y0} -5.6 ${y0 - 2.8} 0 ${y0 - 2.8} C5.6 ${y0 - 2.8} 8.2 ${y0} 7.2 ${y0 + 4.2} C5 ${y0 + 2.4} 2.6 ${y0 + 2} 0 ${y0 + 2.4} C-2.6 ${y0 + 2} -5 ${y0 + 2.4} -7.2 ${y0 + 4.2} Z`, topC)
          line(TT, `M-4.8 ${y0 + 1.4} Q0 ${y0 + 4.2} 4.8 ${y0 + 1.4}`, 0.6)
          for (const s of [-1, 1]) {
            line(TT, `M${1.6 * s} ${y0 + 1.6} L${2 * s} ${y0 + 8.4}`, 0.6)
            solid(TT, `M${1.6 * s} ${y0 + 8.2} L${2.4 * s} ${y0 + 8.2} L${2.3 * s} ${y0 + 9.6} L${1.7 * s} ${y0 + 9.6} Z`, accC, 0.6)
          }
          break
        }
        case 'sailor':
          solid(TT, bodyD(wk(0.55), y0 - 0.05, yB + 1.4, rT + 0.3, 0.8), topC)
          solid(TT, `M-3 ${y0 - 0.4} L-6.6 ${y0 + 0.6} L-5.2 ${y0 + 4.8} L0 ${y0 + 10} L5.2 ${y0 + 4.8} L6.6 ${y0 + 0.6} L3 ${y0 - 0.4} L0 ${y0 + 6.4} Z`, topC)
          line(TT, `M-5.7 ${y0 + 1.5} L-4.5 ${y0 + 4.9} L0 ${y0 + 8.8} L4.5 ${y0 + 4.9} L5.7 ${y0 + 1.5}`, 0.45)
          // 领结：两个耳 + 结 + 两条尾巴
          solid(TT, `M0 ${y0 + 9} C-1.6 ${y0 + 7.4} -3.4 ${y0 + 7.8} -3.2 ${y0 + 9.2} C-3 ${y0 + 10.4} -1.4 ${y0 + 10.2} 0 ${y0 + 9.4} Z`, accC)
          solid(TT, `M0 ${y0 + 9} C1.6 ${y0 + 7.4} 3.4 ${y0 + 7.8} 3.2 ${y0 + 9.2} C3 ${y0 + 10.4} 1.4 ${y0 + 10.2} 0 ${y0 + 9.4} Z`, accC)
          solid(TT, `M-0.5 ${y0 + 9.6} L-2.6 ${y0 + 14.6} L-1 ${y0 + 15} L0 ${y0 + 10.2} Z`, accC)
          solid(TT, `M0.5 ${y0 + 9.6} L2.6 ${y0 + 14.6} L1 ${y0 + 15} L0 ${y0 + 10.2} Z`, accC)
          solid(TT, `M-0.8 ${y0 + 8.4} L0.8 ${y0 + 8.4} L0.7 ${y0 + 10} L-0.7 ${y0 + 10} Z`, accC)
          break
        case 'vest': {
          shirt(shirtC, shirtC, false)
          drawTie()
          const vT = dm.S - 1.4
          const pts = []
          for (let i = 0; i <= 6; i++) {
            const y = y0 + 9 + (-1.2 - y0 - 9) * (i / 6)
            pts.push([wf(y) + 0.4, y])
          }
          const hb = pts[6][0]
          const Lp = pts.map(([x, y]) => [-x, y])
          let d = `M-2.8 ${y0} L${f2(-vT)} ${y0} C${f2(-vT - 0.3)} ${y0 + 4} ${f2(Lp[0][0] + 0.4)} ${y0 + 6.6} ${f2(Lp[0][0])} ${f2(Lp[0][1])}`
          d += crSeg(Lp)
          d += ` L${f2(-hb * 0.5)} 2.6 L0 0.8 L${f2(hb * 0.5)} 2.6 L${f2(hb)} -1.2`
          d += crSeg(pts.slice().reverse())
          d += ` C${f2(pts[0][0] - 0.4)} ${y0 + 6.6} ${f2(vT + 0.3)} ${y0 + 4} ${f2(vT)} ${y0} L2.8 ${y0} L0.4 ${y0 + 13} L-0.4 ${y0 + 13} Z`
          solid(TT, d, topC)
          for (let i = 0; i < 4; i++) el('circle', { cx: 0.9, cy: f2(y0 + 15.5 + i * 4.3), r: 0.5, fill: '#ffffff', stroke: ink, 'stroke-width': ow * 0.5 }, TT)
          line(TT, 'M-5.2 -7 L-2.8 -7.2', 0.6)
          line(TT, 'M2.8 -7.2 L5.2 -7', 0.6)
          break
        }
        case 'suit': {
          shirt(shirtC, shirtC, false)
          drawTie()
          const pts = []
          for (let i = 0; i <= 7; i++) {
            const y = y0 + rT + (2.6 - 1.2 - y0 - rT) * (i / 7)
            pts.push([wf(y) + 0.8, y])
          }
          const s0 = pts[0][0]
          const hb = pts[7][0]
          for (const s of [-1, 1]) {
            const P2 = pts.map(([x, y]) => [x * s, y])
            let d = `M${2.5 * s} ${y0} L${f2((s0 - rT) * s)} ${y0} Q${f2(s0 * s)} ${y0} ${f2(P2[0][0])} ${f2(P2[0][1])}`
            d += crSeg(P2)
            d += ` Q${f2(hb * s)} 2.6 ${f2((hb - 1.2) * s)} 2.6 L0 2.6 L0 ${y0 + 18.6} Z`
            solid(TT, d, topC)
            solid(TT, `M${2.5 * s} ${y0 - 0.1} L${0.2 * s} ${y0 + 18.2} L${4.3 * s} ${y0 + 7.2} L${5.5 * s} ${y0 + 5.9} L${4.4 * s} ${y0 + 4.9} L${3.9 * s} ${y0 + 1.6} Z`, topC)
            solid(TT, `M${3.1 * s} -8.8 L${6.1 * s} -8.8 L${6.1 * s} -7.4 L${3.1 * s} -7.4 Z`, topC, 0.8)
          }
          el('circle', { cx: 0.3, cy: f2(y0 + 19.6), r: 0.62, fill: topC, stroke: ink, 'stroke-width': ow * 0.7 }, TT)
          line(TT, `M-5.8 ${y0 + 9.8} L-3.4 ${y0 + 9.6}`, 0.6)
          break
        }
        case 'apron':
          noHem(`M-4 ${y0 + 5.6} L4 ${y0 + 5.6} L4.3 ${f2(yB + 2.4)} L-4.3 ${f2(yB + 2.4)} Z`, paint(C.top, '#ffffff'), yB + 2.4)
          line(TT, `M-3.6 ${y0 + 5.7} L-2.1 ${y0 - 0.4}`, 0.9)
          line(TT, `M3.6 ${y0 + 5.7} L2.1 ${y0 - 0.4}`, 0.9)
          break
        case 'dress':
          if (look.dress === 'shift') {
            noHem(bodyD(wk(0.75), y0 - 0.05, 1.4, rT + 0.3, 0.2), topFill, 1.4)
            neckline(2.5, 2.2)
          } else noHem(tankD(wf, y0, 2.3, 3.5, 6.6, 7.6, 1.4, 0.35, 0.05), topFill, 1.4)
          break
      }
      if (top !== 'vest' && top !== 'suit') drawTie()
      if (look.chain) {
        const cd = `M-3.6 ${y0 + 0.4} C-3.6 ${y0 + 6.6} -1.8 ${y0 + 9.7} 0 ${y0 + 10.3} C1.8 ${y0 + 9.7} 3.6 ${y0 + 6.6} 3.6 ${y0 + 0.4}`
        el('path', { d: cd, fill: 'none', stroke: ink, 'stroke-width': 1.3 + 2 * ow, 'stroke-linecap': 'round' }, TT)
        el('path', { d: cd, fill: 'none', stroke: paint(C.accent, '#ffffff'), 'stroke-width': 1.3, 'stroke-linecap': 'round' }, TT)
        el('path', { d: cd, fill: 'none', stroke: ink, 'stroke-width': ow * 0.55, 'stroke-dasharray': '0.9 0.5' }, TT)
        el('circle', { cx: 0, cy: f2(y0 + 12.2), r: 2, fill: accC, stroke: ink, 'stroke-width': ow }, TT)
        el('circle', { cx: 0, cy: f2(y0 + 12.2), r: 1.15, fill: 'none', stroke: ink, 'stroke-width': ow * 0.5 }, TT)
      }
      if (dm.bulk && (top === 'tank' || top === 'none')) {
        // 胸肌、腹肌（背心上也看得见）
        for (const s of [-1, 1]) line(TT, `M${0.4 * s} ${y0 + 8.4} Q${4 * s} ${y0 + 10.4} ${7.4 * s} ${y0 + 7.6}`, 0.55)
        line(TT, `M0 ${y0 + 11.5} L0 ${f2(yB - 0.8)}`, 0.5)
        for (const y of [y0 + 14, y0 + 18, y0 + 22]) for (const s of [-1, 1]) line(TT, `M${0.7 * s} ${f2(y)} Q${2.2 * s} ${f2(y + 0.8)} ${3.6 * s} ${f2(y - 0.2)}`, 0.5)
      }
      // 裙摆 / 连衣裙下半 / 围裙下半（身体坐标，跟着大腿走）
      F.skirts = []
      const sk = (spec) => {
        const g = el('g', {}, F.skirtG)
        spec.path = el('path', { fill: spec.fill, stroke: ink, 'stroke-width': ow, 'stroke-linejoin': 'round' }, g)
        if (spec.pleats) spec.pleatsG = el('path', { fill: 'none', stroke: ink, 'stroke-width': ow * 0.55, 'stroke-linecap': 'round' }, g)
        F.skirts.push(spec)
      }
      if (bottom === 'skirt') sk({ top: yB - 0.3, len: 9.5, flare: 1.2, follow: 0.6, fill: botC, w: wf(yB) + 0.6 })
      if (bottom === 'pleated') sk({ top: yB - 0.3, len: 10.5, flare: 2.6, follow: 0.45, fill: botC, w: wf(yB) + 0.6, pleats: 7 })
      if (top === 'dress') sk(look.dress === 'shift' ? { top: yB - 0.5, len: 13.5, flare: 1.8, follow: 0.5, fill: topFill, w: wf(yB) + 0.8 } : { top: yB - 0.5, len: 8.8, flare: 0.5, follow: 0.85, fill: topFill, w: wf(yB) + 0.4 })
      if (top === 'apron') sk({ top: yB - 0.2, len: 13.5, flare: 1.2, follow: 0.2, fill: paint(C.top, '#ffffff'), w: Math.max(4.6, wf(yB) + 0.6) })
      // 袖子跟着上衣走（sleeves 单独给了就按给的）
      const auto = { none: 'none', shirt: 'long', tee: 'short', tank: 'none', hoodie: 'long', sailor: 'short', vest: 'none', suit: 'long', apron: 'none', dress: look.dress === 'shift' ? 'cap' : 'none' }
      const kind = look.sleeves === 'auto' ? auto[top] : look.sleeves
      F.sleeve =
        kind === 'none' || top === 'none'
          ? null
          : { kind, fill: top === 'shirt' || top === 'tee' || top === 'dress' ? topFill : topC, slack: top === 'sailor' ? 2.2 : top === 'hoodie' ? 1.4 : 1, cuff: top === 'hoodie' ? 'rib' : top === 'suit' ? 'shirt' : kind === 'rolled' ? 'roll' : null, shirt: shirtC }
    }

    _buildHead(K) {
      const { dm, ink, ow } = K
      const F = this.F
      const hs = dm.headR / 10
      const owH = ow / hs
      F.hs = hs
      F.owH = owH
      if (this.look.ears) {
        for (const sx of [-1, 1]) {
          el('ellipse', { cx: 10 * sx, cy: 0.8, rx: 1.8, ry: 2.6, fill: K.skin, stroke: ink, 'stroke-width': owH }, F.head)
          el('path', { d: `M${10.6 * sx} -0.4 Q${11.2 * sx} 0.8 ${10.5 * sx} 2.2`, fill: 'none', stroke: ink, 'stroke-width': owH * 0.6, 'stroke-linecap': 'round' }, F.head)
        }
      }
      el('circle', { r: 10, fill: K.skin, stroke: ink, 'stroke-width': owH }, F.head)
      F.faceShift = el('g', {}, F.head)
      this.faceG = el('g', {}, F.faceShift)
      this.mouthOpen = el('g', { visibility: 'hidden' }, F.faceShift)
      for (const [tag, a] of TALK_MOUTH) {
        const attrs = Object.assign({}, a)
        const filled = attrs['data-fill']
        delete attrs['data-fill']
        el(tag, Object.assign({ fill: filled ? ink : 'none', stroke: ink, 'stroke-width': owH * 0.8, 'stroke-linejoin': 'round' }, attrs), this.mouthOpen)
      }
      F.wear = el('g', {}, F.faceShift)
      // 眼镜：跟着脸挪，但镜腿不能伸出头外 → 头圆里裁一下（裁切在头坐标，里面那层再跟着脸挪）
      const look = this.look
      const hk = 1 / hs
      const hshape = (u, d, fill) => K.shape(u, d, fill, hk)
      const hline = (parent, d, wk = 0.7) => K.line(parent, d, wk * hk)
      const hairC = K.hair
      const beard = look.beard
      if (beard !== 'none') {
        // 大胡子：底形 + 一圈小圆（毛茸茸的边）并成一个轮廓，上面压八字翘胡
        const bu = K.U(F.wear)
        F.beardG = bu.g
        if (beard === 'full') {
          hshape(bu, BEARD, hairC)
          for (let i = 0; i <= 10; i++) {
            const a = rad(12 + (156 * i) / 10)
            const c = el('circle', { cx: f2(9.6 * Math.cos(a)), cy: f2(3.6 + 10.6 * Math.sin(a)), r: 2.3 }, bu.o)
            c.setAttribute('fill', K.ink)
            c.setAttribute('stroke', K.ink)
            c.setAttribute('stroke-width', 2 * K.ow * hk)
            el('circle', { cx: f2(9.6 * Math.cos(a)), cy: f2(3.6 + 10.6 * Math.sin(a)), r: 2.3, fill: hairC }, bu.f)
          }
          for (const d of ['M-5 7.4 Q-4.4 9.4 -5.2 11', 'M-1.6 8.6 Q-1 10.8 -1.8 12.6', 'M2.2 8.4 Q2.8 10.6 2 12.4', 'M5.4 7.2 Q6 9.2 5.2 10.8', 'M-7.6 4.4 Q-7.4 6.2 -8.2 7.6', 'M7.8 4.4 Q7.6 6.2 8.4 7.6']) hline(bu.d, d, 0.5)
        }
        const mu = K.U(F.wear)
        hshape(mu, MUSTACHE, hairC)
        for (const d of ['M-2 3.4 Q-3.6 3.2 -5.2 3.8', 'M2 3.4 Q3.6 3.2 5.2 3.8']) hline(mu.d, d, 0.45)
        F.beardG = F.beardG || mu.g
      }
      if (look.glasses !== 'none') {
        const gl = GLASSES[look.glasses]
        const cp = el('clipPath', { id: K.id('cgl') }, K.defs)
        el('circle', { r: 10.1 }, cp)
        const gc = el('g', { 'clip-path': `url(#${K.id('cgl')})` }, F.head)
        F.glassShift = el('g', {}, gc)
        const fc = K.paint(look.colors.glasses, K.ink)
        for (const d of gl.frames) el('path', { d, fill: gl.dark ? fc : 'none', stroke: fc, 'stroke-width': gl.w, 'stroke-linejoin': 'round' }, F.glassShift)
        if (gl.dark) for (const s of [-1, 1]) el('path', { d: `M${4.6 * s} -1.6 L${2.6 * s} 0.4`, stroke: '#ffffff', 'stroke-width': 0.45, 'stroke-linecap': 'round', opacity: 0.7 }, F.glassShift)
        el('path', { d: gl.bridge, fill: 'none', stroke: fc, 'stroke-width': gl.w * 0.8, 'stroke-linecap': 'round' }, F.glassShift)
        for (const d of gl.temples) el('path', { d, fill: 'none', stroke: fc, 'stroke-width': gl.w * 0.7, 'stroke-linecap': 'round' }, F.glassShift)
      }
      F.hairFront = el('g', {}, F.head)
      F.hat = el('g', {}, F.head)
      const hair = HAIR[look.hair]
      if (hair) {
        if (hair.back) {
          const bu = K.U(F.hairBack)
          for (const d of hair.back) hshape(bu, d, hairC)
        }
        const fu = K.U(F.hairFront)
        for (const d of hair.front || []) hshape(fu, d, hairC)
        for (const [cx, cy, r] of hair.blobs || []) {
          el('circle', { cx, cy, r, fill: K.ink, stroke: K.ink, 'stroke-width': 2 * K.ow * hk }, fu.o)
          el('circle', { cx, cy, r, fill: hairC }, fu.f)
        }
        for (const d of hair.lines || []) hline(fu.d, d, 0.5)
      }
      const hat = HATS[look.hat]
      if (hat) {
        const hatC = K.paint(look.colors.hat, '#ffffff')
        const dark = K.paint('dark')
        const u = K.U(F.hat)
        for (const [cx, cy, r] of hat.blobs || []) {
          el('circle', { cx, cy, r, fill: K.ink, stroke: K.ink, 'stroke-width': 2 * K.ow * hk }, u.o)
          el('circle', { cx, cy, r, fill: hatC }, u.f)
        }
        // 帽子一块一块叠（帽檐 → 帽身），merge = 和前面那块（或那一团小圆）并成一个轮廓
        let cur = (hat.blobs || []).length ? u : null
        for (const [d, kind, merge] of hat.shapes) {
          if (!merge || !cur) cur = K.U(F.hat)
          hshape(cur, d, kind === 'dark' ? dark : hatC)
        }
        const lu = el('g', {}, F.hat)
        for (const d of hat.lines || []) hline(lu, d, 0.5)
        for (const [cx, cy, r] of hat.dots || []) el('circle', { cx, cy, r, fill: hatC, stroke: K.ink, 'stroke-width': K.ow * hk }, lu)
      }
    }

    _faceFig(name) {
      const make = TOON_FACES[name] || TOON_FACES.happy
      this.faceName = TOON_FACES[name] ? name : 'happy'
      while (this.faceG.firstChild) this.faceG.firstChild.remove()
      const fw = this.F.owH * 0.95
      this.eyes = []
      this.mouths = []
      const parts = make()
      if (this.look.lashes) for (const sx of [-1, 1]) parts.push(['path', { d: `M${4.5 * sx} -1.5 L${5.6 * sx} -2.3`, 'stroke-width-k': 0.7 }], ['path', { d: `M${4 * sx} -1.9 L${4.7 * sx} -3`, 'stroke-width-k': 0.7 }])
      if (this.look.blush && name !== 'shy') for (const sx of [-1, 1]) parts.push(['ellipse', { cx: 6 * sx, cy: 2.6, rx: 1.7, ry: 0.95, fill: '#f4a6a6', stroke: 'none', opacity: 0.8 }])
      for (const [tag, a] of parts) {
        const attrs = Object.assign({}, a)
        const filled = attrs['data-fill']
        const eye = attrs['data-eye']
        const mouth = attrs['data-mouth']
        const k = attrs['stroke-width-k'] || 1
        delete attrs['data-fill']
        delete attrs['data-eye']
        delete attrs['data-mouth']
        delete attrs['stroke-width-k']
        const n = el(tag, Object.assign({ fill: filled ? this.o.color : 'none', stroke: this.o.color, 'stroke-width': fw * k, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, attrs), this.faceG)
        if (eye) this.eyes.push(n)
        if (mouth) this.mouths.push(n)
      }
    }

    /** 卡通人关节 → 各点（身高 100 制，脚底 = 0）；角度约定和火柴人一样，侧身 j.side 0..1 */
    _jointsFig() {
      const j = this.j
      const dm = this.dim
      const side = clamp(j.side || 0, 0, 1)
      const hipY = -(dm.thigh + dm.shin + dm.sole)
      const hip = [0, hipY]
      const lo = dm.legOff * (1 - 0.75 * side)
      const rootL = [-lo, hipY - 0.8]
      const rootR = [lo, hipY - 0.8]
      const leg = (root, a, k) => {
        const d1 = dir(a)
        const knee = [root[0] + d1[0] * dm.thigh, root[1] + d1[1] * dm.thigh]
        const d2 = dir(a + k)
        return [knee, [knee[0] + d2[0] * dm.shin, knee[1] + d2[1] * dm.shin], a + k]
      }
      const b = j.body || 0
      const sx = 1 - 0.3 * side
      const cb = Math.cos(rad(b))
      const sb = Math.sin(rad(b))
      const tl = (lx, ly) => [hip[0] + lx * sx * cb - ly * sb, hip[1] + lx * sx * sb + ly * cb]
      const T = dm.torso
      const chest = tl(0, -T)
      const shx = (dm.S - dm.armW * 0.5 - 0.1) * (1 - 0.45 * side)
      const shL = tl(-shx, -T + 3.2)
      const shR = tl(shx, -T + 3.2)
      const hb = b + (j.head || 0)
      const head = [chest[0] + Math.sin(rad(hb)) * (dm.neck + dm.headR), chest[1] - Math.cos(rad(hb)) * (dm.neck + dm.headR)]
      const arm = (sh, a, k) => {
        const d1 = dir(a)
        const elbow = [sh[0] + d1[0] * dm.upper, sh[1] + d1[1] * dm.upper]
        const d2 = dir(a + k)
        return [elbow, [elbow[0] + d2[0] * dm.fore, elbow[1] + d2[1] * dm.fore], a + k]
      }
      const [kneeL, footL, shinL] = leg(rootL, j.legL, j.kneeL)
      const [kneeR, footR, shinR] = leg(rootR, j.legR, j.kneeR)
      const [elbowL, handL, foreL] = arm(shL, j.armL, j.elbowL)
      const [elbowR, handR, foreR] = arm(shR, j.armR, j.elbowR)
      const P = { hip, chest, head, rootL, rootR, kneeL, footL, kneeR, footR, shL, shR, elbowL, handL, elbowR, handR, tTL: tl(-dm.S, -T), tTR: tl(dm.S, -T), tBL: tl(-dm.H, 0), tBR: tl(dm.H, 0) }
      const rot = j.rot || 0
      if (rot) {
        const c = Math.cos(rad(rot))
        const s = Math.sin(rad(rot))
        for (const k in P) {
          const dx = P[k][0] - hip[0]
          const dy = P[k][1] - hip[1]
          P[k] = [hip[0] + dx * c - dy * s, hip[1] + dx * s + dy * c]
        }
      }
      let low = Math.max(P.footL[1] + dm.sole, P.footR[1] + dm.sole, P.kneeL[1] + dm.legW * 0.5, P.kneeR[1] + dm.legW * 0.5)
      if (rot) low = Math.max(low, P.handL[1] + 3, P.handR[1] + 3, P.head[1] + dm.headR, P.tTL[1], P.tTR[1], P.tBL[1], P.tBR[1], P.shL[1] + dm.armW, P.shR[1] + dm.armW)
      const dy = -low - (j.lift || 0)
      for (const k in P) P[k] = [P[k][0] + (j.x || 0), P[k][1] + dy]
      // 世界里的朝向角（dir 的约定：0 = 朝下，正 = 往前）；rot 是顺时针，所以减
      P.foreL = foreL - rot
      P.foreR = foreR - rot
      P.shinL = shinL - rot
      P.shinR = shinR - rot
      P.ta = b + rot
      P.ha = hb + rot
      P.sx = sx
      P.side = side
      P.rot = rot
      const hk = 3.4 * dm.hand
      P.gripL = [P.handL[0] + Math.sin(rad(P.foreL)) * hk, P.handL[1] + Math.cos(rad(P.foreL)) * hk]
      P.gripR = [P.handR[0] + Math.sin(rad(P.foreR)) * hk, P.handR[1] + Math.cos(rad(P.foreR)) * hk]
      return P
    }

    _tube(t, pts) {
      if (!t) return
      if (!pts || pts.length < 2) {
        t.o.setAttribute('d', '')
        t.f.setAttribute('d', '')
        return
      }
      t.f.setAttribute('d', pd(pts))
      t.o.setAttribute('d', pd(t.ext[0] || t.ext[1] ? extend(pts, t.ext[0], t.ext[1]) : pts))
    }

    /** 顺着一段肢体（from → to）摆一个椭圆（肌肉块）：rx 横、ry 顺着肢体 */
    _oval(o, c, to, from, rx, ry) {
      const d = v2.unit(v2.sub(to, from))
      const tr = `translate(${f2(c[0])} ${f2(c[1])}) rotate(${f2((-Math.atan2(d[0], d[1]) * 180) / Math.PI)})`
      for (const n of [o.o, o.f]) {
        n.setAttribute('rx', f2(rx))
        n.setAttribute('ry', f2(ry))
        n.setAttribute('transform', tr)
      }
    }

    /** 裙摆：腰在躯干上，下摆两角跟着大腿（follow），坐下时盖在腿上 */
    _skirt(P, sp) {
      const dm = this.dim
      const wl = this._tw(P, -sp.w, sp.top)
      const wr = this._tw(P, sp.w, sp.top)
      const hang = [-Math.sin(rad(P.ta)), Math.cos(rad(P.ta))]
      const tdL = v2.unit(v2.sub(P.kneeL, P.rootL))
      const tdR = v2.unit(v2.sub(P.kneeR, P.rootR))
      const dl = v2.unit(v2.mix(hang, tdL, sp.follow))
      const dr = v2.unit(v2.mix(hang, tdR, sp.follow))
      const half = dm.legW * 0.5 + sp.flare
      // 下摆两角：按在躯干横轴上的左右排（走路时远侧那条腿可能迈在前面，不排的话裙子会拧成个蝴蝶结），
      // 往外撑的方向 = 躯干横轴 + 半个腿的法向（坐着时裙子搭在腿上有厚度）
      const ax = [Math.cos(rad(P.ta)), Math.sin(rad(P.ta))]
      const e1 = v2.add(P.rootL, dl, sp.len)
      const e2 = v2.add(P.rootR, dr, sp.len)
      const proj = (p) => (p[0] - P.hip[0]) * ax[0] + (p[1] - P.hip[1]) * ax[1]
      const [eA, dA, eB, dB] = proj(e1) <= proj(e2) ? [e1, dl, e2, dr] : [e2, dr, e1, dl]
      const out = (d, sgn) => {
        const axo = [ax[0] * sgn, ax[1] * sgn]
        let pp = [-d[1], d[0]]
        const dd = pp[0] * axo[0] + pp[1] * axo[1]
        if (dd < -0.05 || (Math.abs(dd) <= 0.05 && pp[0] * hang[0] + pp[1] * hang[1] < 0)) pp = [-pp[0], -pp[1]]
        return v2.unit(v2.add(axo, pp, 0.5))
      }
      const hemL = v2.add(eA, out(dA, -1), half)
      const hemR = v2.add(eB, out(dB, 1), half)
      const hipL = this._tw(P, -(dm.H + 0.5 + sp.flare * 0.25), -0.6)
      const hipR = this._tw(P, dm.H + 0.5 + sp.flare * 0.25, -0.6)
      const mid = v2.add(v2.mix(hemL, hemR, 0.5), hang, 1.8)
      let d = `M${f2(wl[0])} ${f2(wl[1])}` + crSeg([wl, hipL, hemL])
      d += ` Q${f2(mid[0])} ${f2(mid[1])} ${f2(hemR[0])} ${f2(hemR[1])}` + crSeg([hemR, hipR, wr]) + ' Z'
      sp.path.setAttribute('d', d)
      if (sp.pleatsG) {
        let pd2 = ''
        for (let i = 1; i < sp.pleats; i++) {
          const k = i / sp.pleats
          const a = v2.mix(wl, wr, k)
          const b = v2.add(v2.mix(hemL, hemR, k), hang, 1.8 * 4 * k * (1 - k) * 0.5)
          const a2 = v2.mix(a, b, 0.3)
          pd2 += `M${f2(a2[0])} ${f2(a2[1])} L${f2(b[0])} ${f2(b[1])} `
        }
        sp.pleatsG.setAttribute('d', pd2)
      }
    }

    /** 躯干局部坐标 → 身体坐标 */
    _tw(P, lx, ly) {
      const c = Math.cos(rad(P.ta))
      const s = Math.sin(rad(P.ta))
      return [P.hip[0] + lx * P.sx * c - ly * s, P.hip[1] + lx * P.sx * s + ly * c]
    }

    _renderFig(P, t) {
      const F = this.F
      const j = this.j
      const dm = this.dim
      const tr = `translate(${f2(P.hip[0])} ${f2(P.hip[1])}) rotate(${f2(P.ta)}) scale(${P.sx.toFixed(3)} 1)`
      F.torsoBase.setAttribute('transform', tr)
      F.torsoTop.setAttribute('transform', tr)
      const htr = `translate(${f2(P.head[0])} ${f2(P.head[1])}) rotate(${f2(P.ha)}) scale(${F.hs.toFixed(3)})`
      F.head.setAttribute('transform', htr)
      F.hairBack.setAttribute('transform', htr)
      this._tube(F.neck, [this._tw(P, 0, -dm.torso + 1.6), P.head])
      for (const s of ['L', 'R']) {
        // 腿 + 脚：正面时脚尖朝外，侧身时都朝前
        const L = F.legs[s]
        const ankle = P['foot' + s]
        this._tube(L.skin, [P['root' + s], P['knee' + s], ankle])
        const dx = s === 'R' ? 1 : P.side < 0.5 ? -(1 - P.side * 0.8) : 0.6 + (P.side - 0.5) * 0.8
        const fr = P.rot - 0.3 * (P['shin' + s] + P.rot)
        const ftr = `translate(${f2(ankle[0])} ${f2(ankle[1])}) rotate(${f2(fr)}) scale(${(dx * dm.foot).toFixed(3)} ${dm.foot.toFixed(3)})`
        L.fo.setAttribute('transform', ftr)
        L.ff.setAttribute('transform', ftr)
        if (L.shoeG) L.shoeG.setAttribute('transform', ftr)
        const legPts = [P['root' + s], P['knee' + s], ankle]
        if (L.thighB) {
          this._oval(L.thighB, v2.mix(legPts[0], legPts[1], 0.45), legPts[1], legPts[0], dm.legW * 0.62, dm.thigh * 0.42)
          this._oval(L.calfB, v2.mix(legPts[1], legPts[2], 0.32), legPts[2], legPts[1], dm.legW * 0.56, dm.shin * 0.32)
        }
        if (L.pants) {
          const top = v2.add(legPts[0], v2.unit(v2.sub(legPts[0], legPts[1])), 1.2)
          const pts = [top, legPts[1], legPts[2]]
          this._tube(L.pants, L.pantsLen ? cut(pts, 0, L.pantsLen + 1.2) : pts)
          if (L.cuff) this._tube(L.cuff, cut(pts, dm.thigh + dm.shin + 1.2 - 2.2, dm.thigh + dm.shin + 1.2))
          if (L.fold) {
            // 膝盖一道褶
            const kd = v2.unit(v2.sub(legPts[2], legPts[1]))
            const pp = [kd[1], -kd[0]]
            const a = v2.add(v2.add(legPts[1], pp, (dm.legW + 2.6) * 0.32), kd, 0.6)
            const b = v2.add(v2.add(legPts[1], pp, -(dm.legW + 2.6) * 0.1), kd, 1.8)
            L.fold.setAttribute('d', `M${f2(a[0])} ${f2(a[1])} Q${f2((a[0] + b[0]) / 2 + kd[0])} ${f2((a[1] + b[1]) / 2 + kd[1])} ${f2(b[0])} ${f2(b[1])}`)
          }
        }
        // 胳膊 + 手 + 袖子
        const A = F.arms[s]
        const armPts = [P['sh' + s], P['elbow' + s], P['hand' + s]]
        this._tube(A.skin, armPts)
        if (A.delt) {
          this._oval(A.delt, v2.mix(armPts[0], armPts[1], 0.12), armPts[1], armPts[0], dm.armW * 0.78, dm.upper * 0.3)
          this._oval(A.bicep, v2.mix(armPts[0], armPts[1], 0.55), armPts[1], armPts[0], dm.armW * 0.68, dm.upper * 0.34)
          this._oval(A.foreB, v2.mix(armPts[1], armPts[2], 0.3), armPts[2], armPts[1], dm.armW * 0.6, dm.fore * 0.32)
          const e = armPts[1]
          const ud = v2.unit(v2.sub(armPts[0], e))
          const a = v2.add(e, ud, dm.upper * 0.24)
          A.mline.setAttribute('d', `M${f2(a[0] + ud[1] * dm.armW * 0.5)} ${f2(a[1] - ud[0] * dm.armW * 0.5)} Q${f2(a[0] - ud[0] * 1.6)} ${f2(a[1] - ud[1] * 1.6)} ${f2(a[0] - ud[1] * dm.armW * 0.4)} ${f2(a[1] + ud[0] * dm.armW * 0.4)}`)
        }
        const w = P['hand' + s]
        const htf = `translate(${f2(w[0])} ${f2(w[1])}) rotate(${f2(-P['fore' + s])}) scale(${(A.thumb * dm.hand).toFixed(3)} ${dm.hand.toFixed(3)})`
        A.ho.setAttribute('transform', htf)
        A.hf.setAttribute('transform', htf)
        A.hd.setAttribute('transform', htf)
        if (A.shirtCuff) this._tube(A.shirtCuff, cut(armPts, A.shirtCuffAt[0], A.shirtCuffAt[1]))
        if (A.sleeve) this._tube(A.sleeve, cut(armPts, 0, A.sleeveEnd))
        if (A.cuff) this._tube(A.cuff, cut(armPts, A.cuffAt[0], A.cuffAt[1]))
      }
      for (const sp of F.skirts) this._skirt(P, sp)
      if (F.clipShL) {
        // 肩头补盖：顺着上臂的一个椭圆（从肩膀到腋下），胳膊在这一段藏在躯干后面
        for (const s of ['L', 'R']) {
          const c = s === 'L' ? F.clipShL : F.clipShR
          const sh = P['sh' + s]
          const ua = v2.unit(v2.sub(P['elbow' + s], sh))
          const ctr = v2.add(sh, ua, 2.2)
          c.setAttribute('cx', f2(ctr[0]))
          c.setAttribute('cy', f2(ctr[1]))
          c.setAttribute('rx', f2(dm.armW * 0.5 + 2.2))
          c.setAttribute('ry', f2(4.6))
          c.setAttribute('transform', `rotate(${f2(-(Math.atan2(ua[0], ua[1]) * 180) / Math.PI)} ${f2(ctr[0])} ${f2(ctr[1])})`)
        }
      }
      F.clipHead.setAttribute('cx', f2(P.head[0]))
      F.clipHead.setAttribute('cy', f2(P.head[1]))
      F.clipHead.setAttribute('r', f2(dm.headR * 1.02))
      // 侧身走路：远侧胳膊到身后
      const back = P.side > 0.5
      F.useArmL.setAttribute('visibility', back ? 'hidden' : 'visible')
      F.useArmLHead.setAttribute('visibility', back ? 'hidden' : 'visible')
      F.useArmLBack.setAttribute('visibility', back ? 'visible' : 'hidden')
      // 脸：朝向 + 侧身时朝前进方向
      const look = clamp((j.look || 0) + P.side * 0.9, -1.25, 1.25) * 2.2
      F.faceShift.setAttribute('transform', `translate(${f2(look)} 0)`)
      if (F.glassShift) F.glassShift.setAttribute('transform', `translate(${f2(look)} 0)`)
      if (this.o.blink && this.eyes.length) {
        const ph = (t + this.id * 0.9) % 3.4
        const closed = ph > 3.25
        for (const e of this.eyes) e.setAttribute('transform', closed ? `translate(0 ${e.getAttribute('cy')}) scale(1 0.15) translate(0 ${-e.getAttribute('cy')})` : '')
      }
      const talking = this.talk.some(([a, b]) => t >= a && t <= b)
      const open = talking && Math.floor(t * 7) % 2 === 0
      this.mouthOpen.setAttribute('visibility', open ? 'visible' : 'hidden')
      for (const m of this.mouths) m.setAttribute('visibility', open ? 'hidden' : 'visible')
      // 大胡子盖住嘴：说话时胡子跟着下巴一动一动
      if (F.beardG) F.beardG.setAttribute('transform', open ? 'translate(0 0.7)' : '')
    }

    /** 当前关节 → 各点坐标（身高 100 制，脚底 = 0，y 向下） */
    joints() {
      const j = this.j
      const hip = [0, -(THIGH + SHIN)]
      const leg = (a, k) => {
        const d1 = dir(a)
        const knee = [hip[0] + d1[0] * THIGH, hip[1] + d1[1] * THIGH]
        const d2 = dir(a + k)
        return [knee, [knee[0] + d2[0] * SHIN, knee[1] + d2[1] * SHIN]]
      }
      const up = [Math.sin(rad(j.body)), -Math.cos(rad(j.body))]
      const chest = [hip[0] + up[0] * TORSO, hip[1] + up[1] * TORSO]
      const shoulder = [hip[0] + up[0] * (TORSO - 2.5), hip[1] + up[1] * (TORSO - 2.5)]
      const hd = [Math.sin(rad(j.body + j.head)), -Math.cos(rad(j.body + j.head))]
      const head = [chest[0] + hd[0] * (NECK + HEAD_R), chest[1] + hd[1] * (NECK + HEAD_R)]
      const neck = [chest[0] + hd[0] * NECK, chest[1] + hd[1] * NECK]
      const arm = (a, k) => {
        const d1 = dir(a)
        const elbow = [shoulder[0] + d1[0] * UPPER, shoulder[1] + d1[1] * UPPER]
        const d2 = dir(a + k)
        return [elbow, [elbow[0] + d2[0] * FORE, elbow[1] + d2[1] * FORE], a + k]
      }
      const [kneeL, footL] = leg(j.legL, j.kneeL)
      const [kneeR, footR] = leg(j.legR, j.kneeR)
      const [elbowL, handL, foreL] = arm(j.armL, j.elbowL)
      const [elbowR, handR, foreR] = arm(j.armR, j.elbowR)
      const P = { hip, chest, shoulder, neck, head, kneeL, footL, kneeR, footR, elbowL, handL, elbowR, handR }
      // 整个人绕髋部旋转（摔倒 / 躺下）
      if (j.rot) {
        const c = Math.cos(rad(j.rot))
        const s = Math.sin(rad(j.rot))
        for (const k in P) {
          const dx = P[k][0] - hip[0]
          const dy = P[k][1] - hip[1]
          P[k] = [hip[0] + dx * c - dy * s, hip[1] + dx * s + dy * c]
        }
      }
      // 贴地：最低的点（脚 / 膝盖 / 手 / 头的下沿）落在地面上，再抬 lift
      const low = Math.max(P.footL[1], P.footR[1], P.kneeL[1], P.kneeR[1], j.rot ? Math.max(P.handL[1], P.handR[1], P.head[1] + HEAD_R) : -Infinity)
      const dy = -low - (j.lift || 0)
      for (const k in P) P[k] = [P[k][0] + (j.x || 0), P[k][1] + dy]
      P.foreL = foreL + (j.rot || 0)
      P.foreR = foreR + (j.rot || 0)
      return P
    }

    render(t) {
      if (this.fig) {
        const P = this._jointsFig()
        this._renderFig(P, t)
        return this._place(P)
      }
      const P = this.joints()
      const j = this.j
      const pl = (...pts) => 'M' + pts.map((p) => `${f2(p[0])} ${f2(p[1])}`).join(' L')
      const foot = (knee, f) => {
        if (!this.o.feet) return pl(knee, f)
        return pl(knee, f, [f[0] + 5.5, f[1]])
      }
      this.parts.legL.setAttribute('d', 'M' + `${f2(P.hip[0])} ${f2(P.hip[1])} L` + foot(P.kneeL, P.footL).slice(1))
      this.parts.legR.setAttribute('d', 'M' + `${f2(P.hip[0])} ${f2(P.hip[1])} L` + foot(P.kneeR, P.footR).slice(1))
      this.parts.armL.setAttribute('d', pl(P.shoulder, P.elbowL, P.handL))
      this.parts.armR.setAttribute('d', pl(P.shoulder, P.elbowR, P.handR))
      this.parts.spine.setAttribute('d', pl(P.hip, P.neck))
      this.headG.setAttribute('transform', `translate(${f2(P.head[0])} ${f2(P.head[1])}) rotate(${f2((j.body || 0) + (j.head || 0) + (j.rot || 0))})`)
      // 眼睛朝向 + 眨眼（每 3.4 秒眨一次，按时间算）
      const look = Math.max(-1, Math.min(1, j.look || 0)) * 2.4
      this.faceG.setAttribute('transform', `translate(${f2(look)} 0)`)
      if (this.o.blink && this.eyes.length) {
        const ph = (t + this.id * 0.9) % 3.4
        const closed = ph > 3.25
        for (const e of this.eyes) e.setAttribute('transform', closed ? `translate(0 ${e.getAttribute('cy')}) scale(1 0.15) translate(0 ${-e.getAttribute('cy')})` : '')
      }
      // 说话：嘴一张一合（每秒 7 次）
      const talking = this.talk.some(([a, b]) => t >= a && t <= b)
      const open = talking && Math.floor(t * 7) % 2 === 0
      this.mouthOpen.setAttribute('visibility', open ? 'visible' : 'hidden')
      for (const m of this.mouths) m.setAttribute('visibility', open ? 'hidden' : 'visible')
      // 手里的东西
      for (const p of this.props) {
        const h = p.side === 'L' ? P.handL : P.handR
        // follow：元素自己的 +y 方向对齐小臂（从肘指向手）
        const a = p.side === 'L' ? P.foreL : P.foreR
        // 默认不跟着转身镜像（牌子上的字不会反过来）；mirror: true 才跟着翻
        const sx = (p.mirror ? 1 : this.facing < 0 ? -1 : 1) / this.u
        p.el.setAttribute('transform', `translate(${f2(h[0])} ${f2(h[1])}) rotate(${f2((p.follow ? -a : 0) + p.rot)}) scale(${sx.toFixed(4)} ${(1 / this.u).toFixed(4)})`)
      }
      this.root.setAttribute('transform', `translate(${f2(this.x)} ${f2(this.y)}) scale(${f2(this.facing * this.u)} ${f2(this.u)})`)
      // 气泡跟着头
      const hx = this.x + P.head[0] * this.u * this.facing
      const hy = this.y + P.head[1] * this.u
      for (const b of this.bubbles) b.place(hx, hy)
      this.headPx = [hx, hy]
    }

    /** 卡通人：手里的东西、整个人的位置、气泡（火柴人的 render 里是同一段，只是手的握点在手心） */
    _place(P) {
      for (const p of this.props) {
        const h = p.side === 'L' ? P.gripL : P.gripR
        const a = p.side === 'L' ? P.foreL : P.foreR
        const sx = (p.mirror ? 1 : this.facing < 0 ? -1 : 1) / this.u
        p.el.setAttribute('transform', `translate(${f2(h[0])} ${f2(h[1])}) rotate(${f2((p.follow ? -a : 0) + p.rot)}) scale(${sx.toFixed(4)} ${(1 / this.u).toFixed(4)})`)
      }
      this.root.setAttribute('transform', `translate(${f2(this.x)} ${f2(this.y)}) scale(${f2(this.facing * this.u)} ${f2(this.u)})`)
      const hx = this.x + P.head[0] * this.u * this.facing
      const hy = this.y + P.head[1] * this.u
      for (const b of this.bubbles) b.place(hx, hy)
      this.headPx = [hx, hy]
    }

    set(values) {
      Object.assign(this.j, values)
      return this
    }

    /** 姿势名 → 关节表（卡通人在火柴人姿势上叠一层站姿 / 手位修正） */
    _poseOf(p) {
      if (!this.fig) return poseOf(p)
      if (typeof p !== 'string') return Object.assign({}, BASE, FIG_BASE, p || {})
      return Object.assign({}, BASE, FIG_BASE, POSES[p] || {}, FIG_POSES[p] || {})
    }

    /** 换姿势：name 或关节对象 */
    pose(tl, p, opts) {
      const o = Object.assign({ at: 0, duration: 0.45, ease: 'power2.inOut' }, opts)
      const target = typeof p === 'string' ? this._poseOf(p) : Object.assign({}, p)
      delete target.x
      if (typeof p === 'string' && !POSES[p]) throw new Error(`MGKit.stickman：没有姿势「${p}」。有：${Object.keys(POSES).join(' / ')}`)
      tl.to(this.j, Object.assign({ duration: o.duration, ease: o.ease, immediateRender: false }, target), o.at)
      return o.at + o.duration
    }

    face(tl, name, opts) {
      const o = Object.assign({ at: 0 }, opts)
      if (!FACES[name]) throw new Error(`MGKit.stickman：没有表情「${name}」。有：${Object.keys(FACES).join(' / ')}`)
      tl.call(() => this._face(name), null, o.at)
      return o.at
    }

    /** 换装（只对卡通人）：patch 是部件 { top: 'suit', hat: 'none', colors: { top: '#…' } }，也可以给 role 整套换 */
    outfit(tl, patch, opts) {
      if (!this.fig) throw new Error('MGKit.stickman.outfit：只有卡通人（create 时给 role 或部件）能换装')
      const o = Object.assign({ at: 0 }, opts)
      const prev = this.look
      const merged = Object.assign({}, prev, patch || {}, { colors: Object.assign({}, prev.colors, (patch && patch.colors) || {}) })
      if (patch && patch.role) Object.assign(merged, resolveLook({ role: patch.role }), patch, { role: patch.role })
      delete merged.role
      const next = resolveLook(merged)
      if (patch && patch.role) next.role = resolveLook({ role: patch.role }).role
      if (next.build !== prev.build) throw new Error('MGKit.stickman.outfit：体型 build 换不了（骨架长度不同），要换体型就另建一个人')
      const swap = (look) => {
        if (this.look === look) return
        this.look = look
        this._buildFig()
        this._face(this.faceName)
        this.render(MG.time || 0)
      }
      tl.call(() => swap(next), null, o.at)
      // 往回拖到换装之前：换回原来那套
      tl.call(() => swap(prev), null, Math.max(0, o.at - 0.001))
      return o.at
    }

    wave(tl, opts) {
      const o = Object.assign({ at: 0, times: 3, side: 'R', speed: 0.17 }, opts)
      const arm = o.side === 'L' ? 'armL' : 'armR'
      const elbow = o.side === 'L' ? 'elbowL' : 'elbowR'
      const s = o.side === 'L' ? -1 : 1
      tl.to(this.j, { [arm]: 125 * s, [elbow]: 20 * s, duration: 0.3, ease: 'back.out(1.6)', immediateRender: false }, o.at)
      tl.to(this.j, { [elbow]: 60 * s, duration: o.speed, ease: 'sine.inOut', yoyo: true, repeat: o.times * 2 - 1, immediateRender: false }, o.at + 0.3)
      return o.at + 0.3 + o.speed * o.times * 2
    }

    nod(tl, opts) {
      const o = Object.assign({ at: 0, times: 2 }, opts)
      tl.to(this.j, { head: '+=14', duration: 0.14, ease: 'sine.inOut', yoyo: true, repeat: o.times * 2 - 1, immediateRender: false }, o.at)
      return o.at + 0.28 * o.times
    }

    shake(tl, opts) {
      const o = Object.assign({ at: 0, times: 3 }, opts)
      tl.to(this.j, { look: 1, duration: 0.1, ease: 'sine.inOut', immediateRender: false }, o.at)
      tl.to(this.j, { look: -1, duration: 0.16, ease: 'sine.inOut', yoyo: true, repeat: o.times * 2 - 1, immediateRender: false }, o.at + 0.1)
      tl.to(this.j, { look: 0, duration: 0.1, immediateRender: false }, o.at + 0.1 + 0.32 * o.times)
      return o.at + 0.2 + 0.32 * o.times
    }

    /** 转身：-1 朝左 / 1 朝右（快速压扁翻过来） */
    turn(tl, facing, opts) {
      const o = Object.assign({ at: 0, duration: 0.24 }, opts)
      const f = facing < 0 ? -1 : 1
      this.plan.facing = f
      const proxy = { k: 0 }
      let from = null
      tl.to(proxy, {
        k: 1,
        duration: o.duration,
        ease: 'power1.inOut',
        immediateRender: false,
        onStart: () => {
          from = this.facing
        },
        onUpdate: () => {
          if (from === null) from = this.facing
          this.facing = from + (f - from) * proxy.k
          if (Math.abs(this.facing) < 0.05) this.facing = this.facing < 0 ? -0.05 : 0.05
        }
      }, o.at)
      return o.at + o.duration
    }

    moveTo(tl, x, y, opts) {
      const o = Object.assign({ at: 0, duration: 1, ease: 'power2.inOut' }, opts)
      this.plan.x = x
      if (y !== undefined && y !== null) this.plan.y = y
      tl.to(this, { x, y: y ?? this.plan.y, duration: o.duration, ease: o.ease, immediateRender: false }, o.at)
      return o.at + o.duration
    }

    /** 走（或跑）到 x：按步幅算相位，腿 / 手臂 / 身体一起动，开头结尾平滑过渡 */
    walk(tl, opts) {
      return this._gait(tl, Object.assign({ run: false }, opts))
    }
    run(tl, opts) {
      return this._gait(tl, Object.assign({ run: true }, opts))
    }
    _gait(tl, opts) {
      const o = Object.assign({ at: 0, duration: 2, to: null, by: null, ease: 'none', run: false, turn: true }, opts)
      const x0 = this.plan.x
      const x1 = o.to !== null ? o.to : x0 + (o.by || 300)
      this.plan.x = x1
      const dist = Math.abs(x1 - x0) / this.u
      const f = x1 >= x0 ? 1 : -1
      const A = o.run ? 42 : 27
      // 卡通人腿短（32 对 48）：步幅按腿长缩
      const stride = (o.run ? 150 : 90) * (this.fig ? (this.dim.thigh + this.dim.shin) / 48 : 1)
      const cycles = dist / stride
      const proxy = { k: 0 }
      let base = null
      const env = (t) => Math.min(1, t / 0.18, (o.duration - t) / 0.22)
      const start = () => {
        base = Object.assign({}, this.j)
        if (o.turn) this.facing = f
      }
      tl.to(proxy, {
        k: 1,
        duration: o.duration,
        ease: 'none',
        immediateRender: false,
        onStart: start,
        onUpdate: () => {
          if (!base) start()
          const t = proxy.k * o.duration
          const pos = G().parseEase(o.ease)(proxy.k)
          this.x = x0 + (x1 - x0) * pos
          const ph = pos * cycles * Math.PI * 2
          const e = Math.max(0, env(t))
          const legs = (p) => {
            const th = A * Math.sin(p)
            // 往前摆的那条腿弯膝盖（抬脚），着地的那条基本伸直
            const swing = Math.max(0, Math.cos(p))
            const knee = -(o.run ? 12 + 95 * swing : 4 + 48 * swing)
            return [th, knee]
          }
          const [lr, kr] = legs(ph)
          const [ll, kl] = legs(ph + Math.PI)
          const cyc = {
            legR: lr,
            kneeR: kr,
            legL: ll,
            kneeL: kl,
            armR: -(o.run ? 50 : 24) * Math.sin(ph) + (o.run ? 10 : 0),
            elbowR: o.run ? 95 : 18,
            armL: -(o.run ? 50 : 24) * Math.sin(ph + Math.PI) + (o.run ? 10 : 0),
            elbowL: o.run ? 95 : 18,
            body: o.run ? 14 : 4,
            head: o.run ? -6 : 0,
            look: 0.7,
            lift: o.run ? Math.max(0, Math.sin(ph * 2)) * 5 : 0
          }
          // 卡通人走路转成半侧身（身体变窄、两腿并拢、远侧胳膊到身后、脸朝前进方向），停下转回正面
          if (this.fig) cyc.side = 1
          for (const k in cyc) this.j[k] = base[k] + (cyc[k] - base[k]) * e
        },
        onComplete: () => {
          if (base) for (const k of ['legR', 'kneeR', 'legL', 'kneeL', 'armR', 'elbowR', 'armL', 'elbowL', 'body', 'head', 'look', 'lift']) this.j[k] = base[k]
          if (base && this.fig) this.j.side = base.side || 0
        }
      }, o.at)
      this.plan.facing = f
      return o.at + o.duration
    }

    jump(tl, opts) {
      const o = Object.assign({ at: 0, height: 60, air: 0.5 }, opts)
      const h = o.height / this.u
      const t0 = o.at
      this.pose(tl, 'crouch', { at: t0, duration: 0.18, ease: 'power2.out' })
      tl.to(this.j, { lift: h, duration: o.air / 2, ease: 'power2.out', immediateRender: false }, t0 + 0.18)
      this.pose(tl, 'jump', { at: t0 + 0.18, duration: 0.16, ease: 'power2.out' })
      tl.to(this.j, { lift: 0, duration: o.air / 2, ease: 'power2.in', immediateRender: false }, t0 + 0.18 + o.air / 2)
      this.pose(tl, 'crouch', { at: t0 + 0.18 + o.air - 0.02, duration: 0.1, ease: 'power2.out' })
      this.pose(tl, 'stand', { at: t0 + 0.3 + o.air, duration: 0.25, ease: 'back.out(1.5)' })
      return t0 + 0.55 + o.air
    }

    /** 挂在手上的东西（SVG 元素，按像素画，原点 = 握住的点）；follow = 跟着小臂转 */
    hold(node, side, opts) {
      const o = Object.assign({ rot: 0, follow: false, mirror: false }, opts)
      const n = typeof node === 'string' ? document.querySelector(node) : node
      this.propG.appendChild(n)
      this.props.push({ el: n, side: side === 'L' ? 'L' : 'R', rot: o.rot, follow: o.follow, mirror: o.mirror })
      this.render(MG.time || 0)
      return n
    }

    _bubble(text, opts, think) {
      const o = Object.assign({ size: Math.max(24, this.o.size * 0.11), maxWidth: this.o.size * 1.5, side: null, color: '#1d1a17', fill: '#ffffff', stroke: this.o.color, font: this.o.font, weight: 700, dx: 0, dy: 0 }, opts)
      const g = el('g', { class: 'mg-stickman-bubble', opacity: 0 }, this.svg)
      // 量字宽，按 maxWidth 折行
      const ctx = document.createElement('canvas').getContext('2d')
      ctx.font = `${o.weight} ${o.size}px ${o.font}`
      const lines = []
      let cur = ''
      for (const ch of [...String(text)]) {
        if (ch === '\n') {
          lines.push(cur)
          cur = ''
          continue
        }
        if (ctx.measureText(cur + ch).width > o.maxWidth && cur) {
          lines.push(cur)
          cur = ch
        } else cur += ch
      }
      if (cur) lines.push(cur)
      const tw = Math.max(...lines.map((l) => ctx.measureText(l).width))
      const pad = o.size * 0.7
      const w = tw + pad * 2
      const lh = o.size * 1.3
      const h = lines.length * lh + pad * 1.2
      const body = el('path', { fill: o.fill, stroke: o.stroke, 'stroke-width': Math.max(2.5, this.sw * this.u * 0.8), 'stroke-linejoin': 'round' }, g)
      const texts = lines.map((l, i) => {
        const t = el('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': o.size, 'font-weight': o.weight, 'font-family': o.font, fill: o.color }, g)
        t.textContent = l
        t.__dy = (i - (lines.length - 1) / 2) * lh
        return t
      })
      const r = Math.min(h / 2, o.size * 0.9)
      const bubble = {
        g,
        place: (hx, hy) => {
          const side = o.side || (this.facing >= 0 ? 1 : -1)
          // 卡通人头大：气泡放在头顶斜上方，尾巴尖落在头的轮廓上（不戳进脸 / 头发里）
          const hr = this.fig ? this.dim.headR * this.u : 0
          const cx = this.fig ? hx + side * (w / 2 + hr * 1.0) + o.dx : hx + side * (w / 2 + this.o.size * 0.06) + o.dx
          const cy = this.fig ? hy - hr * 0.95 - h / 2 + o.dy : hy - this.o.size * 0.16 - h / 2 - this.o.size * 0.06 + o.dy
          const x = cx - w / 2
          const y = cy - h / 2
          const tx = this.fig ? hx + side * hr * 0.8 : hx + side * this.o.size * 0.05
          const ty = this.fig ? hy - hr * 0.6 : hy - this.o.size * 0.08
          let d
          if (think) {
            d = `M${x + r} ${y} H${x + w - r} A${r} ${r} 0 0 1 ${x + w} ${y + r} V${y + h - r} A${r} ${r} 0 0 1 ${x + w - r} ${y + h} H${x + r} A${r} ${r} 0 0 1 ${x} ${y + h - r} V${y + r} A${r} ${r} 0 0 1 ${x + r} ${y} Z`
            const k1 = [cx + (tx - cx) * 0.55, y + h + (ty - y - h) * 0.35]
            const k2 = [cx + (tx - cx) * 0.8, y + h + (ty - y - h) * 0.7]
            const c1 = o.size * 0.28
            const c2 = o.size * 0.17
            d += ` M${k1[0] + c1} ${k1[1]} A${c1} ${c1} 0 1 0 ${k1[0] - c1} ${k1[1]} A${c1} ${c1} 0 1 0 ${k1[0] + c1} ${k1[1]} Z`
            d += ` M${k2[0] + c2} ${k2[1]} A${c2} ${c2} 0 1 0 ${k2[0] - c2} ${k2[1]} A${c2} ${c2} 0 1 0 ${k2[0] + c2} ${k2[1]} Z`
          } else {
            // 尾巴从底边靠近角色的一侧伸向嘴
            const bx = Math.max(x + r + 6, Math.min(x + w - r - 6, cx - side * w * 0.22))
            const tw2 = Math.min(o.size * 0.9, w * 0.2)
            const a = side > 0 ? bx : bx
            d = `M${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${a + tw2 / 2} L${tx} ${ty} L${a - tw2 / 2} ${y + h} H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${y + r} Q${x} ${y} ${x + r} ${y} Z`
          }
          body.setAttribute('d', d)
          for (const t of texts) {
            t.setAttribute('x', f2(cx))
            t.setAttribute('y', f2(cy + t.__dy))
          }
          g.__origin = `${f2(tx)} ${f2(ty)}`
        }
      }
      this.bubbles.push(bubble)
      this.render(0)
      return { bubble, texts, g }
    }

    /** 说话：气泡弹出 + 嘴一张一合；type = true 逐字打出来 */
    say(tl, text, opts) {
      const o = Object.assign({ at: 0, duration: 2, type: true, talk: true }, opts)
      const { g, texts } = this._bubble(text, o, false)
      this._showBubble(tl, g, texts, o)
      if (o.talk) this.talk.push([o.at + 0.1, o.at + Math.min(o.duration - 0.2, 0.25 + [...String(text)].length * 0.09)])
      return o.at + o.duration
    }
    think(tl, text, opts) {
      const o = Object.assign({ at: 0, duration: 2, type: false }, opts)
      const { g, texts } = this._bubble(text, o, true)
      this._showBubble(tl, g, texts, o)
      return o.at + o.duration
    }
    _showBubble(tl, g, texts, o) {
      const full = texts.map((t) => t.textContent)
      const proxy = { k: 0, n: 0 }
      tl.to(proxy, {
        k: 1,
        duration: 0.32,
        ease: 'back.out(2)',
        immediateRender: false,
        onUpdate: () => {
          // 从尾巴尖（嘴边）弹出来
          const k = Math.max(0.01, proxy.k)
          const [ox, oy] = (g.__origin || '0 0').split(' ').map(Number)
          g.setAttribute('opacity', Math.min(1, proxy.k * 1.4).toFixed(3))
          g.setAttribute('transform', `translate(${ox} ${oy}) scale(${k.toFixed(3)}) translate(${-ox} ${-oy})`)
        }
      }, o.at)
      if (o.type) {
        const total = full.reduce((a, s) => a + [...s].length, 0)
        const dur = Math.min(o.duration * 0.6, total * 0.06)
        texts.forEach((t) => (t.textContent = ''))
        tl.to(proxy, {
          n: total,
          duration: dur,
          ease: 'none',
          immediateRender: false,
          onUpdate: () => {
            let left = Math.round(proxy.n)
            texts.forEach((t, i) => {
              const chars = [...full[i]]
              const take = Math.max(0, Math.min(chars.length, left))
              t.textContent = chars.slice(0, take).join('')
              left -= chars.length
            })
          }
        }, o.at + 0.12)
      }
      tl.to(g, { attr: { opacity: 0 }, duration: 0.2, ease: 'power1.in', immediateRender: false }, o.at + o.duration - 0.2)
    }
  }

  K.stickman = {
    create: (target, opts) => new Stickman(target, opts),
    poses: POSES,
    faces: Object.keys(FACES),
    roles: Object.keys(ROLES),
    parts: PARTS,
    Stickman
  }
})()
