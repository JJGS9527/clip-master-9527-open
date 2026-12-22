/**
 * 排版 · 口播出镜 P46（「排版参考1/排版2/16款社交媒体短视频模板合集.png」：16 款社交媒体风口播封面，米白 / 深色 / 天空蓝几套）。
 * 每格左上的「NN/16」是模板编号，不画；c02 右上的「● REC」是设计，照画。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p46/cNN.png，kb/boxes.json 量的框），量法见 talkKit.ts。
 * 这 16 张都是 2:3，比 9:16 宽：9:16 里版面宽 = 画面宽，多出来的高按 gy 插在版面上下（照片贴版面上边的那款插在照片下面）；
 * 横屏 / 方屏版面高 = 画面高，横向按 fx 拉开位置，还多的宽插在版面两边（整屏口播的 c08 插在手写字和右边滑杆之间）。
 * 没有人物的几款（c04 三条风景带、c11 三步早晨、c14 胶片三帧）第 0 格 = 主画面轨道。
 */
import { TAU, clamp, rgba } from '../stickerPack/kit'
import { type Pt, brushBlock, dHeart, dSmile, line, tape } from './els'
import { HEI, type BM, type G, type O, ap, bc, bcircle, blurBack, bpoly, cellBox, cellRing, fillIco, glyph, host, listOf, mod, pcol, pnum, pop, rise, slideIn, slot, talk } from './talkKit'
import { bellSolid, block, bulbSolid, desatLeft, dot, face, hand, handArrow, handRows, inkLine, paperBg, paperMat, penPath, playTri, roughPoly, rowsText, sheet, slant, taper, tick, tilt, whiteCard } from './talk6'

const WHITE = '#FFFFFF'
/** 手写字 / 小字：深藏青 */
const NAVY = '#1F2A44'
/** 压在照片上的白字落影 */
const SHD = 'rgba(0,0,0,0.38)'
/** 手写细笔（楷体常规字重，只补很薄一圈描边） */
const THIN = { bold: 0.01, weight: 400 }

/** 文案按行拆（最多 n 行） */
const rowsOf = (s: string, n = 3): string[] =>
  s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, n)

/** 一处柔光（铺满画面的径向渐变）：rx, ry 参考像素，rr 半径参考像素 */
function glow(o: O, B: BM, rx: number, ry: number, rr: number, col: string, a: number): void {
  const c = o.c
  const [x, y] = B.p(rx, ry)
  const gr = c.createRadialGradient(x, y, 0, x, y, B.d(rr))
  gr.addColorStop(0, rgba(col, a))
  gr.addColorStop(1, rgba(col, 0))
  c.save()
  c.fillStyle = gr
  c.fillRect(0, 0, o.w, o.h)
  c.restore()
}

/** 折线（尖角不磨圆，按 k 淡入）：pts 像素，lw 线宽像素 */
function polyLine(g: G, pts: Pt[], col: string, k: number, lw: number): void {
  if (k <= 0 || pts.length < 2) return
  const c = g.c
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  c.beginPath()
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.strokeStyle = col
  c.lineWidth = lw
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.stroke()
  c.restore()
}

/**
 * 横屏 / 方屏里整体平移的一组：锚点 ax（参考 x）照旧按 B.x 落位，别的点相对锚点按 B.d 偏移（fx 拉开时这一组不散开）。
 * 这几款版面比 9:16 矮，9:16 里 B.x 是纯比例换算，和直接写 B.x 一样
 */
function near(B: BM, ax: number): BM {
  const x = (rx: number): number => B.x(ax) + B.d(rx - ax)
  return { ...B, x, p: (rx, ry) => [x(rx), B.y(ry)] }
}

/** 空心小方框（勾选框）：中心 x, y，s = 半边长（像素） */
function boxMark(g: G, x: number, y: number, s: number, col: string, lw: number, checked = true): void {
  block(g, x - s, y - s, s * 2, s * 2, s * 0.3, 'rgba(0,0,0,0)', col, lw)
  if (checked) tick(g, x + s * 0.1, y - s * 0.05, s * 0.72, col, lw * 1.15)
}

