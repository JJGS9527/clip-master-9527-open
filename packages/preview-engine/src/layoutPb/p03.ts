/**
 * 排版 · 旅行生活故事（「16格旅行生活故事模板拼贴」16 款）：极简文艺风——
 * 英文手写大字 + 细线、中文小手写、📍 + 细线箭头；胶片竖条、撕边照片、圆润 blob 图、错落竖条、
 * 播放缩略条、完整音乐播放器、竖排中文。
 *
 * 元件（mod）：标题（连同贴着字的小心 / 细线）、小字、定位、播放器 / REC 这类界面件、页码点、独立的涂鸦（太阳、
 * 纸飞机、月牙、花枝……）各一个；照片白边、贴在照片角上的胶带、横带上的季节字跟着「图片格」走，不做元件。
 */
import { numParam } from '../motionParams'
import { cellKey, filmBody } from '../splitRef'
import { rgba } from '../stickerPack/kit'
import { FONT, INK, WHITE, dArrow, dHeart, dMoon, dPlane, dSprig, dSun, line, lines, swash, tape, textW, title, tinyHeart, tornNote, vtext } from './els'
import { sub } from './elsArt'
import { dots, musicUI, recDot, recUI, songRows, videoBar } from './elsUi'
import { SH, Y, ap, bgFill, bgPaper, bgWash, blobPts, cc, cell, host, icon, layered, listOf, lw, mod, P, pairsOf, pb, pcol, photoEdge, pnum, polyCell, scrim, tornPts, ts, withK, type O } from './kit'
import type { G } from './els'

/** 📍 + 字 + 细线箭头（底部「Go Explore ——→」） */
function pinArrow(o: O, g: G, text: string, fy: number, col: string, k: number): void {
  const [px, py] = P(o, 0.08, fy)
  icon(g, 'pin', px, py, 2.6, col, k)
  const w = line(g, text, px + 4 * g.u, py, { size: 4.8, family: FONT.en, weight: 600, color: col, align: 'left', shadow: col === WHITE ? SH : undefined }, k)
  const x0 = px + 4 * g.u + w + 5 * g.u
  dArrow(g, x0, py, Math.max(x0 + 8 * g.u, o.w * 0.9), py, col, k, 0, 0.3)
}

/** 「画面压暗」：这一款所有压暗 / 托底渐层的浓度倍数（0 = 不压暗） */
const shade = (o: O): number => pnum(o, 'shade', '画面压暗', 1, 0, 2, 0.01)

/** 默认画面里的一点 → 跟着第 i 格（「图片格」位移 / 缩放）挪过去以后的位置；格子没动就原样返回 */
function onCell(o: O, i: number, p: [number, number]): [number, number] {
  const dx = numParam(o.p, cellKey(i, 'x'), 0) * o.w
  const dy = numParam(o.p, cellKey(i, 'y'), 0) * o.h
  const s = Math.max(0.05, numParam(o.p, cellKey(i, 's'), 1))
  if (!dx && !dy && Math.abs(s - 1) < 1e-6) return p
  const q = cc(o, i)
  // 格子绕自己的中心缩放：默认中心 = 现在的中心减去位移
  const cx = q.cx - dx
  const cy = q.cy - dy
  return [q.cx + (p[0] - cx) * s, q.cy + (p[1] - cy) * s]
}

// 01 Life：整屏仰望 + 英文手写大字 + 小字英文 + 右上 ⋮ + 底部 📍Go Explore ——→
pb({
  id: 'p03-life-explore',
  name: 'Life·Go Explore',
  texts: [
    ['t', '大字', 'Life'],
    ['sub', '小字', 'Not just a destination,\nbut a way of life.'],
    ['pin', '底部', 'Go Explore']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const sh = shade(o)
    scrim(o, 0, 0.32, 0.35 * sh)
    scrim(o, 1, 0.82, 0.4 * sh)
    mod(o, 'menu', '菜单点', () =>
      withK(g, ap(o, 0.1, 0.4), () => {
        const [x, y] = P(o, 0.92, 0.06)
        for (let i = 0; i < 3; i += 1) {
          o.c.beginPath()
          o.c.arc(x, y + (i - 1) * 2.2 * g.u, 0.7 * g.u, 0, Math.PI * 2)
          o.c.fillStyle = WHITE
          o.c.fill()
        }
      })
    )
    const box = mod(o, 't', '大字', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const b = title(g, t('t'), ...P(o, 0.13, 0.165), ts.script(19, ink, { align: 'left', rot: -6, shadow: SH, bold: 0.03 }), ap(o, 0.1, 0.8))
      swash(g, b.x1 + 1 * g.u, b.y1 - 9 * g.u, b.x1 + 13 * g.u, b.y1 - 13 * g.u, ink, ap(o, 0.7, 0.3), 0.5, 0)
      return b
    })
    mod(o, 'sub', '小字', () => lines(g, t('sub'), o.w * 0.14, box.y1 + 4 * g.u, { size: 5.2, family: FONT.en, weight: 500, color: pcol(o, 'subInk', '字色', WHITE), align: 'left', lh: 1.6, shadow: SH }, ap(o, 0.6, 0.6)))
    mod(o, 'pin', '底部定位', () => pinArrow(o, g, t('pin'), 0.93, pcol(o, 'pinInk', '颜色', WHITE), ap(o, 1, 0.6)))
  }
})

