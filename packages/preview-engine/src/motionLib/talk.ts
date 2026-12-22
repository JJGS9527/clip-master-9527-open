/**
 * 题材动效 · 口播（tk-）：口播视频最常用的 30 个包装动作——钩子、提问、人物条、重点词、
 * 数字、要点、误区、金句、互动、流程、提醒、对比、圈注、总结……每个都是独立构图。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  TAU,
  arcPts,
  blink,
  brackets,
  chars,
  check,
  circle,
  clamp,
  clipRect,
  countUp,
  cross,
  dot,
  fillRR,
  glass,
  glow,
  icon,
  lerp,
  lin,
  line,
  lineCount,
  measure,
  motion,
  onColor,
  para,
  photo,
  photoCircle,
  polyline,
  rays,
  rgba,
  rich,
  richChars,
  ripples,
  shade,
  scribbleArrow,
  scribbleRing,
  shakeAt,
  shock,
  sparkle,
  speedLines,
  text,
  typed,
  zone,
  type Pt
} from './kit'

const INK = '#0B0D12'

export const TALK_A: MotionAssetDef[] = [
  motion({
    id: 'tk-hook-slam',
    name: '开场钩子大字',
    cat: 'talk',
    sec: 4,
    build: 1.8,
    note: '片头 3 秒钩子：眉题条从左滑入，主标题逐字砸下（每个字落地画面轻震），**词** 标出的重点变强调色，最后下划线扫过',
    params: [P.text('text', '眉题', '90% 的人都不知道'), P.text('text2', '主标题（**词** 标重点）', '这样存钱**越存越穷**'), P.accent('#FFD23A')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFD23A')
      const size = m.P ? u * 9.6 : u * 8.6
      const y = z.title
      const kick = m.s('text')
      if (kick) {
        const ks = m.P ? u * 3.6 : u * 3.1
        const kk = m.k(0, 0.45, E.out4)
        const tw = measure(c, kick, { size: ks, weight: 800 }) + ks * 1.4
        const ky = y - size * 0.95 - ks * 0.9
        clipRect(c, z.cx - tw / 2, ky - ks, tw * kk, ks * 2)
        fillRR(c, z.cx - tw / 2, ky - ks * 0.85, tw, ks * 1.7, ks * 0.3, rgba(INK, 0.88))
        text(c, kick, z.cx, ky + ks * 0.02, { size: ks, weight: 800, color: acc })
        c.restore()
      }
      const { str, hi, list } = richChars(m.s('text2'))
      const n = list.length
      let sh: [number, number] = [0, 0]
      for (let i = n - 1; i >= 0; i--) {
        const tl = 0.35 + i * 0.06 + 0.16
        if (m.T >= tl) {
          sh = shakeAt(m.T, tl, u * 0.5, 0.22)
          break
        }
      }
      c.save()
      c.translate(sh[0], sh[1])
      const total = chars(c, str, z.cx, y, { size, weight: 900, color: '#FFFFFF', stroke: INK, sw: size * 0.13, shadow: HALO, blur: u * 1.5, maxW: z.W }, (i) => {
        const k = m.k(0.35 + i * 0.06, 0.16, E.in2)
        if (k <= 0) return null
        return { s: lerp(2.6, 1, k), a: clamp(k * 1.6), color: hi[i] ? acc : '#FFFFFF' }
      })
      c.restore()
      const kl = m.k(0.35 + n * 0.06 + 0.25, 0.4, E.io3)
      if (kl > 0) fillRR(c, z.cx - total / 2, y + size * 0.64, total * kl, u * 0.9, u * 0.45, acc)
    }
  }),

  motion({
    id: 'tk-question',
    name: '灵魂发问',
    cat: 'talk',
    sec: 4.5,
    build: 2.2,
    note: '抛出问题：一个巨大的问号一笔画出来、底下的点弹一下，问句像打字一样逐字出现，末尾光标闪烁。「为什么… / 你有没有想过…」时用',
    params: [P.text('text', '问句', '为什么你越努力，反而越焦虑？'), P.accent('#5EEAD4')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#5EEAD4')
      const qs = m.P ? u * 15 : u * 13
      const qx = m.P ? z.cx : z.L + qs * 0.45
      const qy = m.P ? z.title : z.mid - u * 2
      const r = qs * 0.27
      const kq = m.k(0.1, 0.8, E.io3)
      glow(c, qx, qy, qs * 0.9, acc, 0.22 * kq)
      const path: Pt[] = [...arcPts(qx, qy - qs * 0.2, r, Math.PI * 1.08, Math.PI * 2.4, 36), [qx, qy + qs * 0.12], [qx, qy + qs * 0.2]]
      c.shadowColor = HALO
      c.shadowBlur = u * 1.2
      polyline(c, path, kq, acc, qs * 0.12)
      const kd = m.k(0.85, 0.4, E.outBack)
      if (kd > 0) dot(c, qx, qy + qs * 0.4, qs * 0.075 * kd, acc)
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      const q = m.s('text')
      const kt = m.k(0.7, Math.max(0.6, Array.from(q).length * 0.06), E.lin)
      const shown = typed(q, kt)
      const size = m.P ? u * 5.4 : u * 5
      const tx = m.P ? z.cx : qx + qs * 0.6
      const ty = m.P ? qy + qs * 0.82 : qy
      const maxW = m.P ? z.W : z.R - tx
      const hgt = para(c, shown + (kt < 1 || blink(m.t) ? '▍' : ''), tx, ty, { size, weight: 800, color: '#FFFFFF', align: m.P ? 'center' : 'left', maxW, lines: 3, lh: 1.32, shadow: HALO, blur: u * 1.4, stroke: rgba(INK, 0.7), sw: size * 0.08 })
      void hgt
    }
  }),

  motion({
    id: 'tk-name-plate',
    name: '头像人物条',
    cat: 'talk',
    sec: 5,
    build: 1.6,
    note: '带头像的人物介绍：圆形头像先弹出（可放照片），磨砂条从头像后面向右展开，姓名 / 头衔依次滑入，右端认证小徽章。嘉宾、专家出镜时用',
    params: [P.text('text', '姓名', '林晓'), P.text('text2', '头衔', '注册理财规划师 · 12 年从业'), P.image('img', '头像照片'), P.text('badge', '徽章图标（Tabler 名，留空不显示）', 'rosette-discount-check'), P.accent('#60A5FA')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#60A5FA')
      const R = m.P ? u * 6.2 : u * 5.2
      const x = z.L + R
      const y = z.low
      const name = m.s('text')
      const title = m.s('text2')
      const ns = m.P ? u * 4.6 : u * 3.9
      const ts = m.P ? u * 2.6 : u * 2.25
      const bw = Math.max(measure(c, name, { size: ns, weight: 800 }), measure(c, title, { size: ts, weight: 500 })) + R * 1.6 + u * 6
      const kb = m.k(0.3, 0.6, E.out4)
      if (kb > 0) {
        const w = Math.min(bw, z.R - x) * kb
        glass(c, x, y - R * 0.86, w, R * 1.72, R * 0.86, { a: 0.82 })
        fillRR(c, x + w - u * 0.9, y - R * 0.5, u * 0.5, R, u * 0.25, rgba(acc, kb))
      }
      const ka = m.k(0, 0.5, E.outBack)
      c.save()
      c.translate(x, y)
      c.scale(ka, ka)
      dot(c, 0, 0, R * 1.08, acc)
      if (m.s('img').trim()) photoCircle(c, m.s('img'), 0, 0, R, 215)
      else {
        dot(c, 0, 0, R, shade(acc, -0.45))
        text(c, Array.from(name)[0] ?? '', 0, R * 0.04, { size: R * 0.95, weight: 800, color: '#FFFFFF' })
      }
      c.restore()
      const tx = x + R + u * 2.2
      const k1 = m.k(0.55, 0.45)
      const k2 = m.k(0.68, 0.45)
      text(c, name, tx + (1 - k1) * u * 3, y - ns * 0.42, { size: ns, weight: 800, color: '#FFFFFF', align: 'left', a: k1, maxW: z.R - tx - u * 6 })
      text(c, title, tx + (1 - k2) * u * 3, y + ts * 1.05, { size: ts, weight: 500, color: 'rgba(230,236,245,0.78)', align: 'left', a: k2, maxW: z.R - tx - u * 4 })
      const badge = m.s('badge').trim()
      if (badge) {
        const nw = Math.min(measure(c, name, { size: ns, weight: 800 }), z.R - tx - u * 6)
        const kg = m.k(0.95, 0.4, E.outBack)
        icon(c, badge, tx + nw + u * 2.4, y - ns * 0.44, ns * 0.86 * kg, acc, { fill: true })
      }
    }
  }),

  motion({
    id: 'tk-keyword-marker',
    name: '重点词荧光笔',
    cat: 'talk',
    sec: 4.5,
    build: 1.8,
    note: '一句话浮上来，**词** 标出的重点被荧光笔从左往右涂上底色（下半截荧光，像真的划重点）。讲到关键结论时用',
    params: [P.text('text', '句子（**词** 标重点）', '真正拉开差距的是**复利**和**时间**'), P.accent('#FDE047'), P.pick('style', '荧光样式', 'under', [['under', '下半截'], ['full', '整块底色']])],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FDE047')
      const size = m.P ? u * 6.2 : u * 5.6
      const k = m.k(0, 0.5, E.out3)
      const full = m.s('style', 'under') === 'full'
      rich(c, m.s('text'), z.cx, z.title + (1 - k) * u * 3, {
        size,
        weight: 900,
        color: '#FFFFFF',
        hi: full ? onColor(acc) : '#FFFFFF',
        mark: rgba(acc, full ? 1 : 0.85),
        markK: m.k(0.55, 0.7, E.io3),
        markStyle: full ? 'full' : 'under',
        maxW: z.W,
        a: k,
        shadow: HALO,
        blur: u * 1.2
      })
    }
  }),

  motion({
    id: 'tk-number-punch',
    name: '数字冲击',
    cat: 'talk',
    sec: 4,
    build: 2,
    note: '讲数字那一刻：上方小字说明，巨大的数字从 0 滚到目标值（保留原来的前后缀、小数位和千分位），落定时弹一下 + 冲击波 + 背后光芒缓转，下方一行补充',
    params: [P.text('text', '说明', '每天少花 100 元，一年能多存'), P.text('text2', '数字（可带前后缀）', '¥36,500'), P.text('text3', '补充（可空）', '十年就是一辆车'), P.accent('#FFD23A')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFD23A')
      const y = m.P ? z.title + u * 4 : z.mid - u * 4
      const size = m.P ? u * 15 : u * 13
      const kr = m.k(0.2, 0.6)
      if (kr > 0) {
        c.save()
        c.globalAlpha = m.A * kr * 0.5
        rays(c, z.cx, y, size * 0.3, size * 1.5, 18, m.t * 0.25, lin(c, z.cx - size, 0, z.cx + size, 0, [rgba(acc, 0), rgba(acc, 0.32), rgba(acc, 0)]), 0.42)
        c.restore()
      }
      const lab = m.s('text')
      text(c, lab, z.cx, y - size * 0.78, { size: m.P ? u * 3.8 : u * 3.3, weight: 800, color: '#FFFFFF', a: m.k(0, 0.4), maxW: z.W, shadow: HALO, blur: u, stroke: rgba(INK, 0.6), sw: u * 0.5 })
      const kn = m.k(0.3, 1.1, E.out4)
      const bump = 1 + 0.12 * Math.sin(clamp((m.T - 1.3) / 0.3) * Math.PI)
      c.save()
      c.translate(z.cx, y)
      c.scale(bump, bump)
      text(c, countUp(m.s('text2'), kn), 0, 0, { size, weight: 900, fam: 'num', color: acc, stroke: INK, sw: size * 0.08, shadow: rgba(acc, 0.55), blur: u * 3, maxW: z.W, a: m.k(0.2, 0.3) })
      c.restore()
      shock(c, z.cx, y, clamp((m.T - 1.32) / 0.6), size * 0.4, size * 1.3, acc, u * 0.8)
      const sub = m.s('text3')
      if (sub) text(c, sub, z.cx, y + size * 0.75, { size: m.P ? u * 3.6 : u * 3.1, weight: 700, color: '#FFFFFF', a: m.k(1.5, 0.4), maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'tk-three-points',
    name: '三点论',
    cat: 'talk',
    sec: 6,
    build: 2.6,
    note: '「我总结了三点」：标题下方一根竖脊线往下长，三个编号圆依次弹出，每点一句粗体 + 一句说明。竖屏在中部，横屏在右侧一栏',
    params: [
      P.text('text', '标题', '想清楚这三件事再辞职'),
      P.text('p1', '第 1 点', '存够 6 个月生活费'),
      P.text('d1', '第 1 点说明', '这是你的底气'),
      P.text('p2', '第 2 点', '下一份工作有着落'),
      P.text('d2', '第 2 点说明', '别裸辞'),
      P.text('p3', '第 3 点', '想清楚为什么走'),
      P.text('d3', '第 3 点说明', '逃避解决不了问题'),
      P.accent('#34D399')
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#34D399')
      const x0 = m.P ? z.L + u * 2 : m.w * 0.58
      const right = m.P ? z.R : z.R
      const top = m.P ? z.title - u * 4 : m.h * 0.2
      const gap = m.P ? u * 12.5 : u * 13
      const ts = m.P ? u * 5 : u * 4.2
      const kt = m.k(0, 0.45)
      fillRR(c, x0, top - ts * 0.5, u * 1, ts, u * 0.5, rgba(acc, kt))
      text(c, m.s('text'), x0 + u * 2.4 + (1 - kt) * u * 2, top, { size: ts, weight: 900, color: '#FFFFFF', align: 'left', a: kt, maxW: right - x0 - u * 3, shadow: HALO, blur: u, stroke: rgba(INK, 0.6), sw: ts * 0.07 })
      const R = m.P ? u * 3.3 : u * 3
      const sx = x0 + R
      const y1 = top + ts * 1.2 + R + u * 1.5
      const ks = m.k(0.4, 1.4, E.io2)
      line(c, sx, y1, sx, y1 + gap * 2 * ks, rgba(acc, 0.6), u * 0.4)
      for (let i = 0; i < 3; i++) {
        const y = y1 + gap * i
        const kp = m.k(0.5 + i * 0.55, 0.45, E.outBack)
        if (kp <= 0) continue
        dot(c, sx, y, R * 1.25 * clamp(kp, 0, 1.1), rgba(acc, 0.25))
        dot(c, sx, y, R * clamp(kp, 0, 1.1), acc)
        text(c, String(i + 1), sx, y + R * 0.05, { size: R * 1.1, weight: 900, fam: 'num', color: onColor(acc) })
        const kx = m.k(0.62 + i * 0.55, 0.45)
        const tx = sx + R + u * 2.4 + (1 - kx) * u * 3
        const ps = m.P ? u * 4.2 : u * 3.6
        text(c, m.s(`p${i + 1}`), tx, y - ps * 0.32, { size: ps, weight: 800, color: '#FFFFFF', align: 'left', a: kx, maxW: right - tx, shadow: HALO, blur: u })
        text(c, m.s(`d${i + 1}`), tx, y + ps * 0.82, { size: ps * 0.62, weight: 500, color: 'rgba(235,240,248,0.82)', align: 'left', a: kx, maxW: right - tx, shadow: HALO, blur: u })
      }
    }
  }),

  motion({
    id: 'tk-myth-truth',
    name: '误区 vs 真相',
    cat: 'talk',
    sec: 6,
    build: 2.8,
    note: '纠正常见误区：上面「误区」卡先出现，红线划掉、整张变灰缩小；下面「真相」卡弹出并打勾。辟谣 / 反常识观点用',
    params: [P.text('text', '误区', '每天喝 8 杯水才健康'), P.text('text2', '真相', '喝水量因人而异，渴了就喝'), P.text('tag1', '上标签', '误区'), P.text('tag2', '下标签', '真相'), P.accent('#22C55E'), P.color('neg', '误区颜色', '#EF4444')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#22C55E')
      const neg = m.col('neg', '#EF4444')
      const W = m.P ? z.W : m.w * 0.42
      const x = m.P ? z.L : z.R - W
      const ch = m.P ? u * 13 : u * 11.5
      const y1 = m.P ? z.title - u * 3 : m.h * 0.24
      const y2 = y1 + ch + u * 3
      const ts = m.P ? u * 4.1 : u * 3.6
      const card = (y: number, tag: string, body: string, col: string, k: number, dim: number, strike: number, mark: number): void => {
        if (k <= 0) return
        c.save()
        const s = (1 - dim * 0.06) * (0.92 + 0.08 * k)
        c.translate(x + W / 2, y + ch / 2)
        c.scale(s, s)
        c.translate(-(x + W / 2), -(y + ch / 2))
        c.globalAlpha = m.A * clamp(k) * (1 - dim * 0.45)
        glass(c, x, y, W, ch, u * 1.6, { a: 0.86 })
        fillRR(c, x, y, u * 1, ch, [u * 1.6, 0, 0, u * 1.6], col)
        const tw = measure(c, tag, { size: ts * 0.62, weight: 800 }) + u * 2.4
        fillRR(c, x + u * 3, y + u * 2.2, tw, ts * 0.98, ts * 0.49, col)
        text(c, tag, x + u * 3 + tw / 2, y + u * 2.2 + ts * 0.5, { size: ts * 0.62, weight: 800, color: onColor(col) })
        const by = y + ch * 0.64
        const bw = text(c, body, x + u * 3, by, { size: ts, weight: 800, color: '#FFFFFF', align: 'left', maxW: W - u * 12 })
        if (strike > 0) fillRR(c, x + u * 2.4, by - u * 0.25, (bw + u * 1.2) * strike, u * 0.6, u * 0.3, neg)
        if (mark > 0) check(c, x + W - u * 5, by - u * 0.4, u * 5, mark, acc, u * 0.9)
        if (strike >= 1) cross(c, x + W - u * 5, by - u * 0.4, u * 4.4, clamp(strike * 2 - 1), neg, u * 0.8)
        c.restore()
      }
      const k1 = m.k(0, 0.45, E.out3)
      const st = m.k(0.7, 0.45, E.io3)
      const dim = m.k(1.2, 0.4)
      card(y1, m.s('tag1', '误区'), m.s('text'), neg, k1, dim, st, 0)
      const k2 = m.k(1.3, 0.5, E.outBack)
      card(y2, m.s('tag2', '真相'), m.s('text2'), acc, k2, 0, 0, m.k(1.75, 0.45, E.io2))
    }
  }),

  motion({
    id: 'tk-quote',
    name: '金句引用',
    cat: 'talk',
    sec: 6,
    build: 2.4,
    note: '大号引号缓缓落下，衬线体金句逐行浮现，最后一根细线引出出处。引用名人名言、书里的话、自己的金句收尾时用',
    params: [P.text('text', '金句', '你所浪费的今天，是昨天死去的人奢望的明天'), P.text('text2', '出处', '《假如给我三天光明》'), P.accent('#F5C451')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F5C451')
      const size = m.P ? u * 5.6 : u * 4.8
      const maxW = m.P ? z.W * 0.92 : m.w * 0.6
      const y = m.P ? z.title + u * 2 : z.mid - u * 6
      const kq = m.k(0, 0.6, E.out3)
      text(c, '“', z.cx - maxW / 2 + u * 2, y - size * 0.9 - (1 - kq) * u * 4, { size: size * 3.6, weight: 900, fam: 'en', color: acc, align: 'left', a: kq * 0.95, shadow: HALO, blur: u })
      const hgt = para(c, m.s('text'), z.cx, y + size * 0.6, { size, weight: 700, fam: 'serif', color: '#FFFFFF', maxW, lh: 1.55, lines: 4, reveal: m.k(0.35, 1.4, E.lin), shadow: HALO, blur: u * 1.4 })
      const ka = m.k(1.8, 0.5)
      const ay = y + size * 0.6 + hgt + u * 1.5
      const src = m.s('text2')
      if (src) {
        const sw = measure(c, src, { size: size * 0.6, weight: 500, fam: 'serif' })
        line(c, z.cx + sw / 2 - sw - u * 6 * ka - u * 1.5, ay, z.cx + sw / 2 - sw - u * 1.5, ay, rgba(acc, ka), Math.max(1, u * 0.25))
        text(c, src, z.cx + sw / 2, ay, { size: size * 0.6, weight: 500, fam: 'serif', color: 'rgba(240,236,226,0.9)', align: 'right', a: ka, shadow: HALO, blur: u })
      }
    }
  }),

  motion({
    id: 'tk-subscribe',
    name: '关注引导',
    cat: 'talk',
    sec: 4.5,
    build: 2.8,
    note: '账号卡从下方弹出，手指移过去点一下「关注」，按钮变成「已关注 ✓」，头顶飘出小心心。视频中段 / 结尾求关注用',
    params: [P.text('text', '账号名', '@理财小林'), P.text('text2', '一句话介绍', '每周三更新 · 普通人的理财课'), P.text('btn', '按钮文字', '关注'), P.text('done', '点击后', '已关注'), P.image('img', '头像'), P.accent('#FE2C55')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FE2C55')
      const W = m.P ? z.W * 0.9 : u * 64
      const H = u * 13
      const x = z.cx - W / 2
      const k = m.k(0, 0.55, E.outBack)
      const y = (m.P ? z.low : z.low - u * 3) - H / 2 + (1 - k) * u * 10
      m.alpha(clamp(k * 2))
      glass(c, x, y, W, H, H / 2, { a: 0.9 })
      const R = H * 0.36
      const ax = x + H / 2
      const ay = y + H / 2
      dot(c, ax, ay, R + u * 0.4, acc)
      if (m.s('img').trim()) photoCircle(c, m.s('img'), ax, ay, R, 340)
      else {
        dot(c, ax, ay, R, shade(acc, -0.5))
        icon(c, 'user', ax, ay, R * 1.2, '#FFFFFF', { fill: true })
      }
      const bw = u * 15
      const bh = u * 6
      const bx = x + W - H / 2 + bh / 2 - bw
      const by = ay - bh / 2
      const tx = ax + R + u * 2.2
      text(c, m.s('text'), tx, ay - u * 1.6, { size: u * 3.4, weight: 800, color: '#FFFFFF', align: 'left', maxW: bx - tx - u * 2 })
      text(c, m.s('text2'), tx, ay + u * 2.2, { size: u * 2.2, weight: 500, color: 'rgba(230,236,245,0.72)', align: 'left', maxW: bx - tx - u * 2 })
      const tClick = 1.55
      const done = m.T >= tClick + 0.05
      const press = 1 - 0.1 * Math.sin(clamp((m.T - tClick) / 0.18) * Math.PI)
      const pop = done ? E.outBack(clamp((m.T - tClick - 0.05) / 0.3)) : 1
      c.save()
      c.translate(bx + bw / 2, ay)
      c.scale(press * (done ? 0.85 + 0.15 * pop : 1), press * (done ? 0.85 + 0.15 * pop : 1))
      fillRR(c, -bw / 2, -bh / 2, bw, bh, bh / 2, done ? 'rgba(255,255,255,0.16)' : acc)
      text(c, done ? `${m.s('done', '已关注')} ✓` : `＋ ${m.s('btn', '关注')}`, 0, u * 0.1, { size: u * 2.6, weight: 800, color: '#FFFFFF', maxW: bw - u * 2 })
      c.restore()
      void by
      ripples(c, bx + bw / 2, ay, Math.max(0, m.T - tClick), 0.7, bw * 0.7, rgba(acc, m.T >= tClick && m.T < tClick + 0.7 ? 1 : 0), u * 0.4, 1)
      const kh = m.k(0.7, 0.8, E.io3)
      const hx = lerp(x + W + u * 8, bx + bw * 0.62, kh)
      const hy = lerp(ay + H * 1.4, ay + u * 3.4, kh)
      if (m.T < tClick + 0.9) icon(c, 'hand-click', hx, hy, u * 7.5 * press, '#FFFFFF', { lw: 1.8, a: 1 - clamp((m.T - tClick - 0.5) / 0.4) })
      if (done) {
        for (let i = 0; i < 4; i++) {
          const t = m.T - tClick - 0.1 - i * 0.12
          if (t <= 0 || t > 1.4) continue
          const hy2 = ay - bh - t * u * 14
          const hx2 = bx + bw / 2 + Math.sin(t * 6 + i * 2) * u * 2.4 + (i - 1.5) * u * 2
          m.alpha(clamp(1 - t / 1.4) * clamp(k * 2))
          icon(c, 'heart', hx2, hy2, u * (2.4 + i * 0.4), acc, { fill: true })
        }
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'tk-comment',
    name: '评论区来信',
    cat: 'talk',
    sec: 5,
    build: 1.8,
    note: '回复评论用：顶部小标签「评论区提问」，下面一张仿评论卡（头像 / 昵称 / 时间 / 内容 / 点赞数）带一点倾斜弹出，点赞数滚动上涨',
    params: [P.text('tag', '标签', '评论区提问'), P.text('text', '昵称', '奶茶不加糖'), P.text('text2', '评论内容', '工资 5000，到底该先存钱还是先还信用卡？'), P.text('likes', '点赞数', '2.3万'), P.text('time', '时间', '2 天前 · 广东'), P.accent('#FBBF24')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FBBF24')
      const W = m.P ? z.W : m.w * 0.4
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.top + u * 2 : m.h * 0.2
      const k = m.k(0.15, 0.6, E.outBack)
      const tag = m.s('tag')
      const kt = m.k(0, 0.4, E.out3)
      if (tag) {
        const tw = measure(c, tag, { size: u * 2.6, weight: 800 }) + u * 5.5
        fillRR(c, x, y, tw * kt, u * 5, u * 2.5, acc)
        if (kt > 0.6) {
          icon(c, 'message-dots', x + u * 2.6, y + u * 2.5, u * 3, onColor(acc), { lw: 2.4 })
          text(c, tag, x + u * 4.6, y + u * 2.55, { size: u * 2.6, weight: 800, color: onColor(acc), align: 'left' })
        }
      }
      const cy0 = y + u * 7
      const bs = m.P ? u * 3.4 : u * 2.9
      const lines = Math.min(3, lineCount(c, m.s('text2'), { size: bs, weight: 600, maxW: W - u * 14 }))
      const H = u * 10 + lines * bs * 1.45
      if (k <= 0) return
      c.save()
      c.translate(x + W / 2, cy0 + H / 2)
      c.rotate((1 - clamp(k)) * -0.06)
      c.scale(0.9 + 0.1 * k, 0.9 + 0.1 * k)
      c.translate(-(x + W / 2), -(cy0 + H / 2))
      m.alpha(clamp(k * 1.5))
      fillRR(c, x, cy0, W, H, u * 2, 'rgba(250,250,252,0.97)')
      const R = u * 2.8
      dot(c, x + u * 4.6, cy0 + u * 4.6, R, '#D9DDE5')
      icon(c, 'user', x + u * 4.6, cy0 + u * 4.6, R * 1.25, '#9AA1AD', { fill: true })
      text(c, m.s('text'), x + u * 9, cy0 + u * 3.6, { size: u * 2.4, weight: 700, color: '#6B7280', align: 'left', maxW: W - u * 22 })
      para(c, m.s('text2'), x + u * 9, cy0 + u * 7.4, { size: bs, weight: 600, color: '#111318', align: 'left', maxW: W - u * 14, lines: 3, lh: 1.42 })
      text(c, m.s('time'), x + u * 9, cy0 + H - u * 2.6, { size: u * 2, weight: 500, color: '#9CA3AF', align: 'left' })
      const kl = m.k(0.8, 1.0, E.out3)
      icon(c, 'heart', x + W - u * 4, cy0 + u * 4.2, u * 3.2, '#F43F5E', { fill: kl > 0.5 })
      text(c, countUp(m.s('likes'), kl), x + W - u * 4, cy0 + u * 7.6, { size: u * 2, weight: 700, fam: 'num', color: '#6B7280' })
      c.restore()
    }
  }),

  motion({
    id: 'tk-pros-cons',
    name: '优缺点对照',
    cat: 'talk',
    sec: 6.5,
    build: 3,
    note: '左右两栏：左边优点（绿勾）、右边缺点（红叉），一左一右交替出现，像在权衡。测评 / 选择困难 / 方案对比用',
    params: [
      P.text('text', '标题', '租房还是买房？'),
      P.text('ha', '左栏标题', '优点'),
      P.text('a1', '左 1', '不背房贷压力'),
      P.text('a2', '左 2', '想搬就搬'),
      P.text('a3', '左 3', '首付拿去投资'),
      P.text('hb', '右栏标题', '缺点'),
      P.text('b1', '右 1', '房租年年涨'),
      P.text('b2', '右 2', '没有归属感'),
      P.text('b3', '右 3', '孩子上学受限'),
      P.accent('#22C55E'),
      P.color('neg', '右栏颜色', '#F87171')
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#22C55E')
      const neg = m.col('neg', '#F87171')
      const W = m.P ? z.W : m.w * 0.46
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 6 : m.h * 0.18
      const H = m.P ? u * 40 : u * 36
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      glass(c, x, y + (1 - k) * u * 3, W, H, u * 2, { a: 0.86 })
      text(c, m.s('text'), x + W / 2, y + u * 5.4, { size: m.P ? u * 4.6 : u * 4, weight: 900, color: '#FFFFFF', maxW: W - u * 6 })
      const colW = (W - u * 6) / 2
      const hy = y + u * 11.5
        ;[0, 1].forEach((side) => {
          const cx = x + u * 3 + colW * side + colW / 2
          const col = side ? neg : acc
          fillRR(c, cx - colW / 2 + u * 1, hy - u * 2.4, colW - u * 2, u * 4.8, u * 2.4, rgba(col, 0.18))
          icon(c, side ? 'circle-x' : 'circle-check', cx - colW / 2 + u * 4, hy, u * 3, col, { lw: 2.4 })
          text(c, m.s(side ? 'hb' : 'ha'), cx + u * 1, hy + u * 0.1, { size: u * 2.8, weight: 800, color: col })
        })
      line(c, x + W / 2, hy + u * 4, x + W / 2, y + H - u * 3, 'rgba(255,255,255,0.12)', Math.max(1, u * 0.15))
      for (let i = 0; i < 3; i++) {
        for (const side of [0, 1]) {
          const kk = m.k(0.6 + (i * 2 + side) * 0.32, 0.4)
          if (kk <= 0) continue
          const ix = x + u * 3 + colW * side + u * 1.6 + (1 - kk) * (side ? u * 3 : -u * 3)
          const iy = hy + u * 8 + i * (m.P ? u * 7.6 : u * 6.6)
          const col = side ? neg : acc
          m.alpha(kk)
          if (side) cross(c, ix + u * 1.2, iy, u * 2.6, 1, col, u * 0.55)
          else check(c, ix + u * 1.2, iy, u * 2.8, 1, col, u * 0.55)
          text(c, m.s(`${side ? 'b' : 'a'}${i + 1}`), ix + u * 3.6, iy, { size: m.P ? u * 3 : u * 2.6, weight: 700, color: '#FFFFFF', align: 'left', maxW: colW - u * 6 })
        }
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'tk-step-flow',
    name: '三步流程',
    cat: 'talk',
    sec: 5.5,
    build: 2.4,
    note: '「只要三步」：三个图标方块从左到右依次推出，中间的箭头跟着画过去，最后一步用强调色。教程 / 方法论 / 办事流程用。图标填 Tabler 名',
    params: [
      P.text('text', '标题', '三步搞定公积金提取'),
      P.text('s1', '第 1 步', '登录 App'),
      P.text('i1', '第 1 步图标', 'device-mobile'),
      P.text('s2', '第 2 步', '选择提取'),
      P.text('i2', '第 2 步图标', 'hand-click'),
      P.text('s3', '第 3 步', '到账'),
      P.text('i3', '第 3 步图标', 'wallet'),
      P.accent('#38BDF8')
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#38BDF8')
      const aw = u * 5
      const tw = Math.min((z.W - aw * 2) / 3, m.P ? u * 24 : u * 22)
      const total = tw * 3 + aw * 2
      const x0 = z.cx - total / 2
      const y = m.P ? z.title + u * 6 : z.low - u * 8
      const th = tw * 0.92
      const kt = m.k(0, 0.45)
      text(c, m.s('text'), z.cx, y - th / 2 - u * 4.5, { size: m.P ? u * 4.6 : u * 4, weight: 900, color: '#FFFFFF', a: kt, maxW: z.W, shadow: HALO, blur: u, stroke: rgba(INK, 0.6), sw: u * 0.4 })
      for (let i = 0; i < 3; i++) {
        const k = m.k(0.35 + i * 0.45, 0.5, E.out4)
        if (k <= 0) continue
        const x = x0 + i * (tw + aw) - (1 - k) * u * 6
        const last = i === 2
        m.alpha(k)
        if (last) {
          c.shadowColor = rgba(acc, 0.5)
          c.shadowBlur = u * 3
          fillRR(c, x, y - th / 2, tw, th, u * 2.4, acc)
          c.shadowBlur = 0
          c.shadowColor = 'rgba(0,0,0,0)'
        } else glass(c, x, y - th / 2, tw, th, u * 2.4, { a: 0.86 })
        const fg = last ? onColor(acc) : '#FFFFFF'
        text(c, `0${i + 1}`, x + u * 2, y - th / 2 + u * 2.6, { size: u * 2.2, weight: 800, fam: 'num', color: last ? fg : rgba(acc, 1), align: 'left' })
        icon(c, m.s(`i${i + 1}`, 'circle'), x + tw / 2, y - th * 0.08, tw * 0.34, fg, { lw: 1.9, k: m.k(0.5 + i * 0.45, 0.6, E.io2) })
        text(c, m.s(`s${i + 1}`), x + tw / 2, y + th * 0.3, { size: Math.min(u * 3.2, tw * 0.15), weight: 800, color: fg, maxW: tw - u * 2 })
        m.alpha(1)
        if (i < 2) {
          const ka = m.k(0.7 + i * 0.45, 0.35, E.io2)
          const ax = x0 + i * (tw + aw) + tw + u * 0.8
          polyline(c, [[ax, y], [ax + aw - u * 1.6, y]], ka, rgba('#FFFFFF', 0.9), u * 0.5)
          if (ka >= 1) polyline(c, [[ax + aw - u * 3, y - u * 1.4], [ax + aw - u * 1.6, y], [ax + aw - u * 3, y + u * 1.4]], 1, '#FFFFFF', u * 0.5)
        }
      }
    }
  }),

  motion({
    id: 'tk-warning',
    name: '避坑警示',
    cat: 'talk',
    sec: 4.5,
    build: 1.6,
    note: '「一定要注意」：卡片横向弹开，上下两条黄黑警示带一直滚动，三角警示图标左右晃，标签 + 一句话。避坑 / 风险提示 / 千万别这样做时用',
    params: [P.text('tag', '标签', '避坑提醒'), P.text('text', '内容', '贷款 App 的「日息万五」，年化其实是 18%'), P.accent('#FACC15')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FACC15')
      const W = m.P ? z.W : m.w * 0.56
      const x = z.cx - W / 2
      const y = m.P ? z.title - u * 6 : m.h * 0.14
      const ts = m.P ? u * 3.9 : u * 3.4
      const band = u * 2.2
      const tx0 = x + u * 13
      const lines = Math.min(2, lineCount(c, m.s('text'), { size: ts, weight: 800, maxW: x + W - tx0 - u * 3 }))
      const H = band * 2 + u * 4 + ts * (1.1 + lines * 1.3)
      const k = m.k(0, 0.5, E.outExpo)
      if (k <= 0) return
      c.save()
      c.translate(z.cx, y + H / 2)
      c.scale(k, 0.6 + 0.4 * k)
      c.translate(-z.cx, -(y + H / 2))
      fillRR(c, x, y, W, H, u * 1.2, 'rgba(16,17,22,0.92)')
      c.save()
      c.beginPath()
      c.roundRect(x, y, W, H, u * 1.2)
      c.clip()
      fillRR(c, x, y, W, band, 0, acc)
      fillRR(c, x, y + H - band, W, band, 0, acc)
      const off = m.t * u * 12
      for (const by of [y, y + H - band]) {
        c.save()
        c.beginPath()
        c.rect(x, by, W, band)
        c.clip()
        c.fillStyle = INK
        c.beginPath()
        for (let px = x - band * 2 + (off % (band * 2)); px < x + W + band; px += band * 2) {
          c.moveTo(px, by + band)
          c.lineTo(px + band, by)
          c.lineTo(px + band * 1.8, by)
          c.lineTo(px + band * 0.8, by + band)
          c.closePath()
        }
        c.fill()
        c.restore()
      }
      c.restore()
      const ix = x + u * 7
      const iy = y + H / 2
      c.save()
      c.translate(ix, iy)
      c.rotate(Math.sin(m.t * 9) * 0.12 * clamp((m.T - 0.4) / 0.3))
      icon(c, 'alert-triangle', 0, 0, u * 7.5, acc, { lw: 2.3 })
      c.restore()
      const tx = tx0
      const top = y + band + u * 2
      text(c, m.s('tag'), tx, top + ts * 0.45, { size: ts * 0.78, weight: 900, color: acc, align: 'left', a: m.k(0.35, 0.3) })
      para(c, m.s('text'), tx, top + ts * 1.75, { size: ts, weight: 800, color: '#FFFFFF', align: 'left', maxW: x + W - tx - u * 3, lines: 2, lh: 1.3, a: m.k(0.45, 0.35) })
      c.restore()
    }
  }),

  motion({
    id: 'tk-tip-card',
    name: '小贴士便签',
    cat: 'talk',
    sec: 5,
    build: 1.8,
    note: '奶油色便签纸带折角、略微倾斜贴上来，灯泡图标亮起并放出光芒，深色字写技巧内容。分享小技巧 / 冷知识时用（浅色风格，和深色卡片区分开）',
    params: [P.text('tag', '标签', '小技巧'), P.text('text', '内容', '信用卡账单日后一天消费，免息期最长能有 56 天'), P.accent('#F59E0B')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F59E0B')
      const W = m.P ? z.W * 0.92 : m.w * 0.36
      const x = m.P ? z.cx - W / 2 : z.R - W
      const y = m.P ? z.title - u * 5 : m.h * 0.18
      const ts = m.P ? u * 3.6 : u * 3.1
      const H = u * 9 + lineCount(c, m.s('text'), { size: ts, weight: 700, maxW: W - u * 7 }) * ts * 1.45
      const k = m.k(0, 0.55, E.outBack)
      if (k <= 0) return
      c.save()
      c.translate(x + W / 2, y + H / 2)
      c.rotate(-0.025 - (1 - clamp(k)) * 0.12)
      c.scale(k, k)
      c.translate(-(x + W / 2), -(y + H / 2))
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      const fold = u * 4
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + W - fold, y)
      c.lineTo(x + W, y + fold)
      c.lineTo(x + W, y + H)
      c.lineTo(x, y + H)
      c.closePath()
      c.fillStyle = lin(c, x, y, x, y + H, ['#FFF7DF', '#FBEBC3'])
      c.fill()
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      c.beginPath()
      c.moveTo(x + W - fold, y)
      c.lineTo(x + W - fold, y + fold)
      c.lineTo(x + W, y + fold)
      c.closePath()
      c.fillStyle = '#E9D6A2'
      c.fill()
      const bx = x + u * 5
      const by = y + u * 4.6
      const kb = m.k(0.45, 0.5)
      if (kb > 0) {
        c.save()
        c.globalAlpha = m.A * kb * 0.5
        rays(c, bx, by, u * 3, u * 5.2, 10, m.t * 0.6, acc, 0.35)
        c.restore()
        glow(c, bx, by, u * 5, acc, 0.35 * kb)
      }
      icon(c, 'bulb', bx, by, u * 5, kb > 0.5 ? acc : '#8A7A55', { lw: 2.4, fill: false })
      text(c, m.s('tag'), bx + u * 4.2, by, { size: ts * 0.86, weight: 900, color: '#8A5A00', align: 'left' })
      para(c, m.s('text'), x + u * 3.5, y + u * 10, { size: ts, weight: 700, color: '#2B2418', align: 'left', maxW: W - u * 7, lh: 1.45, reveal: m.k(0.5, 0.8, E.lin) })
      c.restore()
    }
  }),

  motion({
    id: 'tk-countdown',
    name: '三二一倒数',
    cat: 'talk',
    sec: 4.5,
    build: 4,
    note: '大圆环每秒走空一圈，中间数字一秒一换（弹出 + 外圈刻度跳动），倒数结束换成一句结束语并炸开一圈。揭晓答案 / 开奖 / 挑战开始前用。按真实秒数走，片段至少留「数字 + 1」秒',
    params: [P.text('text', '上方提示', '答案揭晓倒计时'), P.num('from', '从几开始', 3, 1, 10, 1), P.text('end', '结束语', '揭晓！'), P.accent('#F43F5E')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F43F5E')
      const from = Math.round(clamp(m.n('from', 3), 1, 10))
      const cy = m.P ? z.mid - u * 6 : z.mid
      const R = m.P ? u * 15 : u * 14
      const t = m.t - 0.25
      const k0 = m.k(0, 0.4, E.outBack)
      text(c, m.s('text'), z.cx, cy - R - u * 5, { size: m.P ? u * 3.8 : u * 3.3, weight: 800, color: '#FFFFFF', a: clamp(k0), maxW: z.W, shadow: HALO, blur: u })
      dot(c, z.cx, cy, R * 0.92 * clamp(k0, 0, 1.1), 'rgba(10,12,18,0.72)')
      const idx = Math.floor(Math.max(0, t))
      const fr = Math.max(0, t) - idx
      if (idx < from) {
        circle(c, z.cx, cy, R)
        c.strokeStyle = 'rgba(255,255,255,0.16)'
        c.lineWidth = u * 1.4
        c.stroke()
        c.lineCap = 'round'
        c.beginPath()
        c.arc(z.cx, cy, R, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - fr))
        c.strokeStyle = acc
        c.stroke()
        c.lineCap = 'butt'
        for (let i = 0; i < 60; i++) {
          const a = -Math.PI / 2 + (i / 60) * TAU
          const on = i / 60 < 1 - fr
          const r0 = R * 1.12
          line(c, z.cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, z.cx + Math.cos(a) * (r0 + (i % 5 ? u * 0.8 : u * 1.8)), cy + Math.sin(a) * (r0 + (i % 5 ? u * 0.8 : u * 1.8)), on ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.18)', Math.max(1, u * 0.22))
        }
        const pop = E.outBack(clamp(fr / 0.28))
        c.save()
        c.translate(z.cx, cy)
        c.scale(lerp(1.5, 1, pop), lerp(1.5, 1, pop))
        text(c, String(from - idx), 0, R * 0.04, { size: R * 1.1, weight: 900, fam: 'num', color: '#FFFFFF', a: clamp(fr / 0.12) * clamp(k0), shadow: rgba(acc, 0.7), blur: u * 3 })
        c.restore()
      } else {
        const ke = clamp((t - from) / 0.35)
        shock(c, z.cx, cy, clamp((t - from) / 0.7), R * 0.6, R * 1.9, acc, u * 1.4)
        c.save()
        c.translate(z.cx, cy)
        const s = E.outBack(ke)
        c.scale(s, s)
        dot(c, 0, 0, R, acc)
        text(c, m.s('end', '开始！'), 0, R * 0.03, { size: R * 0.5, weight: 900, color: onColor(acc), maxW: R * 1.7 })
        c.restore()
      }
    }
  }),

  motion({
    id: 'tk-chapter-bar',
    name: '章节进度条',
    cat: 'talk',
    sec: 6,
    build: 1.2,
    note: '画面顶部一条分段进度条：讲完的段是白色，当前段随片段播放慢慢填满强调色，段名写在下面（当前段高亮）。长口播分章节、告诉观众「讲到哪了」',
    params: [P.text('list', '章节名（/ 分隔）', '开场/为什么/怎么做/总结'), P.num('idx', '当前第几章', 2, 1, 8, 1), P.accent('#A78BFA')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#A78BFA')
      const names = m.s('list').split(/[/／|,，、]+/).map((s) => s.trim()).filter(Boolean)
      const n = Math.max(1, names.length)
      const cur = Math.round(clamp(m.n('idx', 2), 1, n)) - 1
      const k = m.k(0, 0.5, E.out4)
      const y = (m.P ? m.h * 0.128 : m.h * 0.07) - (1 - k) * u * 6
      const gap = u * 1
      const sw = (z.W - gap * (n - 1)) / n
      const bh = u * 0.9
      m.alpha(k)
      for (let i = 0; i < n; i++) {
        const x = z.L + i * (sw + gap)
        fillRR(c, x, y, sw, bh, bh / 2, 'rgba(255,255,255,0.22)')
        const fill = i < cur ? 1 : i === cur ? clamp(0.06 + m.p * 1.05) : 0
        if (fill > 0) fillRR(c, x, y, sw * fill, bh, bh / 2, i === cur ? acc : 'rgba(255,255,255,0.92)')
        const on = i === cur
        const ls = m.P ? u * 2.5 : u * 2.1
        if (on) {
          const tw = measure(c, names[i] ?? '', { size: ls, weight: 800 }) + u * 2.6
          fillRR(c, x, y + u * 2, Math.min(tw, sw), ls * 1.7, ls * 0.85, acc)
          text(c, names[i] ?? '', x + Math.min(tw, sw) / 2, y + u * 2 + ls * 0.88, { size: ls, weight: 800, color: onColor(acc), maxW: sw - u })
        } else text(c, names[i] ?? '', x + u * 0.4, y + u * 2 + ls * 0.88, { size: ls, weight: 600, color: i < cur ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.55)', align: 'left', maxW: sw - u, shadow: HALO, blur: u * 0.6 })
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'tk-vs',
    name: '对决分屏',
    cat: 'talk',
    sec: 4.5,
    build: 1.6,
    note: '整屏插卡：两块斜切色板从两边撞到一起（竖屏上下、横屏左右），撞上那一下白闪 + 速度线，中间 VS 徽章；两边各写名字和一句说明。正反方 / 两种选择 / 新旧对比用',
    params: [P.text('text', '左（上）', '月光族'), P.text('sub1', '左（上）说明', '花得开心，存款为零'), P.text('text2', '右（下）', '存钱党'), P.text('sub2', '右（下）说明', '省吃俭用，攒出底气'), P.accent('#3B82F6'), P.color('color2', '另一边颜色', '#EF4444')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#3B82F6')
      const c2 = m.col('color2', '#EF4444')
      const k = m.k(0, 0.55, E.outExpo)
      const tilt = m.P ? h * 0.06 : w * 0.06
      c.save()
      if (m.P) {
        const dy = (1 - k) * h * 0.55
        c.beginPath()
        c.moveTo(0, -dy)
        c.lineTo(w, -dy)
        c.lineTo(w, h / 2 - tilt - dy)
        c.lineTo(0, h / 2 + tilt - dy)
        c.closePath()
        c.fillStyle = lin(c, 0, 0, 0, h / 2, [shade(acc, -0.35), acc])
        c.fill()
        c.beginPath()
        c.moveTo(0, h / 2 + tilt + dy)
        c.lineTo(w, h / 2 - tilt + dy)
        c.lineTo(w, h + dy)
        c.lineTo(0, h + dy)
        c.closePath()
        c.fillStyle = lin(c, 0, h / 2, 0, h, [c2, shade(c2, -0.35)])
        c.fill()
      } else {
        const dx = (1 - k) * w * 0.55
        c.beginPath()
        c.moveTo(-dx, 0)
        c.lineTo(w / 2 + tilt - dx, 0)
        c.lineTo(w / 2 - tilt - dx, h)
        c.lineTo(-dx, h)
        c.closePath()
        c.fillStyle = lin(c, 0, 0, w / 2, 0, [shade(acc, -0.35), acc])
        c.fill()
        c.beginPath()
        c.moveTo(w / 2 + tilt + dx, 0)
        c.lineTo(w + dx, 0)
        c.lineTo(w + dx, h)
        c.lineTo(w / 2 - tilt + dx, h)
        c.closePath()
        c.fillStyle = lin(c, w / 2, 0, w, 0, [c2, shade(c2, -0.35)])
        c.fill()
      }
      c.restore()
      const hit = clamp((m.T - 0.5) / 0.35)
      if (hit > 0 && hit < 1) {
        c.save()
        c.globalAlpha = m.A * (1 - hit) * 0.7
        c.fillStyle = '#FFFFFF'
        c.fillRect(0, 0, w, h)
        c.restore()
      }
      const ks = m.k(0.5, 0.4)
      if (ks > 0 && m.T < 1.6) {
        c.save()
        c.globalAlpha = m.A * (1 - clamp((m.T - 0.9) / 0.7)) * 0.5
        speedLines(c, w / 2, h / 2, Math.min(w, h) * 0.15, Math.max(w, h) * 0.75, 48, m.t, '#FFFFFF')
        c.restore()
      }
      const nameS = m.P ? u * 11 : u * 10
      const pos = m.P
        ? [[w / 2, h * 0.24], [w / 2, h * 0.73]]
        : [[w * 0.25, h * 0.47], [w * 0.75, h * 0.47]]
        ;[0, 1].forEach((i) => {
          const kt = m.k(0.6 + i * 0.12, 0.45, E.out3)
          const [px, py] = pos[i]
          text(c, m.s(i ? 'text2' : 'text'), px, py - (1 - kt) * u * 3, { size: nameS, weight: 900, color: '#FFFFFF', a: kt, maxW: m.P ? w * 0.86 : w * 0.4, shadow: 'rgba(0,0,0,0.35)', blur: u * 2 })
          text(c, m.s(i ? 'sub2' : 'sub1'), px, py + nameS * 0.85, { size: nameS * 0.32, weight: 700, color: 'rgba(255,255,255,0.88)', a: kt, maxW: m.P ? w * 0.86 : w * 0.4 })
        })
      const kv = m.k(0.55, 0.45, E.outBack2)
      if (kv > 0) {
        c.save()
        c.translate(w / 2, h / 2)
        c.rotate(-0.08)
        c.scale(kv, kv)
        dot(c, 0, 0, u * 9, '#FFFFFF')
        dot(c, 0, 0, u * 8, INK)
        text(c, 'VS', 0, u * 0.4, { size: u * 8.4, weight: 900, fam: 'impact', color: '#FFFFFF', italic: true })
        c.restore()
      }
    }
  }),

  motion({
    id: 'tk-callout',
    name: '手绘圈注',
    cat: 'talk',
    sec: 4.5,
    build: 1.6,
    note: '像在画面上用笔圈重点：一个手绘椭圆圈画出来，再甩一根手绘箭头，旁边一句手写体注释。指着画面里的东西讲（截图 / 产品 / 价格）时用，「圈的位置」拖到要指的地方',
    params: [P.text('text', '注释', '注意看这个价格'), P.num('tx', '圈的位置（横）', 0.64, 0, 1, 0.005), P.num('ty', '圈的位置（竖）', 0.42, 0, 1, 0.005), P.num('size', '圈的大小', 0.14, 0.04, 0.45, 0.005), P.accent('#FF4D4F')],
    draw(m) {
      const { c, u, w, h, S } = m
      const acc = m.col('accent', '#FF4D4F')
      const cx = m.n('tx', 0.64) * w
      const cy = m.n('ty', 0.42) * h
      const r = m.n('size', 0.14) * S
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 0.8
      scribbleRing(c, cx, cy, r * 1.3, r, m.k(0.1, 0.55, E.io2), acc, u * 0.75, 7)
      const left = cx > w / 2
      const nx = clamp(cx + (left ? -r * 2.4 : r * 2.4), w * 0.12, w * 0.88)
      const ny = clamp(cy - r * 1.9, h * 0.14, h * 0.86)
      const ex = cx + (left ? -r * 1.15 : r * 1.15) * 0.82
      const ey = cy - r * 0.62
      scribbleArrow(c, nx + (left ? u * 3 : -u * 3), ny + u * 3.2, ex, ey, left ? -0.25 : 0.25, m.k(0.6, 0.45, E.io2), acc, u * 0.65)
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      const kt = m.k(0.95, 0.4, E.outBack)
      c.save()
      c.translate(nx, ny)
      c.rotate(left ? -0.06 : 0.05)
      c.scale(clamp(kt, 0, 1.1), clamp(kt, 0, 1.1))
      text(c, m.s('text'), 0, 0, { size: m.P ? u * 4.6 : u * 4, weight: 700, fam: 'hand', color: acc, stroke: '#FFFFFF', sw: u * 0.9, shadow: HALO, blur: u, maxW: w * 0.5 })
      c.restore()
    }
  }),

  motion({
    id: 'tk-burst',
    name: '漫画爆炸框',
    cat: 'talk',
    sec: 3.5,
    build: 1,
    note: '综艺漫画感的强调：锯齿爆炸框带黑描边「砰」地弹出，后面一圈速度线，框里歪着写一句大字，之后轻轻呼吸。「重点来了 / 绝了 / 翻车了」时用',
    params: [P.text('text', '文字', '重点来了！'), P.accent('#FFE14D'), P.color('ink', '描边 / 字色', '#111111')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFE14D')
      const ink = m.col('ink', '#111111')
      const cx = m.P ? z.cx : w * 0.7
      const cy = m.P ? z.title : h * 0.3
      const R = m.P ? u * 17 : u * 15
      const k = m.k(0, 0.42, E.outBack2)
      if (k <= 0) return
      c.save()
      c.globalAlpha = m.A * clamp(k) * 0.55
      speedLines(c, cx, cy, R * 0.9, R * 2.2, 40, m.t, '#FFFFFF', 11)
      c.restore()
      c.save()
      c.translate(cx, cy)
      const breath = 1 + Math.sin(m.t * 5) * 0.018
      c.scale(k * breath, k * breath)
      c.rotate(-0.05)
      const n = 16
      c.beginPath()
      for (let i = 0; i < n * 2; i++) {
        const a = (i / (n * 2)) * TAU
        const rr0 = i % 2 ? R * (0.7 + (Math.sin(i * 7.1) * 0.5 + 0.5) * 0.06) : R * (1 + (Math.sin(i * 3.7) * 0.5 + 0.5) * 0.16)
        const px = Math.cos(a) * rr0 * 1.25
        const py = Math.sin(a) * rr0 * 0.82
        if (i) c.lineTo(px, py)
        else c.moveTo(px, py)
      }
      c.closePath()
      c.fillStyle = acc
      c.strokeStyle = ink
      c.lineWidth = u * 0.9
      c.lineJoin = 'round'
      c.fill()
      c.stroke()
      text(c, m.s('text'), 0, u * 0.3, { size: R * 0.42, weight: 900, fam: 'impact', color: ink, maxW: R * 1.75, italic: true })
      c.restore()
    }
  }),

  motion({
    id: 'tk-karaoke',
    name: '逐字点亮金句',
    cat: 'talk',
    sec: 4,
    build: 0.8,
    note: '放在字幕位置的大号金句：白字黑边，随着片段播放一个字一个字点亮成强调色（每个字亮起时轻跳一下），像卡拉 OK。强调一句关键台词时代替普通字幕',
    params: [P.text('text', '句子', '先存钱，再消费，顺序别反了'), P.accent('#FFD23A')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFD23A')
      const y = m.P ? m.h * 0.665 : m.h * 0.84
      const size = m.P ? u * 6.4 : u * 5.8
      const list = Array.from(m.s('text'))
      const n = list.length
      const sweep = clamp((m.t - 0.25) / Math.max(0.4, m.D - 1.0)) * n
      const k0 = m.k(0, 0.3)
      chars(c, m.s('text'), z.cx, y, { size, weight: 900, color: '#FFFFFF', stroke: INK, sw: size * 0.16, shadow: HALO, blur: u * 1.2, maxW: z.W, a: k0 }, (i) => {
        const on = clamp(sweep - i)
        const bump = Math.sin(clamp((sweep - i) / 1.6) * Math.PI) * (sweep - i < 1.6 ? 1 : 0)
        return { color: on >= 0.5 ? acc : '#FFFFFF', dy: -bump * size * 0.12, s: 1 + bump * 0.1 }
      })
    }
  }),

  motion({
    id: 'tk-cta-end',
    name: '结尾一键三连',
    cat: 'talk',
    sec: 5,
    build: 2.6,
    note: '收尾求互动：一句结束语，下面点赞 / 收藏 / 转发三个圆按钮依次被「按下」点亮（弹一下 + 小火花），最底下一枚下期预告胶囊',
    params: [P.text('text', '结束语', '觉得有用，记得三连'), P.text('text2', '下期预告（可空）', '下期：月薪 5000 怎么理财'), P.accent('#FE2C55')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FE2C55')
      const y = m.P ? z.low - u * 4 : z.low - u * 6
      const R = m.P ? u * 5.2 : u * 4.6
      const gap = R * 3.1
      const kt = m.k(0, 0.45, E.out3)
      text(c, m.s('text'), z.cx, y - R - u * 5 + (1 - kt) * u * 2, { size: m.P ? u * 4.8 : u * 4.2, weight: 900, color: '#FFFFFF', a: kt, maxW: z.W, shadow: HALO, blur: u, stroke: rgba(INK, 0.6), sw: u * 0.45 })
      const icons = ['thumb-up', 'star', 'share']
      const labels = ['点赞', '收藏', '转发']
      icons.forEach((name, i) => {
        const x = z.cx + (i - 1) * gap
        const ka = m.k(0.3 + i * 0.12, 0.4, E.outBack)
        const tp = 0.9 + i * 0.42
        const on = m.T >= tp
        const press = on ? E.outBack(clamp((m.T - tp) / 0.3)) : 0
        const s = clamp(ka, 0, 1.1) * (on ? 0.9 + 0.1 * press : 1)
        dot(c, x, y, R * s, on ? acc : 'rgba(255,255,255,0.16)')
        if (!on) {
          circle(c, x, y, R * s)
          c.strokeStyle = 'rgba(255,255,255,0.5)'
          c.lineWidth = u * 0.25
          c.stroke()
        }
        icon(c, name, x, y, R * 1.05 * s, '#FFFFFF', { fill: on, lw: 2 })
        if (on) {
          for (let j = 0; j < 6; j++) {
            const a = (j / 6) * TAU + i
            const d = R * (1.25 + 0.7 * E.out3(clamp((m.T - tp) / 0.45)))
            sparkle(c, x + Math.cos(a) * d, y + Math.sin(a) * d, u * 0.9, acc, 1 - clamp((m.T - tp - 0.15) / 0.4))
          }
        }
        text(c, labels[i], x, y + R + u * 2.6, { size: u * 2.4, weight: 700, color: '#FFFFFF', a: ka, shadow: HALO, blur: u })
      })
      const nx = m.s('text2')
      const kn = m.k(2.2, 0.45, E.outBack)
      if (nx && kn > 0) {
        const ps = u * 2.8
        const tw = measure(c, nx, { size: ps, weight: 800 }) + u * 8
        const py = y + R + u * 9
        c.save()
        c.translate(z.cx, py)
        c.scale(kn, kn)
        fillRR(c, -tw / 2, -ps * 1.1, tw, ps * 2.2, ps * 1.1, 'rgba(255,255,255,0.95)')
        icon(c, 'player-track-next', -tw / 2 + u * 3.4, 0, ps * 1.2, acc, { fill: true })
        text(c, nx, u * 1.6, u * 0.1, { size: ps, weight: 800, color: '#14161C', maxW: tw - u * 7 })
        c.restore()
      }
    }
  }),

  motion({
    id: 'tk-notebook',
    name: '笔记本清单',
    cat: 'talk',
    sec: 6,
    build: 2.8,
    note: '一页线圈笔记本（横线 + 红色页边线）微微倾斜滑进来，楷体标题，三个手画方框里依次被红笔打勾。待办 / 准备清单 / 「出发前要带的东西」用',
    params: [P.text('text', '标题', '面试前必做'), P.text('i1', '第 1 条', '查清公司最近的新闻'), P.text('i2', '第 2 条', '准备 3 个反问的问题'), P.text('i3', '第 3 条', '提前 15 分钟到场'), P.accent('#E11D48')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#E11D48')
      const W = m.P ? z.W * 0.94 : m.w * 0.38
      const H = W * (m.P ? 0.86 : 0.9)
      const x = m.P ? z.cx - W / 2 : z.R - W
      const y = m.P ? z.title - u * 9 : m.h * 0.14
      const k = m.k(0, 0.6, E.out4)
      if (k <= 0) return
      c.save()
      c.translate(x + W / 2 + (1 - k) * u * 14, y + H / 2)
      c.rotate(0.03 + (1 - k) * 0.08)
      c.translate(-(x + W / 2), -(y + H / 2))
      m.alpha(k)
      c.shadowColor = 'rgba(0,0,0,0.38)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      fillRR(c, x, y, W, H, u * 1.2, '#FDFDFB')
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      const lh = H / 8.4
      for (let i = 2; i < 8; i++) line(c, x + u * 1.5, y + lh * i + lh * 0.5, x + W - u * 1.5, y + lh * i + lh * 0.5, 'rgba(70,120,200,0.22)', Math.max(1, u * 0.12))
      line(c, x + W * 0.13, y + u * 1, x + W * 0.13, y + H - u * 1, 'rgba(225,60,80,0.45)', Math.max(1, u * 0.18))
      for (let i = 0; i < 9; i++) {
        const rx = x + W * 0.08 + (i * (W * 0.84)) / 8
        dot(c, rx, y + u * 0.2, u * 1.1, '#2A2F3A')
        c.strokeStyle = '#9AA1AD'
        c.lineWidth = u * 0.5
        c.beginPath()
        c.arc(rx, y - u * 0.6, u * 1.4, Math.PI * 0.9, Math.PI * 2.1)
        c.stroke()
      }
      text(c, m.s('text'), x + W * 0.18, y + lh * 1.5, { size: lh * 0.62, weight: 700, fam: 'kai', color: '#1F2430', align: 'left', maxW: W * 0.76 })
      for (let i = 0; i < 3; i++) {
        const iy = y + lh * (2.5 + i * 1.75) + lh * 0.5
        const bx = x + W * 0.2
        const bs = lh * 0.5
        c.strokeStyle = '#3A404C'
        c.lineWidth = u * 0.32
        c.beginPath()
        c.moveTo(bx - bs / 2, iy - bs / 2 + u * 0.1)
        c.lineTo(bx + bs / 2, iy - bs / 2)
        c.lineTo(bx + bs / 2 - u * 0.1, iy + bs / 2)
        c.lineTo(bx - bs / 2 + u * 0.1, iy + bs / 2 + u * 0.1)
        c.closePath()
        c.stroke()
        text(c, m.s(`i${i + 1}`), bx + bs + u * 1.6, iy - u * 0.3, { size: lh * 0.46, weight: 600, fam: 'kai', color: '#232833', align: 'left', maxW: W * 0.66 })
        check(c, bx + u * 0.3, iy - u * 0.5, bs * 1.5, m.k(0.8 + i * 0.6, 0.35, E.io2), acc, u * 0.55)
      }
      c.restore()
    }
  }),

  motion({
    id: 'tk-source',
    name: '信息来源角标',
    cat: 'talk',
    sec: 5,
    build: 1.2,
    note: '右上角一张小卡从右边滑进来：文件图标 + 「数据来源」+ 出处 + 日期，左边一道强调色竖条。讲数据、政策、新闻时标出处，增加可信度',
    params: [P.text('text', '来源', '国家统计局《2024 年统计公报》'), P.text('text2', '补充', '发布于 2025-02-28'), P.text('tag', '标签', '数据来源'), P.accent('#38BDF8')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#38BDF8')
      const ts = m.P ? u * 2.5 : u * 2.1
      const W = Math.min(m.P ? z.W * 0.78 : m.w * 0.36, Math.max(measure(c, m.s('text'), { size: ts * 1.1, weight: 700 }), measure(c, m.s('text2'), { size: ts * 0.9, weight: 500 })) + u * 12)
      const H = ts * 5.2
      const k = m.k(0, 0.5, E.out4)
      const x = z.R - W + (1 - k) * (W + u * 6)
      const y = m.P ? m.h * 0.135 : m.h * 0.08
      glass(c, x, y, W, H, u * 1.2, { a: 0.85 })
      fillRR(c, x, y, u * 0.7, H, [u * 1.2, 0, 0, u * 1.2], acc)
      icon(c, 'file-text', x + u * 4.4, y + H / 2, ts * 2, acc, { lw: 1.8 })
      text(c, m.s('tag'), x + u * 8, y + ts * 1.3, { size: ts * 0.82, weight: 800, color: acc, align: 'left', ls: u * 0.2 })
      text(c, m.s('text'), x + u * 8, y + ts * 2.75, { size: ts * 1.1, weight: 700, color: '#FFFFFF', align: 'left', maxW: W - u * 10 })
      text(c, m.s('text2'), x + u * 8, y + ts * 4.1, { size: ts * 0.9, weight: 500, color: 'rgba(225,232,242,0.7)', align: 'left', maxW: W - u * 10 })
    }
  }),

  motion({
    id: 'tk-location',
    name: '坐标定位',
    cat: 'talk',
    sec: 4.5,
    build: 1.6,
    note: '定位针从上面落下、着地弹一下并荡开一圈涟漪，旁边写地点（大）和时间 / 天气（小），一根细线拉开。「坐标：深圳」开场、外拍口播交代场景用',
    params: [P.text('text', '地点', '深圳 · 南山科技园'), P.text('text2', '时间 / 补充', '周五 晚上 9:40 · 加班中'), P.accent('#F43F5E')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F43F5E')
      const px = z.L + u * 4
      const py = m.P ? z.low : z.low
      const drop = m.k(0, 0.5, E.outBounce)
      const pinY = py - (1 - drop) * u * 18
      if (m.T > 0.35) ripples(c, px, py + u * 3.6, m.T - 0.35, 1.6, u * 7, acc, u * 0.35, 2)
      c.save()
      c.translate(px, pinY)
      c.shadowColor = HALO
      c.shadowBlur = u
      icon(c, 'map-pin', 0, 0, u * 8, acc, { fill: true })
      c.restore()
      const kl = m.k(0.45, 0.5, E.out3)
      const tx = px + u * 5.5
      const ns = m.P ? u * 4.4 : u * 3.8
      line(c, tx, py + u * 0.8, tx + u * 30 * kl, py + u * 0.8, rgba('#FFFFFF', 0.7), Math.max(1, u * 0.2))
      text(c, m.s('text'), tx + (1 - kl) * u * 3, py - ns * 0.62, { size: ns, weight: 900, color: '#FFFFFF', align: 'left', a: kl, maxW: z.R - tx, shadow: HALO, blur: u * 1.2 })
      text(c, m.s('text2'), tx, py + u * 3.6, { size: ns * 0.58, weight: 600, color: 'rgba(255,255,255,0.86)', align: 'left', a: m.k(0.7, 0.4), maxW: z.R - tx, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'tk-next',
    name: '下集预告卡',
    cat: 'talk',
    sec: 5,
    build: 1.6,
    note: '一张带缩略图的预告卡从底下推上来：左边封面图（可换图）带播放键，右边「下集预告」标签 + 标题，底部一条「即将播放」进度慢慢走满。系列内容结尾引流用',
    params: [P.text('tag', '标签', '下集预告'), P.text('text', '下集标题', '月薪 5000，如何一年存下 3 万？'), P.text('text2', '底部说明', '明晚 8 点更新'), P.image('img', '封面图'), P.accent('#F59E0B')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F59E0B')
      const W = m.P ? z.W : m.w * 0.4
      const H = W * (m.P ? 0.32 : 0.34)
      const k = m.k(0, 0.55, E.out4)
      const x = m.P ? z.L : z.R - W
      const y = (m.P ? z.low - H / 2 : m.h * 0.86 - H) + (1 - k) * u * 16
      m.alpha(clamp(k * 1.5))
      glass(c, x, y, W, H, u * 1.6, { a: 0.9 })
      const iw = H * 1.45
      photo(c, m.s('img'), x + u * 1.2, y + u * 1.2, iw - u * 1.2, H - u * 2.4, u * 1.1, 30)
      dot(c, x + u * 1.2 + (iw - u * 1.2) / 2, y + H / 2, H * 0.17, 'rgba(0,0,0,0.5)')
      icon(c, 'player-play', x + u * 1.2 + (iw - u * 1.2) / 2 + u * 0.3, y + H / 2, H * 0.17, '#FFFFFF', { fill: true })
      const tx = x + iw + u * 2.4
      const tw = W - iw - u * 4
      const tag = m.s('tag')
      const ps = u * 2.2
      const pw = measure(c, tag, { size: ps, weight: 800 }) + u * 2.4
      fillRR(c, tx, y + u * 2, pw, ps * 1.7, ps * 0.4, acc)
      text(c, tag, tx + pw / 2, y + u * 2 + ps * 0.88, { size: ps, weight: 800, color: onColor(acc) })
      para(c, m.s('text'), tx, y + u * 2 + ps * 1.7 + u * 3.4, { size: m.P ? u * 3.2 : u * 2.8, weight: 800, color: '#FFFFFF', align: 'left', maxW: tw, lines: 2, lh: 1.3 })
      const by = y + H - u * 3
      text(c, m.s('text2'), tx, by - u * 2, { size: u * 2, weight: 500, color: 'rgba(225,232,242,0.72)', align: 'left', maxW: tw })
      fillRR(c, tx, by, tw, u * 0.6, u * 0.3, 'rgba(255,255,255,0.15)')
      fillRR(c, tx, by, tw * clamp((m.t - 0.6) / Math.max(0.5, m.D - 1.2)), u * 0.6, u * 0.3, acc)
      m.alpha(1)
    }
  }),

  motion({
    id: 'tk-poll',
    name: '投票互动',
    cat: 'talk',
    sec: 5.5,
    build: 2.6,
    note: '「你选哪个？」：问题下面两个选项条，百分比从 0 涨到结果，票多的一边强调色并打勾，底下一句引导评论。站队话题 / 互动提问用',
    params: [P.text('text', '问题', '工资到手第一件事？'), P.text('a', '选项 A', '先存起来'), P.text('b', '选项 B', '先买买买'), P.num('pa', '选项 A 占比（%）', 63, 0, 100, 1), P.text('text2', '引导语', '评论区说说你的选择'), P.accent('#8B5CF6')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#8B5CF6')
      const W = m.P ? z.W : m.w * 0.44
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 7 : m.h * 0.2
      const H = u * 44
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      glass(c, x, y + (1 - k) * u * 3, W, H, u * 2.2, { a: 0.88 })
      fillRR(c, x + u * 3, y + u * 3, u * 9, u * 3.6, u * 1.8, rgba(acc, 0.22))
      text(c, '投票', x + u * 7.5, y + u * 4.85, { size: u * 2.2, weight: 800, color: shade(acc, 0.35) })
      text(c, m.s('text'), x + u * 3, y + u * 11, { size: m.P ? u * 4.6 : u * 4, weight: 900, color: '#FFFFFF', align: 'left', maxW: W - u * 6 })
      const pa = clamp(m.n('pa', 63), 0, 100)
      const opts: Array<[string, number]> = [
        [m.s('a'), pa],
        [m.s('b'), 100 - pa]
      ]
      const win = pa >= 50 ? 0 : 1
      const kb = m.k(1.0, 1.1, E.io3)
      opts.forEach(([label, v], i) => {
        const oy = y + u * 16.5 + i * u * 9.5
        const ko = m.k(0.4 + i * 0.15, 0.4)
        const bw = W - u * 6
        const bh = u * 7.4
        m.alpha(ko)
        fillRR(c, x + u * 3, oy, bw, bh, u * 1.4, 'rgba(255,255,255,0.08)')
        fillRR(c, x + u * 3, oy, Math.max(u * 2.8, bw * (v / 100) * kb), bh, u * 1.4, i === win ? rgba(acc, 0.9) : 'rgba(255,255,255,0.2)')
        const ls = m.P ? u * 3.2 : u * 2.8
        text(c, `${String.fromCharCode(65 + i)}. ${label}`, x + u * 5, oy + bh / 2, { size: ls, weight: 800, color: '#FFFFFF', align: 'left', maxW: bw * 0.66 })
        text(c, `${Math.round(v * kb)}%`, x + u * 3 + bw - u * 2, oy + bh / 2, { size: ls, weight: 900, fam: 'num', color: '#FFFFFF', align: 'right' })
        if (i === win) {
          const kc = m.k(2.15, 0.4, E.outBack)
          if (kc > 0) icon(c, 'circle-check', x + u * 3 + bw * (v / 100) - u * 3.4, oy - u * 0.4, u * 4.4 * kc, '#FFFFFF', { fill: true })
        }
      })
      m.alpha(m.k(2.3, 0.5))
      icon(c, 'message-circle', x + u * 4.6, y + H - u * 4.2, u * 3, rgba('#FFFFFF', 0.8), { lw: 2 })
      text(c, m.s('text2'), x + u * 7.4, y + H - u * 4.1, { size: u * 2.5, weight: 600, color: 'rgba(230,236,245,0.85)', align: 'left', maxW: W - u * 10 })
      m.alpha(1)
    }
  }),

  motion({
    id: 'tk-spotlight',
    name: '聚光看这里',
    cat: 'talk',
    sec: 4.5,
    build: 1.4,
    note: '画面四周压暗、只留一个圆角框亮着，四角取景括号从外向里收紧对焦，框上方一个标签。让观众盯住画面里的某个区域（截图上的一行字 / 一个按钮）。用「框的位置 / 大小」对准',
    params: [P.text('text', '标签', '看这里'), P.num('tx', '框中心（横）', 0.5, 0, 1, 0.005), P.num('ty', '框中心（竖）', 0.45, 0, 1, 0.005), P.num('fw', '框宽（占画面）', 0.5, 0.05, 1, 0.005), P.num('fh', '框高（占画面）', 0.16, 0.03, 1, 0.005), P.num('dim', '压暗程度', 0.55, 0, 0.9, 0.01), P.accent('#FACC15')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#FACC15')
      const bw = m.n('fw', 0.5) * w
      const bh = m.n('fh', 0.16) * h
      const bx = m.n('tx', 0.5) * w - bw / 2
      const by = m.n('ty', 0.45) * h - bh / 2
      const kd = m.k(0, 0.5, E.out3)
      c.save()
      c.beginPath()
      c.rect(0, 0, w, h)
      c.roundRect(bx, by, bw, bh, u * 1.4)
      c.fillStyle = `rgba(0,0,0,${(m.n('dim', 0.55) * kd).toFixed(3)})`
      c.fill('evenodd')
      c.restore()
      const kf = m.k(0.1, 0.6, E.out4)
      const pad = (1 - kf) * u * 8
      c.shadowColor = HALO
      c.shadowBlur = u
      brackets(c, bx - pad - u * 0.6, by - pad - u * 0.6, bw + (pad + u * 0.6) * 2, bh + (pad + u * 0.6) * 2, Math.min(bw, bh) * 0.28, acc, u * 0.7, kf)
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      const kt = m.k(0.55, 0.4, E.outBack)
      const lab = m.s('text')
      if (lab && kt > 0) {
        const ls = m.P ? u * 3 : u * 2.6
        const tw = measure(c, lab, { size: ls, weight: 800 }) + u * 3
        const ty = by - u * 2.2 - ls
        c.save()
        c.translate(bx + tw / 2, ty)
        c.scale(clamp(kt, 0, 1.1), clamp(kt, 0, 1.1))
        fillRR(c, -tw / 2, -ls * 0.85, tw, ls * 1.7, ls * 0.3, acc)
        text(c, lab, 0, u * 0.05, { size: ls, weight: 800, color: onColor(acc) })
        c.restore()
      }
    }
  }),

  motion({
    id: 'tk-chat',
    name: '聊天记录',
    cat: 'talk',
    sec: 7,
    build: 4.2,
    note: '用聊天记录讲故事：左边对方（白气泡）、右边自己（绿气泡）一条条冒出来，对方说话前先出现「正在输入…」三个跳动的点。讲经历 / 吐槽 / 复盘一段对话用',
    params: [
      P.text('name', '对方名字', '老板'),
      P.text('m1', '对方 1', '周末有空吗？'),
      P.text('m2', '我 1', '有什么事吗'),
      P.text('m3', '对方 2', '来公司加个班，不算加班费'),
      P.text('m4', '我 2', '……我突然有事'),
      P.accent('#95EC69')
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#95EC69')
      const W = m.P ? z.W : m.w * 0.42
      const x = m.P ? z.L : z.R - W
      const top = m.P ? z.top + u * 1 : m.h * 0.14
      const bs = m.P ? u * 3.3 : u * 2.8
      const av = bs * 2.2
      const kh = m.k(0, 0.4)
      text(c, m.s('name'), x + W / 2, top, { size: bs * 0.86, weight: 700, color: '#FFFFFF', a: kh, shadow: HALO, blur: u })
      let y = top + u * 4
      for (let i = 0; i < 4; i++) {
        const mine = i % 2 === 1
        const msg = m.s(`m${i + 1}`)
        const t0 = 0.3 + i * 0.95
        const typing = !mine && m.T >= t0 - 0.45 && m.T < t0
        const k = m.k(t0, 0.35, E.outBack)
        const maxB = W - av - u * 6
        const lines = Math.min(3, lineCount(c, msg, { size: bs, weight: 500, maxW: maxB - u * 3 }))
        const tw = Math.min(maxB, measure(c, msg, { size: bs, weight: 500 }) + u * 3.2)
        const bh = lines * bs * 1.4 + u * 2.4
        if (typing) {
          const ax = x + av / 2
          fillRR(c, ax - av / 2, y, av, av, u * 0.8, '#C9CED6')
          fillRR(c, x + av + u * 1.6, y, u * 10, av, u * 1.2, '#FFFFFF')
          for (let d = 0; d < 3; d++) dot(c, x + av + u * (4 + d * 2.2), y + av / 2 - Math.max(0, Math.sin(m.t * 12 - d)) * u * 0.6, u * 0.55, '#9AA1AD')
        }
        if (k > 0) {
          m.alpha(clamp(k * 1.5))
          const ax = mine ? x + W - av : x
          fillRR(c, ax, y, av, av, u * 0.8, mine ? shade(acc, -0.35) : '#C9CED6')
          icon(c, 'user', ax + av / 2, y + av / 2, av * 0.7, '#FFFFFF', { fill: true })
          const bx = mine ? ax - u * 1.6 - tw : ax + av + u * 1.6
          c.save()
          c.translate(mine ? bx + tw : bx, y + av / 2)
          c.scale(clamp(k, 0, 1.08), clamp(k, 0, 1.08))
          c.translate(-(mine ? bx + tw : bx), -(y + av / 2))
          fillRR(c, bx, y, tw, bh, u * 1.2, mine ? acc : '#FFFFFF')
          c.beginPath()
          const tx = mine ? bx + tw : bx
          c.moveTo(tx, y + av * 0.32)
          c.lineTo(tx + (mine ? u * 1.2 : -u * 1.2), y + av * 0.45)
          c.lineTo(tx, y + av * 0.58)
          c.fillStyle = mine ? acc : '#FFFFFF'
          c.fill()
          para(c, msg, bx + u * 1.6, y + u * 1.2 + bs * 0.7, { size: bs, weight: 500, color: '#111318', align: 'left', maxW: tw - u * 3, lines: 3, lh: 1.4 })
          c.restore()
          m.alpha(1)
        }
        if (m.T >= t0 - 0.45 || k > 0) y += Math.max(av, bh) + u * 2.4
      }
    }
  }),

  motion({
    id: 'tk-timer-badge',
    name: '一分钟讲清',
    cat: 'talk',
    sec: 6,
    build: 1.2,
    note: '左上角一枚计时徽章：秒表图标的指针一直走，外圈进度随片段播放走满，旁边「1 分钟 / 讲清楚××」。知识类短视频开头立规矩、告诉观众「很快就讲完」',
    params: [P.text('text', '时长', '1 分钟'), P.text('text2', '讲什么', '讲清楚基金定投'), P.accent('#22D3EE')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#22D3EE')
      const R = m.P ? u * 5.4 : u * 4.6
      const x = z.L + R
      const y = (m.P ? m.h * 0.14 : m.h * 0.1) + R
      const k = m.k(0, 0.5, E.outBack)
      c.save()
      c.translate(x, y)
      c.scale(clamp(k, 0, 1.1), clamp(k, 0, 1.1))
      dot(c, 0, 0, R, 'rgba(12,14,20,0.82)')
      c.lineWidth = u * 0.7
      c.strokeStyle = 'rgba(255,255,255,0.15)'
      circle(c, 0, 0, R - u * 0.6)
      c.stroke()
      c.lineCap = 'round'
      c.strokeStyle = acc
      c.beginPath()
      c.arc(0, 0, R - u * 0.6, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(m.p * 1.02))
      c.stroke()
      c.lineCap = 'butt'
      icon(c, 'stopwatch', 0, u * 0.2, R * 1.15, '#FFFFFF', { lw: 1.8 })
      const ha = m.t * TAU * 0.5
      line(c, 0, u * 0.55, Math.sin(ha) * R * 0.32, u * 0.55 - Math.cos(ha) * R * 0.32, acc, u * 0.4)
      c.restore()
      const kt = m.k(0.3, 0.45, E.out3)
      const tx = x + R + u * 2
      text(c, m.s('text'), tx + (1 - kt) * u * 3, y - R * 0.3, { size: R * 0.62, weight: 900, color: acc, align: 'left', a: kt, shadow: HALO, blur: u })
      text(c, m.s('text2'), tx + (1 - kt) * u * 3, y + R * 0.45, { size: R * 0.44, weight: 800, color: '#FFFFFF', align: 'left', a: kt, maxW: z.R - tx, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'tk-chalkboard',
    name: '黑板划重点',
    cat: 'talk',
    sec: 7,
    build: 3.4,
    note: '一块带木框的墨绿黑板滑进来，粉笔字标题「划重点」，三条要点像粉笔写字一样逐字写出，最后黄色粉笔在标题下划一道。总结 / 复习 / 知识点收尾用',
    params: [P.text('text', '标题', '划重点'), P.text('i1', '第 1 条', '收入的 10% 先存起来'), P.text('i2', '第 2 条', '应急金至少 3 个月'), P.text('i3', '第 3 条', '不懂的产品不碰'), P.accent('#FDE68A')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FDE68A')
      const W = m.P ? z.W : m.w * 0.46
      // 高度按内容算：标题一行 + 三条要点，不留大片空黑板
      const H = u * 12 + (m.P ? u * 5.4 : u * 4.6) * 1.6 + (m.P ? u * 4.3 : u * 3.6) * 2.1 * 3
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 9 : m.h * 0.16
      const k = m.k(0, 0.55, E.out4)
      if (k <= 0) return
      c.save()
      c.translate(0, (1 - k) * -u * 10)
      m.alpha(k)
      const fw = u * 1.6
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      fillRR(c, x - fw, y - fw, W + fw * 2, H + fw * 2, u * 1, lin(c, x, y, x, y + H, ['#9A6B3F', '#6E4524']))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      fillRR(c, x, y, W, H, u * 0.4, lin(c, x, y, x + W, y + H, ['#2F4A3C', '#203328']))
      c.fillStyle = 'rgba(255,255,255,0.035)'
      for (let i = 0; i < 18; i++) {
        const sx = x + ((i * 0.37) % 1) * W
        c.fillRect(sx, y + ((i * 0.61) % 1) * H, W * 0.18, u * 0.5)
      }
      const chalk = 'rgba(245,245,238,0.94)'
      const ts = m.P ? u * 5.4 : u * 4.6
      const tt = m.s('text')
      text(c, tt, x + u * 4, y + u * 3.2 + ts * 0.6, { size: ts, weight: 700, fam: 'kai', color: chalk, align: 'left', maxW: W - u * 8 })
      const tw = Math.min(W - u * 8, measure(c, tt, { size: ts, weight: 700, fam: 'kai' }))
      const ku = m.k(2.9, 0.4, E.io2)
      polyline(c, [[x + u * 3.6, y + u * 3.2 + ts * 1.3], [x + u * 4 + tw * 0.5, y + u * 3.4 + ts * 1.36], [x + u * 4.4 + tw, y + u * 3.1 + ts * 1.28]], ku, acc, u * 0.65)
      const is = m.P ? u * 4.3 : u * 3.6
      for (let i = 0; i < 3; i++) {
        const s = m.s(`i${i + 1}`)
        const kw = m.k(0.6 + i * 0.75, 0.7, E.lin)
        const iy = y + u * 6 + ts * 1.6 + i * is * 2.1
        if (kw > 0) text(c, `${i + 1}.`, x + u * 4.4, iy, { size: is, weight: 700, fam: 'kai', color: acc, align: 'left' })
        text(c, typed(s, kw), x + u * 8.2, iy, { size: is, weight: 600, fam: 'kai', color: chalk, align: 'left', maxW: W - u * 12 })
      }
      m.alpha(1)
      c.restore()
    }
  })
]

export const TALK: MotionAssetDef[] = TALK_A