/** 游戏手柄线稿：中心 x, y，s = 半宽（像素） */
function padLine(g: G, x: number, y: number, s: number, col: string, lw: number): void {
  const c = g.c
  c.save()
  c.strokeStyle = col
  c.lineWidth = lw
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(x - s * 0.55, y - s * 0.45)
  c.lineTo(x + s * 0.55, y - s * 0.45)
  c.quadraticCurveTo(x + s * 1.05, y - s * 0.45, x + s * 1.05, y + s * 0.15)
  c.quadraticCurveTo(x + s * 1.1, y + s * 0.72, x + s * 0.75, y + s * 0.72)
  c.quadraticCurveTo(x + s * 0.5, y + s * 0.72, x + s * 0.35, y + s * 0.35)
  c.lineTo(x - s * 0.35, y + s * 0.35)
  c.quadraticCurveTo(x - s * 0.5, y + s * 0.72, x - s * 0.75, y + s * 0.72)
  c.quadraticCurveTo(x - s * 1.1, y + s * 0.72, x - s * 1.05, y + s * 0.15)
  c.quadraticCurveTo(x - s * 1.05, y - s * 0.45, x - s * 0.55, y - s * 0.45)
  c.closePath()
  c.moveTo(x - s * 0.66, y - s * 0.05)
  c.lineTo(x - s * 0.3, y - s * 0.05)
  c.moveTo(x - s * 0.48, y - s * 0.23)
  c.lineTo(x - s * 0.48, y + s * 0.13)
  c.stroke()
  c.fillStyle = col
  for (const [bx, by] of [
    [0.42, -0.14],
    [0.62, 0.04]
  ]) {
    c.beginPath()
    c.arc(x + bx * s, y + by * s, s * 0.08, 0, TAU)
    c.fill()
  }
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 01 米白：蛋形口播 + 左上小心 + 竖点线 + 斜贴撕纸白卡手写三行（第三行黄色笔刷底）+ 右侧三个深色圆图标 + 小箭头 + 底部小字（c01，514 × 796）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p46-oval-tips',
  name: '蛋形主画面·手写分享小技巧·三项图标',
  board: {
    W: 514,
    H: 796,
    fx: 1.25,
    gx: [[-1, 1], [515, 1]],
    gy: [[-1, 1], [797, 1]],
    // 横屏 / 方屏：位置横向拉开到 1.75 倍（白卡往左、三项图标往右走，蛋形人像不变；小心点线 / 笔画跟着蛋形，卡上的字跟着白卡整体平移）
    wide: { fx: 1.75 }
  },
  texts: [
    ['hand', '手写三行（第三行黄底）', '今天想和大家\n分享一个\n实用的小技巧'],
    ['icons', '图标项（用 / 分隔）', '实用/高效/必看'],
    ['foot', '底部小字', '让生活更简单']
  ],
  // 蛋形：格子框 = 露在画里的那块，椭圆走遮罩（下沿压在白卡底下）
  cells: [{ ...bc(60, 58, 412, 384, face()), oval: [266, 250, 206, 192] }],
  under: (o) => paperBg(o, '#F5F4F0', '#F3EBDF'),
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', '#26292F')
    // 横屏里整体平移的两组：E 跟着蛋形（圆心 x 266），C 跟着白卡（中心 x 160）
    const E = near(B, 266)
    const C = near(B, 160)
    mod(o, 'mat', '蛋形奶白边', () => cellRing(o, g, 0, pcol(o, 'matCol', '奶白边颜色', '#FBF8F2'), B.k(9), ap(o, 0, 0.4), 'rgba(90,70,50,0.12)', B.k(14)))
    mod(o, 'mark', '小心 + 点线', () => {
      const k = ap(o, 0.1, 0.5)
      if (k <= 0) return
      fillIco(g, 'heart', E.x(50), B.y(108), B.k(10), ink)
      for (let y = 126; y < 126 + 86 * k; y += 9) dot(g, E.x(50), B.y(y), B.d(1.6), ink)
    })
    mod(o, 'scribble', '黑色笔画', () => penPath(g, [E.p(452, 302), E.p(472, 318), E.p(446, 350), E.p(466, 346), E.p(432, 396)], ink, ap(o, 0.6, 0.5), B.d(2.4)))
    // 白卡右上角两小笔（太小，不做元件）
    penPath(g, [C.p(286, 452), C.p(296, 456)], ink, ap(o, 0.6, 0.5), B.d(2.4))
    penPath(g, [C.p(262, 484), C.p(276, 480)], ink, ap(o, 0.6, 0.5), B.d(2.4))
    mod(o, 'card', '撕纸白卡', () =>
      rise(g, ap(o, 0.15, 0.5), B.d(24), () => sheet(g, ...B.p(160, 530), B.d(272), B.d(250), -3, pcol(o, 'cardCol', '白卡颜色', '#FEFEFD'), B.d(1.4), 4))
    )
    mod(o, 'hand', '手写三行', () => {
      const k = ap(o, 0.3, 0.9)
      if (k <= 0) return
      const rows = rowsOf(t('hand'))
      // 第三行底下一块黄色笔刷 + 一笔黄色下划线
      const yel = pcol(o, 'yelCol', '黄色', '#F9DA5A')
      const k3 = clamp(k * 3 - 1.6, 0, 1)
      const [hx, hy] = C.p(185, 574)
      tilt(g, hx, hy, -7, () => brushBlock(g, -B.d(135), -B.d(23), B.d(270), B.d(46), rgba(yel, 0.85), k3, 3))
      taper(g, [C.p(60, 632), C.p(165, 620), C.p(270, 600)], yel, B.d(6), clamp(k * 3 - 2, 0, 1), 0.4, 0.2)
      // 这款参考是偏粗的记号笔字
      handRows(g, C, rows.join('\n'), [[150, 450], [150, 497], [186, 568]], [35, 34, 42], [-10, -8, -8], ink, k, { bold: 0.03, weight: 400 })
    })
    mod(o, 'icons', '三项图标', () =>
      listOf(t('icons'))
        .slice(0, 3)
        .forEach((s, i) => {
          const k = ap(o, 0.4 + i * 0.12, 0.4)
          const x = B.x(397)
          const y = B.y(503 + 82.5 * i)
          pop(g, k, x, y, () => {
            dot(g, x, y, B.d(31), 'rgba(255,255,255,0.55)')
            dot(g, x, y, B.d(20), pcol(o, 'iconCol', '图标底色', '#26292F'))
            if (i === 0) bulbSolid(g, x, y + B.d(1), B.d(8.5), WHITE)
            else if (i === 1) tick(g, x, y + B.d(1), B.d(8), WHITE, B.d(3.2))
            else fillIco(g, 'heart', x, y + B.d(0.5), B.k(10), WHITE)
          })
          line(g, s, x + B.d(38), y, HEI(B.k(21), ink, 600, { align: 'left', maxW: B.d(70) }), k)
        })
    )
    mod(o, 'arrow', '小箭头', () => {
      const A = near(B, 280)
      handArrow(g, [A.p(280, 718), A.p(302, 700), A.p(322, 684)], ink, B.d(2.4), ap(o, 0.8, 0.4))
    })
    mod(o, 'foot', '底部小字', () => line(g, t('foot'), B.x(38), B.y(739), HEI(B.k(19), pcol(o, 'footInk', '小字颜色', '#4D5159'), 500, { align: 'left', maxW: B.d(200) }), ap(o, 0.7, 0.4)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 深色：右上「● REC」+ 大圆角口播（左下两行白字幕 + 黄色下划线）+ 一排三张图 + 底部播放进度条（c02，498 × 796）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p46-rec-thumbs-player',
  name: '深色·REC·字幕·三图·播放进度条',
  board: { W: 498, H: 796, fx: 1.25, gx: [[-1, 1], [499, 1]], gy: [[-1, 1], [797, 1]] },
  texts: [
    ['rec', '录制标', 'REC'],
    ['sub', '字幕', '其实，有些事\n真的没必要想太多。'],
    ['t0', '已播放', '00:12'],
    ['t1', '总时长', '00:48']
  ],
  rounds: [
    ['roundBig', '主画面圆角', 2.8],
    ['roundSub', '小图圆角', 2.6]
  ],
  cells: [
    bc(30, 98, 438, 397, face({ roundKey: 'roundBig' })),
    bc(30, 528, 137, 147, { roundKey: 'roundSub' }),
    bc(177, 528, 145, 147, { roundKey: 'roundSub' }),
    bc(332, 528, 136, 147, { roundKey: 'roundSub' })
  ],
  under: (o, _B, g) => {
    paperBg(o, '#141617', '#0C1013')
    for (const i of [1, 2, 3]) slot(o, g, i, true, 'image')
  },
  over: (o, t, g, B) => {
    const c = o.c
    mod(o, 'frames', '细边', () => [0, 1, 2, 3].forEach((i) => cellRing(o, g, i, 'rgba(255,255,255,0.6)', B.k(2), ap(o, 0, 0.4))))
    mod(o, 'rec', '录制标', () => {
      const k = ap(o, 0, 0.4)
      if (k <= 0) return
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.save()
      c.globalAlpha *= o.thumb ? 1 : 0.55 + 0.45 * Math.abs(Math.cos(o.t * Math.PI * 0.8))
      dot(g, B.x(398), B.y(47), B.d(8.5), pcol(o, 'recCol', '红点颜色', '#F21E16'))
      c.restore()
      line(g, t('rec'), B.x(413), B.y(47), HEI(B.k(23), WHITE, 600, { align: 'left' }))
      c.restore()
    })
    mod(o, 'sub', '字幕', () => {
      const k = ap(o, 0.2, 0.6)
      rowsText(g, rowsOf(t('sub'), 2), B.x(58), B.y(415), B.d(42), HEI(B.k(25), pcol(o, 'subInk', '字幕字色', WHITE), 500, { align: 'left', maxW: B.d(380), shadow: SHD }), k)
      taper(g, [B.p(242, 492), B.p(325, 486), B.p(405, 480)], pcol(o, 'yelCol', '下划线颜色', '#E8C21A'), B.d(5), clamp(k * 2 - 1, 0, 1), 0.3, 0.3)
    })
    mod(o, 'player', '播放进度条', () => {
      const k = ap(o, 0.4, 0.5)
      if (k <= 0) return
      const y = B.y(739)
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      playTri(g, B.x(48), y, B.d(13), WHITE)
      c.lineCap = 'round'
      c.lineWidth = B.d(3)
      c.strokeStyle = 'rgba(255,255,255,0.32)'
      c.beginPath()
      c.moveTo(B.x(148), y)
      c.lineTo(B.x(388), y)
      c.stroke()
      const xp = B.x(148) + (B.x(190) - B.x(148)) * k
      c.strokeStyle = WHITE
      c.beginPath()
      c.moveTo(B.x(148), y)
      c.lineTo(xp, y)
      c.stroke()
      dot(g, xp, y, B.d(5), WHITE)
      c.restore()
      const ts = HEI(B.k(20), WHITE, 500, { align: 'left' })
      line(g, t('t0'), B.x(88), y, ts, k)
      line(g, t('t1'), B.x(413), y, ts, k)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 天空蓝：白色手写两行 + 心 + 下划线 + 左侧白边人像 + 右列四张微斜白边图 + 左下四项勾选（c03，500 × 796）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p46-sky-collage-checks',
  name: '天空·手写喜欢的事·人像配四图·勾选',
  board: { W: 500, H: 796, fx: 1.25, gx: [[-1, 1], [501, 1]], gy: [[-1, 1], [797, 1]] },
  texts: [
    ['hand', '手写字', '把喜欢的事\n变成生活的一部分'],
    ['items', '勾选（用 / 分隔）', '旅行/美食/拍照/日常']
  ],
  rounds: [
    ['roundBig', '人像圆角', 2],
    ['roundSub', '小图圆角', 2]
  ],
  cells: [
    bc(25, 252, 272, 342, face({ roundKey: 'roundBig' })),
    bc(320, 168, 150, 125, { rotate: -2, roundKey: 'roundSub' }),
    bc(323, 308, 150, 120, { rotate: 1, roundKey: 'roundSub' }),
    bc(323, 442, 150, 118, { rotate: -1, roundKey: 'roundSub' }),
    bc(326, 570, 147, 165, { rotate: 1, roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    paperBg(o, '#9CC3EA', '#EEF4FB')
    mod(o, 'clouds', '云', () => {
      glow(o, B, 440, 180, 130, '#FFFFFF', 0.75)
      glow(o, B, 60, 560, 170, '#FFFFFF', 0.7)
      glow(o, B, 250, 720, 230, '#FFFFFF', 0.8)
      glow(o, B, 120, 40, 120, '#FFFFFF', 0.35)
    })
    for (const i of [1, 2, 3, 4]) slot(o, g, i, false, 'image')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'handInk', '手写字色', WHITE)
    const navy = pcol(o, 'ink', '勾选字色', '#25305A')
    mod(o, 'frames', '白边', () => [0, 1, 2, 3, 4].forEach((i) => cellRing(o, g, i, WHITE, B.k(i ? 4 : 5), ap(o, 0, 0.4), 'rgba(40,70,120,0.2)', B.k(10))))
    mod(o, 'hand', '手写字', () => handRows(g, B, t('hand'), [[137, 114], [218, 148]], 37, -9, ink, ap(o, 0, 0.9), { ...THIN, shadow: 'rgba(30,60,110,0.35)' }))
    mod(o, 'heart', '小心', () => dHeart(g, ...B.p(405, 80), B.k(12), ink, ap(o, 0.8, 0.5), false, 'hand'))
    mod(o, 'underline', '下划线', () => taper(g, [B.p(85, 212), B.p(180, 192), B.p(275, 160)], ink, B.d(3.6), ap(o, 0.8, 0.5), 0.5, 0.3))
    // 左上一笔小卷（太小，不做元件）
    penPath(g, [B.p(36, 48), B.p(30, 42), B.p(38, 38)], ink, ap(o, 0.8, 0.5), B.d(2))
    mod(o, 'items', '勾选四项', () =>
      listOf(t('items'))
        .slice(0, 4)
        .forEach((s, i) => {
          const k = ap(o, 0.4 + i * 0.1, 0.4)
          if (k <= 0) return
          const y = B.y(628 + 42.3 * i)
          slideIn(g, k, -B.d(16), () => {
            boxMark(g, B.x(46), y, B.d(10), navy, B.d(2.4))
            line(g, s, B.x(77), y, HEI(B.k(21), navy, 600, { align: 'left', maxW: B.d(120) }))
          })
        })
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 深色：三条斜切风景带（细白边，第 0 格 = 主画面）+ 白色手写标题 + 三个斜放描边标签 + 底部手写两行 + 箭头（c04，504 × 796）
// ═══════════════════════════════════════════════════════════════════

/** c04 一条风景带：左边上下沿 yt / yb，右边整体抬高 88（参考像素） */
const BAND = (yt: number, yb: number): Pt[] => [
  [22, yt],
  [490, yt - 88],
  [490, yb - 88],
  [22, yb]
]

talk({
  id: 'p46-slant-bands',
  name: '三条斜切风景带·手写去看更大的世界',
  board: { W: 504, H: 796, fx: 1.25, gx: [[-1, 1], [505, 1]], gy: [[-1, 1], [797, 1]] },
  texts: [
    ['title', '手写标题', '去看更大的世界'],
    ['tags', '标签（用 / 分隔）', '旅行/城市/生活'],
    ['hand', '底部手写', '不同的场景\n同样的热爱']
  ],
  rounds: [['roundBand', '风景带圆角', 2.6]],
  cells: [BAND(88, 300), BAND(318, 515), BAND(538, 730)].map((pts, i) => bpoly(pts, { roundKey: 'roundBand', roundPoly: true, anim: i ? 'fade' : 'none' })),
  under: (o, _B, g) => {
    paperBg(o, '#0A121A', '#09131B')
    for (const i of [1, 2]) slot(o, g, i, true, 'image')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'handInk', '手写字色', WHITE)
    const deg = (Math.atan2(-88, 468) * 180) / Math.PI
    mod(o, 'frames', '细边', () => [0, 1, 2].forEach((i) => cellRing(o, g, i, 'rgba(255,255,255,0.7)', B.k(1.8), ap(o, 0, 0.4))))
    mod(o, 'title', '手写标题', () => {
      const k = ap(o, 0.1, 0.8)
      handRows(g, B, t('title'), [[265, 90]], 33, -10, ink, k, { ...THIN, shadow: SHD })
      taper(g, [B.p(180, 142), B.p(275, 125), B.p(365, 100)], ink, B.d(3.4), clamp(k * 2 - 1, 0, 1), 0.5, 0.3)
    })
    mod(o, 'tags', '描边标签', () =>
      listOf(t('tags'))
        .slice(0, 3)
        .forEach((s, i) => {
          const k = ap(o, 0.3 + i * 0.12, 0.4)
          const [x, y] = B.p([435, 435, 437][i], [172, 383, 598][i])
          pop(g, k, x, y, () =>
            tilt(g, x, y, deg, () => {
              block(g, -B.d(36), -B.d(19), B.d(72), B.d(38), B.d(17), 'rgba(20,24,32,0.35)', 'rgba(255,255,255,0.9)', B.d(2))
              inkLine(g, s, 0, B.d(0.5), { ...hand(WHITE, THIN), size: B.k(22), align: 'center', maxW: B.d(60) })
            })
          )
        })
    )
    mod(o, 'hand', '底部手写', () => {
      const k = ap(o, 0.5, 0.8)
      handRows(g, B, t('hand'), [[297, 690], [328, 730]], 30, -10, ink, k, { ...THIN, shadow: SHD })
      const k2 = clamp(k * 2 - 1, 0, 1)
      taper(g, [B.p(270, 778), B.p(335, 765), B.p(395, 742)], ink, B.d(3.4), k2, 0.5, 0.3)
      handArrow(g, [B.p(395, 742), B.p(430, 712), B.p(458, 668)], ink, B.d(2.6), k2)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 米白：左上人像（右 / 下撕纸白边）+ 小贴纸 + 右侧蓝色笔刷「我的日常」+ 五个线稿图标列 + 手写两行 + 心 + 右下花影（c05，514 × 736）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p46-daily-icons',
  name: '人像·我的日常图标列·手写小确幸',
  // 人像贴版面上 / 左边：9:16 多出来的高全插在版面上面，人像格上边贴画面上边、跟着拉长（右边一列和手写整体往下挪）
  board: { W: 514, H: 736, fx: 1.25, gx: [[-1, 1], [515, 1]], gy: [[-1, 1]] },
  texts: [
    ['tag', '笔刷标题', '我的日常'],
    ['items', '图标项（用 / 分隔）', '喝咖啡/看书/拍照/听歌/放松'],
    ['hand', '手写字', '生活不只有工作\n还有很多小确幸']
  ],
  rounds: [['roundPic', '人像圆角', 0]],
  cells: [bc(0, 0, 290, 545, { anim: 'none', roundKey: 'roundPic' }, 'y', 't')],
  under: (o, B) => {
    paperBg(o, '#F8F6F2', '#F7F3EC')
    mod(o, 'flowers', '右下花影', () => {
      glow(o, B, 470, 600, 90, '#F2B266', 0.4)
      glow(o, B, 415, 690, 70, '#E9B35A', 0.32)
      glow(o, B, 495, 705, 90, '#59633F', 0.35)
      glow(o, B, 380, 735, 60, '#6E7A4A', 0.25)
    })
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', '#2B3040')
    mod(o, 'torn', '撕纸白边', () => {
      const k = ap(o, 0, 0.4)
      if (k <= 0) return
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.shadowColor = 'rgba(60,50,40,0.15)'
      c.shadowBlur = B.d(6)
      c.fillStyle = pcol(o, 'paperCol', '纸边颜色', '#FBFAF7')
      c.beginPath()
      roughPoly(c, [B.p(282, -4), B.p(297, -4), B.p(297, 552), B.p(282, 552)], B.d(2.2), B.d(7), 3)
      c.fill()
      c.beginPath()
      // 左端取 0（x < -1 会落到横屏左边那道缝外面去）
      roughPoly(c, [B.p(0, 536), B.p(297, 536), B.p(297, 553), B.p(0, 553)], B.d(2.2), B.d(7), 7)
      c.fill()
      c.restore()
    })
    mod(o, 'sticker', '小贴纸', () =>
      pop(g, ap(o, 0.5, 0.4), B.x(55), B.y(255), () => {
        dot(g, B.x(55), B.y(255), B.d(22), WHITE, ink, B.d(2))
        dSmile(g, ...B.p(55, 254), B.k(11), ink, 1)
      })
    )
    mod(o, 'tag', '蓝色笔刷标题', () => {
      const k = ap(o, 0.15, 0.5)
      if (k <= 0) return
      brushBlock(g, B.x(318), B.y(73), B.d(172), B.d(50), pcol(o, 'tagCol', '笔刷颜色', '#4292D4'), k, 6)
      inkLine(g, t('tag'), B.x(403), B.y(98), HEI(B.k(27), WHITE, 600, { align: 'center', maxW: B.d(150) }), clamp(k * 1.6 - 0.4, 0, 1))
    })
    mod(o, 'items', '图标列', () => {
      const kinds = ['cup', 'book', 'camera', 'music', 'smile'] as const
      listOf(t('items'))
        .slice(0, 5)
        .forEach((s, i) => {
          const k = ap(o, 0.25 + i * 0.08, 0.4)
          const y = B.y(182 + 76.3 * i)
          pop(g, k, B.x(348), y, () => glyph(g, kinds[i], B.x(348), y, B.k(15), ink, { lw: B.k(2.4) }))
          line(g, s, B.x(395), y, HEI(B.k(20), pcol(o, 'itemInk', '图标项字色', '#3A3F4C'), 500, { align: 'left', maxW: B.d(100) }), k)
        })
    })
    mod(o, 'hand', '手写字', () => {
      const k = ap(o, 0.5, 0.8)
      handRows(g, B, t('hand'), [[140, 590], [172, 632]], 27, -6, ink, k, THIN)
      const k2 = clamp(k * 2 - 1, 0, 1)
      dHeart(g, ...B.p(303, 610), B.k(12), ink, k2, false, 'hand')
      taper(g, [B.p(135, 668), B.p(200, 662), B.p(265, 650)], ink, B.d(3), k2, 0.5, 0.3)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 浅灰：两张斜放白边相片拼成一个人（左半黑白「过去」/ 右半彩色「现在」）+ 两个标签 + 弯箭头 + 左右两列对比清单 + 手写一句（c06，498 × 736）
// ═══════════════════════════════════════════════════════════════════

/** c06 左右两张相片（参考像素四边形：左上、右上、右下、左下），中缝在 x 252 */
const LEFT06: Pt[] = [
  [40, 88],
  [252, 70],
  [250, 418],
  [48, 436]
]
const RIGHT06: Pt[] = [
  [254, 42],
  [468, 52],
  [466, 392],
  [252, 380]
]

/** 近似横平竖直的四边形往外扩一圈 d（参考像素）：每个顶点按它在中心的哪一侧横竖各挪 d */
function grow(q: Pt[], d: number): Pt[] {
  const cx = q.reduce((s, p) => s + p[0], 0) / q.length
  const cy = q.reduce((s, p) => s + p[1], 0) / q.length
  return q.map(([x, y]): Pt => [x + Math.sign(x - cx) * d, y + Math.sign(y - cy) * d])
}

talk({
  id: 'p46-past-now-split',
  name: '过去的我 / 现在的我·半边黑白·对比清单',
  board: { W: 498, H: 736, fx: 1.25, gx: [[-1, 1], [499, 1]], gy: [[-1, 1], [737, 1]] },
  texts: [
    ['past', '左标签', '过去的我'],
    ['now', '右标签', '现在的我'],
    ['left', '左列（用 / 分隔）', '焦虑/迷茫/不自信/总是想太多'],
    ['right', '右列（用 / 分隔）', '更从容/更自信/更专注/学会享受生活'],
    ['hand', '手写字', '成长是一场和自己的和解']
  ],
  // 一路口播拼成两张相片：左半往左歪、右半往右歪（多边形格的外形 = 两块斜四边形拼起来，中缝在 x 252）
  cells: [bpoly([LEFT06[0], LEFT06[1], ...RIGHT06.slice(0, 3), RIGHT06[3], LEFT06[2], LEFT06[3]], face())],
  under: (o, B) => {
    paperBg(o, '#F0F0EF', '#F1F1F1')
    // 两张相片的白边：各自往外扩一圈，带一点毛边和落影
    const c = o.c
    const mat = (pts: Pt[], seed: number): void => {
      c.save()
      c.shadowColor = 'rgba(40,50,70,0.18)'
      c.shadowBlur = B.d(10)
      c.shadowOffsetY = B.d(3)
      c.beginPath()
      roughPoly(c, pts.map(([x, y]) => B.p(x, y)), B.d(1.2), B.d(6), seed)
      c.fillStyle = pcol(o, 'matCol', '相片白边颜色', WHITE)
      c.fill()
      c.restore()
    }
    mat(grow(LEFT06, 9), 3)
    mat(grow(RIGHT06, 9), 6)
  },
  over: (o, t, g, B) => {
    const c = o.c
    const navy = pcol(o, 'ink', '字色', '#25304A')
    mod(o, 'past', '左半去色', () => desatLeft(o, B, 0, 252, pnum(o, 'pastGray', '左半黑白程度', 1, 0, 1, 0.01) * ap(o, 0, 0.5)))
    mod(o, 'seam', '中缝', () => {
      const c = o.c
      c.save()
      c.strokeStyle = 'rgba(255,255,255,0.95)'
      c.lineWidth = B.d(4)
      c.beginPath()
      c.moveTo(...B.p(253, 44))
      c.lineTo(...B.p(251, 418))
      c.stroke()
      c.restore()
    })
    mod(o, 'labels', '两个标签', () => {
      const k = ap(o, 0.2, 0.45)
      const [ax, ay] = B.p(100, 392)
      pop(g, k, ax, ay, () =>
        tilt(g, ax, ay, -5, () => {
          block(g, -B.d(66), -B.d(22), B.d(132), B.d(44), B.d(6), pcol(o, 'pastCol', '左标签颜色', '#353940'))
          inkLine(g, t('past'), 0, B.d(1), HEI(B.k(23), WHITE, 600, { align: 'center', maxW: B.d(118) }))
        })
      )
      const [bx, by] = B.p(395, 395)
      pop(g, clamp(k * 1.2 - 0.1, 0, 1), bx, by, () =>
        tilt(g, bx, by, -5, () => {
          brushBlock(g, -B.d(70), -B.d(24), B.d(140), B.d(48), pcol(o, 'nowCol', '右标签颜色', '#7ACEFF'), 1, 4)
          inkLine(g, t('now'), 0, B.d(1), HEI(B.k(23), '#1A2742', 700, { align: 'center', maxW: B.d(122) }))
        })
      )
      handArrow(g, [B.p(212, 412), B.p(250, 410), B.p(270, 392), B.p(280, 372)], navy, B.d(3.4), clamp(k * 2 - 0.8, 0, 1), 0.9)
    })
    mod(o, 'lists', '对比清单', () => {
      const left = listOf(t('left'))
      const right = listOf(t('right'))
      const k0 = ap(o, 0.35, 0.5)
      if (k0 > 0) {
        c.save()
        c.globalAlpha *= clamp(k0 * 1.5, 0, 1)
        c.strokeStyle = 'rgba(160,170,185,0.4)'
        c.lineWidth = B.d(1.5)
        c.beginPath()
        c.moveTo(B.x(250), B.y(460))
        c.lineTo(B.x(250), B.y(605))
        c.stroke()
        c.restore()
      }
      for (let i = 0; i < 4; i += 1) {
        const k = ap(o, 0.4 + i * 0.08, 0.4)
        if (k <= 0) continue
        const y = B.y(477 + 38.3 * i)
        dot(g, B.x(52), y, B.d(7), 'rgba(0,0,0,0)', '#6A6E78', B.d(1.8))
        line(g, left[i] ?? '', B.x(78), y, HEI(B.k(19), pcol(o, 'leftInk', '左列字色', '#5A5E68'), 500, { align: 'left', maxW: B.d(160) }), k)
        boxMark(g, B.x(285), y, B.d(8), pcol(o, 'tickCol', '勾颜色', '#3CC3D6'), B.d(2.2))
        line(g, right[i] ?? '', B.x(310), y, HEI(B.k(19), navy, 600, { align: 'left', maxW: B.d(170) }), k)
      }
    })
    mod(o, 'hand', '手写字', () => {
      const k = ap(o, 0.7, 0.7)
      const blue = pcol(o, 'handInk', '手写字色', '#3D5FA8')
      handRows(g, B, t('hand'), [[245, 662]], 24, -8, blue, k, THIN)
      const k2 = clamp(k * 2 - 1, 0, 1)
      taper(g, [B.p(240, 692), B.p(295, 688), B.p(350, 676)], blue, B.d(3), k2, 0.5, 0.3)
      handArrow(g, [B.p(380, 662), B.p(405, 652), B.p(425, 634)], blue, B.d(2.4), k2)
    })
  }
})


// ═══════════════════════════════════════════════════════════════════
// 07 米色：左侧撕纸白边人像（拿咖啡）+ 右列四张图（左下白色标签）+ 手写两行 + 下划线 + 心（c07，500 × 736）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p46-column-tags-coffee',
  name: '人像·右列四图标签·手写小细节',
  board: { W: 500, H: 736, fx: 1.25, gx: [[-1, 1], [501, 1]], gy: [[-1, 1], [737, 1]] },
  texts: [
    ['tags', '标签（用 / 分隔）', '美食/穿搭/好物/生活'],
    ['hand', '手写字', '好看的生活\n从这些小细节开始']
  ],
  rounds: [
    ['roundPic', '人像圆角', 0],
    ['roundSub', '小图圆角', 2.4]
  ],
  cells: [
    bc(8, 80, 270, 458, { anim: 'none', rotate: -1.5, roundKey: 'roundPic' }),
    ...[42, 198, 352, 508].map((y) => bc(303, y, 170, 143, { roundKey: 'roundSub' }))
  ],
  under: (o, B, g) => {
    paperBg(o, '#F0E9E2', '#F3ECE4')
    paperMat(o, B, 0, 9, 10, 5, '#FDFCF8', 1.8)
    for (const i of [1, 2, 3, 4]) slot(o, g, i, false, 'image')
  },
  over: (o, t, g, B) => {
    const navy = pcol(o, 'ink', '字色', '#26305A')
    mod(o, 'tags', '白色标签', () =>
      listOf(t('tags'))
        .slice(0, 4)
        .forEach((s, i) => {
          const k = ap(o, 0.2 + i * 0.1, 0.4)
          const y = B.y([163, 320, 473, 628][i])
          pop(g, k, B.x(343), y, () => {
            block(g, B.x(312), y - B.d(16), B.d(62), B.d(32), B.d(12), 'rgba(255,255,255,0.95)')
            inkLine(g, s, B.x(343), y + B.d(0.5), HEI(B.k(19), '#1E2440', 700, { align: 'center', maxW: B.d(54) }))
          })
        })
    )
    mod(o, 'hand', '手写字', () => {
      const k = ap(o, 0.5, 0.8)
      handRows(g, B, t('hand'), [[100, 600], [144, 632]], [29, 29], -8, navy, k, THIN)
      const k2 = clamp(k * 2 - 1, 0, 1)
      taper(g, [B.p(75, 688), B.p(140, 676), B.p(205, 656)], navy, B.d(3.4), k2, 0.5, 0.3)
      dHeart(g, ...B.p(243, 652), B.k(12), navy, k2, false, 'hand')
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 整屏口播：白色手写两行 + 心 + 下划线 + 右侧竖滑杆 + 左下定位「云南·洱海」（c08，504 × 736）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p46-fullscreen-road',
  name: '整屏口播·手写在路上·定位·竖滑杆',
  // 横屏 / 方屏：空余插在手写字和右边滑杆之间（字、定位留在左边，滑杆贴右边）
  board: { W: 504, H: 736, fx: 1.25, gx: [[452, 1]], gy: [[-1, 1], [737, 1]] },
  texts: [
    ['hand', '手写字', '在路上\n遇见更好的自己'],
    ['pin', '定位', '云南·洱海']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'handInk', '手写字色', WHITE)
    mod(o, 'hand', '手写字', () => {
      const k = ap(o, 0, 0.9)
      handRows(g, B, t('hand'), [[177, 132], [264, 178]], [48, 42], -10, ink, k, { ...THIN, shadow: SHD })
      const k2 = clamp(k * 2 - 1, 0, 1)
      dHeart(g, ...B.p(443, 122), B.k(12), ink, k2, false, 'hand')
      taper(g, [B.p(200, 232), B.p(305, 200), B.p(410, 160)], ink, B.d(3.6), k2, 0.5, 0.3)
    })
    mod(o, 'slider', '竖滑杆', () => {
      const k = ap(o, 0.3, 0.5)
      if (k <= 0) return
      const x = B.x(461)
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.strokeStyle = 'rgba(255,255,255,0.85)'
      c.lineWidth = B.d(2.4)
      c.lineCap = 'round'
      c.beginPath()
      c.arc(x, B.y(470), B.d(7), Math.PI * 1.15, Math.PI * 1.85)
      c.stroke()
      dot(g, x, B.y(483), B.d(3.5), WHITE)
      c.beginPath()
      c.moveTo(x, B.y(495))
      c.lineTo(x, B.y(652))
      c.stroke()
      dot(g, x, B.y(585), B.d(6.5), WHITE)
      dot(g, x, B.y(683), B.d(10), 'rgba(0,0,0,0)', WHITE, B.d(2.4))
      dot(g, x, B.y(683), B.d(3.5), WHITE)
      c.restore()
    })
    mod(o, 'pin', '定位', () =>
      slideIn(g, ap(o, 0.4, 0.5), -B.d(20), () => {
        fillIco(g, 'pin', B.x(45), B.y(682), B.k(16), WHITE, '#3A5878')
        line(g, t('pin'), B.x(80), B.y(683), HEI(B.k(22), WHITE, 500, { align: 'left', shadow: SHD, maxW: B.d(300) }))
      })
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 深色演播室：左侧口播（右上圆角）+ 黄色斜签「今日话题」+ 白色两行标题 + 黄色下划线 + 四个描边条（白圆勾）+ 麦克风 + 声波 + 手写一句（c09，514 × 750）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p46-studio-topic',
  name: '演播室·今日话题·四项勾选·声波',
  board: {
    W: 514,
    H: 750,
    fx: 1.25,
    gx: [[-1, 1], [515, 1]],
    gy: [[-1, 1], [751, 1]],
    // 横屏 / 方屏：位置横向拉开到 1.65 倍：人像格跟着变宽（宽高比封顶 0.75），右列标题 / 勾选条 / 手写往右走，勾选条跟着变宽
    wide: { fx: 1.65 }
  },
  texts: [
    ['tag', '黄签', '今日话题'],
    ['title', '标题', '如何提升\n专注力?'],
    ['items', '四项（用 / 分隔）', '管理时间/减少干扰/设定目标/养成习惯'],
    ['hand', '手写字', '专注，才能更接近\n想要的生活']
  ],
  rounds: [['roundBig', '人像圆角', 2.4]],
  cells: [{ ...bc(0, 92, 266, 485, { anim: 'none', roundKey: 'roundBig' }), wide: { stretch: 'x', maxA: 0.75 } }],
  over: (o, t, g, B) => {
    const c = o.c
    // 参考是黑底演播室：糊房间压到 0.88。压这么暗时虚化半径改了也看不出来，所以这款不给「背景虚化」参数（固定 3.2），只留「背景压暗」
    blurBack(o, [0], 3.2, pnum(o, 'dim', '背景压暗', 0.88, 0, 0.9, 0.01), '#0B0E12', cellBox(o, 0))
    const yel = pcol(o, 'yelCol', '黄色', '#FFD20E')
    mod(o, 'frame', '细边', () => cellRing(o, g, 0, 'rgba(255,255,255,0.28)', B.k(2), ap(o, 0, 0.4)))
    // 横屏里整体平移的几组：标题组（黄签 + 两行 + 下划线）跟着 x 310，麦克风 + 声波跟着麦克风，手写一句跟着 x 400
    const T = near(B, 310)
    mod(o, 'tag', '黄签', () => {
      const [x, y] = T.p(338, 103)
      pop(g, ap(o, 0.15, 0.45), x, y, () =>
        tilt(g, x, y, -6, () => {
          block(g, -B.d(57), -B.d(19), B.d(114), B.d(38), B.d(5), yel)
          inkLine(g, t('tag'), 0, B.d(1), HEI(B.k(21), '#14161A', 700, { align: 'center', maxW: B.d(100) }))
        })
      )
    })
    mod(o, 'title', '标题', () => {
      const k = ap(o, 0.25, 0.6)
      const rows = rowsOf(t('title'), 2)
      const ts = (n: number): ReturnType<typeof HEI> => HEI(B.k(n), WHITE, 800, { align: 'left', maxW: B.d(190) })
      if (rows[0]) slant(g, rows[0], T.x(310), B.y(162), -6, ts(36), clamp(k * 2, 0, 1))
      if (rows[1]) slant(g, rows[1], T.x(316), B.y(213), -6, ts(40), clamp(k * 2 - 0.8, 0, 1))
      taper(g, [T.p(330, 264), T.p(400, 252), T.p(466, 234)], yel, B.d(5), clamp(k * 2 - 1, 0, 1), 0.4, 0.25)
    })
    mod(o, 'items', '四项勾选', () =>
      listOf(t('items'))
        .slice(0, 4)
        .forEach((s, i) => {
          const k = ap(o, 0.35 + i * 0.1, 0.4)
          if (k <= 0) return
          const y0 = B.y(330 + 66.7 * i)
          // 描边条横屏里跟着拉开变宽，勾和字贴着条左边
          const x0 = B.x(285)
          slideIn(g, k, B.d(24), () => {
            block(g, x0, y0, B.wd(285, 487), B.d(58), B.d(14), 'rgba(26,28,33,0.82)', 'rgba(255,255,255,0.55)', B.d(2))
            const yc = y0 + B.d(29)
            dot(g, x0 + B.d(35), yc, B.d(15), WHITE)
            tick(g, x0 + B.d(35), yc + B.d(1), B.d(7), '#14161A', B.d(3))
            line(g, s, x0 + B.d(65), yc, HEI(B.k(21), WHITE, 500, { align: 'left', maxW: B.d(125) }))
          })
        })
    )
    mod(o, 'wave', '麦克风 + 声波', () => {
      const k = ap(o, 0.5, 0.5)
      if (k <= 0) return
      const M = near(B, 65)
      glyph(g, 'mic', M.x(65), B.y(637), B.k(17), WHITE, { lw: B.k(2.6) })
      const H = [6, 10, 16, 8, 22, 30, 18, 26, 12, 20, 9, 14, 6, 10, 5]
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      H.forEach((h, j) => {
        const hh = B.d(h) * (o.thumb ? 1 : 0.6 + 0.4 * Math.abs(Math.sin(o.t * 4 + j * 1.7))) * k
        block(g, M.x(98 + 6.4 * j) - B.d(1.4), B.y(637) - hh / 2, B.d(2.8), hh, B.d(1.4), WHITE)
      })
      c.restore()
    })
    mod(o, 'hand', '手写字', () => {
      const k = ap(o, 0.6, 0.7)
      const P = near(B, 400)
      handRows(g, P, t('hand'), [[338, 676], [380, 707]], 22, -8, WHITE, k, THIN)
      const k2 = clamp(k * 2 - 1, 0, 1)
      dHeart(g, ...P.p(462, 676), B.k(11), WHITE, k2, false, 'hand')
      taper(g, [P.p(390, 722), P.p(418, 715), P.p(445, 702)], WHITE, B.d(2.6), k2, 0.5, 0.3)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 纸感手账：斜放大拍立得人像（下边手写一句 + 笑脸）+ 右列三张小拍立得 + 胶带 + 山形涂鸦 + 勾选清单 + 蓝箭头 + 小松树（c10，498 × 750）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p46-polaroid-hike',
  name: '拍立得人像·周末去山里·露营清单',
  board: { W: 498, H: 750, fx: 1.25, gx: [[-1, 1], [499, 1]], gy: [[-1, 1], [751, 1]] },
  texts: [
    ['caption', '相片下手写', '周末去山里走走'],
    ['head', '清单标题', '露营'],
    ['items', '清单（用 / 分隔）', '徒步/看风景/放空自己']
  ],
  rounds: [['roundPic', '相片圆角', 0]],
  cells: [
    bc(58, 70, 236, 300, face({ rotate: -4, roundKey: 'roundPic' })),
    bc(322, 46, 144, 118, { rotate: 3, roundKey: 'roundPic' }),
    bc(337, 172, 133, 146, { rotate: 1, roundKey: 'roundPic' }),
    bc(334, 340, 129, 128, { rotate: -1, roundKey: 'roundPic' })
  ],
  under: (o, B, g) => {
    paperBg(o, '#F2F2EF', '#F3F1EE')
    paperMat(o, B, 0, 15, 95, 3, '#FDFDFC', 0.8)
    paperMat(o, B, 1, 7, 18, 5, '#FDFDFC', 0.6)
    paperMat(o, B, 2, 7, 18, 7, '#FDFDFC', 0.6)
    paperMat(o, B, 3, 7, 18, 9, '#FDFDFC', 0.6)
    for (const i of [1, 2, 3]) slot(o, g, i, false, 'mountain')
  },
  over: (o, t, g, B) => {
    const navy = pcol(o, 'ink', '字色', '#1F2A44')
    const blue = pcol(o, 'blueCol', '蓝色', '#3366CC')
    mod(o, 'tapes', '胶带', () => {
      const k = ap(o, 0.2, 0.4)
      const col = rgba(pcol(o, 'tapeCol', '胶带颜色', '#E8DEC8'), 0.82)
      tape(g, ...B.p(160, 48), B.k(56), -4, col, k)
      tape(g, ...B.p(395, 34), B.k(40), 6, col, clamp(k * 1.5 - 0.2, 0, 1))
      tape(g, ...B.p(135, 462), B.k(48), 2, col, clamp(k * 1.5 - 0.4, 0, 1))
    })
    mod(o, 'caption', '相片下手写', () => {
      const k = ap(o, 0.3, 0.7)
      handRows(g, B, t('caption'), [[170, 410]], 25, -4, navy, k, THIN)
      dSmile(g, ...B.p(287, 400), B.k(14), navy, clamp(k * 2 - 1, 0, 1))
    })
    mod(o, 'list', '露营清单', () => {
      const k = ap(o, 0.45, 0.6)
      if (k <= 0) return
      // 山形涂鸦（两座山 + 底下一抹绿）
      taper(g, [B.p(48, 532), B.p(85, 528), B.p(122, 524)], '#5DBFA2', B.d(7), k, 0.5, 0.4)
      polyLine(g, [B.p(46, 532), B.p(76, 497), B.p(91, 514), B.p(104, 501), B.p(127, 529)], navy, k, B.d(2.6))
      polyLine(g, [B.p(68, 507), B.p(76, 497), B.p(84, 506)], navy, k, B.d(4))
      line(g, t('head'), B.x(105), B.y(541), { ...hand(navy, THIN), size: B.k(23), align: 'left', maxW: B.d(100) }, k)
      listOf(t('items'))
        .slice(0, 3)
        .forEach((s, i) => {
          const kk = clamp(k * 2 - 0.5 - i * 0.2, 0, 1)
          if (kk <= 0) return
          const y = B.y(585 + 45 * i)
          boxMark(g, B.x(70), y, B.d(10), blue, B.d(2.4))
          line(g, s, B.x(103), y, { ...hand(navy, THIN), size: B.k(25), align: 'left', maxW: B.d(150) }, kk)
        })
    })
    mod(o, 'doodle', '箭头 + 小松树', () => {
      const k = ap(o, 0.8, 0.5)
      handArrow(g, [B.p(290, 650), B.p(320, 625), B.p(355, 595)], blue, B.d(2.6), k)
      pop(g, k, B.x(426), B.y(552), () => glyph(g, 'pine', B.x(426), B.y(552), B.k(30), pcol(o, 'treeCol', '小树颜色', '#3E9A80'), { lw: B.k(3) }))
      penPath(g, [B.p(392, 525), B.p(398, 532)], navy, k, B.d(1.8))
      penPath(g, [B.p(390, 540), B.p(398, 540)], navy, k, B.d(1.8))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 整屏风景（主画面，上面压一层浅蓝白）+ 蓝色笔刷两行标题 + 三张半透明白卡（蓝圆编号 + 线稿图标 + 两行字）+ 手写两行 + 心（c11，500 × 750）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p46-morning-steps',
  name: '三步打造高效早晨·蓝笔刷标题·三张图标卡',
  board: { W: 500, H: 750, fx: 1.25, gx: [[-1, 1], [501, 1]], gy: [[-1, 1], [751, 1]] },
  texts: [
    ['title', '笔刷标题', '3步打造\n高效的早晨'],
    ['heads', '每步标题（用 / 分隔）', '提前规划/简单运动/吃好早餐'],
    ['subs', '每步说明（用 / 分隔）', '（前一晚准备）/（唤醒身体）/（补充能量）'],
    ['hand', '手写字', '好好开始\n就是成功的一半']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const blue = pcol(o, 'blueCol', '蓝色', '#2D6FD3')
    const navy = pcol(o, 'ink', '字色', '#1F2A44')
    mod(o, 'veil', '浅色压底', () => {
      const gr = c.createLinearGradient(0, 0, 0, o.h)
      gr.addColorStop(0, 'rgba(214,232,250,0.78)')
      gr.addColorStop(0.75, 'rgba(214,232,250,0.45)')
      gr.addColorStop(1, 'rgba(214,232,250,0.1)')
      c.save()
      c.fillStyle = gr
      c.fillRect(0, 0, o.w, o.h)
      c.restore()
    })
    mod(o, 'title', '笔刷标题', () => {
      const k = ap(o, 0, 0.6)
      if (k <= 0) return
      const rows = rowsOf(t('title'), 2)
      const [x, y] = B.p(212, 122)
      tilt(g, x, y, -11, () => {
        // 两笔叠起来的宽笔刷（上面一笔短、下面一笔长）
        const col = pcol(o, 'brushCol', '笔刷颜色', '#3C83DA')
        brushBlock(g, -B.d(118), -B.d(58), B.d(236), B.d(62), col, k, 5)
        brushBlock(g, -B.d(172), -B.d(8), B.d(344), B.d(66), col, clamp(k * 1.3 - 0.15, 0, 1), 8)
        if (rows[0]) inkLine(g, rows[0], -B.d(14), -B.d(27), HEI(B.k(32), WHITE, 700, { align: 'center', maxW: B.d(220) }), clamp(k * 1.6 - 0.4, 0, 1))
        if (rows[1]) inkLine(g, rows[1], B.d(4), B.d(25), HEI(B.k(40), WHITE, 800, { align: 'center', maxW: B.d(300) }), clamp(k * 1.6 - 0.6, 0, 1))
      })
    })
    const heads = listOf(t('heads'))
    const subs = listOf(t('subs'))
    mod(o, 'cards', '三张图标卡', () => {
      const icons = ['sun', 'cup', 'clip'] as const
        ;[205, 333, 460].forEach((y0, i) => {
          const k = ap(o, 0.2 + i * 0.12, 0.45)
          if (k <= 0) return
          rise(g, k, B.d(18), () => {
            block(g, B.x(40), B.y(y0), B.x(465) - B.x(40), B.d(113), B.d(18), rgba(pcol(o, 'cardCol', '卡片颜色', WHITE), pnum(o, 'cardA', '卡片不透明度', 0.86, 0, 1, 0.01)), 'rgba(255,255,255,0.95)', B.d(1.5))
            const cy = B.y(y0 + 53)
            dot(g, B.x(98), cy, B.d(26), blue)
            inkLine(g, `${String(i + 1).padStart(2, '0')}`, B.x(98), cy + B.d(0.5), HEI(B.k(22), WHITE, 700, { align: 'center' }))
            block(g, B.x(122), cy - B.d(1.5), B.d(30), B.d(3), B.d(1.5), blue)
            glyph(g, icons[i], B.x(205), cy, B.k(icons[i] === 'sun' ? 25 : 27), blue, { lw: B.k(3.2) })
            line(g, heads[i] ?? '', B.x(250), B.y(y0 + 35), HEI(B.k(22), '#1E2440', 700, { align: 'left', maxW: B.d(200) }))
            line(g, subs[i] ?? '', B.x(246), B.y(y0 + 70), HEI(B.k(19), '#7A8090', 500, { align: 'left', maxW: B.d(200) }))
          })
        })
    })
    mod(o, 'hand', '手写字', () => {
      const k = ap(o, 0.6, 0.8)
      handRows(g, B, t('hand'), [[222, 622], [290, 652]], 26, -10, navy, k, THIN)
      const k2 = clamp(k * 2 - 1, 0, 1)
      dHeart(g, ...B.p(410, 607), B.k(12), navy, k2, false, 'hand')
      taper(g, [B.p(222, 693), B.p(285, 685), B.p(345, 670)], navy, B.d(2.8), k2, 0.5, 0.3)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 米色：大圆形口播（侧脸仰望）+ 手写三行「愿你 / 做一个温柔 / 且有力量的人」+ 心 + 下划线 + 底部小字 + 右侧淡淡叶影（c12，504 × 750）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p46-circle-wish',
  name: '大圆人像·手写愿你温柔有力量',
  board: {
    W: 504,
    H: 750,
    fx: 1.25,
    gx: [[-1, 1], [505, 1]],
    gy: [[-1, 1], [751, 1]],
    // 横屏 / 方屏：位置横向拉开到 1.65 倍（大圆人像不变；手写三行的台阶跟着拉开，底部小字往左、叶影往右走）
    wide: { fx: 1.65 }
  },
  texts: [
    ['hand', '手写字', '愿你\n做一个温柔\n且有力量的人'],
    ['foot', '底部小字', '生活 · 成长 · 热爱']
  ],
  cells: [bcircle(246, 248, 394, face())],
  under: (o, B) => {
    paperBg(o, '#EFEAE5', '#F2EAE4')
    // 右侧淡淡的叶影
    const c = o.c
    mod(o, 'leaves', '叶影', () => {
      c.save()
      c.fillStyle = 'rgba(90,80,70,0.07)'
      const L: Array<[number, number, number, number, number]> = [
        [470, 40, 46, 13, -0.6],
        [430, 110, 52, 14, -0.9],
        [488, 170, 48, 12, -0.4],
        [455, 260, 56, 15, -1.1],
        [492, 340, 44, 12, -0.7],
        [470, 470, 50, 13, -1.0],
        [495, 560, 42, 11, -0.5]
      ]
      for (const [x, y, rx, ry, a] of L) {
        c.beginPath()
        c.ellipse(B.x(x), B.y(y), B.d(rx), B.d(ry), a, 0, TAU)
        c.fill()
      }
      c.restore()
    })
  },
  over: (o, t, g, B) => {
    const navy = pcol(o, 'ink', '字色', NAVY)
    mod(o, 'ring', '圆边', () => cellRing(o, g, 0, 'rgba(255,255,255,0.85)', B.k(3), ap(o, 0, 0.4), 'rgba(120,100,80,0.15)', B.k(14)))
    mod(o, 'hand', '手写字', () => {
      const k = ap(o, 0.3, 0.9)
      handRows(g, B, t('hand'), [[103, 494], [189, 537], [250, 586]], [48, 40, 42], -3, navy, k, { bold: 0.025, weight: 400 })
      const k2 = clamp(k * 2 - 1, 0, 1)
      // 心和下划线跟着第三行（横屏里三行按 fx 错开，心 / 下划线不离开第三行）
      const R3 = near(B, 250)
      dHeart(g, ...R3.p(397, 582), B.k(14), navy, k2, false, 'hand')
      taper(g, [R3.p(205, 649), R3.p(282, 636), R3.p(360, 616)], navy, B.d(3.4), k2, 0.5, 0.3)
    })
    mod(o, 'foot', '底部小字', () => line(g, t('foot'), B.x(33), B.y(710), HEI(B.k(18), pcol(o, 'footInk', '小字颜色', '#9A9690'), 500, { align: 'left', maxW: B.d(250) }), ap(o, 0.8, 0.4)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 13 深色霓虹：左上口播（紫蓝发光边）+ 白色两行标题 + 青色手柄 + 青色下划线 + 右列三张青色发光边图 + 四项白圆图标清单 + 箭头 + 手写两行（c13，514 × 768）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p46-creator-neon',
  name: '深色霓虹·我的创作日常·三图·图标清单',
  board: { W: 514, H: 768, fx: 1.25, gx: [[-1, 1], [515, 1]], gy: [[-1, 1], [769, 1]] },
  texts: [
    ['t1', '标题第一行', '我的'],
    ['t2', '标题第二行', '创作日常'],
    ['items', '清单（用 / 分隔）', '剪辑/游戏/灵感/分享'],
    ['hand', '手写字', '记录每一个\n有趣的瞬间']
  ],
  rounds: [
    ['roundBig', '人像圆角', 2.6],
    ['roundSub', '小图圆角', 2]
  ],
  cells: [
    bc(22, 72, 283, 293, face({ roundKey: 'roundBig' })),
    bc(327, 245, 160, 107, { roundKey: 'roundSub' }),
    bc(330, 362, 157, 103, { roundKey: 'roundSub' }),
    bc(332, 480, 155, 130, { roundKey: 'roundSub' })
  ],
  under: (o, _B, g) => {
    paperBg(o, '#080F15', '#080F15')
    for (const i of [1, 2, 3]) slot(o, g, i, true, 'image')
  },
  over: (o, t, g, B) => {
    const cyan = pcol(o, 'cyanCol', '青色', '#3CD2D2')
    mod(o, 'glow', '发光边', () => {
      const k = ap(o, 0, 0.5)
      cellRing(o, g, 0, pcol(o, 'glowCol', '人像边颜色', '#B9A6FF'), B.k(2.4), k, 'rgba(140,110,255,0.8)', B.k(10))
        ;[1, 2, 3].forEach((i) => cellRing(o, g, i, cyan, B.k(2.2), k, rgba(cyan, 0.75), B.k(9)))
    })
    mod(o, 'title', '标题', () => {
      const k = ap(o, 0.2, 0.6)
      slant(g, t('t1'), B.x(318), B.y(122), -5, HEI(B.k(30), WHITE, 800, { align: 'left', maxW: B.d(120) }), clamp(k * 2, 0, 1))
      slant(g, t('t2'), B.x(322), B.y(170), -5, HEI(B.k(38), WHITE, 800, { align: 'left', maxW: B.d(175) }), clamp(k * 2 - 0.8, 0, 1))
      pop(g, k, B.x(458), B.y(100), () => tilt(g, B.x(458), B.y(100), -10, () => padLine(g, 0, 0, B.d(28), cyan, B.d(3))))
      handArrow(g, [B.p(338, 218), B.p(400, 208), B.p(465, 186)], cyan, B.d(2.6), clamp(k * 2 - 1, 0, 1))
    })
    mod(o, 'items', '图标清单', () => {
      const kinds = ['video', 'play', 'bulb', 'share'] as const
      listOf(t('items'))
        .slice(0, 4)
        .forEach((s, i) => {
          const k = ap(o, 0.35 + i * 0.1, 0.4)
          const y = B.y(405 + 49.3 * i)
          pop(g, k, B.x(65), y, () => {
            dot(g, B.x(65), y, B.d(14), pcol(o, 'iconBg', '图标底色', '#CFD0D6'))
            if (i === 1) padLine(g, B.x(65), y, B.d(8), '#0A121A', B.d(1.8))
            else glyph(g, kinds[i], B.x(65), y, B.k(8), '#0A121A', { lw: B.k(1.8), fill: kinds[i] === 'share' })
          })
          line(g, s, B.x(100), y, HEI(B.k(21), WHITE, 500, { align: 'left', maxW: B.d(100) }), k)
        })
    })
    mod(o, 'hand', '手写字', () => {
      const k = ap(o, 0.6, 0.8)
      handArrow(g, [B.p(240, 562), B.p(262, 548), B.p(283, 527)], WHITE, B.d(2.4), clamp(k * 2, 0, 1))
      handRows(g, B, t('hand'), [[145, 640], [190, 678]], 34, -10, WHITE, k, THIN)
      const k2 = clamp(k * 2 - 1, 0, 1)
      dHeart(g, ...B.p(290, 640), B.k(12), WHITE, k2, false, 'hand')
      taper(g, [B.p(120, 712), B.p(190, 702), B.p(262, 680)], WHITE, B.d(3), k2, 0.5, 0.3)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 14 米色纸：竖条黑色胶片（两侧齿孔，三帧，第 0 格 = 主画面）+ 手写三行 + 相机涂鸦 + 竖时间轴（四个点 + 字）+ 页点（c14，498 × 768）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p46-film-frames',
  name: '胶片三帧·手写每一帧都是电影·时间轴',
  board: { W: 498, H: 768, fx: 1.25, gx: [[-1, 1], [499, 1]], gy: [[-1, 1], [769, 1]] },
  texts: [
    ['hand', '手写字', '每一帧\n都是生活的\n电影'],
    ['items', '时间轴（用 / 分隔）', '风景/美食/人文/日常']
  ],
  rounds: [['roundSub', '胶片图圆角', 2]],
  cells: [
    bc(65, 72, 197, 178, face({ roundKey: 'roundSub' })),
    bc(65, 263, 197, 182, { roundKey: 'roundSub' }),
    bc(65, 460, 197, 190, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    paperBg(o, '#DBD5CC', '#DBD3C9')
    block(g, B.x(25), B.y(60), B.x(300) - B.x(25), B.d(608), B.d(8), pcol(o, 'filmCol', '胶片颜色', '#090D0E'))
    for (let y = 76; y < 650; y += 35) {
      block(g, B.x(36), B.y(y), B.d(14), B.d(10), B.d(2), 'rgba(240,235,225,0.95)')
      block(g, B.x(276), B.y(y), B.d(14), B.d(10), B.d(2), 'rgba(240,235,225,0.95)')
    }
    for (const i of [1, 2]) slot(o, g, i, true, 'image')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', '#2A2622')
    mod(o, 'hand', '手写字', () => {
      const k = ap(o, 0.2, 0.9)
      handRows(g, B, t('hand'), [[370, 130], [404, 177], [372, 230]], [36, 34, 38], -6, ink, k, { bold: 0.025, weight: 400 })
      const k2 = clamp(k * 2 - 1, 0, 1)
      glyph(g, 'camera', B.x(443), B.y(232), B.k(15), ink, { lw: B.k(2.2) })
      penPath(g, [B.p(330, 95), B.p(352, 90), B.p(378, 86)], ink, k2, B.d(2))
      penPath(g, [B.p(342, 86), B.p(348, 95)], ink, k2, B.d(1.8))
      taper(g, [B.p(340, 272), B.p(375, 266), B.p(410, 257)], ink, B.d(3), k2, 0.5, 0.3)
    })
    mod(o, 'timeline', '时间轴', () => {
      const k = ap(o, 0.4, 0.6)
      if (k <= 0) return
      const x = B.x(354)
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.strokeStyle = 'rgba(120,112,104,0.6)'
      c.lineWidth = B.d(1.6)
      c.beginPath()
      c.moveTo(x, B.y(385))
      c.lineTo(x, B.y(522))
      c.stroke()
      penPath(g, [B.p(302, 516), B.p(330, 505), B.p(352, 480)], 'rgba(120,112,104,0.8)', 1, B.d(1.6))
      c.restore()
      listOf(t('items'))
        .slice(0, 4)
        .forEach((s, i) => {
          const kk = clamp(k * 2 - i * 0.25, 0, 1)
          if (kk <= 0) return
          const y = B.y(385 + 46 * i)
          if (i < 3) dot(g, x, y, B.d(4), '#555049')
          else dot(g, x, y, B.d(4), '#E4DDD3', '#555049', B.d(1.4))
          line(g, s, B.x(380), y, HEI(B.k(20), ink, 600, { align: 'left', maxW: B.d(90) }), kk)
        })
    })
    mod(o, 'pager', '页点', () => {
      const k = ap(o, 0.7, 0.4)
      if (k <= 0) return
        ;[352, 378, 400, 422, 445].forEach((x, i) =>
          i === 1 ? dot(g, B.x(x), B.y(624), B.d(4.5) * k, '#2A2622') : dot(g, B.x(x), B.y(624), B.d(4) * k, 'rgba(0,0,0,0)', 'rgba(80,72,64,0.5)', B.d(1.4))
        )
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 15 深灰：左边两段口播（上 = 主画面，下 = 第二段）+ 右边「观点A / 观点B」小签 + 两张白卡 + 底部黑色提问条（气泡图标 + 箭头）（c15，500 × 768）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p46-two-views',
  name: '双画面·观点 A / B·你更认同哪一种',
  board: { W: 500, H: 768, fx: 1.25, gx: [[-1, 1], [501, 1]], gy: [[-1, 1], [769, 1]] },
  texts: [
    ['tagA', '上签', '观点A'],
    ['a', '上卡', '生活需要\n仪式感'],
    ['tagB', '下签', '观点B'],
    ['b', '下卡', '但也要\n学会随遇而安'],
    ['ask', '提问条', '你更认同哪一种？']
  ],
  rounds: [['roundBig', '画面圆角', 2.8]],
  cells: [bc(32, 88, 248, 210, face({ roundKey: 'roundBig' })), bc(35, 330, 245, 215, { roundKey: 'roundBig' })],
  under: (o, _B, g) => {
    paperBg(o, '#353E46', '#343C44')
    slot(o, g, 1, false, 'user')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '卡片字色', '#1E2440')
    mod(o, 'frames', '细边', () => [0, 1].forEach((i) => cellRing(o, g, i, 'rgba(200,215,240,0.7)', B.k(2), ap(o, 0, 0.4))))
      ;[0, 1].forEach((i) =>
        mod(o, i ? 'viewB' : 'viewA', i ? '观点 B' : '观点 A', () =>
          slideIn(g, ap(o, 0.2 + i * 0.2, 0.5), B.d(28), () => {
            const ty = [92, 340][i]
            block(g, B.x(300), B.y(ty), B.d(98), B.d(30), B.d(13), 'rgba(255,255,255,0.95)')
            block(g, B.x(306), B.y(ty + 6), B.d(4), B.d(18), B.d(2), pcol(o, 'accentCol', '小签色条', '#5B8CE0'))
            line(g, t(i ? 'tagB' : 'tagA'), B.x(322), B.y(ty + 15.5), HEI(B.k(18), ink, 600, { align: 'left', maxW: B.d(70) }))
            const cy = [130, 377][i]
            whiteCard(o, g, B, B.x(298), B.y(cy), B.x(472) - B.x(298), B.d(128), 14, 1, [], 0.96, '#F4F8FC')
            rowsText(g, rowsOf(t(i ? 'b' : 'a'), 2), B.x(322), B.y(cy + 40), B.d(42), HEI(B.k(22), ink, 600, { align: 'left', maxW: B.d(140) }))
          })
        )
      )
    mod(o, 'ask', '提问条', () =>
      rise(g, ap(o, 0.6, 0.5), B.d(20), () => {
        const y = B.y(617)
        block(g, B.x(42), y - B.d(45), B.x(465) - B.x(42), B.d(90), B.d(45), 'rgba(12,16,20,0.92)', 'rgba(255,255,255,0.3)', B.d(2))
        fillIco(g, 'chat', B.x(108), y, B.k(19), pcol(o, 'askIcon', '气泡颜色', '#DADBDD'), '#0F1618')
        line(g, t('ask'), B.x(148), y, HEI(B.k(25), WHITE, 500, { align: 'left', maxW: B.d(240) }))
        c.save()
        c.strokeStyle = WHITE
        c.lineWidth = B.d(3)
        c.lineCap = 'round'
        c.beginPath()
        c.moveTo(B.x(408), y)
        c.lineTo(B.x(428), y)
        c.stroke()
        c.restore()
        tilt(g, B.x(430), y, 0, () => penPath(g, [[-B.d(9), -B.d(8)], [0, 0], [-B.d(9), B.d(8)]], WHITE, 1, B.d(3)))
      })
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 16 整屏晚霞口播：白色手写「感谢观看」+ 心 + 下划线；一行小字「记得点赞 · 关注 · 评论 · 分享」；四个白色实心图标 + 字；手写「下期见 ~」+ 下划线（c16，504 × 768）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p46-thanks-icons',
  name: '整屏口播·手写感谢观看·四个图标',
  board: { W: 504, H: 768, fx: 1.25, gx: [[-1, 1], [505, 1]], gy: [[-1, 1], [769, 1]] },
  texts: [
    ['title', '手写大字', '感谢观看'],
    ['line', '一行小字', '记得点赞 · 关注 · 评论 · 分享'],
    ['icons', '图标（用 / 分隔）', '点赞/收藏/关注/分享'],
    ['bye', '底部手写', '下期见 ~']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', WHITE)
    // 下半屏压暗一层（参考下半是暗的花丛，白字白图标压在上面才看得清）
    mod(o, 'shade', '下半压暗', () => {
      const a = pnum(o, 'shadeA', '下半压暗', 0.42, 0, 0.9, 0.01)
      if (a <= 0) return
      const c = o.c
      const gr = c.createLinearGradient(0, B.y(330), 0, o.h)
      gr.addColorStop(0, 'rgba(10,8,12,0)')
      gr.addColorStop(0.35, rgba('#0A080C', a * 0.8))
      gr.addColorStop(1, rgba('#0A080C', a))
      c.save()
      c.fillStyle = gr
      c.fillRect(0, B.y(330), o.w, o.h - B.y(330))
      c.restore()
    })
    mod(o, 'title', '手写大字', () => {
      const k = ap(o, 0, 0.9)
      handRows(g, B, t('title'), [[262, 150]], 66, -8, ink, k, { ...THIN, shadow: SHD })
      const k2 = clamp(k * 2 - 1, 0, 1)
      dHeart(g, ...B.p(425, 152), B.k(13), ink, k2, false, 'hand')
      taper(g, [B.p(185, 218), B.p(270, 204), B.p(360, 182)], ink, B.d(3.4), k2, 0.5, 0.3)
      if (k2 > 0) dot(g, B.x(140), B.y(232), B.d(2.6), ink)
    })
    mod(o, 'line', '一行小字', () => inkLine(g, t('line'), B.x(258), B.y(428), HEI(B.k(20), ink, 600, { align: 'center', maxW: B.d(380), shadow: SHD }), ap(o, 0.3, 0.6)))
    mod(o, 'icons', '四个图标', () =>
      listOf(t('icons'))
        .slice(0, 4)
        .forEach((s, i) => {
          const k = ap(o, 0.4 + i * 0.1, 0.4)
          const x = B.x([118, 212, 307, 398][i])
          const y = B.y(497)
          pop(g, k, x, y, () => {
            // 白图标压在亮的画面上也看得清：带一圈淡落影
            const c = o.c
            c.save()
            c.shadowColor = 'rgba(0,0,0,0.4)'
            c.shadowBlur = B.d(8)
            c.shadowOffsetY = B.d(1.5)
            if (i === 0) fillIco(g, 'heart', x, y, B.k(21), ink)
            else if (i === 1) fillIco(g, 'star', x, y, B.k(21), ink)
            else if (i === 2) bellSolid(g, x, y + B.d(1), B.d(20), ink)
            else fillIco(g, 'share', x, y, B.k(20), ink, '#3A2A2A')
            c.restore()
          })
          inkLine(g, s, x, B.y(548), HEI(B.k(19), ink, 500, { align: 'center', maxW: B.d(80), shadow: SHD }), k)
        })
    )
    mod(o, 'bye', '底部手写', () => {
      const k = ap(o, 0.7, 0.8)
      handRows(g, B, t('bye'), [[296, 657]], 44, -8, ink, k, { ...THIN, shadow: SHD })
      taper(g, [B.p(230, 703), B.p(292, 690), B.p(355, 660)], ink, B.d(3.4), clamp(k * 2 - 1, 0, 1), 0.5, 0.3)
    })
  }
})