// 02 Daily Moments：黑底 + 竖向胶片条四格 + 右列 ○ 标签 ♡ + 右上英文手写
pb({
  id: 'p03-film-moments',
  name: 'Daily Moments·胶片竖条',
  anim: 'slide',
  texts: [
    ['t', '英文手写', 'Daily\nMoments'],
    ['tags', '标签（/分隔）', 'Coffee/Cat/City/Flowers']
  ],
  cells: [0.15, 0.335, 0.52, 0.705].map((y) => cell(0.12, y, 0.5, 0.165)),
  under: layered(
    (o) => bgFill(pcol(o, 'bgCol', '底色', '#121212'))(o),
    (o) => {
      const [x, y] = P(o, 0.05, 0.13)
      filmBody(o, x, y, o.w * 0.62, o.h * 0.76, true, o.thumb ? 0 : o.t * 0.15)
    }
  ),
  over: (o, t, g) => {
    const box = mod(o, 't', '英文手写', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const b = title(g, t('t'), ...P(o, 0.93, 0.075), ts.script(9.2, ink, { align: 'right', step: 0, rot: -8, lh: 1.0 }), ap(o, 0.1, 0.8))
      // 标题下一笔斜向笔刷（参考图 Moments 下方那道）
      swash(g, b.x0 + 0.18 * (b.x1 - b.x0), b.y1 + 2.2 * g.u, b.x1, b.y1 - 1.2 * g.u, ink, ap(o, 0.7, 0.35), 1.1, 0.3)
      return b
    })
    // 右列标签：从标题下方到底部均匀排开（参考图里标签并不对齐每张照片，方屏也不会顶到标题）
    mod(o, 'tags', '右列标签', () => {
      const ink = pcol(o, 'tagInk', '字色', WHITE)
      const tags = listOf(t('tags')).slice(0, 4)
      const y0 = Math.max(Y(o, 0.33), box.y1 + 10 * g.u)
      const y1 = Math.max(y0, Y(o, 0.87))
      tags.forEach((s, i) => {
        const ly = tags.length > 1 ? y0 + ((y1 - y0) * i) / (tags.length - 1) : y0
        const k = ap(o, 0.4 + i * 0.15, 0.5)
        const x = lw(o, 0.8, 0.8) * o.w
        withK(g, k, () => {
          o.c.beginPath()
          o.c.arc(x, ly - 7.4 * g.u, 1.5 * g.u, 0, Math.PI * 2)
          o.c.strokeStyle = rgba(ink, 0.75)
          o.c.lineWidth = Math.max(1, 0.3 * g.u)
          o.c.stroke()
          // 标签左侧一截竖细线（参考图每个标签左边那道）
          const lx = Math.max(o.w * 0.665, x - 12 * g.u)
          o.c.beginPath()
          o.c.moveTo(lx, ly - 3.4 * g.u)
          o.c.lineTo(lx, ly + 3.4 * g.u)
          o.c.strokeStyle = rgba(ink, 0.45)
          o.c.stroke()
        })
        const w = line(g, s, x, ly, { size: 5.6, family: FONT.script, weight: 700, color: ink }, k)
        tinyHeart(g, x + w / 2 + 2.4 * g.u, ly - 0.6 * g.u, 1.6, ink, k)
        tinyHeart(g, x, ly + 6.2 * g.u, 1.8, ink, k)
      })
    })
  }
})

