/**
 * 排版 · 口播出镜 P44（「排版参考1/排版2/16格中文短视频模板灵感拼贴.png」：16 款拼贴 / 手账风封面式口播版面）。
 * 每格左上的「01/08」「03/12」「NN/16」是模板编号，不画；c01 左上的「● REC」是设计，照画。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p44/cNN.png，kb/boxes.json 量的框），量法见 talkKit.ts。
 * 这 16 张是 2:3，比 9:16 宽：9:16 里版面宽 = 画面宽，多出来的高按 gy 插在版面上下（贴上 / 下边的格子往外伸、跟着撑长）；
 * 横屏 / 方屏版面高 = 画面高，横向按 fx 拉开位置，还多的宽插在版面两边（整屏风景的几款插在左右两组元件之间）。
 * 底色铺满整个画面；配图格 = 上层轨道（没放素材时露出占位），最大的那张图 / 人像格 = 主画面。
 */
import { TAU, clamp, rgba, rrSub } from '../stickerPack/kit'
import { type Pt, FONT, brushBlock, dHeart, dSmile, line, tape } from './els'
import { HEI, type BM, type G, type O, ap, bc, bcircle, bpoly, cellPath, cellRing, fillIco, glyph, host, listOf, mod, outside, pcol, pnum, pop, rise, rrCorners, slideIn, slot, talk } from './talkKit'
import { arrowTip, bellSolid, block, dot, face, fxOf, hand, handPx, handRows, hostUnder, inkLine, paperBg, paperMat, penPath, playTri, quotes, room, roughPoly, rowsText, sheet, slant, taper, tick, tilt, whiteCard, widest } from './talk6'

/** 字：深藏青 */
const NAVY = '#0B1A40'
const WHITE = '#FFFFFF'
/** 蓝签 / 定位针 */
const BLUE = '#4C7BFA'
/** 压在照片上的白字落影 */
const SHD = 'rgba(0,0,0,0.35)'
/** 参考的手写字是细笔：楷体用常规字重（700 会被浏览器合成加粗），只补很薄一圈描边 */
const THIN = { bold: 0.01, weight: 400 }

/** 文案按行拆（最多 n 行） */
const rowsOf = (s: string, n = 3): string[] =>
  s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, n)

/**
 * 一组元件整体平移（横屏 / 方屏按 fx 拉开时组内不散）：组内的点 = 锚点（参考 x = ax）按版面落位 + 参考像素偏移；
 * 9:16 照旧 B.p
 */
function grp(B: BM, ax: number): (x: number, y: number) => Pt {
  return (x, y) => (B.land ? [B.x(ax) + B.d(x - ax), B.y(y)] : B.p(x, y))
}

/** 格子的白边（cellRing，lw 参考像素）；avoid = 压在这几格上的部分不画 */
function edge(o: O, g: G, B: BM, idx: number[], k: number, lw: number, col = WHITE, avoid: number[] = []): void {
  idx.forEach((i) => cellRing(o, g, i, col, B.k(lw), k, '', 0, 0, avoid))
}

/** 场记板线稿：机身中心 x, y，s = 半宽（像素） */
function clapper(g: G, x: number, y: number, s: number, col: string, lw: number): void {
  const c = g.c
  c.save()
  c.strokeStyle = col
  c.lineWidth = lw
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.beginPath()
  rrSub(c, x - s, y - s * 0.3, s * 2, s * 1.2, s * 0.2)
  c.stroke()
  // 顶条：左端铰接、往上掀起一点，三道斜纹
  c.translate(x - s, y - s * 0.4)
  c.rotate(-0.2)
  c.beginPath()
  rrSub(c, 0, -s * 0.42, s * 2, s * 0.42, s * 0.08)
  c.stroke()
  for (let j = 0; j < 3; j += 1) {
    c.beginPath()
    c.moveTo(s * (0.45 + j * 0.55), -s * 0.42)
    c.lineTo(s * (0.2 + j * 0.55), 0)
    c.stroke()
  }
  c.restore()
}