// 03 去看更大的世界：米纸 + 撕边大图 + 两张倾斜拍立得 + Travel more + 页点
pb({
  id: 'p03-torn-travel',
  name: '去看更大的世界·撕边拍立得',
  anim: 'drop',
  texts: [
    ['t', '标题', '去看\n更大的世界'],
    ['en', '英文手写', 'Travel\nmore']
  ],
  cells: [
    polyCell(tornPts(0.05, 0.235, 0.9, 0.35, 3, 0.008)),
    cell(0.08, 0.56, 0.42, 0.18, { rotate: -5, mat: 'polaroid' }),
    cell(0.52, 0.59, 0.4, 0.2, { rotate: 4, mat: 'polaroid' })
  ],
  under: (o) => bgPaper(pcol(o, 'paper', '纸色', '#F1EEE8'), 'rgba(110,90,60,0.05)')(o),
  over: (o, t, g) => {
    const box = mod(o, 't', '标题', () => title(g, t('t'), ...P(o, 0.09, 0.1), ts.kai(10, pcol(o, 'tInk', '字色', INK), { align: 'left', lh: 1.38 }), ap(o, 0.1, 0.8)))
    mod(o, 'plane', '纸飞机', () => dPlane(g, Math.max(box.x1 + 10 * g.u, o.w * 0.78), box.y0 + 3 * g.u, 4.4, INK, ap(o, 0.6, 0.7), -20, 8))
    mod(o, 'en', '英文手写', () => {
      const ink = pcol(o, 'enInk', '字色', INK)
      const e = title(g, t('en'), ...P(o, 0.08, 0.86), ts.script(6.4, ink, { align: 'left', step: 5, rot: -6, lh: 1.05 }), ap(o, 0.9, 0.6))
      tinyHeart(g, e.x1 + 2.4 * g.u, e.y1 - 3.2 * g.u, 1.6, ink, ap(o, 1.3, 0.3))
    })
    mod(o, 'dots', '页码点', () => dots(g, 4, 0, ...P(o, 0.72, 0.9), INK, 0.7, 3, ap(o, 1, 0.4)))
  }
})

// 04 Good Vibes：整屏人物 + 右上英文手写 + 太阳 + 右下倾斜纸标签 + 页点
pb({
  id: 'p03-good-vibes',
  name: 'Good Vibes·倾斜纸标签',
  texts: [
    ['t', '英文手写', 'Good\nVibes'],
    ['tag', '纸标签', '把平凡的日子 ♡\n过成喜欢的样子 ♡']
  ],
  cells: [host()],
  over: (o, t, g) => {
    scrim(o, 0, 0.3, 0.3 * shade(o))
    const box = mod(o, 't', '英文手写', () => title(g, t('t'), ...P(o, 0.78, 0.1), ts.script(11, pcol(o, 'tInk', '字色', WHITE), { align: 'right', step: 11, rot: -8, lh: 1.0, shadow: SH }), ap(o, 0.1, 0.8)))
    mod(o, 'sun', '太阳', () => dSun(g, box.x1 - 4 * g.u, box.y1 + 5 * g.u, 4, pcol(o, 'sunCol', '颜色', WHITE), ap(o, 0.7, 0.4)))
    mod(o, 'tag', '纸标签', () =>
      tornNote(g, t('tag'), ...P(o, lw(o, 0.64, 0.78), 0.8), { size: 5.8, family: FONT.kai, color: pcol(o, 'tagInk', '字色', INK), weight: 700, bg: pcol(o, 'tagBg', '纸色', '#F7F1E3'), rot: -10, lh: 1.45 }, ap(o, 0.6, 0.6))
    )
    mod(o, 'dots', '页码点', () => dots(g, 5, 2, ...P(o, 0.5, 0.95), WHITE, 0.7, 3, ap(o, 0.9, 0.4), 0.55))
  }
})

// 05 Four Seasons：四条横带（白缝）+ 每条左下英文手写季节名 + 右下中文
pb({
  id: 'p03-four-seasons',
  name: '四季·横带手写标签',
  anim: 'wipe',
  texts: [
    ['t', '标题', 'Four Seasons\nFour Views'],
    ['list', '四段（英文 中文/…）', 'Spring 春日/Summer 夏日/Autumn 秋日/Winter 冬日']
  ],
  cells: [cell(0, 0, 1, 0.31), cell(0, 0.322, 1, 0.218), cell(0, 0.552, 1, 0.218), cell(0, 0.782, 1, 0.218)],
  under: (o) => bgFill(pcol(o, 'gapCol', '缝隙颜色', '#FFFFFF'))(o),
  over: (o, t, g) => {
    scrim(o, 0, 0.18, 0.4 * shade(o))
    mod(o, 't', '标题', () => lines(g, t('t'), ...P(o, 0.5, 0.06), { size: 5.8, family: FONT.en, weight: 600, color: pcol(o, 'tInk', '字色', WHITE), lh: 1.2, shadow: SH }, ap(o, 0.1, 0.6)))
    // 季节名写在每条横带的左下 / 右下（跟着图片格走）
    const ink = pcol(o, 'labelInk', '季节字色', WHITE)
    pairsOf(t('list'))
      .slice(0, 4)
      .forEach(([en, zh], i) => {
        const q = cc(o, i)
        const k = ap(o, 0.3 + i * 0.15, 0.5)
        line(g, en, q.x + 5 * g.u, q.b - 6 * g.u, ts.script(8.4, ink, { align: 'left', shadow: SH, bold: 0.02 }), k)
        line(g, zh, q.r - 5 * g.u, q.b - 5.5 * g.u, ts.kai(5.2, ink, { align: 'right', shadow: SH }), k)
      })
  }
})

// 06 诗和远方：整屏登山 + 两行中文手写 ♡ + 左侧竖细线 Keep Going
pb({
  id: 'p03-keep-going',
  name: '诗和远方·竖线 Keep Going',
  texts: [
    ['t', '金句', '生活不止眼前的苟且\n还有诗和远方'],
    ['en', '英文手写', 'Keep\nGoing']
  ],
  cells: [host()],
  over: (o, t, g) => {
    scrim(o, 0, 0.32, 0.35 * shade(o))
    mod(o, 't', '金句', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const box = title(g, t('t'), ...P(o, 0.5, 0.17), ts.kai(9, ink, { step: 3, lh: 1.4, shadow: SH, maxW: o.w * 0.88 }), ap(o, 0.1, 1))
      tinyHeart(g, box.x1 + 2.2 * g.u, box.y1 - 4 * g.u, 2, ink, ap(o, 1, 0.3))
    })
    const [lx, ly] = P(o, 0.085, 0.43)
    mod(o, 'en', '英文手写', () => lines(g, t('en'), lx, ly, { size: 6, family: FONT.script, weight: 700, color: pcol(o, 'enInk', '字色', WHITE), align: 'left', lh: 1.25, shadow: SH }, ap(o, 0.6, 0.5)))
    mod(o, 'line', '竖细线', () => {
      const col = rgba(pcol(o, 'lineCol', '颜色', WHITE), 0.85)
      withK(g, ap(o, 0.7, 0.6), () => {
        o.c.beginPath()
        o.c.moveTo(lx + 0.6 * g.u, ly + 10 * g.u)
        o.c.lineTo(lx + 0.6 * g.u, ly + 10 * g.u + (o.h * 0.94 - ly - 6 * g.u) * ap(o, 0.7, 1))
        o.c.strokeStyle = col
        o.c.lineWidth = Math.max(1, 0.3 * g.u)
        o.c.stroke()
      })
    })
  }
})

// 07 Food Diary：米纸 + 五张圆润 blob 美食图（两列错落）+ 绿叶 + Good Food Good Mood
pb({
  id: 'p03-food-blobs',
  name: 'Food Diary·圆润拼贴',
  anim: 'pop',
  texts: [
    ['t', '英文手写', 'Food Diary'],
    ['end', '结语', 'Good Food\nGood Mood']
  ],
  cells: [
    polyCell(blobPts(0.29, 0.34, 0.25, 0.11, 2), { iso: true }),
    polyCell(blobPts(0.27, 0.6, 0.23, 0.12, 5), { iso: true }),
    polyCell(blobPts(0.73, 0.27, 0.21, 0.09, 7), { iso: true }),
    polyCell(blobPts(0.74, 0.47, 0.22, 0.09, 11), { iso: true }),
    polyCell(blobPts(0.72, 0.68, 0.22, 0.1, 13), { iso: true })
  ],
  under: (o) => bgPaper(pcol(o, 'paper', '纸色', '#F2EEE6'), 'rgba(110,90,60,0.05)')(o),
  over: (o, t, g) => {
    const leaf = pcol(o, 'leafCol', '绿叶颜色', '#8DB27A')
    mod(o, 'leaf1', '右上绿叶', () => dSprig(g, ...P(o, 0.9, 0.12), 5, leaf, ap(o, 0.4, 0.6), 200))
    mod(o, 'leaf2', '左下绿叶', () => dSprig(g, ...P(o, 0.08, 0.76), 4.6, leaf, ap(o, 0.6, 0.6), -40))
    mod(o, 't', '英文手写', () => {
      const ink = pcol(o, 'tInk', '字色', INK)
      const box = title(g, t('t'), ...P(o, 0.09, 0.125), ts.script(8.6, ink, { align: 'left', rot: -6 }), ap(o, 0.1, 0.7))
      dHeart(g, box.x1 + 3.5 * g.u, box.y0 + 3 * g.u, 2.6, ink, ap(o, 0.7, 0.4))
      swash(g, box.x0 + 2 * g.u, box.y1 + 0.5 * g.u, box.x1 - 4 * g.u, box.y1 - 2 * g.u, ink, ap(o, 0.6, 0.4), 0.45, 0.1)
    })
    mod(o, 'end', '结语', () => {
      const ink = pcol(o, 'endInk', '字色', INK)
      const e = title(g, t('end'), ...P(o, 0.08, 0.87), ts.script(5.6, ink, { align: 'left', step: 3, rot: -6, lh: 1.15 }), ap(o, 0.9, 0.6))
      tinyHeart(g, e.x1 + 2.2 * g.u, e.y1 - 3 * g.u, 1.6, ink, ap(o, 1.3, 0.3))
    })
  }
})