/** 纸飞机线稿（尖朝右，deg 转向）：s = 半长（像素） */
function planeLine(g: G, x: number, y: number, s: number, col: string, lw: number, deg: number): void {
  const c = g.c
  const P = (px: number, py: number): Pt => [px * s, py * s]
  const pts: Pt[] = [P(1, 0), P(-1, -0.58), P(-0.42, 0.08), P(-0.62, 0.72)]
  c.save()
  c.translate(x, y)
  c.rotate((deg * Math.PI) / 180)
  c.beginPath()
  c.moveTo(...pts[0])
  c.lineTo(...pts[1])
  c.lineTo(...pts[2])
  c.lineTo(...pts[3])
  c.closePath()
  c.moveTo(...pts[2])
  c.lineTo(...pts[0])
  c.strokeStyle = col
  c.lineWidth = lw
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.stroke()
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 01 浅灰拼贴：左上大圆角撕纸人像 + 右列三张配图 + 白色手写三行 + 蓝签 + 斜白卡引言 + 底部圆头像署名 + 页点（c01，506 × 794）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p44-collage-chat',
  name: '拼贴·大圆角人像·手写聊聊·引号白卡',
  // 9:16 多出来的高插在版面上下（右上配图往上伸到画面上边）；横屏 / 方屏收成居中一栏
  board: { W: 506, H: 794, fx: 1.25, gx: [[-1, 1], [507, 1]], gy: [[-1, 1], [795, 1]] },
  texts: [
    ['rec', '录制标', 'REC'],
    ['hand', '手写字', '今天\n想和你聊聊\n一个小话题'],
    ['tag', '蓝签', '#生活感悟'],
    ['quote', '白卡引言', '真正的成长\n是学会与自己和解。'],
    ['name', '署名', '小鹿的日常']
  ],
  rounds: [['roundPic', '配图圆角', 0]],
  cells: [
    // 人像：左上 / 右上大圆角的照片（下沿压在蓝签和白卡底下），压在右列配图上面
    { ...bc(30, 62, 370, 463, face()), corners: [125, 125, 0, 34] },
    // 右列三张贴版面右边；最上面那张往上伸出版面一点（9:16 里贴到画面上边）
    bc(303, -2, 203, 302, { roundKey: 'roundPic' }, 'xy'),
    bc(372, 300, 134, 312, { roundKey: 'roundPic' }, 'x'),
    { ...bc(342, 612, 164, 94, {}, 'x'), corners: [0, 0, 0, 14] },
    bcircle(75, 722, 64, {})
  ],
  under: (o, _B, g) => {
    paperBg(o, '#DED7E3', '#C2C7D1')
    slot(o, g, 1, false, 'leaf')
    slot(o, g, 2, false, 'peaks')
    slot(o, g, 3, false, 'image')
    slot(o, g, 4, false, 'user')
  },
  over: (o, t, g, B) => {
    const c = o.c
    mod(o, 'frames', '配图白边', () => edge(o, g, B, [1, 2, 3], ap(o, 0, 0.4), 3, WHITE, [0]))
    mod(o, 'paper', '人像白纸边', () => cellRing(o, g, 0, pcol(o, 'paperCol', '纸边颜色', WHITE), B.k(3.5), ap(o, 0, 0.4), 'rgba(0,0,0,0.12)', B.k(8)))
    mod(o, 'rec', '录制标', () => {
      const k = ap(o, 0, 0.4)
      if (k <= 0) return
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.save()
      c.globalAlpha *= o.thumb ? 1 : 0.55 + 0.45 * Math.abs(Math.cos(o.t * Math.PI * 0.8))
      dot(g, B.x(57), B.y(40), B.d(7), pcol(o, 'recCol', '红点颜色', '#F5241F'))
      c.restore()
      line(g, t('rec'), B.x(57) + B.d(15), B.y(39.5), HEI(B.k(21), pcol(o, 'recInk', '字色', '#45434F'), 600, { align: 'left' }))
      c.restore()
    })
    const ink = pcol(o, 'handInk', '手写字色', WHITE)
    mod(o, 'hand', '手写字', () => handRows(g, B, t('hand'), [[349, 160], [404, 204], [407, 253]], 35, -5, ink, ap(o, 0.2, 0.9), { ...THIN, shadow: SHD }))
    mod(o, 'doodle', '手写小涂鸦', () => {
      const k = ap(o, 0.8, 0.5)
      if (k <= 0) return
      const lw = B.d(2.6)
      // 「今天」上面两笔小卷、「一个小话题」下面一笔下划线 + 两道小竖
      penPath(g, [B.p(314, 122), B.p(320, 110), B.p(326, 120), B.p(331, 111)], ink, k, lw)
      penPath(g, [B.p(339, 121), B.p(343, 108), B.p(351, 116)], ink, k, lw)
      taper(g, [B.p(352, 302), B.p(412, 293), B.p(472, 282)], ink, B.d(3.8), k, 0.45)
      const k2 = clamp(k * 2 - 1, 0, 1)
      penPath(g, [B.p(410, 284), B.p(411, 296)], ink, k2, lw)
      penPath(g, [B.p(421, 282), B.p(422, 294)], ink, k2, lw)
    })
    mod(o, 'tag', '蓝签', () => {
      const x0 = B.x(50)
      const y0 = B.y(455)
      pop(g, ap(o, 0.35, 0.45), x0 + B.d(82), y0 + B.d(22), () => {
        block(g, x0, y0, B.d(165), B.d(45), B.d(12), pcol(o, 'tagCol', '蓝签颜色', BLUE))
        line(g, t('tag'), x0 + B.d(19), y0 + B.d(20), HEI(B.k(27), pcol(o, 'tagInk', '蓝签字色', WHITE), 700, { align: 'left', maxW: B.d(140) }))
        // 左上角一只藏青小蝴蝶结（夹子）
        const bx = x0 + B.d(1)
        const by = y0 + B.d(1)
        const r = B.d(7)
        c.save()
        c.fillStyle = '#2C447D'
        c.beginPath()
        c.moveTo(bx, by)
        c.lineTo(bx - r * 1.3, by - r * 0.9)
        c.lineTo(bx - r * 1.2, by + r * 0.8)
        c.closePath()
        c.moveTo(bx, by)
        c.lineTo(bx + r * 1.3, by - r * 0.9)
        c.lineTo(bx + r * 1.2, by + r * 0.8)
        c.closePath()
        c.fill()
        c.beginPath()
        c.arc(bx, by, r * 0.45, 0, TAU)
        c.fill()
        c.restore()
      })
    })
    mod(o, 'card', '引言白卡', () =>
      rise(g, ap(o, 0.45, 0.5), B.d(20), () => {
        const [cx, cy] = B.p(246, 585)
        tilt(g, cx, cy, -2, () => {
          whiteCard(o, g, B, -B.d(194), -B.d(78.5), B.d(388), B.d(157), 20, 1, [], 0.97, WHITE)
          const qc = pcol(o, 'quoteCol', '引号颜色', NAVY)
          quotes(g, -B.d(169), -B.d(50), B.d(4.8), qc, true)
          quotes(g, B.d(170), B.d(47), B.d(4.8), qc, false)
          rowsText(g, rowsOf(t('quote'), 2), -B.d(132), -B.d(23), B.d(50), HEI(B.k(33.5), pcol(o, 'quoteInk', '引言字色', NAVY), 700, { align: 'left', maxW: B.d(300) }))
        })
      })
    )
    mod(o, 'name', '署名', () => line(g, t('name'), B.x(128), B.y(722.5), HEI(B.k(21), pcol(o, 'nameInk', '署名字色', '#5A6170'), 500, { align: 'left', maxW: B.d(180) }), ap(o, 0.6, 0.5)))
    mod(o, 'ring', '头像圈', () => cellRing(o, g, 4, WHITE, B.k(3.5), ap(o, 0.55, 0.4), 'rgba(0,0,0,0.15)', B.k(6)))
    mod(o, 'dots', '页点', () => {
      const k = ap(o, 0.7, 0.4)
      if (k <= 0) return
      const y = B.y(727)
      const x0 = B.x(326)
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      dot(g, x0, y, B.d(3), 'rgba(255,255,255,0.6)')
      dot(g, x0 + B.d(26), y, B.d(7.5), WHITE)
      for (const dx of [56, 85, 117]) dot(g, x0 + B.d(dx), y, B.d(4), 'rgba(0,0,0,0)', 'rgba(255,255,255,0.75)', B.d(1.6))
      c.restore()
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 深色：左侧大图（左下播放时长）+ 右列四张小图 + 白色手写两行（首字黄色）+ 黄色笔刷下划线 + 页码条（c02，502 × 794）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p44-night-strip',
  name: '深色·大图配四连图·手写一句黄笔刷',
  board: { W: 502, H: 794, fx: 1.25, gx: [[-1, 1], [503, 1]], gy: [[-1, 1], [795, 1]] },
  texts: [
    ['time', '时长', '00:12'],
    ['hand', '手写字（*字* 黄色）', '*把*喜欢的事\n变成生活的一部分']
  ],
  rounds: [
    ['roundBig', '大图圆角', 3.2],
    ['roundSub', '小图圆角', 2.6]
  ],
  cells: [
    bc(27, 69, 268, 433, { roundKey: 'roundBig', anim: 'none' }),
    bc(315, 67, 161, 105, { roundKey: 'roundSub' }),
    bc(315, 184, 161, 103, { roundKey: 'roundSub' }),
    bc(315, 298, 161, 137, { roundKey: 'roundSub' }),
    bc(315, 448, 161, 124, { roundKey: 'roundSub' })
  ],
  under: (o, _B, g) => {
    paperBg(o, '#14181C', '#070D12')
    for (const i of [1, 2, 3, 4]) slot(o, g, i, true, 'image')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const yel = pcol(o, 'yelCol', '黄色', '#F5CC2C')
    mod(o, 'frames', '配图细边', () => edge(o, g, B, [0, 1, 2, 3, 4], ap(o, 0, 0.4), 2, 'rgba(255,255,255,0.5)'))
    mod(o, 'time', '播放时长', () => {
      const k = ap(o, 0.3, 0.4)
      if (k <= 0) return
      const ink = pcol(o, 'timeInk', '时长字色', WHITE)
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      const x0 = B.x(52)
      const y = B.y(466)
      playTri(g, x0, y, B.d(8.5), ink)
      line(g, t('time'), x0 + B.d(30), y, HEI(B.k(21), ink, 500, { align: 'left', shadow: SHD }))
      c.restore()
    })
    mod(o, 'hand', '手写字', () => handRows(g, B, t('hand'), [[133, 590], [202, 633.5]], 39, [-7.5, -9.2], pcol(o, 'handInk', '手写字色', WHITE), ap(o, 0.2, 0.9), { ...THIN, accent: yel, shadow: SHD }))
    mod(o, 'swoosh', '黄色笔刷线', () => {
      const k = ap(o, 0.9, 0.6)
      // 一长笔往右上兜、到头折回一小笔（回笔在长笔上方一点）
      taper(g, [B.p(80, 702), B.p(250, 684), B.p(386, 637)], yel, B.d(6.5), k, 0.8, 0.1)
      taper(g, [B.p(386, 637), B.p(334, 648), B.p(285, 659)], yel, B.d(4), clamp(k * 3 - 2, 0, 1), 0.2, 0.15)
    })
    mod(o, 'pager', '页码条', () => {
      const k = ap(o, 0.6, 0.4)
      if (k <= 0) return
      const y = B.y(734)
      const x0 = B.x(120)
      const seg = (a: number, b: number, col: string, lw: number): void => {
        c.beginPath()
        c.moveTo(x0 + B.d(a - 120), y)
        c.lineTo(x0 + B.d(b - 120), y)
        c.strokeStyle = col
        c.lineWidth = B.d(lw)
        c.lineCap = 'round'
        c.stroke()
      }
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      seg(175, 218, pcol(o, 'pagerCol', '页码条颜色', WHITE), 4)
      seg(338, 380, 'rgba(255,255,255,0.32)', 3)
      for (const x of [120, 230, 268, 285]) dot(g, x0 + B.d(x - 120), y, B.d(1.8), 'rgba(255,255,255,0.32)')
      c.restore()
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 米白：左上人像 + 右侧四个藏青图标（关注 / 评论 / 收藏 / 分享）+ 斜蓝签 + 两行主题大字（淡蓝荧光底）+ 核心要点勾选 + 右下书桌图（c03，502 × 794）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p44-topic-checklist',
  name: '米白·人像图标列·主题大字·核心要点勾选',
  board: { W: 502, H: 794, fx: 1.25, gx: [[-1, 1], [503, 1]], gy: [[-1, 1], [795, 1]] },
  texts: [
    ['icons', '图标列（用 / 分隔）', '关注/评论/收藏/分享'],
    ['tag', '蓝签', '本期主题'],
    ['title', '主题大字', '如何保持\n长期的自律?'],
    ['key', '小标题', '核心要点'],
    ['items', '要点（用 / 分隔）', '明确目标/拆解计划/建立习惯']
  ],
  rounds: [['roundBig', '配图圆角', 2.9]],
  cells: [bc(22, 68, 280, 324, face({ roundKey: 'roundBig' })), bc(281, 402, 198, 366, { roundKey: 'roundBig' })],
  under: (o, _B, g) => {
    paperBg(o, '#F8F5F2', '#F6F5F8')
    slot(o, g, 1, false, 'cup')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const bg = pcol(o, 'bgTop', '底色（上）', '#F8F5F2')
    const blue = pcol(o, 'blueCol', '蓝色', '#457EFC')
    const ink = pcol(o, 'ink', '字色', NAVY)
    mod(o, 'icons', '图标列', () => {
      const ic = pcol(o, 'iconCol', '图标颜色', '#1A2752')
      listOf(t('icons'))
        .slice(0, 4)
        .forEach((s, i) => {
          const k = ap(o, 0.1 + i * 0.1, 0.4)
          const x = B.x(360)
          const y = B.y(109 + 72.5 * i)
          pop(g, k, x, y, () => {
            if (i === 2) {
              // 收藏：空心粗边星（不带圆底）
              c.save()
              c.beginPath()
              for (let j = 0; j < 10; j += 1) {
                const a = -Math.PI / 2 + (j * Math.PI) / 5
                const r = B.d(j % 2 ? 7.6 : 16.5)
                const px = x + r * Math.cos(a)
                const py = y + B.d(1.5) + r * Math.sin(a)
                if (j) c.lineTo(px, py)
                else c.moveTo(px, py)
              }
              c.closePath()
              c.fillStyle = WHITE
              c.fill()
              c.lineJoin = 'round'
              c.strokeStyle = ic
              c.lineWidth = B.d(4)
              c.stroke()
              c.restore()
              return
            }
            dot(g, x, y, B.d(17.5), ic)
            if (i === 1) {
              // 评论：圆底里一个白色对话框 + 三个点
              block(g, x - B.d(11.5), y - B.d(7.5), B.d(23), B.d(15), B.d(5), WHITE)
              for (const dx of [-5.5, 0, 5.5]) dot(g, x + B.d(dx), y, B.d(1.7), ic)
            } else fillIco(g, i === 0 ? 'heart' : 'share', x, y + B.d(i === 0 ? 0.5 : 0), B.k(i === 0 ? 11.5 : 10.5), WHITE, ic)
          })
          line(g, s, x + B.d(44), y, HEI(B.k(23), ink, 600, { align: 'left', maxW: B.d(90) }), k)
        })
    })
    // 主题那块白纸压住书桌图的左上角（和底色同色）：只画在书桌图上，只露出一圈淡影
    mod(o, 'sheet', '主题白纸', () => {
      const k = ap(o, 0.25, 0.4)
      if (k <= 0) return
      c.save()
      c.beginPath()
      cellPath(o, 1, B.d(2))
      c.clip()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.shadowColor = 'rgba(30,40,70,0.14)'
      c.shadowBlur = B.d(10)
      c.shadowOffsetY = B.d(2)
      // 只画露在书桌图上的那截（左边本来就被裁掉，画全了元件的外接框会偏到左边）；
      // 左端多伸到格子左边外 40 单位，左边两个圆角和落影都落在裁剪外面，书桌图左上角不露缝
      block(g, B.x(240), B.y(398), B.x(358) - B.x(240), B.d(134), B.d(16), bg)
      c.restore()
    })
    mod(o, 'tag', '蓝签', () => {
      const [x, y] = B.p(90, 384)
      pop(g, ap(o, 0.3, 0.45), x, y, () =>
        tilt(g, x, y, -6, () => {
          block(g, -B.d(69), -B.d(21), B.d(138), B.d(42), B.d(8), blue)
          inkLine(g, t('tag'), 0, B.d(1), HEI(B.k(25), WHITE, 700, { align: 'center', maxW: B.d(124) }))
        })
      )
    })
    mod(o, 'title', '主题大字', () => {
      const k = ap(o, 0.4, 0.7)
      if (k <= 0) return
      const rows = rowsOf(t('title'), 2)
      // 第二行底下一道淡蓝荧光
      const [hx, hy] = B.p(182, 507)
      tilt(g, hx, hy, -6, () => block(g, -B.d(143) * clamp(k * 1.4, 0, 1), -B.d(16), B.d(286) * clamp(k * 1.4, 0, 1), B.d(32), B.d(6), rgba(pcol(o, 'hiCol', '荧光颜色', '#C3D9FB'), 0.9)))
      const ts = HEI(B.k(46), ink, 800, { align: 'center', maxW: B.d(300) })
      const pts: Pt[] = [B.p(134, 442), B.p(178, 497.5)]
      rows.forEach((s, i) => tilt(g, pts[i][0], pts[i][1], -6, () => inkLine(g, s, 0, 0, ts, clamp(k * 2.2 - i * 0.9, 0, 1))))
      taper(g, [B.p(198, 543), B.p(262, 537), B.p(323, 526)], rgba(blue, 0.75), B.d(2.8), clamp(k * 2 - 1, 0, 1), 0.5, 0.3)
    })
    mod(o, 'key', '核心要点', () => {
      const k = ap(o, 0.6, 0.4)
      if (k <= 0) return
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      block(g, B.x(36), B.y(596), B.d(106), B.d(16), B.d(4), rgba(pcol(o, 'hiCol', '荧光颜色', '#C3D9FB'), 0.75))
      line(g, t('key'), B.x(40), B.y(596.5), HEI(B.k(25.5), blue, 800, { align: 'left', maxW: B.d(150) }))
      c.restore()
    })
    mod(o, 'items', '要点', () => {
      const tc = pcol(o, 'tickCol', '勾颜色', '#2E44A8')
      listOf(t('items'))
        .slice(0, 3)
        .forEach((s, i) => {
          const k = ap(o, 0.7 + i * 0.12, 0.4)
          const y = B.y(648.5 + 48.75 * i)
          if (k > 0) {
            // 浅蓝灰圆角小方框（勾选框）+ 压在上面的藏青勾
            c.save()
            c.globalAlpha *= clamp(k * 1.6, 0, 1)
            block(g, B.x(48), y - B.d(11), B.d(24), B.d(24), B.d(6), pcol(o, 'boxCol', '勾选框颜色', '#E3E8F4'))
            c.restore()
            tick(g, B.x(58), y, B.d(9.5) * clamp(k * 1.6, 0, 1), tc, B.d(3))
          }
          line(g, s, B.x(94), y, HEI(B.k(24), ink, 600, { align: 'left', maxW: B.d(170) }), k)
        })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 整屏风景：白色手写标题 + 长箭头 + 右侧撕纸白条（四张小图）连到右下撕纸便签（蓝色手写两行 + 纸飞机）+ 左下白色定位胶囊（c04，506 × 794）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p44-travel-torn-strip',
  name: '整屏风景·手写标题·撕纸四连图·定位胶囊',
  // 横屏 / 方屏：空余插在 x 300（标题、定位胶囊留在左边，撕纸白条 + 便签贴右边）
  board: { W: 506, H: 794, fx: 1.25, gx: [[300, 1]], gy: [[-1, 1], [795, 1]] },
  texts: [
    ['title', '手写标题', '去看一看\n这个世界'],
    ['pin', '定位', '希腊·圣托里尼'],
    ['note', '便签手写', '生活不止眼前的苟且\n还有诗和远方']
  ],
  rounds: [['roundSub', '小图圆角', 2.8]],
  // 整屏风景从四张小图那里挖洞（小图没放素材时露出底下的占位）
  cells: [hostUnder(506, 794, [1, 2, 3, 4]), ...[192, 311, 426, 541].map((y) => bc(370, y, 113, 105, { roundKey: 'roundSub' }))],
  under: (o, _B, g) => {
    for (const i of [1, 2, 3, 4]) slot(o, g, i, false, 'image')
  },
  over: (o, t, g, B) => {
    const c = o.c
    // 右边这组跟着版面右边走（缝在 x 300，跨缝的元件按右边落位，横向按 fx 拉开）
    const f = fxOf(B, 320, 500)
    const R = (x: number, y: number): Pt => [B.x(506) - B.d(506 - x) * f, B.y(y)]
    // 左边这组跟着版面左边走
    const L = (x: number, y: number): Pt => [B.x(0) + B.d(x) * f, B.y(y)]
    const ink = pcol(o, 'handInk', '标题字色', WHITE)
    const blue = pcol(o, 'noteInk', '便签字色', '#2450D8')
    // 白条 + 便签一整张撕纸（压在照片上、垫在小图下面）
    mod(o, 'paper', '撕纸白条', () => {
      const k = ap(o, 0, 0.5)
      if (k <= 0) return
      const pts: Pt[] = [R(352, 178), R(512, 174), R(512, 800), R(194, 800), R(197, 724), R(213, 686), R(246, 663), R(302, 652), R(346, 641)]
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.shadowColor = 'rgba(20,40,80,0.22)'
      c.shadowBlur = B.d(12)
      c.shadowOffsetY = B.d(3)
      // 小图从纸上露出来（纸画在小图外面）
      outside(o, [1, 2, 3, 4], () => {
        c.beginPath()
        roughPoly(c, pts, B.d(2.4), B.d(8), 4)
        c.fillStyle = rgba(pcol(o, 'paperCol', '撕纸颜色', '#F7FBFF'), 0.97)
        c.fill()
      })
      c.restore()
    })
    mod(o, 'title', '手写标题', () => handRows(g, B, t('title'), [[192.6, 96.8], [248.3, 148.4]], 49, -14, ink, ap(o, 0.15, 0.9), { ...THIN, shadow: SHD }))
    mod(o, 'arrow', '长箭头', () => {
      const k = ap(o, 0.9, 0.6)
      if (k <= 0) return
      const pts: Pt[] = [L(150, 214), L(290, 182), L(430, 141)]
      taper(g, pts, ink, B.d(3.6), k, 0.5, 0.35)
      if (k >= 0.98) arrowTip(g, pts[2][0], pts[2][1], Math.atan2(pts[2][1] - pts[1][1], pts[2][0] - pts[1][0]), B.d(15), ink, B.d(3))
      // 标题右上一只小纸飞机
      const [px, py] = L(336, 54)
      if (k > 0.3) planeLine(g, px, py, B.d(13), ink, B.d(2.4), -22)
    })
    mod(o, 'pin', '定位胶囊', () =>
      slideIn(g, ap(o, 0.4, 0.5), -B.d(24), () => {
        const s = t('pin')
        if (!s) return
        const ts = HEI(B.k(20.5), pcol(o, 'pinInk', '定位字色', '#252B45'), 600, { align: 'left', maxW: B.d(300) })
        const x0 = B.x(28)
        const yc = B.y(647.5)
        const w = B.d(66 + 20) + widest(g, [s], ts)
        c.save()
        c.shadowColor = 'rgba(20,40,80,0.18)'
        c.shadowBlur = B.d(10)
        c.shadowOffsetY = B.d(3)
        block(g, x0, yc - B.d(27.5), w, B.d(55), B.d(27.5), rgba(pcol(o, 'pillCol', '胶囊颜色', '#FFFFFF'), 0.94))
        c.restore()
        fillIco(g, 'pin', x0 + B.d(32), yc, B.k(13), pcol(o, 'pinCol', '定位针颜色', '#1345BD'))
        line(g, s, x0 + B.d(66), yc + B.d(0.5), ts)
      })
    )
    mod(o, 'note', '便签手写', () => {
      const k = ap(o, 0.5, 0.9)
      handPx(g, t('note'), [R(341, 700), R(346, 740)], B.k(29), -11.5, blue, k, THIN)
      const k2 = clamp(k * 2 - 1, 0, 1)
      if (k2 <= 0) return
      const [px, py] = R(462, 717)
      planeLine(g, px, py, B.d(19), blue, B.d(2.6), -32)
      taper(g, [R(285, 792), R(352, 772), R(415, 760)], blue, B.d(3.6), k2, 0.6, 0.25)
      penPath(g, [R(415, 760), R(428, 748), R(440, 746), R(450, 733)], blue, k2, B.d(2.4))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 深蓝：白色手写「我的 / 必看电影清单」+ 场记板 + 黄色下划线 + 四行细边框（白圆编号 + 缩略图 + 片名 / 一句话）（c05，506 × 766）
// ═══════════════════════════════════════════════════════════════════

/** c05 / c10 这种一行一格的列表：第 i 行的竖向偏移（参考像素） */
const ROW05 = 132.3

talk({
  id: 'p44-movie-list',
  name: '深蓝·手写片单·四行编号缩略图',
  board: { W: 506, H: 766, fx: 1.25, gx: [[-1, 1], [507, 1]], gy: [[-1, 1], [767, 1]] },
  texts: [
    ['title', '手写标题', '我的\n必看电影清单'],
    ['names', '片名（用 / 分隔）', '《肖申克的救赎》/《海上钢琴师》/《星际穿越》/《阿甘正传》'],
    ['lines', '一句话（用 / 分隔）', '希望永远不会熄灭/一生只为音乐/爱是超越时间的存在/人生就像一盒巧克力']
  ],
  rounds: [['roundSub', '缩略图圆角', 2]],
  // 四张缩略图 = 四路素材（第 0 格 = 主画面）
  cells: [0, 1, 2, 3].map((i) => bc(108, 233 + ROW05 * i, 143, 95, { roundKey: 'roundSub', anim: i ? 'fade' : 'none' })),
  under: (o, _B, g) => {
    paperBg(o, '#101A26', '#0A1828')
    for (const i of [1, 2, 3]) slot(o, g, i, true, 'video')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'handInk', '手写字色', WHITE)
    mod(o, 'title', '手写标题', () => handRows(g, B, t('title'), [[139.5, 92.5], [233, 134.6]], [38, 42], -7, ink, ap(o, 0, 0.9), THIN))
    mod(o, 'clap', '场记板', () => {
      const k = ap(o, 0.6, 0.4)
      pop(g, k, B.x(422), B.y(97), () => {
        clapper(g, B.x(422), B.y(100), B.d(18), ink, B.d(2.6))
        penPath(g, [B.p(447, 72), B.p(457, 64)], ink, 1, B.d(2.2))
        penPath(g, [B.p(452, 82), B.p(466, 80)], ink, 1, B.d(2.2))
      })
    })
    mod(o, 'swoosh', '黄色下划线', () => {
      const k = ap(o, 0.8, 0.6)
      const yel = pcol(o, 'yelCol', '下划线颜色', '#E9B926')
      taper(g, [B.p(122, 199), B.p(270, 169), B.p(428, 140)], yel, B.d(4.6), k, 0.75, 0.15)
      taper(g, [B.p(428, 140), B.p(414, 145), B.p(400, 150)], yel, B.d(3), clamp(k * 3 - 2, 0, 1), 0.3, 0.2)
    })
    const names = listOf(t('names'))
    const lines = listOf(t('lines'))
    mod(o, 'rows', '四行片单', () =>
      [0, 1, 2, 3].forEach((i) => {
        const k = ap(o, 0.2 + i * 0.12, 0.45)
        if (k <= 0) return
        const dy = ROW05 * i
        c.save()
        c.globalAlpha *= clamp(k * 1.5, 0, 1)
        outside(o, [i], () => block(g, B.x(33), B.y(230 + dy), B.x(472) - B.x(33), B.d(104), B.d(22), 'rgba(255,255,255,0.035)', rgba(pcol(o, 'lineCol', '边框颜色', '#DCE4F0'), 0.5), B.d(2.4)))
        cellRing(o, g, i, 'rgba(255,255,255,0.55)', B.k(1.6), 1)
        dot(g, B.x(73), B.y(269.5 + dy), B.d(27.5), pcol(o, 'numCol', '编号底色', '#FDFCFD'))
        inkLine(g, `${String(i + 1).padStart(2, '0')}`, B.x(73), B.y(270.5 + dy), HEI(B.k(22), pcol(o, 'numInk', '编号字色', '#0F1521'), 700, { align: 'center' }))
        // 编号下面一个淡淡的小十字
        c.strokeStyle = 'rgba(255,255,255,0.28)'
        c.lineWidth = B.d(1.6)
        c.beginPath()
        c.moveTo(B.x(73) - B.d(4), B.y(316 + dy))
        c.lineTo(B.x(73) + B.d(4), B.y(316 + dy))
        c.moveTo(B.x(73), B.y(312 + dy))
        c.lineTo(B.x(73), B.y(320 + dy))
        c.stroke()
        c.restore()
        line(g, names[i] ?? '', B.x(268), B.y(263 + dy), HEI(B.k(21.5), pcol(o, 'nameInk', '片名字色', '#E9EDF3'), 600, { align: 'left', maxW: B.d(200) }), k)
        line(g, lines[i] ?? '', B.x(272), B.y(301.5 + dy), HEI(B.k(19), pcol(o, 'lineInk', '一句话字色', '#AEB5C0'), 500, { align: 'left', maxW: B.d(192) }), k)
      })
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 粉米色：左侧大圆角人像 + 右列四张特写（白边）+ 粉色斜横幅「新手化妆教程」+ 手写副标题 + 三步圆图标（→ 相连）（c06，502 × 766）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p44-makeup-steps',
  name: '粉米·人像配四特写·化妆横幅·三步图标',
  board: { W: 502, H: 766, fx: 1.25, gx: [[-1, 1], [503, 1]], gy: [[-1, 1], [767, 1]] },
  texts: [
    ['banner', '横幅', '新手化妆教程'],
    ['sub', '副标题', '3步打造自然清透妆'],
    ['steps', '三步（用 / 分隔）', '底妆/眼妆/唇妆']
  ],
  rounds: [
    ['roundBig', '人像圆角', 6],
    ['roundSub', '特写圆角', 1.2]
  ],
  cells: [
    bc(30, 38, 328, 432, face({ roundKey: 'roundBig' })),
    bc(370, 62, 100, 73, { roundKey: 'roundSub' }),
    bc(370, 150, 100, 95, { roundKey: 'roundSub' }),
    bc(370, 262, 100, 93, { roundKey: 'roundSub' }),
    bc(370, 368, 100, 90, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    paperBg(o, '#FDF4F1', '#FEF2EF')
    // 右列四张特写垫在一条淡粉白的纸上
    block(g, B.x(357), B.y(48), B.x(482) - B.x(357), B.d(424), B.d(10), 'rgba(255,255,255,0.45)')
    for (const i of [1, 2, 3, 4]) slot(o, g, i, false, 'eye')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', '#1E263D')
    mod(o, 'frames', '配图白边', () => [0, 1, 2, 3, 4].forEach((i) => cellRing(o, g, i, WHITE, B.k(i ? 3.5 : 3), ap(o, 0, 0.4), 'rgba(160,90,80,0.18)', B.k(6))))
    mod(o, 'banner', '粉色横幅', () => {
      const k = ap(o, 0.2, 0.5)
      if (k <= 0) return
      const [x, y] = B.p(182, 497)
      tilt(g, x, y, -4, () => {
        c.save()
        c.globalAlpha *= clamp(k * 1.5, 0, 1)
        c.shadowColor = 'rgba(160,90,80,0.15)'
        c.shadowBlur = B.d(8)
        block(g, -B.d(148) * clamp(k * 1.3, 0, 1), -B.d(40), B.d(296) * clamp(k * 1.3, 0, 1), B.d(80), B.d(14), rgba(pcol(o, 'bannerCol', '横幅颜色', '#F9CDC6'), 0.95), 'rgba(255,255,255,0.85)', B.d(3))
        c.restore()
        inkLine(g, t('banner'), 0, B.d(1), { ...hand(ink, THIN), size: B.k(38), align: 'center', maxW: B.d(270) }, clamp(k * 1.6 - 0.4, 0, 1))
      })
    })
    mod(o, 'sub', '手写副标题', () => handRows(g, B, t('sub'), [[249, 563]], 32, -4, ink, ap(o, 0.45, 0.7), THIN))
    mod(o, 'steps', '三步图标', () => {
      const icons = ['jar', 'eye', 'lip'] as const
      const cols = ['#7B483C', '#8A6236', '#D9827D']
      const disc = pcol(o, 'discCol', '圆底颜色', '#FCD3C2')
      listOf(t('steps'))
        .slice(0, 3)
        .forEach((s, i) => {
          const k = ap(o, 0.55 + i * 0.15, 0.4)
          const x = B.x(95 + 155 * i)
          const y = B.y(660)
          pop(g, k, x, y, () => {
            dot(g, x, y, B.d(37), rgba(disc, 0.9))
            glyph(g, icons[i], x, y, B.k(i === 1 ? 23 : 21), cols[i], { lw: B.k(3) })
          })
          line(g, s, x, B.y(715), HEI(B.k(22.5), ink, 600, { align: 'center', maxW: B.d(110) }), k)
          if (i < 2 && k > 0.5) {
            // 两步之间的小箭头
            const ax = B.x(172 + 155 * i)
            const ac = pcol(o, 'arrowCol', '箭头颜色', '#976A59')
            penPath(g, [[ax - B.d(6), y], [ax + B.d(6), y]], ac, 1, B.d(2.4))
            arrowTip(g, ax + B.d(7), y, 0, B.d(6), ac, B.d(2.4), 0.75)
          }
        })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 深色：黑白山峰大图 + 右侧白色手写三行 + 短线 + 一段四行文字（几处蓝色笔刷下划线）+ 底部小图 + 播放胶囊（圆头像 ▶ 时长）（c07，502 × 766）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p44-mountain-poem',
  name: '深色·黑白大图·手写诗句·段落·头像播放条',
  board: { W: 502, H: 766, fx: 1.25, gx: [[-1, 1], [503, 1]], gy: [[-1, 1], [767, 1]] },
  texts: [
    ['poem', '手写诗句', '山有\n峰顶\n海有彼岸'],
    ['para', '段落', '人生就像一场旅行\n不必在乎目的地\n重要的是沿途的风景\n和看风景的心情。'],
    ['time', '时长', '00:32']
  ],
  rounds: [
    ['roundBig', '大图圆角', 3.2],
    ['roundSub', '小图圆角', 3]
  ],
  // 圆头像 = 主画面（人脸格），大图 / 小图 = 两路素材
  cells: [bc(37, 70, 263, 302, { roundKey: 'roundBig' }), bc(53, 592, 175, 128, { roundKey: 'roundSub' }), bcircle(314, 658, 80, face())],
  under: (o, _B, g) => {
    paperBg(o, '#131416', '#0D1013')
    slot(o, g, 0, true, 'mountain')
    slot(o, g, 1, true, 'mountain')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', '#F1F1F1')
    mod(o, 'frames', '配图细边', () => [0, 1].forEach((i) => cellRing(o, g, i, 'rgba(225,225,225,0.85)', B.k(2.6), ap(o, 0, 0.4))))
    mod(o, 'poem', '手写诗句', () => {
      const ts = { ...hand(ink, THIN), size: B.k(36), align: 'left' as const, maxW: B.d(160) }
      rowsOf(t('poem')).forEach((s, i) => line(g, s, B.x(332), B.y([122, 180.5, 242][i]), ts, clamp(ap(o, 0.15, 0.9) * 3.3 - i, 0, 1)))
    })
    mod(o, 'rule', '短线', () => {
      const k = ap(o, 0.6, 0.4)
      if (k <= 0) return
      c.save()
      c.strokeStyle = rgba(ink, 0.85)
      c.lineWidth = B.d(3)
      c.beginPath()
      c.moveTo(B.x(331), B.y(319))
      c.lineTo(B.x(331) + B.d(71) * k, B.y(319))
      c.stroke()
      c.restore()
    })
    mod(o, 'marks', '蓝色笔刷下划线', () => {
      const k = ap(o, 0.9, 0.6)
      const col = pcol(o, 'markCol', '下划线颜色', '#2066B4')
      taper(g, [B.p(54, 472), B.p(110, 471.5), B.p(166, 468)], col, B.d(6), k, 0.4, 0.3)
      taper(g, [B.p(68, 510.5), B.p(98, 509.5), B.p(128, 507)], col, B.d(6), clamp(k * 1.5 - 0.3, 0, 1), 0.4, 0.3)
      taper(g, [B.p(75, 547), B.p(86, 546.5), B.p(98, 545.5)], col, B.d(5), clamp(k * 2 - 1, 0, 1), 0.4, 0.3)
    })
    mod(o, 'para', '段落', () => rowsText(g, rowsOf(t('para'), 4), B.x(54), B.y(415), B.d(39), HEI(B.k(23.5), pcol(o, 'paraInk', '段落字色', '#E3E3E3'), 500, { align: 'left', maxW: B.d(250) }), ap(o, 0.3, 1)))
    mod(o, 'player', '播放胶囊', () =>
      rise(g, ap(o, 0.5, 0.5), B.d(16), () => {
        outside(o, [2], () => block(g, B.x(262), B.y(607), B.x(455) - B.x(262), B.d(103), B.d(18), 'rgba(255,255,255,0.04)', 'rgba(255,255,255,0.24)', B.d(2)))
        cellRing(o, g, 2, WHITE, B.k(3), 1)
        const tc = pcol(o, 'timeInk', '时长字色', WHITE)
        playTri(g, B.x(378), B.y(658), B.d(8), tc)
        line(g, t('time'), B.x(397), B.y(658.5), HEI(B.k(19), tc, 500, { align: 'left' }))
      })
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 纸感手账：两张斜放撕边相片（人像 + 街景）+ 相机线稿 + 米黄便签「今日行程」勾选四项 + 蓝色定位针 + 手写两行 + 手绘心（c08，506 × 766）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p44-diary-itinerary',
  name: '手账·斜放相片·今日行程便签·手写约会',
  // 横屏 / 方屏：横向拉开到 1.8 倍（两张相片往左、便签 / 相机 / 定位针 / 手写往右；便签里的四项跟着便签、手写两行 + 下划线 + 心整组走）
  board: { W: 506, H: 766, fx: 1.25, gx: [[-1, 1], [507, 1]], gy: [[-1, 1], [767, 1]], wide: { fx: 1.8 } },
  texts: [
    ['tag', '便签标题', '今日行程'],
    ['items', '行程（用 / 分隔）', '打卡网红咖啡店/逛城市公园/拍美照/吃美食'],
    ['hand', '手写字', '和喜欢的生活\n来一场约会']
  ],
  rounds: [['roundPic', '相片圆角', 0]],
  cells: [bc(60, 66, 256, 371, face({ rotate: -5, roundKey: 'roundPic' })), bc(48, 483, 206, 196, { rotate: -7, roundKey: 'roundPic' })],
  under: (o, B, g) => {
    paperBg(o, '#F5F6F2', '#ECE8E2')
    paperMat(o, B, 0, 14, 22, 3, '#FBFBFA', 2)
    paperMat(o, B, 1, 11, 24, 7, '#FBFBFA', 2)
    slot(o, g, 1, false, 'home')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', '#2D2C26')
    mod(o, 'camera', '相机线稿', () => pop(g, ap(o, 0.3, 0.4), B.x(447), B.y(202), () => glyph(g, 'camera', B.x(447), B.y(202), B.k(28), ink, { lw: B.k(2.6) })))
    mod(o, 'note', '行程便签', () =>
      rise(g, ap(o, 0.15, 0.5), B.d(20), () => {
        const [cx, cy] = B.p(378, 377)
        sheet(g, cx, cy, B.d(242), B.d(278), -2, pcol(o, 'noteCol', '便签颜色', '#FDF9E5'), B.d(1.2), 5)
        tilt(g, cx, cy, -2, () => {
          // 标题压一块黄色荧光
          block(g, -B.d(100), -B.d(128), B.d(140), B.d(42), B.d(8), rgba(pcol(o, 'hiCol', '荧光颜色', '#F8E79A'), 0.95))
          inkLine(g, t('tag'), -B.d(30), -B.d(106), { ...hand(ink, THIN), size: B.k(30), align: 'center', maxW: B.d(130) })
        })
      })
    )
    mod(o, 'items', '勾选四项', () => {
      const bx = pcol(o, 'tickCol', '勾颜色', '#4F7B5E')
      // 跟着便签（中心 x 378）走
      const N = grp(B, 378)
      listOf(t('items'))
        .slice(0, 4)
        .forEach((s, i) => {
          const k = ap(o, 0.35 + i * 0.1, 0.4)
          if (k <= 0) return
          const [x, y] = N(290 - i * 1.6, 338 + 45.5 * i)
          tilt(g, x, y, -4, () => {
            c.save()
            c.globalAlpha *= clamp(k * 1.6, 0, 1)
            block(g, -B.d(8.5), -B.d(8.5), B.d(17), B.d(17), B.d(2.5), 'rgba(0,0,0,0)', bx, B.d(2))
            tick(g, B.d(1), -B.d(1), B.d(7), bx, B.d(2.4))
            c.restore()
            line(g, s, B.d(22), 0, { ...hand(ink, THIN), size: B.k(21), align: 'left', maxW: B.d(170) }, k)
          })
        })
    })
    mod(o, 'pin', '定位针', () =>
      pop(g, ap(o, 0.6, 0.4), B.x(404), B.y(527), () => {
        const blue = pcol(o, 'pinCol', '定位针颜色', '#2F5EC6')
        glyph(g, 'pin', B.x(404), B.y(527), B.k(17), blue, { lw: B.k(2.6) })
        dot(g, B.x(404), B.y(522), B.d(4), '#E8503C')
        c.save()
        c.strokeStyle = rgba(blue, 0.35)
        c.lineWidth = B.d(1.6)
        c.beginPath()
        c.ellipse(B.x(404), B.y(552), B.d(20), B.d(3), 0, 0, TAU)
        c.stroke()
        c.restore()
      })
    )
    // 手写两行 + 下划线 + 心一整组（锚在第一行 x 366）
    const H = grp(B, 366)
    mod(o, 'hand', '手写字', () => handPx(g, t('hand'), [H(366, 615), H(340, 662)], [B.k(33), B.k(31)], -11, ink, ap(o, 0.5, 0.8), THIN))
    mod(o, 'doodle', '下划线 + 心', () => {
      const k = ap(o, 1, 0.5)
      taper(g, [H(265, 712), H(345, 697), H(428, 672)], ink, B.d(3.2), k, 0.5, 0.3)
      dHeart(g, ...H(455, 662), B.k(13), ink, k, false, 'hand')
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 左右对比：左右两半口播（白缝隔开，横屏 / 方屏收成居中一栏）+ 左下斜贴白纸手写「过去的我 VS 现在的我」+ 右下白卡四项圆圈清单（c09，506 × 792）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p44-split-then-now',
  name: '左右对比·过去 VS 现在·圆圈清单',
  board: { W: 506, H: 792, fx: 1.25, gx: [[-1, 1], [507, 1]] },
  texts: [
    ['past', '左上一行', '过去的我'],
    ['vs', '中间', 'VS'],
    ['now', '下一行', '现在的我'],
    ['items', '清单（用 / 分隔）', '更自信/更独立/更快乐/更好的自己']
  ],
  // 两半上下贴画面边（竖条人像不加 face、不切圆角）；中间留 3 的白缝
  rounds: [['roundPic', '画面圆角', 0]],
  cells: [bc(0, 0, 252, 792, { anim: 'none', roundKey: 'roundPic' }, 'x', 'tb'), bc(255, 0, 251, 792, { roundKey: 'roundPic' }, 'x', 'tb')],
  under: (o, _B, g) => slot(o, g, 1, false, 'user'),
  over: (o, t, g, B) => {
    const c = o.c
    room(o, [0, 1])
    mod(o, 'seam', '中缝', () => block(g, B.x(252), 0, B.x(255) - B.x(252), o.h, 0, rgba(pcol(o, 'seamCol', '中缝颜色', WHITE), 0.9)))
    const navy = pcol(o, 'ink', '字色', '#1F2A55')
    mod(o, 'paper', '手写白纸', () =>
      rise(g, ap(o, 0.15, 0.5), B.d(24), () => {
        const [cx, cy] = B.p(133, 603)
        sheet(g, cx, cy, B.d(224), B.d(206), -5, pcol(o, 'paperCol', '白纸颜色', '#F4F4F4'), B.d(1.2), 9)
        tape(g, ...B.p(32, 512), B.k(46), -40, 'rgba(160,190,225,0.7)')
        const k = ap(o, 0.3, 0.8)
        handRows(g, B, t('past'), [[110, 557]], 30, -5, navy, k, THIN)
        handRows(g, B, t('vs'), [[134, 601]], 25, -5, pcol(o, 'vsCol', 'VS 颜色', '#3B63C4'), clamp(k * 1.6 - 0.3, 0, 1), THIN)
        handRows(g, B, t('now'), [[142, 651]], 30, -5, navy, clamp(k * 1.6 - 0.6, 0, 1), THIN)
      })
    )
    mod(o, 'list', '圆圈清单', () =>
      slideIn(g, ap(o, 0.25, 0.5), B.d(30), () => {
        const x0 = B.x(278)
        const y0 = B.y(505)
        c.save()
        c.shadowColor = 'rgba(30,40,60,0.18)'
        c.shadowBlur = B.d(12)
        c.beginPath()
        rrCorners(c, x0, y0, B.x(506) - x0, o.h - y0 + B.d(2), [B.d(22), 0, 0, 0])
        c.fillStyle = rgba(pcol(o, 'cardCol', '白卡颜色', '#F9FBFC'), pnum(o, 'cardA', '白卡不透明度', 0.94, 0, 1, 0.01))
        c.fill()
        c.restore()
        const rc = pcol(o, 'ringCol', '圆圈颜色', '#5E6677')
        listOf(t('items'))
          .slice(0, 4)
          .forEach((s, i) => {
            const y = B.y(551.5 + 61.3 * i)
            dot(g, B.x(318), y, B.d(10.5), 'rgba(0,0,0,0)', rc, B.d(2.2))
            line(g, s, B.x(350), y, HEI(B.k(21), pcol(o, 'itemInk', '清单字色', '#3A4255'), 500, { align: 'left', maxW: B.d(140) }))
          })
      })
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 浅绿米色：手写「提升幸福感的 / 3件小事」+ 心 + 笑脸 + 下划线；三行白卡（左图 + 左上淡绿编号圆 + 右侧两行字）+ 右下卷线箭头（c10，502 × 792）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p44-three-small-things',
  name: '浅绿米·手写三件小事·三行图卡',
  board: { W: 502, H: 792, fx: 1.25, gx: [[-1, 1], [503, 1]], gy: [[-1, 1], [793, 1]] },
  texts: [
    ['title', '手写标题', '提升幸福感的\n3件小事'],
    ['heads', '每行标题（用 / 分隔）', '早起/阅读/记录'],
    ['subs', '每行说明（用 / 分隔）', '迎接阳光/沉淀自己/生活的美好']
  ],
  rounds: [['roundSub', '配图圆角', 3.4]],
  // 配图比白卡高一点（上下各探出一截）
  cells: [0, 1, 2].map((i) => bc(57, [220, 395, 569][i], 242, [147, 149, 161][i], { roundKey: 'roundSub', anim: i ? 'fade' : 'none' })),
  under: (o, _B, g) => {
    paperBg(o, '#EEEEE4', '#F0F1E6')
    for (const i of [1, 2]) slot(o, g, i, false, 'image')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', '#22304A')
    mod(o, 'title', '手写标题', () => handRows(g, B, t('title'), [[183, 88], [195, 150]], [40, 56], [-9, -10], ink, ap(o, 0, 0.9), THIN))
    mod(o, 'doodle', '心 + 笑脸 + 下划线', () => {
      const k = ap(o, 0.7, 0.5)
      dHeart(g, ...B.p(338, 71), B.k(8), ink, k, false, 'hand')
      dSmile(g, ...B.p(383, 101), B.k(17), ink, k)
      taper(g, [B.p(125, 205), B.p(250, 182), B.p(382, 151)], pcol(o, 'lineCol', '下划线颜色', '#7E907A'), B.d(3.2), k, 0.5, 0.3)
    })
    const heads = listOf(t('heads'))
    const subs = listOf(t('subs'))
    mod(o, 'rows', '三行图卡', () =>
      [0, 1, 2].forEach((i) => {
        const k = ap(o, 0.15 + i * 0.15, 0.5)
        if (k <= 0) return
        const cy = [225, 400, 574][i]
        const ty = [263.5, 440, 620][i]
        rise(g, k, B.d(16), () => {
          whiteCard(o, g, B, B.x(35), B.y(cy), B.x(476) - B.x(35), B.d([133, 134, 142][i]), 22, 1, [i], 0.92, WHITE)
          cellRing(o, g, i, WHITE, B.k(3.5), 1)
          dot(g, B.x(79), B.y([251, 426, 600][i]), B.d(32), rgba(pcol(o, 'numCol', '编号底色', '#DCE6D2'), 0.95))
          inkLine(g, `${String(i + 1).padStart(2, '0')}`, B.x(79), B.y([252, 427, 601][i]), HEI(B.k(23), pcol(o, 'numInk', '编号字色', '#2E3A3A'), 700, { align: 'center' }))
          const ts = HEI(B.k(22), ink, 500, { align: 'left', maxW: B.d(135) })
          line(g, heads[i] ?? '', B.x(332), B.y(ty), ts)
          line(g, subs[i] ?? '', B.x(332), B.y(ty + 44), ts)
        })
      })
    )
    mod(o, 'curl', '卷线箭头', () => {
      const k = ap(o, 0.9, 0.6)
      const pts: Pt[] = [B.p(372, 766), B.p(392, 760), B.p(408, 748), B.p(412, 737), B.p(404, 734), B.p(402, 744), B.p(414, 746), B.p(428, 728), B.p(447, 694)]
      penPath(g, pts, ink, k, B.d(2.6))
      if (k >= 0.98) arrowTip(g, ...B.p(447, 694), Math.atan2(-34, 19), B.d(11), ink, B.d(2.6))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 米色手账：手写「做一件 / 让自己开心的事」+ 铅笔 + 笑脸；斜放大相片（口播）+ 下方小条图 + 右侧竖相片 + 蓝胶带；左下斜便签勾选四项；「Good Vibes」+ 心（c11，502 × 792）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p44-good-vibes-collage',
  name: '手账·斜放三相片·蓝胶带·开心清单',
  // 横屏 / 方屏：横向拉开到 1.8 倍，三张相片跟着变宽（胶带跟着相片角）；标题 + 铅笔 + 笑脸、Good Vibes + 心各自整组走
  board: { W: 502, H: 792, fx: 1.25, gx: [[-1, 1], [503, 1]], gy: [[-1, 1], [793, 1]], wide: { fx: 1.8 } },
  texts: [
    ['title', '手写标题', '做一件\n让自己开心的事'],
    ['items', '清单（用 / 分隔）', '听歌/拍照/发呆/享受当下'],
    ['vibes', '英文手写', 'Good\nVibes']
  ],
  rounds: [['roundPic', '相片圆角', 0]],
  // 右侧竖相片 = 主画面（人脸格最后画，正好压在大相片右下角上面，和参考一样）；大相片 / 下方条图 = 两路素材
  cells: [
    { ...bc(45, 173, 420, 255, { rotate: -6, roundKey: 'roundPic' }), wide: { stretch: 'x' } },
    { ...bc(75, 437, 230, 150, { rotate: -6, roundKey: 'roundPic' }), wide: { stretch: 'x' } },
    { ...bc(305, 305, 160, 285, face({ rotate: -1.5, roundKey: 'roundPic' })), wide: { stretch: 'x' } }
  ],
  under: (o, B, g) => {
    paperBg(o, '#F5EEE6', '#F3E7DB')
    paperMat(o, B, 0, 9, 9, 2, '#FBFAF7', 1.4)
    paperMat(o, B, 1, 8, 8, 5, '#FBFAF7', 1.4)
    paperMat(o, B, 2, 7, 9, 8, '#FBFAF7', 1.4)
    slot(o, g, 0, false, 'user')
    slot(o, g, 1, false, 'leaf')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', '#26304A')
    // 相片白边：被前一张压住的那截在 under 里画不出来，这里补一圈（条图的边不压到竖相片上）
    mod(o, 'frames', '相片白边', () => {
      const k = ap(o, 0, 0.4)
      cellRing(o, g, 1, '#FBFAF7', B.k(8), k, '', 0, 0, [2])
      cellRing(o, g, 2, '#FBFAF7', B.k(7), k, 'rgba(40,30,20,0.18)', B.k(8))
    })
    // 标题两行 + 铅笔 + 笑脸一整组（锚在第一行 x 165）
    const T = grp(B, 165)
    mod(o, 'title', '手写标题', () => handPx(g, t('title'), [T(165, 82), T(216, 126)], [B.k(30), B.k(30)], -10, ink, ap(o, 0, 0.9), THIN))
    mod(o, 'icons', '铅笔 + 笑脸', () => {
      const k = ap(o, 0.6, 0.4)
      const [px, py] = T(80, 104)
      pop(g, k, px, py, () => tilt(g, px, py, -35, () => glyph(g, 'pen', 0, 0, B.k(17), ink, { lw: B.k(2.4) })))
      dSmile(g, ...T(356, 82), B.k(15), ink, k)
    })
    mod(o, 'tapes', '蓝胶带', () => {
      const k = ap(o, 0.3, 0.4)
      const col = rgba(pcol(o, 'tapeCol', '胶带颜色', '#76A0DE'), 0.62)
      const T: Array<[number, number, number, number]> = [
        [72, 432, 70, -35],
        [122, 515, 56, 75],
        [457, 312, 56, 72],
        [330, 600, 56, -8],
        [302, 150, 40, 80]
      ]
      T.forEach(([x, y, w, r], j) => tape(g, ...B.p(x, y), B.k(w), r, col, clamp(k * 2 - j * 0.15, 0, 1)))
    })
    mod(o, 'note', '开心清单', () =>
      rise(g, ap(o, 0.35, 0.5), B.d(20), () => {
        const [cx, cy] = B.p(148, 652)
        sheet(g, cx, cy, B.d(226), B.d(206), -12, pcol(o, 'noteCol', '便签颜色', '#F8F5EE'), B.d(1), 4)
        const tc = pcol(o, 'tickCol', '勾颜色', '#4F8A60')
        tilt(g, cx, cy, -12, () =>
          listOf(t('items'))
            .slice(0, 4)
            .forEach((s, i) => {
              const y = -B.d(66) + B.d(44) * i
              tick(g, -B.d(76), y, B.d(6.5), tc, B.d(2.2))
              line(g, s, -B.d(58), y, { ...hand(ink, THIN), size: B.k(21), align: 'left', maxW: B.d(150) })
            })
        )
      })
    )
    mod(o, 'vibes', 'Good Vibes', () => {
      const k = ap(o, 0.7, 0.6)
      const ts = { size: B.k(33), family: FONT.script, weight: 700, color: ink, align: 'center' as const }
      // 两行 + 心一整组（锚在 x 350）
      const V = grp(B, 350)
      rowsOf(t('vibes'), 2).forEach((s, i) => slant(g, s, V(350 + 14 * i, 0)[0] - B.d(40), B.y(672 + 36 * i), -15, { ...ts, align: 'left' }, clamp(k * 2.2 - i, 0, 1)))
      dHeart(g, ...V(431, 638), B.k(13), ink, k, false, 'hand')
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 米橘色：手写「今日美食分享」+ 笑脸 + 黄色荧光「超简单的番茄意面」；撕边大图（主画面）+ 三张编号小图 + 斜放第四张 + 手写「美食能治愈一切」（c12，506 × 792）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p44-food-recipe',
  name: '米橘·美食分享·撕边大图·四步编号图',
  board: { W: 506, H: 792, fx: 1.25, gx: [[-1, 1], [507, 1]], gy: [[-1, 1], [793, 1]] },
  texts: [
    ['title', '手写标题', '今日美食分享'],
    ['tag', '荧光标签', '超简单的番茄意面'],
    ['hand', '底部手写', '美食能治愈一切']
  ],
  rounds: [
    ['roundBig', '大图圆角', 0],
    ['roundSub', '小图圆角', 2.4]
  ],
  cells: [
    bc(42, 152, 422, 287, { anim: 'none', roundKey: 'roundBig' }),
    bc(45, 462, 140, 116, { roundKey: 'roundSub' }),
    bc(197, 462, 136, 116, { roundKey: 'roundSub' }),
    bc(347, 462, 128, 116, { roundKey: 'roundSub' }),
    bc(140, 598, 250, 102, { roundKey: 'roundSub', rotate: -3 })
  ],
  under: (o, B, g) => {
    paperBg(o, '#FAECE1', '#FBEADB')
    paperMat(o, B, 0, 8, 8, 6, '#FDFBF8', 2.2)
    for (const i of [1, 2, 3, 4]) slot(o, g, i, false, 'food')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', '#2A2622')
    mod(o, 'title', '手写标题', () => handRows(g, B, t('title'), [[170, 88]], 39, -8.5, ink, ap(o, 0, 0.8), THIN))
    mod(o, 'smile', '笑脸', () => dSmile(g, ...B.p(302, 55), B.k(15), ink, ap(o, 0.5, 0.4)))
    mod(o, 'tag', '黄色荧光标签', () => {
      const k = ap(o, 0.25, 0.6)
      if (k <= 0) return
      const [x, y] = B.p(215, 133)
      tilt(g, x, y, -7, () => {
        brushBlock(g, -B.d(146), -B.d(21), B.d(292), B.d(42), pcol(o, 'hiCol', '荧光颜色', '#F8D95C'), k, 3)
        inkLine(g, t('tag'), 0, B.d(1), { ...hand(ink, THIN), size: B.k(29), align: 'center', maxW: B.d(276) }, clamp(k * 1.5 - 0.4, 0, 1))
      })
    })
    mod(o, 'frames', '小图白边', () => [1, 2, 3, 4].forEach((i) => cellRing(o, g, i, WHITE, B.k(3), ap(o, 0.1, 0.4), 'rgba(90,50,20,0.2)', B.k(6))))
    mod(o, 'nums', '编号圆', () => {
      const P: Array<[number, number]> = [
        [61, 467],
        [219, 465],
        [368, 466],
        [150, 615]
      ]
      P.forEach(([x, y], i) =>
        pop(g, ap(o, 0.3 + i * 0.1, 0.4), B.x(x), B.y(y), () => {
          dot(g, B.x(x), B.y(y), B.d(12.5), pcol(o, 'numCol', '编号底色', '#2E2E2E'), WHITE, B.d(1.5))
          inkLine(g, `${i + 1}`, B.x(x), B.y(y) + B.d(0.5), HEI(B.k(15), WHITE, 800, { align: 'center' }))
        })
      )
    })
    mod(o, 'hand', '底部手写', () => {
      const k = ap(o, 0.6, 0.8)
      handRows(g, B, t('hand'), [[254, 734]], 31, -5, ink, k, THIN)
      const k2 = clamp(k * 2 - 1, 0, 1)
      const lw = B.d(2.2)
      penPath(g, [B.p(110, 728), B.p(129, 726)], ink, k2, lw)
      penPath(g, [B.p(114, 740), B.p(134, 738)], ink, k2, lw)
      penPath(g, [B.p(397, 700), B.p(404, 689)], ink, k2, lw)
      penPath(g, [B.p(403, 708), B.p(415, 703)], ink, k2, lw)
      taper(g, [B.p(258, 758), B.p(322, 752), B.p(386, 731)], ink, B.d(2.8), k2, 0.5, 0.3)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 13 紫色晚霞底：黑胶唱片（中间圆格 = 口播主画面，当唱片封面）+ 均衡器 + 歌名 + 进度条两端时间 + 上一首 / 暂停 / 下一首 + 手写引语（c13，506 × 696）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p44-vinyl-player',
  name: '晚霞·黑胶唱片·音乐播放器·手写引语',
  // 横屏 / 方屏：横向拉开到 1.8 倍（进度条拉长、上一首 / 下一首跟着往两边，均衡器、三行引语各自整组走）
  board: { W: 506, H: 696, fx: 1.25, gx: [[-1, 1], [507, 1]], gy: [[-1, 1], [697, 1]], wide: { fx: 1.8 } },
  texts: [
    ['song', '歌名', '晚风 · 轻音乐'],
    ['t0', '已播放', '02:18'],
    ['t1', '总时长', '04:32'],
    ['quote', '手写引语', '“有些旋律\n总能在某个瞬间\n击中你”']
  ],
  cells: [bcircle(225, 186, 152, face())],
  under: (o, B) => {
    paperBg(o, '#232E5A', '#1A1D3C')
    // 晚霞：右下一团暖粉、左下一抹紫红（参考是晚霞云的照片）
    const c = o.c
    const glow = (rx: number, ry: number, rr: number, col: string, a: number): void => {
      const [x, y] = B.p(rx, ry)
      const gr = c.createRadialGradient(x, y, 0, x, y, B.d(rr))
      gr.addColorStop(0, rgba(col, a))
      gr.addColorStop(1, rgba(col, 0))
      c.save()
      c.fillStyle = gr
      c.fillRect(0, 0, o.w, o.h)
      c.restore()
    }
    mod(o, 'sky', '晚霞', () => {
      glow(470, 560, 260, pcol(o, 'glowCol', '晚霞颜色', '#D0607A'), 0.42)
      glow(60, 600, 200, '#9A4A7E', 0.3)
      glow(330, 470, 160, '#7A5AA8', 0.22)
    })
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', WHITE)
    mod(o, 'vinyl', '黑胶唱片', () => {
      const k = ap(o, 0, 0.6)
      if (k <= 0) return
      const [x, y] = B.p(225, 185)
      const R = B.d(141)
      outside(o, [0], () => {
        c.save()
        c.globalAlpha *= clamp(k * 1.5, 0, 1)
        c.shadowColor = 'rgba(0,0,0,0.45)'
        c.shadowBlur = B.d(16)
        c.shadowOffsetY = B.d(6)
        dot(g, x, y, R, pcol(o, 'vinylCol', '唱片颜色', '#101215'))
        c.restore()
        c.save()
        c.globalAlpha *= clamp(k * 1.5, 0, 1)
        c.strokeStyle = 'rgba(255,255,255,0.06)'
        c.lineWidth = B.d(1)
        for (let r = 84; r < 139; r += 4.5) {
          c.beginPath()
          c.arc(x, y, B.d(r), 0, TAU)
          c.stroke()
        }
        // 两道对角的淡高光（黑胶的反光），跟着唱片慢慢转；两头渐隐
        const a0 = (o.thumb ? 0 : o.t * 0.6) - 2.3
        for (const a of [a0, a0 + Math.PI]) {
          const steps = 8
          for (let j = 0; j < steps; j += 1) {
            const f = j / (steps - 1)
            c.strokeStyle = `rgba(255,255,255,${(0.075 * Math.sin(f * Math.PI)).toFixed(3)})`
            c.lineWidth = B.d(44)
            c.beginPath()
            c.arc(x, y, B.d(110), a + f * 0.7, a + (f + 1 / steps) * 0.7)
            c.stroke()
          }
        }
        c.restore()
      })
      cellRing(o, g, 0, 'rgba(0,0,0,0.65)', B.k(3), k)
    })
    mod(o, 'eq', '均衡器', () => {
      const k = ap(o, 0.3, 0.5)
      if (k <= 0) return
      const H = [14, 24, 34, 20, 44, 30, 38, 22, 16]
      // 竖条 + 底线一整组（锚在第一根 x 404）
      const E = (x: number): number => grp(B, 404)(x, 0)[0]
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      H.forEach((h, j) => {
        const bh = B.d(h) * (o.thumb ? 1 : 0.65 + 0.35 * Math.abs(Math.sin(o.t * 3 + j * 1.3))) * k
        const x = E(404 + 7.6 * j)
        const gr = c.createLinearGradient(0, B.y(190) - bh, 0, B.y(190))
        gr.addColorStop(0, '#FFFFFF')
        gr.addColorStop(1, '#F2A9C8')
        block(g, x - B.d(2.4), B.y(190) - bh, B.d(4.8), bh, B.d(1.2), gr)
      })
      c.strokeStyle = 'rgba(255,255,255,0.4)'
      c.lineWidth = B.d(1.4)
      c.beginPath()
      c.moveTo(E(390), B.y(196))
      c.lineTo(E(478), B.y(196))
      c.stroke()
      c.restore()
    })
    mod(o, 'song', '歌名', () => inkLine(g, t('song'), B.x(245), B.y(366), { ...hand(ink, THIN), size: B.k(32), align: 'center', maxW: B.d(300) }, ap(o, 0.35, 0.6)))
    mod(o, 'progress', '进度条', () => {
      const k = ap(o, 0.45, 0.5)
      if (k <= 0) return
      const y = B.y(409)
      const x0 = B.x(45)
      const x1 = B.x(452)
      const xp = B.x(250)
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.lineCap = 'round'
      c.lineWidth = B.d(4)
      c.strokeStyle = 'rgba(255,255,255,0.32)'
      c.beginPath()
      c.moveTo(x0, y)
      c.lineTo(x1, y)
      c.stroke()
      c.strokeStyle = pcol(o, 'barCol', '进度颜色', '#F1EFF5')
      c.beginPath()
      c.moveTo(x0, y)
      c.lineTo(x0 + (xp - x0) * k, y)
      c.stroke()
      dot(g, x0 + (xp - x0) * k, y, B.d(6), WHITE)
      c.restore()
      const ts = HEI(B.k(17), rgba(ink, 0.9), 400, { align: 'left' })
      line(g, t('t0'), B.x(44), B.y(433), ts, k)
      line(g, t('t1'), B.x(453), B.y(433), { ...ts, align: 'right' }, k)
    })
    mod(o, 'controls', '播放键', () => {
      const k = ap(o, 0.55, 0.5)
      const y = B.y(482)
      pop(g, k, B.x(250), y, () => {
        dot(g, B.x(250), y, B.d(40), 'rgba(255,255,255,0.06)', 'rgba(255,255,255,0.45)', B.d(2))
        block(g, B.x(250) - B.d(10), y - B.d(13), B.d(6), B.d(26), B.d(2), ink)
        block(g, B.x(250) + B.d(4), y - B.d(13), B.d(6), B.d(26), B.d(2), ink)
        // 上一首 / 下一首：竖杠 + 三角
        for (const [x, dir] of [
          [152, -1],
          [347, 1]
        ] as Array<[number, number]>) {
          const cx = B.x(x)
          block(g, cx + dir * B.d(9) - B.d(1.6), y - B.d(10), B.d(3.2), B.d(20), B.d(1), ink)
          c.save()
          c.beginPath()
          c.moveTo(cx + dir * B.d(7), y)
          c.lineTo(cx - dir * B.d(8), y - B.d(10))
          c.lineTo(cx - dir * B.d(8), y + B.d(10))
          c.closePath()
          c.fillStyle = ink
          c.fill()
          c.restore()
        }
      })
    })
    // 三行引语一整组（锚在第一行 x 238）
    const Q = grp(B, 238)
    mod(o, 'quote', '手写引语', () => handPx(g, t('quote'), [Q(238, 557), Q(255, 590), Q(228, 624)], B.k(22), -8, rgba(ink, 0.92), ap(o, 0.65, 0.9), THIN))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 14 浅蓝：左上撕边人像 + 右侧白色气泡「你们都 / 关心的问题」+ 三张 Q/A 白卡 + 手写「有问题欢迎评论区留言~」+ 下划线 + 心（c14，502 × 696）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p44-qa-cards',
  name: '浅蓝·撕边人像·气泡·三张问答卡',
  // 横屏 / 方屏：横向拉开到 1.6 倍（人像往左、气泡往右，三张问答卡跟着变宽、Q / A 和字贴着卡左边；底部手写 + 下划线 + 心整组走）
  board: { W: 502, H: 696, fx: 1.25, gx: [[-1, 1], [503, 1]], gy: [[-1, 1], [697, 1]], wide: { fx: 1.6 } },
  texts: [
    ['bubble', '气泡', '你们都\n关心的问题'],
    ['qs', '问题（用 / 分隔）', '适合新手的剪辑软件?/如何提高视频播放量?/设备有什么要求?'],
    ['as', '回答（用 / 分隔）', '这里推荐…/关键在于…/普通电脑就可以…'],
    ['hand', '底部手写', '有问题欢迎评论区留言~']
  ],
  cells: [bc(97, 18, 156, 197, face())],
  under: (o, B) => {
    paperBg(o, '#E8F2FE', '#E5F0FE')
    // 人像左右两片撕边淡蓝灰纸屑（垫在人像和气泡底下）
    const c = o.c
    // 左边那片跟着人像（中心 x 175）走；右边那片两头各自落位（横屏里垫在人像和气泡之间）
    const P = grp(B, 175)
    c.save()
    c.beginPath()
    roughPoly(c, [P(32, 98), P(112, 92), P(118, 222), P(36, 226)], B.d(2.6), B.d(8), 3)
    c.fillStyle = 'rgba(176,196,222,0.55)'
    c.fill()
    c.beginPath()
    roughPoly(c, [B.p(232, 128), B.p(372, 136), B.p(366, 218), B.p(228, 214)], B.d(2.6), B.d(8), 6)
    c.fillStyle = 'rgba(160,180,206,0.5)'
    c.fill()
    c.restore()
    paperMat(o, B, 0, 6, 8, 4, '#F6F9FD', 2.4)
  },
  over: (o, t, g, B) => {
    const c = o.c
    const navy = pcol(o, 'ink', '字色', '#1E2340')
    const blue = pcol(o, 'blueCol', '蓝色', '#2D3F9E')
    mod(o, 'bubble', '气泡', () =>
      pop(g, ap(o, 0.15, 0.5), B.x(350), B.y(120), () => {
        c.save()
        c.shadowColor = 'rgba(40,70,140,0.12)'
        c.shadowBlur = B.d(10)
        c.beginPath()
        c.ellipse(B.x(350), B.y(120), B.d(105), B.d(71), -0.04, 0, TAU)
        c.fillStyle = rgba(pcol(o, 'bubbleCol', '气泡颜色', '#FFFFFF'), 0.96)
        c.fill()
        c.restore()
        rowsText(g, rowsOf(t('bubble'), 2), grp(B, 350)(284, 89)[0], B.y(89), B.d(40.5), HEI(B.k(23.5), blue, 500, { align: 'left', maxW: B.d(150) }))
      })
    )
    const qs = listOf(t('qs'))
    const as = listOf(t('as'))
    mod(o, 'cards', '问答卡', () =>
      [0, 1, 2].forEach((i) => {
        const k = ap(o, 0.25 + i * 0.13, 0.5)
        if (k <= 0) return
        const y0 = [228, 322, 420][i]
        const qy = [261, 349.5, 449.5][i]
        const ay = [294, 385, 488.5][i]
        // 卡宽跟着拉开；Q / A 圆和字贴着卡左边（x 35）
        const L = (x: number): number => grp(B, 35)(x, 0)[0]
        rise(g, k, B.d(16), () => {
          whiteCard(o, g, B, B.x(35), B.y(y0), B.x(470) - B.x(35), B.d(90), 16, 1, [], 0.85, '#FBFCFE')
          const qc = pcol(o, 'qCol', 'Q 圆颜色', '#1D407E')
          dot(g, L(85), B.y(qy + 1), B.d(13), qc)
          inkLine(g, 'Q', L(85), B.y(qy + 1.5), HEI(B.k(15), WHITE, 800, { align: 'center' }))
          inkLine(g, 'A', L(85), B.y(ay + 2), HEI(B.k(17), qc, 600, { align: 'center' }))
          line(g, qs[i] ?? '', L(123), B.y(qy), HEI(B.k(21.5), navy, 700, { align: 'left', maxW: B.d(330) }))
          line(g, as[i] ?? '', L(128), B.y(ay), HEI(B.k(18), pcol(o, 'aInk', '回答字色', '#5A6070'), 500, { align: 'left', maxW: B.d(320) }))
        })
      })
    )
    mod(o, 'hand', '底部手写', () => {
      const k = ap(o, 0.7, 0.8)
      // 手写 + 下划线 + 心一整组（锚在 x 265）
      const H = grp(B, 265)
      handPx(g, t('hand'), [H(265, 562)], B.k(28), -6, pcol(o, 'handInk', '手写字色', '#2E4FB8'), k, THIN)
      const k2 = clamp(k * 2 - 1, 0, 1)
      taper(g, [H(125, 616), H(250, 601), H(381, 581)], pcol(o, 'lineCol', '下划线颜色', '#7FA0E0'), B.d(3.6), k2, 0.5, 0.25)
      dHeart(g, ...H(405, 593), B.k(13), pcol(o, 'heartCol', '心颜色', '#2A3A80'), k2, false, 'hand')
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 15 斜切上下两图（城市 / 自然，白缝斜切通到画面边）+ 中间深蓝「VS」圆 + 两图上的标签 + 下方白纸手写「你更喜欢哪一种?」+ 箭头（c15，502 × 696）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p44-diagonal-vs',
  name: '斜切上下两图·VS 圆·你更喜欢哪一种',
  // 斜边的点伸到版面左右边外：横屏 / 方屏里两张图通到画面两边；9:16 多出来的高全给上图（下方白纸不留大空）
  board: { W: 502, H: 696, fx: 1.25, gx: [[-1, 1], [503, 1]], gy: [[-1, 1]] },
  texts: [
    ['top', '上图标签', '城市的繁华'],
    ['bottom', '下图标签', '大自然的宁静'],
    ['vs', '中间', 'VS'],
    ['hand', '底部手写', '你更喜欢哪一种?']
  ],
  cells: [
    bpoly([[-2, -2], [504, -2], [504, 197], [-2, 322]], { anim: 'none' }),
    bpoly([[-2, 332], [504, 207], [504, 527], [-2, 567]], {})
  ],
  under: (o, _B, g) => {
    paperBg(o, '#F2F2F4', '#F3F2F3')
    slot(o, g, 1, false, 'mountain')
  },
  over: (o, t, g, B) => {
    const c = o.c
    mod(o, 'topTag', '上图标签', () => {
      const k = ap(o, 0.2, 0.5)
      if (k <= 0) return
      const [x, y] = B.p(131, 141)
      tilt(g, x, y, -8, () => {
        c.save()
        c.globalAlpha *= clamp(k * 1.5, 0, 1)
        block(g, -B.d(96), -B.d(33), B.d(192), B.d(66), B.d(10), 'rgba(235,240,248,0.38)', 'rgba(255,255,255,0.35)', B.d(1.5))
        c.restore()
        inkLine(g, t('top'), 0, B.d(1), { ...hand(WHITE, THIN), size: B.k(31), align: 'center', maxW: B.d(175), shadow: SHD }, clamp(k * 1.5 - 0.3, 0, 1))
      })
    })
    mod(o, 'bottomTag', '下图标签', () => handRows(g, B, t('bottom'), [[345, 382]], 35, -10, WHITE, ap(o, 0.35, 0.7), { ...THIN, shadow: 'rgba(0,0,0,0.5)' }))
    mod(o, 'vs', 'VS 圆', () =>
      pop(g, ap(o, 0.1, 0.45), B.x(250), B.y(266), () => {
        dot(g, B.x(250), B.y(266), B.d(33), WHITE)
        dot(g, B.x(250), B.y(266), B.d(29), pcol(o, 'vsCol', 'VS 圆颜色', '#153F5A'))
        inkLine(g, t('vs'), B.x(250), B.y(267), HEI(B.k(26), WHITE, 800, { align: 'center', maxW: B.d(50) }))
      })
    )
    mod(o, 'hand', '底部手写', () => {
      const k = ap(o, 0.55, 0.8)
      const ink = pcol(o, 'handInk', '手写字色', '#2A3A80')
      handRows(g, B, t('hand'), [[246, 604]], 30, -10, ink, k, THIN)
      const k2 = clamp(k * 2 - 1, 0, 1)
      const pts: Pt[] = [B.p(177, 648), B.p(353, 609), B.p(437, 584)]
      taper(g, pts, ink, B.d(3), k2, 0.5, 0.4)
      if (k2 >= 0.98) arrowTip(g, ...pts[2], Math.atan2(pts[2][1] - pts[1][1], pts[2][0] - pts[1][0]), B.d(13), ink, B.d(2.6))
      penPath(g, [B.p(390, 551), B.p(396, 562)], ink, k2, B.d(2.2))
      penPath(g, [B.p(400, 566), B.p(411, 568)], ink, k2, B.d(2.2))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 16 整屏晚霞口播：白色手写「谢谢观看 / 下期再见」+ 心 + 下划线；左侧四个半透明胶囊按钮（点赞 / 评论 / 收藏 / 关注）；底部手写「记得点个关注哦~」+ 心（c16，506 × 696）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p44-thanks-buttons',
  name: '整屏口播·手写谢谢观看·四个胶囊按钮',
  // 横屏 / 方屏：空余插在 x 430（手写和按钮留在左边，人在右边）
  board: { W: 506, H: 696, fx: 1.25, gx: [[430, 1]], gy: [[-1, 1], [697, 1]] },
  texts: [
    ['hand', '手写字', '谢谢观看\n下期再见'],
    ['btns', '按钮（用 / 分隔）', '点赞/评论/收藏/关注'],
    ['hint', '底部手写', '记得点个关注哦~']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const ink = pcol(o, 'handInk', '手写字色', WHITE)
    mod(o, 'hand', '手写字', () => {
      const k = ap(o, 0, 0.9)
      handRows(g, B, t('hand'), [[172, 100], [250, 140]], [50, 48], -13, ink, k, { ...THIN, shadow: SHD })
      const k2 = clamp(k * 2 - 1, 0, 1)
      dHeart(g, ...B.p(370, 116), B.k(14), ink, k2, false, 'hand')
      taper(g, [B.p(160, 205), B.p(250, 182), B.p(346, 152)], ink, B.d(3.4), k2, 0.5, 0.35)
      if (k2 > 0) dot(g, B.x(160), B.y(205), B.d(2.6), ink)
    })
    mod(o, 'btns', '胶囊按钮', () => {
      const icons = ['thumb', 'chat', 'star', 'bell'] as const
      listOf(t('btns'))
        .slice(0, 4)
        .forEach((s, i) => {
          const k = ap(o, 0.2 + i * 0.1, 0.45)
          if (k <= 0) return
          const y0 = B.y(225 + 74.7 * i)
          const yc = y0 + B.d(28.5)
          slideIn(g, k, -B.d(30), () => {
            block(g, B.x(40), y0, B.d(152), B.d(57), B.d(18), rgba(pcol(o, 'btnCol', '按钮颜色', '#2D2850'), 0.42), 'rgba(255,255,255,0.4)', B.d(1.6))
            dot(g, B.x(74), yc, B.d(24), rgba(pcol(o, 'iconBg', '图标底色', '#191C3C'), 0.9))
            const ic = icons[i]
            if (ic === 'bell') bellSolid(g, B.x(74), yc + B.d(1), B.d(17), WHITE)
            else fillIco(g, ic, B.x(74), yc, B.k(ic === 'chat' ? 19 : 18), WHITE, '#191C3C')
            inkLine(g, s, B.x(145), yc + B.d(0.5), HEI(B.k(19.5), WHITE, 500, { align: 'center', maxW: B.d(80) }))
          })
        })
    })
    mod(o, 'hint', '底部手写', () => {
      const k = ap(o, 0.6, 0.8)
      handRows(g, B, t('hint'), [[247, 605]], 34, -13, ink, k, { ...THIN, shadow: SHD })
      const k2 = clamp(k * 2 - 1, 0, 1)
      dHeart(g, ...B.p(405, 553), B.k(13), ink, k2, false, 'hand')
      taper(g, [B.p(175, 656), B.p(270, 636), B.p(361, 612)], ink, B.d(3.2), k2, 0.5, 0.35)
      penPath(g, [B.p(361, 612), B.p(352, 618)], ink, k2, B.d(2.4))
    })
  }
})