// 08 城市夜晚：整屏夜景 + 两行中文手写 ♡ + 📍City Night ——→
pb({
  id: 'p03-city-night',
  name: '城市的夜晚·City Night',
  texts: [
    ['t', '标题', '在城市的夜晚\n遇见更好的自己'],
    ['pin', '底部', 'City Night']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const sh = shade(o)
    scrim(o, 0, 0.34, 0.45 * sh)
    scrim(o, 1, 0.82, 0.45 * sh)
    mod(o, 't', '标题', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const box = title(g, t('t'), ...P(o, 0.09, 0.14), ts.kai(9, ink, { align: 'left', step: 1.5, lh: 1.4, shadow: SH, maxW: o.w * 0.84 }), ap(o, 0.1, 0.9))
      dHeart(g, box.x1 - 4 * g.u, box.y1 + 5 * g.u, 2.8, ink, ap(o, 0.9, 0.4))
    })
    mod(o, 'pin', '底部定位', () => pinArrow(o, g, t('pin'), 0.93, pcol(o, 'pinInk', '颜色', WHITE), ap(o, 1, 0.6)))
  }
})

// 09 一半是生活：浅色树影 + 四条竖窄图高低错落 + 左下 LIFE AND PASSION
pb({
  id: 'p03-half-strips',
  name: '一半是生活·错落竖条',
  anim: 'rise',
  texts: [
    ['t', '标题', '一半是生活\n一半是热爱'],
    ['en', '小字', 'LIFE\nAND\nPASSION']
  ],
  cells: [cell(0.04, 0.31, 0.2, 0.33, { mat: 'card' }), cell(0.28, 0.34, 0.2, 0.33, { mat: 'card' }), cell(0.52, 0.27, 0.2, 0.44, { mat: 'card' }), cell(0.76, 0.39, 0.2, 0.32, { mat: 'card' })],
  under: (o) => bgWash(pcol(o, 'paper', '底色', '#F1EEE8'), ['rgba(200,195,185,0.45)', 'rgba(255,255,255,0.9)', 'rgba(190,185,175,0.35)'])(o),
  over: (o, t, g) => {
    mod(o, 't', '标题', () => {
      const ink = pcol(o, 'tInk', '字色', INK)
      const box = title(g, t('t'), ...P(o, 0.09, 0.105), ts.kai(9, ink, { align: 'left', lh: 1.28 }), ap(o, 0.1, 0.8))
      dHeart(g, box.x1 + 3 * g.u, box.y1 - 3 * g.u, 2.6, ink, ap(o, 0.8, 0.4))
      dArrow(g, box.x0 + 20 * g.u, box.y1 + 3 * g.u, box.x0 + 15 * g.u, box.y1 + 9 * g.u, ink, ap(o, 0.9, 0.4), 0.3, 0.4)
    })
    mod(o, 'en', '英文小字', () => {
      const ink = pcol(o, 'enInk', '字色', '#3A3F4B')
      const [ex, ey] = P(o, 0.08, 0.81)
      const h = lines(g, t('en'), ex, ey, { size: 3.6, family: FONT.en, weight: 600, color: ink, align: 'left', lh: 1.5, ls: 0.12 }, ap(o, 0.9, 0.5))
      withK(g, ap(o, 1.1, 0.4), () => {
        o.c.beginPath()
        o.c.moveTo(ex, ey + h + 3 * g.u)
        o.c.lineTo(ex + 10 * g.u, ey + h + 3 * g.u)
        o.c.strokeStyle = ink
        o.c.lineWidth = Math.max(1, 0.3 * g.u)
        o.c.stroke()
      })
    })
  }
})

// 10 Road Trip：整屏公路 + REC 取景框 + 手写 Road Trip ♡ + 播放条 + 底部四帧缩略
pb({
  id: 'p03-road-trip',
  name: 'Road Trip·播放缩略条',
  texts: [
    ['t', '英文手写', 'Road Trip'],
    ['t0', '当前时间', '00:00'],
    ['t1', '总时长', '00:30']
  ],
  cells: [host(), ...[0, 1, 2, 3].map((i) => cell(0.06 + i * 0.225, 0.86, 0.205, 0.075))],
  over: (o, t, g) => {
    const sh = shade(o)
    scrim(o, 0, 0.2, 0.3 * sh)
    scrim(o, 1, 0.72, 0.65 * sh)
    // 取景框四角和右上角的 REC 分成两个元件（取景框占了大半个画面，REC 单独挪 / 删 / 放大）
    const [fx, fy] = P(o, 0.06, 0.07)
    const fw = o.w * 0.88
    const kr = ap(o, 0, 0.6)
    const recCol = pcol(o, 'recCol', '取景框 / REC 颜色', WHITE)
    mod(o, 'frame', '取景框', () => recUI(g, fx, fy, fw, o.h * 0.6, { len: 8, size: 4.2, col: recCol, rec: false }, kr))
    mod(o, 'rec', 'REC', () => {
      // 位置同 recUI 里的 REC（size 4.2：贴取景框右上角）
      const sz = 4.2
      const S = sz * g.u
      const recW = S * 0.75 + textW(g, 'REC', { size: sz * 0.78, family: FONT.cond, weight: 700 })
      recDot(g, fx + fw - recW - S * 0.9, fy + S * 1.6, sz, recCol, 'REC', sub(kr, 0.2, 0.7))
    })
    mod(o, 't', '英文手写', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const box = title(g, t('t'), ...P(o, 0.14, 0.22), ts.script(9.6, ink, { align: 'left', rot: -8, shadow: SH, bold: 0.02 }), ap(o, 0.2, 0.8))
      dHeart(g, box.x1 + 3 * g.u, box.y0 + 3 * g.u, 3, ink, ap(o, 0.8, 0.4))
    })
    mod(o, 'player', '播放条', () => {
      const col = pcol(o, 'playerCol', '颜色', WHITE)
      const [vx, vy] = P(o, 0.06, 0.8)
      withK(g, ap(o, 0.7, 0.4), () => {
        o.c.beginPath()
        o.c.arc(vx + 3.8 * g.u, vy, 3.8 * g.u, 0, Math.PI * 2)
        o.c.fillStyle = col
        o.c.fill()
        o.c.beginPath()
        o.c.moveTo(vx + 2.8 * g.u, vy - 1.7 * g.u)
        o.c.lineTo(vx + 5.5 * g.u, vy)
        o.c.lineTo(vx + 2.8 * g.u, vy + 1.7 * g.u)
        o.c.closePath()
        o.c.fillStyle = INK
        o.c.fill()
      })
      videoBar(g, vx + 10 * g.u, vy, o.w * 0.88 - 10 * g.u, { t0: t('t0'), t1: t('t1'), p: pnum(o, 'prog', '播放进度', 0.18, 0, 1, 0.01), s: 1.6, ink: col }, ap(o, 0.8, 0.5))
    })
    // 四帧缩略图的细白描边跟着图片格走
    photoEdge(o, g, [1, 2, 3, 4], 0.3, rgba(pcol(o, 'edgeCol', '缩略图描边', WHITE), 0.85), ap(o, 0.9, 0.4))
  }
})

// 11 Collect Beautiful Things：米纸 + 六张白边倾斜照片两列叠放 + 花枝
pb({
  id: 'p03-collect-things',
  name: 'Collect·白边照片墙',
  anim: 'drop',
  texts: [
    ['t', '英文手写', 'Collect\nBeautiful Things'],
    ['end', '结语', 'Small things ♡\nBig happiness ♡']
  ],
  cells: [
    cell(0.08, 0.24, 0.4, 0.14, { rotate: -4, mat: 'card' }),
    cell(0.1, 0.41, 0.4, 0.14, { rotate: 3, mat: 'card' }),
    cell(0.08, 0.58, 0.42, 0.14, { rotate: -2, mat: 'card' }),
    cell(0.55, 0.2, 0.38, 0.16, { rotate: 4, mat: 'card' }),
    cell(0.56, 0.39, 0.36, 0.14, { rotate: -3, mat: 'card' }),
    cell(0.55, 0.56, 0.36, 0.14, { rotate: 2, mat: 'card' })
  ],
  under: (o) => bgPaper(pcol(o, 'paper', '纸色', '#F2EEE6'), 'rgba(110,90,60,0.05)')(o),
  over: (o, t, g) => {
    photoEdge(o, g, [0, 1, 2, 3, 4, 5], 1.2, pcol(o, 'edgeCol', '相纸白边', WHITE), ap(o, 0, 0.4))
    mod(o, 't', '英文手写', () => {
      const ink = pcol(o, 'tInk', '字色', INK)
      const box = title(g, t('t'), ...P(o, 0.09, 0.1), ts.script(7.2, ink, { align: 'left', step: 0, rot: -6, lh: 1.1 }), ap(o, 0.1, 0.8))
      dHeart(g, box.x1 + 3 * g.u, box.y1 - 4 * g.u, 2.4, ink, ap(o, 0.8, 0.4))
    })
    mod(o, 'end', '结语', () => title(g, t('end'), ...P(o, 0.08, 0.84), ts.script(6, pcol(o, 'endInk', '字色', INK), { align: 'left', step: 4, rot: -6, lh: 1.25 }), ap(o, 0.9, 0.6)))
    mod(o, 'sprig', '花枝', () => dSprig(g, ...P(o, 0.82, 0.86), 6, pcol(o, 'sprigCol', '颜色', '#C7A06A'), ap(o, 1, 0.6), -70, true))
  }
})

// 12 愿你走过山河湖海：整屏日落草地 + 左上三行手写 + 右上细线 L 角 + 右下细线
pb({
  id: 'p03-river-sea',
  name: '愿你走过山河湖海·细线角',
  texts: [
    ['t', '标题', '愿你\n走过山河湖海\n依然热爱生活']
  ],
  cells: [host()],
  over: (o, t, g) => {
    scrim(o, 0, 0.36, 0.35 * shade(o))
    const k = ap(o, 0.5, 0.6)
    /** 一笔白细线（几段折线，按 k 淡入） */
    const stroke = (col: string, pts: Array<[number, number][]>): void =>
      withK(g, k, () => {
        const c = o.c
        c.strokeStyle = col
        c.lineWidth = Math.max(1, 0.3 * g.u)
        c.beginPath()
        for (const seg of pts) seg.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
        c.stroke()
      })
    mod(o, 't', '标题', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const box = title(g, t('t'), ...P(o, 0.1, 0.16), ts.kai(8.2, ink, { align: 'left', lh: 1.3, shadow: SH, maxW: o.w * 0.78 }), ap(o, 0.1, 1))
      tinyHeart(g, box.x1 + 2.2 * g.u, box.y1 - 3.6 * g.u, 1.8, ink, ap(o, 1, 0.3))
      // 标题下面一小截细线
      stroke(rgba(ink, 0.9), [[[box.x0, box.y1 + 4 * g.u], [box.x0 + 9 * g.u, box.y1 + 4 * g.u]]])
    })
    // 右上角的 L 线和右下那道长细线是一对「取景线」：一个元件、一笔画完（两段分开画，底下那段的抗锯齿会差一级灰度）
    mod(o, 'lines', '细线框', () => {
      const [rx, ry] = P(o, 0.95, 0.04)
      const [bx, by] = P(o, 0.95, 0.955)
      stroke(rgba(pcol(o, 'lineCol', '颜色', WHITE), 0.9), [
        [[rx - 19 * g.u, ry], [rx, ry], [rx, ry + 19 * g.u]],
        [[bx - 46 * g.u * k, by], [bx, by]]
      ])
    })
  }
})

// 13 Better Days：黑底 + 顶部唱片图（下沿淡出）+ 歌名 / 进度 / 控件 + 四行歌单
pb({
  id: 'p03-better-days',
  name: 'Better Days·音乐播放器',
  texts: [
    ['song', '歌名', 'Better Days'],
    ['artist', '副标', 'Always be yourself'],
    ['t0', '当前时间', '01:24'],
    ['t1', '总时长', '03:56'],
    ['list', '歌单（歌名 时长｜…）', 'Better Days 03:56|Lost in the Music 04:12|Midnight 03:48|See You Again 04:20']
  ],
  cells: [cell(0, 0, 1, 0.36, { fade: 'bottom' })],
  under: (o) => bgFill(pcol(o, 'bgCol', '底色', '#111111'))(o),
  over: (o, t, g) => {
    const W = Math.min(o.w * 0.84, 74 * g.u)
    const x = (o.w - W) / 2
    const [, ty] = P(o, 0, 0.38)
    mod(o, 'song', '歌名 + 副标', () => {
      const ink = pcol(o, 'songInk', '字色', WHITE)
      line(g, t('song'), x, ty, { size: 6.4, family: FONT.en, weight: 700, color: ink, align: 'left', maxW: W }, ap(o, 0.1, 0.5))
      line(g, t('artist'), x, ty + 6.5 * g.u, { size: 4.2, family: FONT.en, weight: 500, color: rgba(ink, 0.6), align: 'left', maxW: W }, ap(o, 0.25, 0.5))
    })
    mod(o, 'player', '播放器', () =>
      musicUI(g, x, ty + 15 * g.u, W, { t0: t('t0'), t1: t('t1'), wave: false, heart: true, s: 1.8, ink: pcol(o, 'playerCol', '颜色', WHITE), p: pnum(o, 'prog', '播放进度', 0.38, 0, 1, 0.01) }, ap(o, 0.4, 0.7))
    )
    mod(o, 'list', '歌单', () => {
      const ink = pcol(o, 'listInk', '字色', WHITE)
      // 歌单：「歌名 时长」按最后一个空格拆
      const rows = listOf(t('list'))
        .slice(0, 6)
        .map((s) => {
          const i = s.lastIndexOf(' ')
          return (i > 0 ? [s.slice(0, i), s.slice(i + 1)] : [s, '']) as [string, string]
        })
      // 歌单：方屏 / 横屏画面矮，行距收紧、放不下的行不画
      const top = ty + 41 * g.u
      const room = (o.h - top) / g.u - 6
      const gap = Math.max(7.5, Math.min(13, room / Math.max(1, rows.length - 1)))
      songRows(g, rows.slice(0, Math.max(1, Math.floor(room / gap) + 1)), x, top, W / g.u, { size: 4.2, family: FONT.en, weight: 600, color: ink, gap }, ap(o, 0.7, 0.9))
    })
  }
})

// 14 Hello Spring：整屏雏菊 + 右上英文手写 ♡ + 左上竖排「春风十里 / 不如你」
pb({
  id: 'p03-hello-spring',
  name: 'Hello Spring·竖排诗句',
  texts: [
    ['t', '英文手写', 'Hello\nSpring'],
    ['v', '竖排（换行分列）', '春风十里\n不如你']
  ],
  cells: [host()],
  over: (o, t, g) => {
    scrim(o, 0, 0.4, 0.3 * shade(o))
    mod(o, 't', '英文手写', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const box = title(g, t('t'), ...P(o, 0.78, 0.1), ts.script(10.5, ink, { align: 'right', step: 11, rot: -8, lh: 1.0, shadow: SH, bold: 0.02 }), ap(o, 0.1, 0.8))
      dHeart(g, box.x1 - 7 * g.u, box.y1 + 4.5 * g.u, 2.6, ink, ap(o, 0.8, 0.4))
    })
    mod(o, 'v', '竖排诗句', () =>
      vtext(g, t('v'), ...P(o, 0.22, 0.15), { size: 8.4, family: FONT.kai, weight: 700, color: pcol(o, 'vInk', '字色', WHITE), shadow: SH, rtl: true, colGap: pnum(o, 'colGap', '列距', 1.45, 1, 2, 0.01) }, ap(o, 0.4, 1))
    )
  }
})

// 15 The best view：米纸 + 三张白边倾斜照（胶带）+ 三行英文手写 + 花枝
pb({
  id: 'p03-best-view',
  name: 'The best view·胶带照片',
  anim: 'drop',
  texts: [
    ['t', '英文手写', 'The best view\ncomes after\nthe hardest climb']
  ],
  cells: [
    cell(0.1, 0.11, 0.78, 0.25, { rotate: 3, mat: 'card' }),
    cell(0.06, 0.39, 0.46, 0.21, { rotate: -3, mat: 'card' }),
    cell(0.54, 0.41, 0.38, 0.26, { rotate: 4, mat: 'card' })
  ],
  under: (o) => bgPaper(pcol(o, 'paper', '纸色', '#F2EEE6'), 'rgba(110,90,60,0.05)')(o),
  over: (o, t, g) => {
    photoEdge(o, g, [0, 1, 2], 1.3, pcol(o, 'edgeCol', '相纸白边', WHITE), ap(o, 0, 0.4))
    // 三截胶带贴在照片角上：图片格挪 / 缩放了跟着那张照片走
    const tapeCol = rgba(pcol(o, 'tapeCol', '胶带颜色', '#F0E2BE'), 0.85)
    tape(g, ...onCell(o, 0, P(o, 0.14, 0.11)), 10, -30, tapeCol, ap(o, 0.3, 0.3))
    tape(g, ...onCell(o, 0, P(o, 0.86, 0.36)), 10, -35, tapeCol, ap(o, 0.4, 0.3))
    tape(g, ...onCell(o, 2, P(o, 0.73, 0.41)), 10, 8, tapeCol, ap(o, 0.5, 0.3))
    mod(o, 't', '英文手写', () => {
      const ink = pcol(o, 'tInk', '字色', INK)
      const box = title(g, t('t'), ...P(o, 0.09, 0.75), ts.script(6.2, ink, { align: 'left', step: 2, rot: -6, lh: 1.5 }), ap(o, 0.7, 0.8))
      tinyHeart(g, box.x1 + 2.2 * g.u, box.y1 - 3.2 * g.u, 1.6, ink, ap(o, 1.2, 0.3))
    })
    mod(o, 'sprig', '花枝', () => dSprig(g, ...P(o, 0.82, 0.84), 6, pcol(o, 'sprigCol', '颜色', '#C7A06A'), ap(o, 1, 0.6), -70, true))
  }
})

// 16 好的风景总在路上：整屏紫色晚霞 + 两行手写 ♡ + 细下划线 + 月牙
pb({
  id: 'p03-moon-road',
  name: '好的风景·月牙',
  texts: [
    ['t', '标题', '好的风景\n总在路上']
  ],
  cells: [host()],
  over: (o, t, g) => {
    scrim(o, 0, 0.36, 0.3 * shade(o))
    const box = mod(o, 't', '标题', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const b = title(g, t('t'), ...P(o, 0.46, 0.19), ts.kai(9.2, ink, { step: 6, lh: 1.4, shadow: SH, swash: rgba(ink, 0.85), swashW: 0.5 }), ap(o, 0.1, 0.9))
      tinyHeart(g, b.x1 + 2.2 * g.u, b.y1 - 4.2 * g.u, 1.8, ink, ap(o, 1, 0.3))
      return b
    })
    mod(o, 'moon', '月牙', () => dMoon(g, box.x1 + 8 * g.u, box.y1 + 9 * g.u, 3, pcol(o, 'moonCol', '颜色', WHITE), ap(o, 1.1, 0.4)))
  }
})
