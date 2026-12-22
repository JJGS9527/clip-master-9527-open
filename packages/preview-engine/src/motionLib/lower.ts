/**
 * 元件 · 字幕条（low-）：人名条 / 身份条（下三分之一）和压在画面下方的字幕样式。
 * 横屏默认放在左下三分之一（安全框内），竖屏默认放在平台字幕区上方（≈ 0.62），都可以用 ypos / side 改。
 * 每个是独立设计（版式、入场节奏、质感各不相同），文字一律有底板或 HALO 投影，量宽后自适应。
 * 参数名避开外层通用控制（x / y / scale / color …）。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  blink,
  card,
  clamp,
  clipRect,
  countUp,
  dot,
  fillRR,
  fract,
  glass,
  icon,
  lerp,
  lin,
  measure,
  mixColor,
  motion,
  onColor,
  photoCircle,
  pill,
  radial,
  rgba,
  richChars,
  scramble,
  shade,
  sheen,
  shineFill,
  spring,
  strokeRR,
  text,
  typed,
  zone,
  type M
} from './kit'

const INK = '#12141A'

/** 垂直位置：0 = 自动（横屏 / 竖屏各自的默认位置） */
const ypos = (): ReturnType<typeof P.num> => P.num('ypos', '垂直位置（0 = 自动）', 0, 0, 0.92, 0.01)
const side = (def = 'l'): ReturnType<typeof P.pick> =>
  P.pick('side', '对齐', def, [
    ['l', '靠左'],
    ['c', '居中'],
    ['r', '靠右']
  ])

function LY(m: M, land = 0.8, port = 0.62): number {
  const v = m.n('ypos', 0)
  return m.h * (v > 0.05 ? clamp(v, 0.08, 0.92) : m.P ? port : land)
}

/** 按对齐方式给出一块宽 bw 的内容的左边 x */
function LX(m: M, bw: number, def = 'l'): number {
  const z = zone(m)
  const s = m.s('side', def)
  return s === 'c' ? z.cx - bw / 2 : s === 'r' ? z.R - bw : z.L
}

/** 名字 / 身份两档字号（竖屏短边就是宽，字要相对更大一点） */
function sizes(m: M, name = 1, role = 1): { ns: number; rs: number } {
  const ns = m.u * (m.P ? 5.6 : 4.8) * name
  return { ns, rs: ns * 0.54 * role }
}

const LOWER_A: MotionAssetDef[] = [
  motion({
    id: 'low-broadcast',
    name: '电视台人名条',
    cat: 'lower',
    sec: 5,
    build: 1.1,
    note: '电视新闻 / 访谈节目的标准人名条：先竖着弹出一根强调色竖条，白色名牌从竖条里「抽」出来、名字跟着滑进，下面再抽出一条深色身份条，名牌上扫过一道高光。访谈嘉宾、记者出镜、专家介绍、正式口播',
    params: [P.text('text', '姓名', '林知远'), P.text('text2', '身份', '清华大学经济管理学院 教授'), P.accent('#E11D48'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#E11D48')
      const { ns, rs } = sizes(m)
      const name = m.s('text')
      const role = m.s('text2')
      const maxW = z.W * (m.P ? 0.86 : 0.6)
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 800 }))
      const rw = Math.min(maxW, measure(c, role, { size: rs, weight: 600 }))
      const bw1 = nw + ns * 1.2
      const bh1 = ns * 1.72
      const bw2 = role ? rw + rs * 1.8 : 0
      const bh2 = role ? rs * 2.1 : 0
      const tab = u * 1.1
      const x0 = LX(m, tab + Math.max(bw1, bw2))
      const y = LY(m) - (bh1 + bh2) / 2
      const k0 = m.k(0, 0.35, E.out3)
      if (k0 <= 0) return
      // 强调色竖条：从中间往上下长
      const th = (bh1 + bh2) * k0
      fillRR(c, x0, y + (bh1 + bh2 - th) / 2, tab, th, 0, acc)
      // 名牌
      const k1 = m.k(0.2, 0.55, E.out4)
      if (k1 > 0) {
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.3)'
        c.shadowBlur = u * 2
        c.shadowOffsetY = u * 0.5
        fillRR(c, x0 + tab, y, bw1 * k1, bh1, 0, lin(c, 0, y, 0, y + bh1, ['#FFFFFF', '#ECEEF2']))
        c.restore()
        clipRect(c, x0 + tab, y, bw1 * k1, bh1)
        text(c, name, x0 + tab + ns * 0.6 - (1 - k1) * ns * 2, y + bh1 / 2 + ns * 0.03, { size: ns, weight: 800, color: INK, align: 'left', maxW })
        c.restore()
        sheen(c, x0 + tab, y, bw1, bh1, m.k(1.1, 0.9, E.io2), 0, 'rgba(255,255,255,0.75)', 0.16)
      }
      // 身份条
      const k2 = m.k(0.42, 0.5, E.out4)
      if (role && k2 > 0) {
        fillRR(c, x0 + tab, y + bh1, bw2 * k2, bh2, 0, rgba(INK, 0.9))
        clipRect(c, x0 + tab, y + bh1, bw2 * k2, bh2)
        text(c, role, x0 + tab + rs * 0.9 - (1 - k2) * rs * 3, y + bh1 + bh2 / 2 + rs * 0.04, { size: rs, weight: 600, color: '#FFFFFF', align: 'left', maxW })
        c.restore()
      }
    }
  }),

  motion({
    id: 'low-glass-avatar',
    name: '头像毛玻璃名片',
    cat: 'lower',
    sec: 5,
    build: 1.3,
    note: '一张深色毛玻璃小名片：左边圆形头像（可换图，没图时显示姓氏首字）外圈一道强调色进度环画一圈，右边名字带蓝色认证标，下面一行身份；整张卡从下方浮起、内容依次淡入。博主自我介绍、vlog 开场、达人推荐、嘉宾露脸',
    params: [P.text('text', '名字', '小鹿 Lulu'), P.text('text2', '身份', '旅行博主 · 走过 42 个国家'), P.image('avatar', '头像'), P.accent('#38BDF8'), P.flag('verified', '认证标', true), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#38BDF8')
      const { ns, rs } = sizes(m, 0.9, 1.15)
      const name = m.s('text')
      const role = m.s('text2')
      const maxW = z.W * (m.P ? 0.62 : 0.42)
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 800 }))
      const rw = Math.min(maxW, measure(c, role, { size: rs, weight: 500 }))
      const ver = m.b('verified', true)
      const R = ns * 1.05
      const pad = ns * 0.55
      const tw = Math.max(nw + (ver ? ns * 1.1 : 0), rw)
      const bw = pad + R * 2 + pad * 0.9 + tw + pad * 1.2
      const bh = R * 2 + pad * 1.2
      const x0 = LX(m, bw)
      const ko = m.k(0, 0.55, E.out3)
      if (ko <= 0) return
      const y0 = LY(m) - bh / 2 + (1 - ko) * u * 4
      c.save()
      c.globalAlpha *= ko
      glass(c, x0, y0, bw, bh, bh * 0.5, { a: 0.82 })
      // 头像
      const ax = x0 + pad + R
      const ay = y0 + bh / 2
      const src = m.s('avatar')
      if (src) photoCircle(c, src, ax, ay, R * 0.86)
      else {
        dot(c, ax, ay, R * 0.86, lin(c, ax - R, ay - R, ax + R, ay + R, [mixColor(acc, '#FFFFFF', 0.25), shade(acc, -0.4)]))
        text(c, Array.from(name)[0] ?? '', ax, ay + R * 0.04, { size: R * 0.9, weight: 800, color: '#FFFFFF' })
      }
      const kr = m.k(0.2, 0.9, E.io2)
      c.beginPath()
      c.arc(ax, ay, R * 0.98, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * kr)
      c.strokeStyle = acc
      c.lineWidth = Math.max(2, R * 0.09)
      c.lineCap = 'round'
      c.stroke()
      // 文字
      const tx = ax + R + pad * 0.9
      const kn = m.k(0.35, 0.5, E.out3)
      const nW = text(c, name, tx + (1 - kn) * u * 2, ay - R * 0.32, { size: ns, weight: 800, color: '#FFFFFF', align: 'left', a: kn, maxW })
      if (ver) {
        const kv = m.k(0.75, 0.4, E.outBack)
        if (kv > 0) {
          const vx = tx + nW + ns * 0.55
          const vy = ay - R * 0.32
          c.save()
          c.translate(vx, vy)
          c.scale(kv, kv)
          icon(c, 'rosette-discount-check', 0, 0, ns * 0.86, acc, { fill: true })
          c.restore()
        }
      }
      const kt = m.k(0.55, 0.5, E.out3)
      text(c, role, tx + (1 - kt) * u * 2, ay + R * 0.42, { size: rs, weight: 500, color: 'rgba(255,255,255,0.78)', align: 'left', a: kt, maxW })
      c.restore()
    }
  }),
  motion({
    id: 'low-news-ticker',
    name: '新闻双层滚动条',
    cat: 'lower',
    sec: 8,
    build: 1.2,
    note: '新闻直播间的双层底栏：左侧红色「直播」标签带一颗呼吸的白点，上层深蓝渐变条是本条新闻标题（从下往上翻出来），右端显示时间；下层浅色条是一直向左滚动的快讯（多条用 ; 分隔，中间用菱形隔开）。新闻播报、热点解读、财经快讯、赛事直播、「正在发生」',
    params: [
      P.text('text', '栏目标签', '直播'),
      P.text('text2', '新闻标题', '全国多地迎来入秋后首场大范围降温'),
      P.text('text3', '滚动快讯（; 分隔）', '中央气象台发布寒潮蓝色预警；北方部分地区降温超过 10℃；铁路部门提醒旅客合理安排出行'),
      P.text('clock', '时间', '20:30'),
      P.accent('#DC2626'),
      P.color('band', '标题条颜色', '#0F2C5C'),
      P.num('tickSpeed', '滚动速度', 1, 0.3, 3, 0.1, undefined, 'anim'),
      ypos()
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#DC2626')
      const band = m.col('band', '#0F2C5C')
      const ns = u * (m.P ? 4.4 : 3.6)
      const h1 = ns * 1.75
      const h2 = ns * 1.15
      const x0 = z.L
      const W = z.W
      const y0 = LY(m, 0.84, 0.62) - (h1 + h2) / 2
      const k1 = m.k(0, 0.55, E.out4)
      if (k1 <= 0) return
      const label = m.s('text')
      const lw = label ? measure(c, label, { size: ns * 0.82, weight: 900 }) + ns * 2.1 : 0
      // 整条底：先从左往右展开
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u * 2
      fillRR(c, x0, y0, W * k1, h1 + h2, 0, '#000000')
      c.restore()
      clipRect(c, x0, y0, W * k1, h1 + h2)
      fillRR(c, x0, y0, W, h1, 0, lin(c, x0, 0, x0 + W, 0, [shade(band, 0.12), band, shade(band, -0.3)]))
      fillRR(c, x0, y0 + h1, W, h2, 0, '#F4F5F7')
      // 标签
      if (label) {
        fillRR(c, x0, y0, lw, h1, 0, lin(c, 0, y0, 0, y0 + h1, [shade(acc, 0.1), shade(acc, -0.2)]))
        const pulse = 0.55 + 0.45 * Math.sin(m.t * 5)
        dot(c, x0 + ns * 0.7, y0 + h1 / 2, ns * 0.2 * (0.8 + pulse * 0.3), rgba('#FFFFFF', 0.5 + pulse * 0.5))
        text(c, label, x0 + ns * 1.15, y0 + h1 / 2 + ns * 0.03, { size: ns * 0.82, weight: 900, color: '#FFFFFF', align: 'left' })
      }
      // 时间
      const clock = m.s('clock')
      const cw = clock ? measure(c, clock, { size: ns * 0.7, weight: 700, fam: 'num' }) + ns * 1.2 : 0
      if (clock) {
        fillRR(c, x0 + W - cw, y0, cw, h1, 0, rgba('#000000', 0.25))
        text(c, clock, x0 + W - cw / 2, y0 + h1 / 2 + ns * 0.03, { size: ns * 0.7, weight: 700, fam: 'num', color: '#FFFFFF' })
      }
      // 标题：从下往上翻出
      const kt = m.k(0.45, 0.5, E.out3)
      const head = m.s('text2')
      if (head && kt > 0) {
        clipRect(c, x0 + lw, y0, W - lw - cw, h1)
        text(c, head, x0 + lw + ns * 0.6, y0 + h1 / 2 + ns * 0.03 + (1 - kt) * h1, { size: ns, weight: 800, color: '#FFFFFF', align: 'left', maxW: W - lw - cw - ns * 1.2 })
        c.restore()
      }
      // 快讯滚动
      const items = m
        .s('text3')
        .split(/[;；\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
      if (items.length) {
        const ks = m.k(0.7, 0.5)
        const tag = 'FLASH'
        const tgw = measure(c, tag, { size: ns * 0.5, weight: 900, fam: 'en', ls: ns * 0.06 }) + ns * 1.1
        const str = items.join('   ◆   ') + '   ◆   '
        const so = { size: ns * 0.62, weight: 600, color: INK, align: 'left' as const, a: ks }
        const sw = Math.max(1, measure(c, str, so))
        const off = (m.t * u * 9 * m.n('tickSpeed', 1)) % sw
        clipRect(c, x0 + tgw, y0 + h1, W - tgw, h2)
        for (let x = x0 + tgw + ns * 0.5 - off; x < x0 + W; x += sw) text(c, str, x, y0 + h1 + h2 / 2 + ns * 0.03, so)
        c.restore()
        fillRR(c, x0, y0 + h1, tgw, h2, 0, acc)
        text(c, tag, x0 + tgw / 2, y0 + h1 + h2 / 2 + ns * 0.03, { size: ns * 0.5, weight: 900, fam: 'en', ls: ns * 0.06, color: '#FFFFFF' })
      }
      // 标题条顶边一道细高光
      fillRR(c, x0, y0, W, Math.max(1, u * 0.18), 0, rgba('#FFFFFF', 0.35))
      c.restore()
    }
  }),

  motion({
    id: 'low-underline-minimal',
    name: '极简细线名牌',
    cat: 'lower',
    sec: 5,
    build: 1.4,
    note: '没有底板的高级极简人名条：一颗强调色小圆点先亮起，一根细线从圆点向右画出去，名字用细一点的字重从线上方升起，身份从线下方「掉」出来，线的右端上方一个小小的编号。纪录片、品牌片、设计师 / 建筑师 / 艺术家介绍、讲究质感的口播',
    params: [P.text('text', '姓名', '陈序'), P.text('text2', '身份', '独立建筑师 · 序言工作室创始人'), P.text('idx', '编号（留空不显示）', '01'), P.accent('#F5C76B'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F5C76B')
      const { ns, rs } = sizes(m, 1.15, 1)
      const name = m.s('text')
      const role = m.s('text2')
      const maxW = z.W * (m.P ? 0.86 : 0.55)
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 500, ls: ns * 0.08 }))
      const rw = Math.min(maxW, measure(c, role, { size: rs, weight: 500, ls: rs * 0.05 }))
      const L = Math.max(nw, rw) + ns * 0.9
      const x0 = LX(m, L)
      const y = LY(m)
      const kd = m.k(0, 0.35, E.outBack)
      if (kd <= 0) return
      const lw = Math.max(1.5, u * 0.2)
      dot(c, x0, y, u * 0.7 * clamp(kd, 0, 1.3), acc)
      const kl = m.k(0.15, 0.8, E.io3)
      c.save()
      c.shadowColor = HALO
      c.shadowBlur = u
      fillRR(c, x0, y - lw / 2, L * kl, lw, 0, lin(c, x0, 0, x0 + L, 0, [acc, rgba('#FFFFFF', 0.9), rgba('#FFFFFF', 0.25)]))
      c.restore()
      const kn = m.k(0.45, 0.65, E.out4)
      if (kn > 0) {
        clipRect(c, x0 - u * 2, y - ns * 1.8, L + u * 4, ns * 1.8 - lw)
        text(c, name, x0 + ns * 0.05, y - ns * 0.72 + (1 - kn) * ns * 1.1, { size: ns, weight: 500, ls: ns * 0.08, color: '#FFFFFF', align: 'left', maxW, shadow: HALO, blur: u * 1.2 })
        c.restore()
      }
      const kr = m.k(0.65, 0.65, E.out4)
      if (role && kr > 0) {
        clipRect(c, x0 - u * 2, y + lw, L + u * 4, rs * 2.4)
        text(c, role, x0 + ns * 0.05, y + rs * 1.15 - (1 - kr) * rs * 2, { size: rs, weight: 500, ls: rs * 0.05, color: 'rgba(255,255,255,0.86)', align: 'left', maxW, shadow: HALO, blur: u })
        c.restore()
      }
      const idx = m.s('idx')
      const ki = m.k(0.9, 0.5)
      if (idx && ki > 0) text(c, idx, x0 + L, y - ns * 0.5, { size: rs * 0.9, weight: 600, fam: 'num', color: acc, align: 'right', a: ki, shadow: HALO, blur: u })
    }
  }),
  motion({
    id: 'low-split-stack',
    name: '双色斜切错层条',
    cat: 'lower',
    sec: 5,
    build: 1.1,
    note: '两条斜切的平行四边形错层叠放：上面强调色粗条是名字（从左边冲进来），下面白色细条是身份（从右边反方向冲进来），两条都带一点过冲回弹，末端跟一组「///」斜杠装饰。运动、电竞、街头潮流、年轻化综艺、快节奏口播',
    params: [P.text('text', '姓名', '周野'), P.text('text2', '身份', '职业滑板手 · 全国冠军'), P.accent('#FF3D57'), P.color('second', '第二条颜色', '#FFFFFF'), side(), ypos()],
    draw(m) {
      const { c, u, w } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF3D57')
      const c2 = m.col('second', '#FFFFFF')
      const { ns, rs } = sizes(m, 1.05, 1.1)
      const name = m.s('text')
      const role = m.s('text2')
      const maxW = z.W * (m.P ? 0.78 : 0.5)
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 900 }))
      const rw = Math.min(maxW, measure(c, role, { size: rs, weight: 700 }))
      const sk = 0.26
      const h1 = ns * 1.6
      const h2 = rs * 1.9
      const bw1 = nw + ns * 1.3
      const bw2 = rw + rs * 2
      const off2 = ns * 0.7
      const total = Math.max(bw1, off2 + bw2) + ns * 1.4
      const x0 = LX(m, total)
      const y0 = LY(m) - (h1 + h2) / 2
      const bar = (x: number, y: number, bw: number, bh: number, fill: string | CanvasGradient): void => {
        c.beginPath()
        c.moveTo(x + bh * sk, y)
        c.lineTo(x + bw + bh * sk, y)
        c.lineTo(x + bw, y + bh)
        c.lineTo(x, y + bh)
        c.closePath()
        c.fillStyle = fill
        c.fill()
      }
      const k1 = m.k(0, 0.6, E.outBack)
      if (k1 <= 0) return
      const dx1 = (1 - k1) * -w * 0.35
      c.save()
      c.globalAlpha *= clamp(k1 * 3)
      c.shadowColor = 'rgba(0,0,0,0.3)'
      c.shadowBlur = u * 1.6
      c.shadowOffsetY = u * 0.4
      bar(x0 + dx1, y0, bw1, h1, lin(c, x0, y0, x0, y0 + h1, [shade(acc, 0.12), shade(acc, -0.12)]))
      c.restore()
      c.save()
      c.globalAlpha *= clamp(k1 * 3)
      text(c, name, x0 + dx1 + ns * 0.65 + h1 * sk * 0.5, y0 + h1 / 2 + ns * 0.04, { size: ns, weight: 900, color: onColor(acc), align: 'left', maxW })
      c.restore()
      const k2 = m.k(0.22, 0.6, E.outBack)
      if (role && k2 > 0) {
        const dx2 = (1 - k2) * w * 0.35
        const bx = x0 + off2 + dx2
        c.save()
        c.globalAlpha *= clamp(k2 * 3)
        c.shadowColor = 'rgba(0,0,0,0.25)'
        c.shadowBlur = u * 1.2
        bar(bx, y0 + h1, bw2, h2, c2)
        c.restore()
        text(c, role, bx + rs + h2 * sk * 0.3, y0 + h1 + h2 / 2 + rs * 0.04, { size: rs, weight: 700, color: onColor(c2), align: 'left', a: clamp(k2 * 3), maxW })
      }
      // 斜杠装饰
      const ks = m.k(0.55, 0.4, E.out3)
      if (ks > 0) {
        const sx = x0 + Math.max(bw1, off2 + bw2) + ns * 0.35
        for (let i = 0; i < 3; i++) {
          const a = clamp(ks * 3 - i)
          if (a <= 0) continue
          const xx = sx + i * ns * 0.32
          c.beginPath()
          c.moveTo(xx + h1 * sk * 0.9, y0 + h1 * 0.18)
          c.lineTo(xx + h1 * sk * 0.9 + ns * 0.14, y0 + h1 * 0.18)
          c.lineTo(xx + ns * 0.14 - h2 * sk * 0.2, y0 + h1 + h2 * 0.6)
          c.lineTo(xx - h2 * sk * 0.2, y0 + h1 + h2 * 0.6)
          c.closePath()
          c.fillStyle = rgba(i === 1 ? c2 : acc, a)
          c.fill()
        }
      }
    }
  }),

  motion({
    id: 'low-bracket-type',
    name: '取景框打字人名条',
    cat: 'lower',
    sec: 5,
    build: 1.8,
    note: '四个取景框角标从一点向外撑开、框出一块半透明暗区，名字像打字机一样一个字一个字敲出来（带闪烁光标），身份那行用乱码滚动后定格，右上角一个小小的「REC」红点。纪实、调查、vlog、街头采访、科技 / 极客风人物介绍',
    params: [P.text('text', '姓名', '王一帆'), P.text('text2', '身份', '独立开发者 / 前大厂工程师'), P.accent('#A3E635'), P.flag('rec', 'REC 红点', true), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#A3E635')
      const { ns, rs } = sizes(m, 0.95, 1.1)
      const name = m.s('text')
      const role = m.s('text2')
      const maxW = z.W * (m.P ? 0.8 : 0.5)
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 800 }))
      const rw = Math.min(maxW, measure(c, role, { size: rs, weight: 500, fam: 'mono' }))
      const pad = ns * 0.6
      const bw = Math.max(nw + ns * 0.8, rw) + pad * 2
      const bh = ns * 1.25 + rs * 1.6 + pad * 1.6
      const x0 = LX(m, bw)
      const y0 = LY(m) - bh / 2
      const ke = m.k(0, 0.55, E.out4)
      if (ke <= 0) return
      const cx = x0 + bw / 2
      const cy = y0 + bh / 2
      const hw = (bw / 2) * ke
      const hh = (bh / 2) * ke
      fillRR(c, cx - hw, cy - hh, hw * 2, hh * 2, 0, rgba('#05070A', 0.5 * ke))
      const arm = Math.min(bw, bh) * 0.22
      const lw = Math.max(2, u * 0.32)
      c.save()
      c.strokeStyle = acc
      c.lineWidth = lw
      c.lineCap = 'square'
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
      ]) {
        const px = cx + sx * hw
        const py = cy + sy * hh
        c.beginPath()
        c.moveTo(px - sx * arm, py)
        c.lineTo(px, py)
        c.lineTo(px, py - sy * arm)
        c.stroke()
      }
      c.restore()
      const tx = x0 + pad
      const kn = m.k(0.45, 0.8, E.lin)
      const shown = typed(name, kn)
      const ny = y0 + pad * 0.8 + ns * 0.62
      const nW = text(c, shown, tx, ny, { size: ns, weight: 800, color: '#FFFFFF', align: 'left', maxW })
      if (kn > 0 && (kn < 1 || m.t % 1 < 0.55)) fillRR(c, tx + nW + ns * 0.1, ny - ns * 0.5, ns * 0.09, ns * 1.0, 0, acc)
      const kr = m.k(1.1, 0.7, E.lin)
      if (role && kr > 0) text(c, scramble(role, kr, m.T), tx, ny + ns * 0.62 + rs * 1.0, { size: rs, weight: 500, fam: 'mono', color: mixColor(acc, '#FFFFFF', 0.45), align: 'left', maxW })
      if (m.b('rec', true) && ke >= 1) {
        const on = m.t % 1.2 < 0.75
        if (on) dot(c, x0 + bw - pad * 0.9, y0 + pad * 0.75, u * 0.55, '#EF4444')
        text(c, 'REC', x0 + bw - pad * 1.25, y0 + pad * 0.75, { size: rs * 0.7, weight: 800, fam: 'en', color: 'rgba(255,255,255,0.8)', align: 'right' })
      }
    }
  }),
  motion({
    id: 'low-line-reveal',
    name: '竖线抽出人名',
    cat: 'lower',
    sec: 5,
    build: 1.2,
    note: '一根强调色竖线先从下往上长出来，名字和身份像从竖线「背后」被抽出来一样向右滑出（竖线左边始终看不到字），身份那行用强调色，最后竖线顶端亮一下。最经典也最耐看的口播人名条，适合几乎所有正式 / 半正式口播',
    params: [P.text('text', '姓名', '苏晚'), P.text('text2', '身份', '心理咨询师 · 国家二级'), P.accent('#60A5FA'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#60A5FA')
      const { ns, rs } = sizes(m, 1.05, 1.1)
      const name = m.s('text')
      const role = m.s('text2')
      const maxW = z.W * (m.P ? 0.84 : 0.55)
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 800 }))
      const rw = Math.min(maxW, measure(c, role, { size: rs, weight: 600 }))
      const gap = ns * 0.45
      const lw = Math.max(3, u * 0.55)
      const bh = ns * 1.15 + (role ? rs * 1.6 : 0)
      const bw = lw + gap + Math.max(nw, rw)
      const x0 = LX(m, bw)
      const y0 = LY(m) - bh / 2
      const kl = m.k(0, 0.45, E.out3)
      if (kl <= 0) return
      c.save()
      c.shadowColor = HALO
      c.shadowBlur = u
      fillRR(c, x0, y0 + bh * (1 - kl), lw, bh * kl, lw / 2, acc)
      c.restore()
      clipRect(c, x0 + lw, y0 - ns * 0.3, bw + u * 4, bh + ns * 0.6)
      const kn = m.k(0.3, 0.6, E.out4)
      text(c, name, x0 + lw + gap - (1 - kn) * (nw + gap * 2), y0 + ns * 0.55, { size: ns, weight: 800, color: '#FFFFFF', align: 'left', maxW, shadow: HALO, blur: u * 1.4 })
      const kr = m.k(0.5, 0.6, E.out4)
      if (role) text(c, role, x0 + lw + gap - (1 - kr) * (rw + gap * 2), y0 + ns * 1.15 + rs * 0.75, { size: rs, weight: 600, color: mixColor(acc, '#FFFFFF', 0.25), align: 'left', maxW, shadow: HALO, blur: u * 1.2 })
      c.restore()
      const kf = m.k(0.9, 0.6, E.out2)
      if (kf > 0 && kf < 1) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        const r = ns * 1.2 * (0.5 + kf * 0.5)
        const g = c.createRadialGradient(x0 + lw / 2, y0, 0, x0 + lw / 2, y0, r)
        g.addColorStop(0, rgba(acc, 0.8 * (1 - kf)))
        g.addColorStop(1, rgba(acc, 0))
        c.fillStyle = g
        c.fillRect(x0 + lw / 2 - r, y0 - r, r * 2, r * 2)
        c.restore()
      }
    }
  }),

  motion({
    id: 'low-icon-pill',
    name: '图标胶囊人名条',
    cat: 'lower',
    sec: 5,
    build: 1.1,
    note: '一颗带图标的圆先弹出来，渐变胶囊从圆里向右伸展开，名字（粗）和身份（细，竖线隔开）排在同一行，胶囊上偶尔滑过一道光。单行、紧凑，竖屏不挡脸；图标可选麦克风 / 人物 / 定位 / 相机 / 公文包。vlog、街采、直播切片、轻松口播',
    params: [
      P.text('text', '姓名', '阿杰'),
      P.text('text2', '身份', '街头美食探店'),
      P.pick('ic', '图标', 'microphone', [
        ['microphone', '麦克风'],
        ['user', '人物'],
        ['map-pin', '定位'],
        ['camera', '相机'],
        ['briefcase', '公文包']
      ]),
      P.accent('#8B5CF6'),
      P.color('accent2', '渐变第二色', '#EC4899'),
      side(),
      ypos()
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#8B5CF6')
      const acc2 = m.col('accent2', '#EC4899')
      const { ns, rs } = sizes(m, 0.82, 1.5)
      const name = m.s('text')
      const role = m.s('text2')
      const maxW = z.W * (m.P ? 0.42 : 0.3)
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 800 }))
      const rw = role ? Math.min(maxW, measure(c, role, { size: rs, weight: 500 })) : 0
      const H = ns * 2
      const R = H / 2
      const bw = H + ns * 0.5 + nw + (role ? ns * 1.0 + rw : 0) + ns * 0.9
      const x0 = LX(m, bw)
      const y = LY(m)
      const kc = m.k(0, 0.4, E.outBack)
      if (kc <= 0) return
      const ke = m.k(0.25, 0.6, E.out4)
      const cw = H + (bw - H) * ke
      c.save()
      c.shadowColor = rgba(shade(acc, -0.4), 0.5)
      c.shadowBlur = u * 2.4
      c.shadowOffsetY = u * 0.6
      fillRR(c, x0, y - R, cw, H, R, lin(c, x0, 0, x0 + bw, 0, [acc, acc2]))
      c.restore()
      sheen(c, x0, y - R, cw, H, m.k(1.1, 0.9, E.io2), R, 'rgba(255,255,255,0.4)', 0.14)
      // 图标圆
      const s = clamp(kc, 0, 1.3)
      dot(c, x0 + R, y, R * 0.8 * s, '#FFFFFF')
      icon(c, m.s('ic', 'microphone'), x0 + R, y, R * 0.9 * s, acc, { lw: 2.2 })
      if (ke > 0) {
        clipRect(c, x0 + H * 0.9, y - R, cw - H * 0.9, H)
        const tx = x0 + H + ns * 0.3 - (1 - ke) * ns * 2
        const nW = text(c, name, tx, y + ns * 0.04, { size: ns, weight: 800, color: '#FFFFFF', align: 'left', maxW })
        if (role) {
          fillRR(c, tx + nW + ns * 0.45, y - ns * 0.38, Math.max(1.5, u * 0.18), ns * 0.76, 0, 'rgba(255,255,255,0.6)')
          text(c, role, tx + nW + ns * 0.95, y + ns * 0.04, { size: rs, weight: 500, color: 'rgba(255,255,255,0.92)', align: 'left', maxW })
        }
        c.restore()
      }
    }
  }),
  motion({
    id: 'low-paper-tag',
    name: '牛皮纸手写标签',
    cat: 'lower',
    sec: 5,
    build: 1.2,
    note: '一张牛皮纸小标签被一条半透明和纸胶带斜着粘上来（从上方掉下、晃两下停住），上面是手写体名字，下面一行打字机字体的身份，左侧打了一个穿绳小孔。vlog、手账、生活方式、手作、咖啡店 / 小店主介绍',
    params: [P.text('text', '名字', '豆豆'), P.text('text2', '身份', '小镇咖啡馆主理人'), P.color('paperc', '标签纸色', '#D9B98A'), P.color('tape', '胶带色', '#9AD0C2'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const pc = m.col('paperc', '#D9B98A')
      const tc = m.col('tape', '#9AD0C2')
      const { ns, rs } = sizes(m, 1.1, 1.05)
      const name = m.s('text')
      const role = m.s('text2')
      const maxW = z.W * (m.P ? 0.7 : 0.42)
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 700, fam: 'hand' }))
      const rw = Math.min(maxW, measure(c, role, { size: rs, weight: 500, fam: 'mono' }))
      const pad = ns * 0.55
      const hole = ns * 0.75
      const bw = hole + Math.max(nw, rw) + pad * 1.6
      const bh = ns * 1.3 + (role ? rs * 1.5 : 0) + pad * 1.1
      const x0 = LX(m, bw)
      const y0 = LY(m) - bh / 2
      const kd = m.k(0, 0.45, E.out3)
      if (kd <= 0) return
      // 掉下来 + 阻尼摆动
      const tt = Math.max(0, m.T - 0.35)
      const swing = m.T < 0.35 ? -0.1 * (1 - kd) : -0.09 * Math.exp(-tt * 4) * Math.cos(tt * 11)
      const rot = -0.035 + swing
      c.save()
      c.translate(x0 + bw * 0.18, y0)
      c.rotate(rot)
      c.translate(0, -(1 - kd) * u * 10)
      c.globalAlpha *= clamp(kd * 2)
      const lx = -bw * 0.18
      // 标签本体：左端切角
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u * 1.8
      c.shadowOffsetY = u * 0.6
      c.beginPath()
      c.moveTo(lx + hole * 0.55, 0)
      c.lineTo(lx + bw, 0)
      c.lineTo(lx + bw, bh)
      c.lineTo(lx + hole * 0.55, bh)
      c.lineTo(lx, bh * 0.72)
      c.lineTo(lx, bh * 0.28)
      c.closePath()
      c.fillStyle = lin(c, 0, 0, 0, bh, [mixColor(pc, '#FFFFFF', 0.12), shade(pc, -0.08)])
      c.fill()
      c.restore()
      // 纸纤维
      c.fillStyle = rgba(shade(pc, -0.35), 0.22)
      for (let i = 0; i < 26; i++) {
        const fx = lx + hole * 0.6 + ((i * 0.618) % 1) * (bw - hole * 0.7)
        const fy = ((i * 0.377 + 0.13) % 1) * bh
        c.fillRect(fx, fy, u * (0.4 + ((i * 0.29) % 1) * 0.9), Math.max(1, u * 0.1))
      }
      // 穿绳孔
      dot(c, lx + hole * 0.5, bh / 2, ns * 0.14, '#FFFFFF')
      c.beginPath()
      c.arc(lx + hole * 0.5, bh / 2, ns * 0.2, 0, Math.PI * 2)
      c.strokeStyle = rgba(shade(pc, -0.4), 0.6)
      c.lineWidth = Math.max(1, u * 0.18)
      c.stroke()
      const tx = lx + hole + pad * 0.3
      text(c, name, tx, pad * 0.55 + ns * 0.62, { size: ns, weight: 700, fam: 'hand', color: '#3B2A1A', align: 'left', maxW })
      if (role) text(c, role, tx, pad * 0.55 + ns * 1.3 + rs * 0.7, { size: rs, weight: 500, fam: 'mono', color: rgba('#3B2A1A', 0.8), align: 'left', maxW })
      // 和纸胶带
      c.save()
      c.translate(lx + bw * 0.62, -ns * 0.02)
      c.rotate(0.12)
      const tw = Math.max(ns * 2.2, bw * 0.3)
      const th = ns * 0.62
      c.beginPath()
      for (let i = 0; i <= 8; i++) c.lineTo(-tw / 2 + (i % 2 ? th * 0.06 : 0), -th / 2 + (th * i) / 8)
      for (let i = 0; i <= 8; i++) c.lineTo(tw / 2 - (i % 2 ? th * 0.06 : 0), th / 2 - (th * i) / 8)
      c.closePath()
      c.fillStyle = rgba(tc, 0.78)
      c.fill()
      c.fillStyle = rgba('#FFFFFF', 0.18)
      for (let i = 0; i < 5; i++) c.fillRect(-tw / 2 + (tw * (i + 0.3)) / 5, -th / 2, tw * 0.06, th)
      c.restore()
      c.restore()
    }
  }),

  motion({
    id: 'low-doc-serif',
    name: '纪录片衬线人名',
    cat: 'lower',
    sec: 6,
    build: 1.8,
    note: '纪录片 / 电影感的人名字幕：名字用衬线字，字间距从很宽慢慢收拢（tracking in），同时从模糊的淡入变清晰；上方一行小字写年份和地点，两侧细线向外延伸，下面一行身份。整体很安静、留白多。人物纪录片、访谈片、品牌故事、非遗 / 匠人、城市宣传片',
    params: [P.text('text', '姓名', '杨守一'), P.text('text2', '身份', '第五代紫砂手艺人'), P.text('meta', '年份 · 地点', '2026 · 江苏宜兴'), P.color('ink', '字色', '#F5EFE3'), side('c'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const ink = m.col('ink', '#F5EFE3')
      const { ns, rs } = sizes(m, 1.05, 1)
      const name = m.s('text')
      const role = m.s('text2')
      const meta = m.s('meta')
      const maxW = z.W * (m.P ? 0.86 : 0.6)
      const kt = m.k(0, 1.6, E.out3)
      if (kt <= 0) return
      const ls = lerp(ns * 0.9, ns * 0.22, kt)
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 500, fam: 'serif', ls: ns * 0.22 }))
      const bw = Math.max(nw, measure(c, role, { size: rs, weight: 400, ls: rs * 0.25 })) + ns
      const x0 = LX(m, bw, 'c')
      const cx = x0 + bw / 2
      const y = LY(m, 0.82, 0.62)
      // 名字：两层叠出「先糊后清」
      const soft = 1 - kt
      if (soft > 0.02) text(c, name, cx, y, { size: ns, weight: 500, fam: 'serif', ls, color: rgba(ink, 0.35 * soft), align: 'center', shadow: rgba(ink, 0.6), blur: ns * 0.5 * soft })
      text(c, name, cx, y, { size: ns, weight: 500, fam: 'serif', ls, color: ink, align: 'center', a: kt, shadow: HALO, blur: u * 1.4, maxW: maxW + ls * 4 })
      // 上方 meta + 两侧细线
      const km = m.k(0.6, 0.9, E.out3)
      if (meta && km > 0) {
        const my = y - ns * 1.05
        const mw = measure(c, meta, { size: rs * 0.82, weight: 500, ls: rs * 0.3 })
        text(c, meta, cx, my, { size: rs * 0.82, weight: 500, ls: rs * 0.3, color: rgba(ink, 0.8), a: km, shadow: HALO, blur: u })
        const ll = ns * 1.6 * km
        const lw = Math.max(1, u * 0.12)
        fillRR(c, cx - mw / 2 - ns * 0.4 - ll, my - lw / 2, ll, lw, 0, rgba(ink, 0.6 * km))
        fillRR(c, cx + mw / 2 + ns * 0.4, my - lw / 2, ll, lw, 0, rgba(ink, 0.6 * km))
      }
      const kr = m.k(0.9, 0.9, E.out3)
      if (role && kr > 0) text(c, role, cx, y + ns * 0.95 + (1 - kr) * u, { size: rs, weight: 400, ls: rs * 0.25, color: rgba(ink, 0.88), a: kr, shadow: HALO, blur: u, maxW })
    }
  })
]

const LOWER_B: MotionAssetDef[] = [
  motion({
    id: 'low-social-follow',
    name: '账号关注条',
    cat: 'lower',
    sec: 5,
    build: 2.2,
    note: '社交账号名片：平台图标圆块 + 昵称 + @账号，右侧一个「+ 关注」按钮；一只小手指点过来按下按钮，按钮缩一下变成灰色「✓ 已关注」，旁边冒出几颗小爱心。片头介绍自己、引导关注、联名合作方、「去主页看更多」',
    params: [
      P.text('text', '昵称', '会做饭的阿木'),
      P.text('text2', '账号', '@amu_cooking'),
      P.text('btn', '按钮文字', '关注'),
      P.text('done', '按下后文字', '已关注'),
      P.pick('ic', '平台图标', 'player-play', [
        ['player-play', '视频'],
        ['camera', '相机'],
        ['message-circle', '消息'],
        ['heart', '爱心']
      ]),
      P.accent('#FE2C55'),
      side(),
      ypos()
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FE2C55')
      const { ns, rs } = sizes(m, 0.85, 1.15)
      const name = m.s('text')
      const handle = m.s('text2')
      const maxW = z.W * (m.P ? 0.42 : 0.3)
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 800 }))
      const hw = Math.min(maxW, measure(c, handle, { size: rs, weight: 500 }))
      const pad = ns * 0.5
      const R = ns * 0.95
      const btn = m.s('btn')
      const done = m.s('done')
      const bs = ns * 0.62
      const btw = Math.max(measure(c, `+ ${btn}`, { size: bs, weight: 800 }), measure(c, `✓ ${done}`, { size: bs, weight: 800 })) + bs * 1.6
      const bth = bs * 2
      const bw = pad + R * 2 + pad * 0.8 + Math.max(nw, hw) + pad * 1.2 + btw + pad
      const bh = R * 2 + pad * 1.1
      const x0 = LX(m, bw)
      const ko = m.k(0, 0.5, E.out3)
      if (ko <= 0) return
      const y0 = LY(m) - bh / 2 + (1 - ko) * u * 3
      c.save()
      c.globalAlpha *= ko
      card(c, x0, y0, bw, bh, bh / 2, rgba('#FFFFFF', 0.96), { shadow: 'rgba(0,0,0,0.35)', blur: u * 2.4, oy: u * 0.6 })
      const ax = x0 + pad + R
      const ay = y0 + bh / 2
      dot(c, ax, ay, R, lin(c, ax - R, ay - R, ax + R, ay + R, [shade(acc, 0.15), shade(acc, -0.25)]))
      icon(c, m.s('ic', 'player-play'), ax, ay, R * 1.05, '#FFFFFF', { fill: true })
      const tx = ax + R + pad * 0.8
      text(c, name, tx, ay - R * 0.3, { size: ns, weight: 800, color: INK, align: 'left', maxW })
      text(c, handle, tx, ay + R * 0.45, { size: rs, weight: 500, color: 'rgba(18,20,26,0.55)', align: 'left', maxW })
      // 按钮 + 点击
      const bx = x0 + bw - pad - btw
      const by = ay - bth / 2
      const tap = 1.45
      const kp = m.T < tap ? 0 : m.k(tap, 0.3, E.out3)
      const press = m.T > tap - 0.1 && m.T < tap + 0.18 ? 0.92 : 1
      c.save()
      c.translate(bx + btw / 2, ay)
      c.scale(press, press)
      fillRR(c, -btw / 2, -bth / 2, btw, bth, bth / 2, kp > 0 ? mixColor(acc, '#E5E7EB', kp) : acc)
      text(c, kp > 0.5 ? `✓ ${done}` : `+ ${btn}`, 0, bs * 0.04, { size: bs, weight: 800, color: kp > 0.5 ? '#4B5563' : '#FFFFFF' })
      c.restore()
      // 小爱心
      const kh = m.k(tap, 1.1, E.out2)
      if (kh > 0 && kh < 1) {
        for (let i = 0; i < 4; i++) {
          const hx = bx + btw * (0.3 + i * 0.15) + Math.sin(kh * 6 + i * 2) * ns * 0.15
          const hy = by - kh * ns * (1.2 + i * 0.35)
          icon(c, 'heart', hx, hy, ns * (0.42 - i * 0.05), acc, { fill: true, a: (1 - kh) * 0.95 })
        }
      }
      c.restore()
      // 手指
      const kf = m.k(0.8, 0.6, E.out3)
      const kq = m.k(tap + 0.25, 0.5, E.in2)
      if (kf > 0 && kq < 1) {
        const fx = bx + btw * 0.62 + (1 - kf) * ns * 2.2 + kq * ns * 1.4
        const fy = ay + bth * 0.25 + (1 - kf) * ns * 1.6 + kq * ns * 1.2
        const fs = ns * 1.25 * (press < 1 ? 0.92 : 1)
        icon(c, 'hand-finger', fx + fs * 0.06, fy + fs * 0.08, fs, 'rgba(0,0,0,0.35)', { a: kf * (1 - kq) })
        icon(c, 'hand-finger', fx, fy, fs, '#FFFFFF', { a: kf * (1 - kq), lw: 2.4 })
      }
    }
  }),

  motion({
    id: 'low-interview-card',
    name: '访谈白卡人名条',
    cat: 'lower',
    sec: 5,
    build: 1.2,
    note: '杂志访谈风的浅色卡片：白卡左侧一根强调色粗边，卡片右上角一个大号引号水印，顶部一枚小标签「受访者」，下面名字 + 单位两行；卡片从左侧翻转着展开（像翻开一页）。深度访谈、专家解读、调查报道、知识类口播、播客切片',
    params: [P.text('tag', '标签', '受访者'), P.text('text', '姓名', '许若晴'), P.text('text2', '单位 / 身份', '中国社科院 社会学研究所 研究员'), P.accent('#0EA5E9'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#0EA5E9')
      const { ns, rs } = sizes(m, 0.95, 1.05)
      const name = m.s('text')
      const role = m.s('text2')
      const tag = m.s('tag')
      const maxW = z.W * (m.P ? 0.78 : 0.5)
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 800 }))
      const rw = Math.min(maxW, measure(c, role, { size: rs, weight: 500 }))
      const ts = rs * 0.82
      const pad = ns * 0.6
      const edge = u * 0.9
      const bw = edge + pad * 1.2 + Math.max(nw, rw, measure(c, tag, { size: ts, weight: 800 }) + ts * 1.6) + pad * 2.2
      const tagH = tag ? ts * 1.7 + pad * 0.35 : 0
      const bh = pad + tagH + ns * 1.2 + (role ? rs * 1.5 : 0) + pad * 0.7
      const x0 = LX(m, bw)
      const y0 = LY(m) - bh / 2
      const kf = m.k(0, 0.6, E.out3)
      if (kf <= 0) return
      // 翻开：绕左边沿做横向压缩 + 轻微透视阴影
      c.save()
      c.translate(x0, 0)
      c.scale(Math.max(0.001, kf), 1)
      c.translate(-x0, 0)
      card(c, x0, y0, bw, bh, u * 0.6, '#FFFFFF', { shadow: 'rgba(0,0,0,0.35)', blur: u * 2.6, oy: u * 0.8 })
      if (kf < 1) fillRR(c, x0, y0, bw, bh, u * 0.6, rgba('#000000', 0.35 * (1 - kf)))
      fillRR(c, x0, y0, edge, bh, [u * 0.6, 0, 0, u * 0.6], acc)
      // 引号水印
      icon(c, 'quote', x0 + bw - pad * 1.7, y0 + bh * 0.42, Math.min(ns * 1.5, bh * 0.7), rgba(acc, 0.18), { lw: 2.6 })
      c.restore()
      const kc = m.k(0.4, 0.5, E.out3)
      if (kc <= 0) return
      const tx = x0 + edge + pad * 1.2
      let yy = y0 + pad
      c.save()
      c.globalAlpha *= kc
      if (tag) {
        pill(c, tag, tx, yy + ts * 0.85, { size: ts, bg: rgba(acc, 0.14), color: shade(acc, -0.25), weight: 800, padX: ts * 0.75, h: ts * 1.7, r: ts * 0.3 })
        yy += tagH
      }
      text(c, name, tx + (1 - kc) * u * 2, yy + ns * 0.6, { size: ns, weight: 800, color: INK, align: 'left', maxW })
      if (role) text(c, role, tx + (1 - kc) * u * 3, yy + ns * 1.2 + rs * 0.7, { size: rs, weight: 500, color: '#4B5563', align: 'left', maxW })
      c.restore()
    }
  }),
  motion({
    id: 'low-hud-id',
    name: 'HUD 身份识别条',
    cat: 'lower',
    sec: 6,
    build: 1.9,
    note: '科幻界面风的身份识别框：切角边框沿着轮廓被「画」出来，框里一道扫描光带上下来回扫，左边指纹图标识别中→通过，顶部一行等宽小字「ID · VERIFIED」，名字乱码解码后定格，底部一排分段进度格依次点亮。科技、AI、游戏、赛博朋克、黑客 / 安全类人物介绍',
    params: [P.text('text', '姓名', 'NOVA · 林澈'), P.text('text2', '身份', '首席 AI 架构师'), P.text('code', '顶部编码', 'ID 0x3F2A · VERIFIED'), P.accent('#22D3EE'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#22D3EE')
      const { ns, rs } = sizes(m, 0.9, 1.05)
      const name = m.s('text')
      const role = m.s('text2')
      const code = m.s('code')
      const maxW = z.W * (m.P ? 0.66 : 0.42)
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 800 }))
      const rw = Math.min(maxW, measure(c, role, { size: rs, weight: 500, fam: 'mono' }))
      const cs = rs * 0.72
      const pad = ns * 0.55
      const icw = ns * 2
      const bw = pad + icw + pad * 0.7 + Math.max(nw, rw, measure(c, code, { size: cs, weight: 600, fam: 'mono' })) + pad * 1.4
      const bh = pad * 0.8 + cs * 1.4 + ns * 1.2 + rs * 1.4 + pad * 1.4
      const x0 = LX(m, bw)
      const y0 = LY(m) - bh / 2
      const ch = Math.min(bw, bh) * 0.2
      const shape = (): void => {
        c.beginPath()
        c.moveTo(x0, y0)
        c.lineTo(x0 + bw - ch, y0)
        c.lineTo(x0 + bw, y0 + ch)
        c.lineTo(x0 + bw, y0 + bh)
        c.lineTo(x0 + ch * 0.6, y0 + bh)
        c.lineTo(x0, y0 + bh - ch * 0.6)
        c.closePath()
      }
      const kd = m.k(0, 0.7, E.io2)
      if (kd <= 0) return
      const per = 2 * (bw + bh)
      const kf = m.k(0.3, 0.5)
      c.save()
      shape()
      c.fillStyle = rgba('#03121A', 0.62 * kf)
      c.fill()
      c.setLineDash([per * kd, per])
      c.strokeStyle = acc
      c.lineWidth = Math.max(1.5, u * 0.25)
      c.shadowColor = rgba(acc, 0.8)
      c.shadowBlur = u * 1.2
      c.stroke()
      c.restore()
      if (kf <= 0) return
      // 扫描光带
      c.save()
      shape()
      c.clip()
      const sy = y0 + (0.5 - 0.5 * Math.cos(m.t * 1.8)) * bh
      c.fillStyle = lin(c, 0, sy - bh * 0.18, 0, sy + bh * 0.18, [rgba(acc, 0), rgba(acc, 0.16 * kf), rgba(acc, 0)])
      c.fillRect(x0, sy - bh * 0.18, bw, bh * 0.36)
      // 细网格
      c.fillStyle = rgba(acc, 0.06 * kf)
      for (let gx = x0 + pad; gx < x0 + bw; gx += u * 2.4) c.fillRect(gx, y0, 1, bh)
      c.restore()
      // 指纹
      const ix = x0 + pad + icw / 2
      const iy = y0 + bh / 2
      const kv = m.k(1.3, 0.3)
      icon(c, kv > 0.5 ? 'fingerprint' : 'fingerprint-scan', ix, iy, icw * 0.8, kv > 0.5 ? '#4ADE80' : acc, { lw: 1.6, a: kf })
      if (kv <= 0) {
        const ly = iy - icw * 0.4 + fract(m.t * 1.6) * icw * 0.8
        fillRR(c, ix - icw * 0.45, ly, icw * 0.9, Math.max(1.5, u * 0.2), 0, rgba(acc, 0.9 * kf))
      }
      const tx = ix + icw / 2 + pad * 0.7
      let yy = y0 + pad * 0.8 + cs * 0.7
      text(c, code, tx, yy, { size: cs, weight: 600, fam: 'mono', color: rgba(acc, 0.9), align: 'left', a: kf, maxW })
      yy += cs * 0.7 + ns * 0.62
      const kn = m.k(0.6, 0.8, E.lin)
      text(c, scramble(name, kn, m.T, 3), tx, yy, { size: ns, weight: 800, color: '#FFFFFF', align: 'left', a: kf, maxW })
      yy += ns * 0.6 + rs * 0.75
      const kr = m.k(0.9, 0.6)
      if (role) text(c, role, tx, yy, { size: rs, weight: 500, fam: 'mono', color: mixColor(acc, '#FFFFFF', 0.55), align: 'left', a: kr, maxW })
      // 进度格
      const segN = 14
      const sgw = (bw - pad * 2 - ch * 0.6) / segN
      const ky = y0 + bh - pad * 0.55
      const kp = m.k(1.0, 0.9, E.lin)
      for (let i = 0; i < segN; i++) {
        const on = kp * segN > i
        fillRR(c, x0 + pad + ch * 0.6 + i * sgw, ky - u * 0.25, sgw * 0.7, u * 0.5, 0, on ? acc : rgba(acc, 0.18 * kf))
      }
    }
  }),

  motion({
    id: 'low-neon-tube',
    name: '霓虹灯管人名条',
    cat: 'lower',
    sec: 5,
    build: 1.6,
    note: '一圈粉色霓虹灯管边框「滋滋」闪几下才亮稳，里面名字是另一种颜色的霓虹字，同样带启辉闪烁，亮稳后有轻微的电流嗡嗡呼吸；身份是白色小字。灯管后面有一层暗底，所以压在亮画面上也看得清。夜店、音乐人、DJ、深夜食堂、夜生活 vlog、潮流店铺',
    params: [P.text('text', '名字', 'DJ KAI'), P.text('text2', '身份', '电子音乐制作人'), P.color('tube', '边框灯管色', '#FF4FD8'), P.color('word', '文字灯管色', '#5EEBFF'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const tube = m.col('tube', '#FF4FD8')
      const word = m.col('word', '#5EEBFF')
      const { ns, rs } = sizes(m, 1.05, 1)
      const name = m.s('text')
      const role = m.s('text2')
      const maxW = z.W * (m.P ? 0.78 : 0.5)
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 700, fam: 'round' }))
      const rw = Math.min(maxW, measure(c, role, { size: rs, weight: 500 }))
      const pad = ns * 0.7
      const bw = Math.max(nw, rw) + pad * 2
      const bh = ns * 1.3 + (role ? rs * 1.5 : 0) + pad * 1.1
      const x0 = LX(m, bw)
      const y0 = LY(m) - bh / 2
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      // 启辉闪烁：前段按固定节奏亮灭，之后常亮 + 微弱呼吸
      const flick = (t0: number): number => {
        const t = m.T - t0
        if (t < 0) return 0
        if (t > 0.7) return 0.92 + 0.08 * Math.sin(m.t * 37) * Math.sin(m.t * 3.1)
        const pat = [1, 0, 1, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1, 1]
        return pat[Math.min(pat.length - 1, Math.floor((t / 0.7) * pat.length))] * 0.85
      }
      const fb = flick(0.15)
      const fw = flick(0.55)
      fillRR(c, x0 - u, y0 - u, bw + u * 2, bh + u * 2, bh * 0.3, rgba('#07040C', 0.55 * ka))
      const r = bh * 0.26
      const lw = Math.max(2, u * 0.42)
      // 灯管没亮时也能看到暗暗的玻璃管
      strokeRR(c, x0, y0, bw, bh, r, rgba(shade(tube, -0.4), 0.55 * ka), lw)
      if (fb > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        strokeRR(c, x0, y0, bw, bh, r, rgba(tube, 0.18 * fb), lw * 5)
        strokeRR(c, x0, y0, bw, bh, r, rgba(tube, 0.45 * fb), lw * 2.2)
        c.restore()
        strokeRR(c, x0, y0, bw, bh, r, mixColor(tube, '#FFFFFF', 0.55 * fb), lw * 0.8)
      }
      const nx = x0 + bw / 2
      const ny = y0 + pad * 0.55 + ns * 0.65
      text(c, name, nx, ny, { size: ns, weight: 700, fam: 'round', color: rgba(shade(word, -0.45), 0.75 * ka), maxW })
      if (fw > 0) {
        text(c, name, nx, ny, { size: ns, weight: 700, fam: 'round', color: mixColor(word, '#FFFFFF', 0.5 * fw), maxW, shadow: rgba(word, 0.95 * fw), blur: ns * 0.45 })
        text(c, name, nx, ny, { size: ns, weight: 700, fam: 'round', color: rgba('#FFFFFF', 0.6 * fw), maxW, shadow: rgba(word, fw), blur: ns * 0.15 })
      }
      const kr = m.k(1.1, 0.5)
      if (role && kr > 0) text(c, role, nx, ny + ns * 0.65 + rs * 0.8, { size: rs, weight: 500, ls: rs * 0.15, color: 'rgba(255,255,255,0.88)', a: kr, maxW })
    }
  }),
  motion({
    id: 'low-location-pin',
    name: '定位地点条',
    cat: 'lower',
    sec: 5,
    build: 1.6,
    note: '一枚定位针从上方掉下来、弹两下扎在地上，落点荡开两圈波纹；右边地名大字滑出，下面一行经纬度坐标像打字一样敲出来，后面一层从左往右渐隐的暗底托住文字。旅行 vlog、探店、城市漫游、外景主持、「我现在在…」',
    params: [P.text('text', '地点', '云南 · 大理古城'), P.text('text2', '坐标 / 补充', 'N 25.69°  E 100.16°  海拔 1980m'), P.accent('#F43F5E'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F43F5E')
      const { ns, rs } = sizes(m, 1, 1)
      const place = m.s('text')
      const sub = m.s('text2')
      const maxW = z.W * (m.P ? 0.74 : 0.5)
      const pw = Math.min(maxW, measure(c, place, { size: ns, weight: 800 }))
      const sw = Math.min(maxW, measure(c, sub, { size: rs, weight: 500, fam: 'mono' }))
      const pin = ns * 1.6
      const bw = pin + ns * 0.4 + Math.max(pw, sw)
      const x0 = LX(m, bw)
      const y = LY(m)
      const kb = m.k(0.2, 0.6)
      if (m.T <= 0) return
      // 暗底
      if (kb > 0) {
        const gx = x0 - ns * 0.4
        const gw = (bw + ns * 2.4) * kb
        c.fillStyle = lin(c, gx, 0, gx + gw, 0, [rgba('#000000', 0.5), rgba('#000000', 0.32), rgba('#000000', 0)])
        fillRR(c, gx, y - ns * 1.05, gw, ns * 2.1 + (sub ? rs * 0.6 : 0), ns * 0.3, c.fillStyle)
      }
      // 定位针：下落 + 弹簧
      const px = x0 + pin / 2
      const ground = y + ns * 0.55
      const fall = spring(m.T, 13, 0.35)
      const py = lerp(ground - u * 22, ground, fall)
      const land = 0.28
      const kr = m.k(land, 1.1, E.out2)
      if (kr > 0 && kr < 1) {
        for (let i = 0; i < 2; i++) {
          const q = clamp(kr * 1.4 - i * 0.35)
          if (q <= 0 || q >= 1) continue
          c.save()
          c.translate(px, ground)
          c.scale(1, 0.32)
          c.beginPath()
          c.arc(0, 0, pin * (0.3 + q * 0.9), 0, Math.PI * 2)
          c.strokeStyle = rgba(acc, 0.8 * (1 - q))
          c.lineWidth = Math.max(1.5, u * 0.35) / 0.32
          c.stroke()
          c.restore()
        }
      }
      // 落地阴影
      c.save()
      c.translate(px, ground)
      c.scale(1, 0.3)
      dot(c, 0, 0, pin * 0.28 * (0.4 + fall * 0.6), rgba('#000000', 0.35 * clamp(fall)))
      c.restore()
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u
      icon(c, 'map-pin', px, py - pin * 0.42, pin, acc, { fill: true })
      c.restore()
      // 文字
      const kt = m.k(0.45, 0.55, E.out4)
      const tx = x0 + pin + ns * 0.4
      if (kt > 0) {
        clipRect(c, tx - u, y - ns * 1.2, bw + u * 4, ns * 2.6 + rs * 2)
        text(c, place, tx - (1 - kt) * ns * 2, y - ns * 0.2, { size: ns, weight: 800, color: '#FFFFFF', align: 'left', maxW, shadow: HALO, blur: u })
        c.restore()
      }
      const ks = m.k(0.75, 0.9, E.lin)
      if (sub && ks > 0) text(c, typed(sub, ks), tx, y + ns * 0.55, { size: rs, weight: 500, fam: 'mono', color: mixColor(acc, '#FFFFFF', 0.6), align: 'left', maxW, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'low-color-wipe',
    name: '色块擦除揭示',
    cat: 'lower',
    sec: 5,
    build: 1.5,
    note: '经典的 AE 色块擦除：一块强调色实心块从左向右伸长盖过名字区域，再从左边缩走，色块经过的地方名字就出现了；身份行用第二块白色色块同样擦一遍；最后色块缩成名字后面一截短短的下划线。干净利落，适合商务、科技、教育、产品讲解等大多数口播',
    params: [P.text('text', '姓名', '何一鸣'), P.text('text2', '身份', '产品经理 · 十年互联网老兵'), P.accent('#F59E0B'), P.color('second', '第二块颜色', '#FFFFFF'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F59E0B')
      const c2 = m.col('second', '#FFFFFF')
      const { ns, rs } = sizes(m, 1.05, 1.05)
      const name = m.s('text')
      const role = m.s('text2')
      const maxW = z.W * (m.P ? 0.84 : 0.55)
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 800 }))
      const rw = Math.min(maxW, measure(c, role, { size: rs, weight: 600 }))
      const bw = Math.max(nw, rw) + ns * 0.4
      const x0 = LX(m, bw)
      const y = LY(m)
      const ny = y - ns * 0.42
      const ry = y + ns * 0.55
      // 一次擦除：前半段右沿伸长，后半段左沿追上；返回 [左, 右]
      const wipe = (t0: number, len: number): [number, number, number] => {
        const a = m.k(t0, 0.4, E.io3)
        const b = m.k(t0 + 0.32, 0.4, E.io3)
        return [x0 + len * b, x0 + len * a, a]
      }
      if (m.T <= 0) return
      const [l1, r1] = wipe(0, nw + ns * 0.3)
      // 色块左沿退过的地方，名字就留下来了
      if (l1 > x0) {
        const full = l1 >= x0 + nw + ns * 0.29
        if (full) text(c, name, x0, ny, { size: ns, weight: 800, color: '#FFFFFF', align: 'left', maxW, shadow: HALO, blur: u * 1.2 })
        else {
          clipRect(c, x0 - u, ny - ns, l1 - x0 + u, ns * 2)
          text(c, name, x0, ny, { size: ns, weight: 800, color: '#FFFFFF', align: 'left', maxW, shadow: HALO, blur: u * 1.2 })
          c.restore()
        }
      }
      if (r1 > l1 + 0.5) fillRR(c, l1, ny - ns * 0.62, r1 - l1, ns * 1.24, 0, acc)
      if (role) {
        const [l2, r2] = wipe(0.3, rw + rs * 0.6)
        if (l2 > x0) {
          clipRect(c, x0 - u, ry - rs, l2 - x0 + u, rs * 2)
          text(c, role, x0, ry, { size: rs, weight: 600, color: 'rgba(255,255,255,0.92)', align: 'left', maxW, shadow: HALO, blur: u })
          c.restore()
        }
        if (r2 > l2 + 0.5) fillRR(c, l2, ry - rs * 0.7, r2 - l2, rs * 1.4, 0, c2)
      }
      // 色块最后缩成名字右侧一截短横
      const ku = m.k(0.95, 0.5, E.out3)
      if (ku > 0) fillRR(c, x0 + nw + ns * 0.3, ny + ns * 0.22, ns * 0.7 * ku, Math.max(3, ns * 0.14), 0, acc)
    }
  }),
  motion({
    id: 'low-chat-typing',
    name: '聊天气泡自我介绍',
    cat: 'lower',
    sec: 5.5,
    build: 2,
    note: '像收到一条聊天消息：左边一个圆头像弹出来，旁边先冒出一个只有「···」的气泡（三个点轮流跳，表示对方正在输入），然后气泡撑大变成消息——名字加粗、下面一行身份，气泡下方再淡出一个小小的时间戳。轻松自我介绍、vlog 开场、朋友出镜、情感 / 生活类口播',
    params: [P.text('text', '名字', '我是小禾'), P.text('text2', '身份', '一个在大理开民宿的上海人'), P.text('stamp', '时间戳', '刚刚'), P.image('avatar', '头像'), P.accent('#34D399'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#34D399')
      const { ns, rs } = sizes(m, 0.88, 1.15)
      const name = m.s('text')
      const role = m.s('text2')
      const maxW = z.W * (m.P ? 0.66 : 0.4)
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 800 }))
      const rw = Math.min(maxW, measure(c, role, { size: rs, weight: 500 }))
      const R = ns * 0.95
      const pad = ns * 0.55
      const fullW = Math.max(nw, rw) + pad * 2
      const fullH = ns * 1.2 + (role ? rs * 1.5 : 0) + pad * 1.2
      const dotW = ns * 2.4
      const dotH = ns * 1.6
      const total = R * 2 + ns * 0.4 + fullW
      const x0 = LX(m, total)
      const y = LY(m)
      const ka = m.k(0, 0.4, E.outBack)
      if (ka <= 0) return
      // 头像
      const ax = x0 + R
      const ay = y + fullH / 2 - R
      c.save()
      c.translate(ax, ay)
      c.scale(ka, ka)
      const src = m.s('avatar')
      if (src) photoCircle(c, src, 0, 0, R)
      else {
        dot(c, 0, 0, R, lin(c, -R, -R, R, R, [mixColor(acc, '#FFFFFF', 0.2), shade(acc, -0.35)]))
        text(c, Array.from(name.replace(/^我是/, ''))[0] ?? '', 0, R * 0.05, { size: R * 0.9, weight: 800, color: '#FFFFFF' })
      }
      c.beginPath()
      c.arc(0, 0, R, 0, Math.PI * 2)
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = Math.max(2, R * 0.08)
      c.stroke()
      c.restore()
      // 气泡：先「输入中」，再撑开
      const kt = m.k(0.25, 0.3, E.outBack)
      if (kt <= 0) return
      const kx = m.k(1.25, 0.45, E.out4)
      const bw = lerp(dotW, fullW, kx)
      const bh = lerp(dotH, fullH, kx)
      const bx = x0 + R * 2 + ns * 0.4
      const by = y + fullH / 2 - bh
      c.save()
      c.translate(bx, by + bh)
      c.scale(kt, kt)
      c.translate(-bx, -(by + bh))
      c.shadowColor = 'rgba(0,0,0,0.3)'
      c.shadowBlur = u * 2
      c.shadowOffsetY = u * 0.5
      c.beginPath()
      const r = Math.min(bh / 2, ns * 0.7)
      c.moveTo(bx + r, by)
      c.lineTo(bx + bw - r, by)
      c.arcTo(bx + bw, by, bx + bw, by + r, r)
      c.lineTo(bx + bw, by + bh - r)
      c.arcTo(bx + bw, by + bh, bx + bw - r, by + bh, r)
      c.lineTo(bx + ns * 0.1, by + bh)
      c.quadraticCurveTo(bx - ns * 0.35, by + bh + ns * 0.05, bx - ns * 0.3, by + bh - ns * 0.05)
      c.quadraticCurveTo(bx, by + bh - ns * 0.25, bx, by + bh - r)
      c.lineTo(bx, by + r)
      c.arcTo(bx, by, bx + r, by, r)
      c.closePath()
      c.fillStyle = '#FFFFFF'
      c.fill()
      c.restore()
      if (kx <= 0) {
        for (let i = 0; i < 3; i++) {
          const ph = Math.max(0, Math.sin(m.t * 9 - i * 0.9))
          dot(c, bx + dotW / 2 + (i - 1) * ns * 0.48, by + bh / 2 - ph * ns * 0.14, ns * 0.13 * kt, rgba('#6B7280', 0.55 + ph * 0.45))
        }
      } else {
        const kc = m.k(1.45, 0.4)
        clipRect(c, bx, by, bw, bh)
        text(c, name, bx + pad, by + pad * 0.6 + ns * 0.6, { size: ns, weight: 800, color: INK, align: 'left', a: kc, maxW })
        if (role) text(c, role, bx + pad, by + pad * 0.6 + ns * 1.2 + rs * 0.7, { size: rs, weight: 500, color: '#4B5563', align: 'left', a: kc, maxW })
        c.restore()
        const stamp = m.s('stamp')
        const ks = m.k(1.8, 0.5)
        if (stamp && ks > 0) text(c, stamp, bx + bw, by + bh + rs * 0.95, { size: rs * 0.78, weight: 500, color: 'rgba(255,255,255,0.85)', align: 'right', a: ks, shadow: HALO, blur: u })
      }
    }
  }),

  motion({
    id: 'low-letter-tiles',
    name: '字块翻牌人名',
    cat: 'lower',
    sec: 5,
    build: 1.5,
    note: '名字的每个字各占一块方形字牌（像拼字游戏的木牌 / 麻将牌，有厚度和高光），一块接一块从上方翻下来立住、带一点回弹，翻完后下面一条细长的身份条从左边拉出。综艺、游戏主播、亲子、读书、趣味知识类口播，名字字数少（2–6 个字）时最好看',
    params: [P.text('text', '姓名', '王大锤'), P.text('text2', '身份', '本期挑战者 · 连胜 7 场'), P.color('tile', '字牌色', '#FFF4DC'), P.accent('#F97316'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const tileC = m.col('tile', '#FFF4DC')
      const acc = m.col('accent', '#F97316')
      const { ns, rs } = sizes(m, 1, 1.1)
      const list = Array.from(m.s('text').replace(/\s+/g, ''))
      const role = m.s('text2')
      const n = Math.max(1, list.length)
      const maxW = z.W * (m.P ? 0.86 : 0.55)
      let ts = ns * 1.42
      const gap = ts * 0.1
      if (n * (ts + gap) > maxW) ts = maxW / n - gap
      const depth = ts * 0.1
      const rw = Math.min(maxW, measure(c, role, { size: rs, weight: 700 }))
      const tilesW = n * (ts + gap) - gap
      const bw = Math.max(tilesW, rw + rs * 1.6)
      const x0 = LX(m, bw)
      const y0 = LY(m) - (ts + rs * 2.2) / 2
      if (m.T <= 0) return
      for (let i = 0; i < n; i++) {
        const k = m.k(i * 0.12, 0.5, E.outBack)
        if (k <= 0) continue
        const tx = x0 + i * (ts + gap)
        // 翻牌：以底边为轴，从「躺平朝上」翻到立起（纵向缩放模拟）
        const sy = clamp(k, 0, 1.15)
        c.save()
        c.translate(tx + ts / 2, y0 + ts)
        c.scale(1, sy)
        c.rotate((1 - clamp(k)) * 0.25 * (i % 2 ? 1 : -1))
        // 厚度 + 投影
        c.shadowColor = 'rgba(0,0,0,0.35)'
        c.shadowBlur = u * 1.4
        c.shadowOffsetY = u * 0.5
        fillRR(c, -ts / 2, -ts, ts, ts + depth, ts * 0.14, shade(tileC, -0.28))
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        c.shadowOffsetY = 0
        fillRR(c, -ts / 2, -ts, ts, ts, ts * 0.14, lin(c, 0, -ts, 0, 0, [mixColor(tileC, '#FFFFFF', 0.5), tileC]))
        fillRR(c, -ts / 2 + ts * 0.08, -ts + ts * 0.06, ts * 0.84, ts * 0.12, ts * 0.06, 'rgba(255,255,255,0.55)')
        text(c, list[i] ?? '', 0, -ts / 2 + ts * 0.03, { size: ts * 0.62, weight: 900, color: INK })
        // 右下角小分值，增加「字牌」感
        text(c, String(((i * 3 + 1) % 9) + 1), ts * 0.32, -ts * 0.17, { size: ts * 0.16, weight: 800, fam: 'num', color: rgba(INK, 0.5) })
        c.restore()
      }
      const kr = m.k(n * 0.12 + 0.2, 0.5, E.out4)
      if (role && kr > 0) {
        const ry = y0 + ts + depth + rs * 1.15
        const rbw = (rw + rs * 1.6) * kr
        fillRR(c, x0, ry - rs * 0.8, rbw, rs * 1.6, rs * 0.3, acc)
        clipRect(c, x0, ry - rs, rbw, rs * 2)
        text(c, role, x0 + rs * 0.8, ry + rs * 0.04, { size: rs, weight: 700, color: onColor(acc), align: 'left', maxW })
        c.restore()
      }
    }
  }),
  motion({
    id: 'low-expert-badge',
    name: '专家资历名片',
    cat: 'lower',
    sec: 6,
    build: 2,
    note: '权威感的专家名片：深色卡片左侧一枚金色认证徽章（外圈刻度慢慢转、中间证书图标），右边名字 + 头衔，下面一排资历小胶囊（从业年限 / 职称 / 成就，用 ; 分隔）一颗颗弹出来。医生、律师、教授、投资人、行业专家等「讲干货前先立人设」的口播',
    params: [P.text('text', '姓名', '陈立衡 医生'), P.text('text2', '头衔', '三甲医院 心内科主任医师'), P.text('text3', '资历（; 分隔）', '从业 22 年;博士生导师;科普作者'), P.accent('#E7B758'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#E7B758')
      const { ns, rs } = sizes(m, 0.92, 1.05)
      const name = m.s('text')
      const role = m.s('text2')
      const chips = m
        .s('text3')
        .split(/[;；\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4)
      const maxW = z.W * (m.P ? 0.62 : 0.46)
      const cs = rs * 0.82
      const chipW = chips.map((s) => measure(c, s, { size: cs, weight: 700 }) + cs * 1.5)
      const chipsW = chipW.reduce((a, b) => a + b + cs * 0.5, 0) - cs * 0.5
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 800 }))
      const rw = Math.min(maxW, measure(c, role, { size: rs, weight: 500 }))
      const R = ns * 1.25
      const pad = ns * 0.6
      const contentW = Math.min(maxW, Math.max(nw, rw, chipsW))
      const bw = pad + R * 2 + pad * 0.9 + contentW + pad * 1.2
      const bh = Math.max(R * 2 + pad * 1.2, pad * 0.9 + ns * 1.2 + rs * 1.4 + (chips.length ? cs * 2.2 : 0) + pad * 0.6)
      const x0 = LX(m, bw)
      const y0 = LY(m) - bh / 2
      const ko = m.k(0, 0.5, E.out3)
      if (ko <= 0) return
      c.save()
      c.globalAlpha *= ko
      glass(c, x0, y0 + (1 - ko) * u * 3, bw, bh, u * 1.2, { a: 0.86, tint: '#14120E', edge: rgba(acc, 0.45) })
      // 徽章
      const bx = x0 + pad + R
      const by = y0 + bh / 2
      const kb = m.k(0.2, 0.6, E.outBack)
      c.save()
      c.translate(bx, by)
      c.scale(kb, kb)
      c.rotate(m.t * 0.25)
      const ticks = 36
      c.beginPath()
      for (let i = 0; i < ticks; i++) {
        const a = (i / ticks) * Math.PI * 2
        const r0 = R * (i % 3 ? 0.9 : 0.84)
        c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0)
        c.lineTo(Math.cos(a) * R, Math.sin(a) * R)
      }
      c.strokeStyle = rgba(acc, 0.8)
      c.lineWidth = Math.max(1, u * 0.16)
      c.stroke()
      c.restore()
      c.save()
      c.translate(bx, by)
      c.scale(kb, kb)
      dot(c, 0, 0, R * 0.74, lin(c, -R, -R, R, R, [mixColor(acc, '#FFFFFF', 0.45), acc, shade(acc, -0.45)]))
      c.beginPath()
      c.arc(0, 0, R * 0.64, 0, Math.PI * 2)
      c.strokeStyle = rgba('#FFFFFF', 0.55)
      c.lineWidth = Math.max(1, u * 0.14)
      c.stroke()
      icon(c, 'certificate', 0, 0, R * 0.78, '#2A1F0A', { lw: 2 })
      c.restore()
      // 文字
      const tx = bx + R + pad * 0.9
      const kn = m.k(0.4, 0.5, E.out3)
      let yy = y0 + pad * 0.9 + ns * 0.55
      text(c, name, tx + (1 - kn) * u * 2, yy, { size: ns, weight: 800, color: '#FFFFFF', align: 'left', a: kn, maxW })
      yy += ns * 0.6 + rs * 0.8
      const kr = m.k(0.55, 0.5, E.out3)
      text(c, role, tx + (1 - kr) * u * 2, yy, { size: rs, weight: 500, color: mixColor(acc, '#FFFFFF', 0.45), align: 'left', a: kr, maxW })
      yy += rs * 0.7 + cs * 1.25
      let cx = tx
      chips.forEach((s, i) => {
        const k = m.k(0.85 + i * 0.15, 0.4, E.outBack)
        if (k <= 0 || cx - tx + chipW[i] > maxW + 1) {
          cx += chipW[i] + cs * 0.5
          return
        }
        c.save()
        c.translate(cx + chipW[i] / 2, yy)
        c.scale(k, k)
        pill(c, s, 0, 0, { size: cs, bg: rgba(acc, 0.16), color: mixColor(acc, '#FFFFFF', 0.3), stroke: rgba(acc, 0.6), weight: 700, align: 'center', padX: cs * 0.75, h: cs * 1.8 })
        c.restore()
        cx += chipW[i] + cs * 0.5
      })
      c.restore()
    }
  }),

  motion({
    id: 'low-dual-guest',
    name: '双人对谈名条',
    cat: 'lower',
    sec: 5.5,
    build: 1.4,
    note: '两位嘉宾同时出镜时用：画面下方居中，左右各一块名牌（不同强调色）分别从两侧滑进来，中间一颗圆形「×」徽记弹出把两人连起来，顶上一枚小标签「本期对谈」。对谈节目、双人播客、联名合作、师徒 / 父子 / 情侣同框',
    params: [
      P.text('tag', '顶部标签', '本期对谈'),
      P.text('text', '左侧姓名', '林知远'),
      P.text('text2', '左侧身份', '法学教授'),
      P.text('name2', '右侧姓名', '周一鸣'),
      P.text('role2', '右侧身份', '脱口秀演员'),
      P.text('mark', '中间符号', '×'),
      P.accent('#3B82F6'),
      P.color('accent2', '右侧强调色', '#F43F5E'),
      ypos()
    ],
    draw(m) {
      const { c, u, w } = m
      const z = zone(m)
      const a1 = m.col('accent', '#3B82F6')
      const a2 = m.col('accent2', '#F43F5E')
      const { ns, rs } = sizes(m, m.P ? 0.86 : 1, 1.05)
      const half = z.W * (m.P ? 0.42 : 0.32)
      const blk = (nm: string, rl: string): number => Math.min(half, Math.max(measure(c, nm, { size: ns, weight: 800 }), measure(c, rl, { size: rs, weight: 500 })) + ns * 1.2)
      const n1 = m.s('text')
      const r1 = m.s('text2')
      const n2 = m.s('name2')
      const r2 = m.s('role2')
      const bw = Math.max(blk(n1, r1), blk(n2, r2))
      const bh = ns * 1.2 + rs * 1.5 + ns * 0.7
      const R = ns * 0.8
      const cx = z.cx
      const y = LY(m, 0.82, 0.62)
      const y0 = y - bh / 2
      const one = (nm: string, rl: string, acc: string, dir: number, t0: number): void => {
        const k = m.k(t0, 0.55, E.out4)
        if (k <= 0) return
        const bx = dir < 0 ? cx - R * 0.6 - bw : cx + R * 0.6
        const dx = (1 - k) * dir * w * 0.3
        c.save()
        c.translate(dx, 0)
        c.globalAlpha *= clamp(k * 2)
        glass(c, bx, y0, bw, bh, u * 0.8, { a: 0.82 })
        const ex = dir < 0 ? bx : bx + bw - u * 0.7
        fillRR(c, ex, y0, u * 0.7, bh, 0, acc)
        const tx = dir < 0 ? bx + ns * 0.6 : bx + bw - ns * 0.6
        const al = dir < 0 ? 'left' : 'right'
        const mw = bw - ns * 1.2
        text(c, nm, tx, y0 + ns * 0.35 + ns * 0.6, { size: ns, weight: 800, color: '#FFFFFF', align: al, maxW: mw })
        text(c, rl, tx, y0 + ns * 0.35 + ns * 1.2 + rs * 0.75, { size: rs, weight: 500, color: mixColor(acc, '#FFFFFF', 0.5), align: al, maxW: mw })
        c.restore()
      }
      // 左块文字放在离中心远的一侧对齐，避开中间徽记
      one(n1, r1, a1, -1, 0)
      one(n2, r2, a2, 1, 0.1)
      const km = m.k(0.45, 0.45, E.outBack)
      if (km > 0) {
        c.save()
        c.translate(cx, y)
        c.scale(km, km)
        c.rotate((1 - clamp(km)) * -1.2)
        c.shadowColor = 'rgba(0,0,0,0.4)'
        c.shadowBlur = u * 1.6
        dot(c, 0, 0, R, lin(c, -R, -R, R, R, [a1, a2]))
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        c.beginPath()
        c.arc(0, 0, R, 0, Math.PI * 2)
        c.strokeStyle = '#FFFFFF'
        c.lineWidth = Math.max(2, R * 0.1)
        c.stroke()
        text(c, m.s('mark', '×'), 0, R * 0.04, { size: R * 1.05, weight: 800, color: '#FFFFFF' })
        c.restore()
      }
      const tag = m.s('tag')
      const kt = m.k(0.7, 0.4, E.out3)
      if (tag && kt > 0) {
        const ts = rs * 0.85
        pill(c, tag, cx, y0 - ts * 1.4 + (1 - kt) * u, { size: ts, bg: rgba('#FFFFFF', 0.92), color: INK, weight: 800, align: 'center', a: kt, padX: ts * 0.9, h: ts * 1.8, ls: ts * 0.1 })
      }
    }
  })
]

/** 字幕的默认位置：横屏底部、竖屏平台字幕区 */
function SY(m: M): number {
  return LY(m, 0.86, 0.72)
}
function subSize(m: M, k = 1): number {
  return m.u * (m.P ? 5.2 : 4.4) * k
}

const LOWER_C: MotionAssetDef[] = [
  motion({
    id: 'low-bilingual-sub',
    name: '中英双语字幕',
    cat: 'lower',
    sec: 4,
    build: 0.5,
    note: '影视级双语字幕：上面一行中文（粗、白），下面一行英文（细、淡黄），两行一起轻轻上浮淡入；样式可选「半透明黑底条」或「无底 + 描边投影」。访谈翻译、海外 vlog、电影解说、英文学习、外宾讲话',
    params: [
      P.text('text', '中文', '真正的勇气，是看清生活之后依然热爱它'),
      P.text('text2', '英文', 'True courage is loving life after seeing it for what it is.'),
      P.pick('look', '样式', 'strip', [
        ['strip', '半透明底条'],
        ['clean', '无底描边']
      ]),
      P.color('en', '英文颜色', '#FDE68A'),
      ypos()
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const s1 = subSize(m)
      const s2 = s1 * 0.62
      const zh = m.s('text')
      const en = m.s('text2')
      const enC = m.col('en', '#FDE68A')
      const maxW = z.W * 0.94
      const w1 = Math.min(maxW, measure(c, zh, { size: s1, weight: 700 }))
      const w2 = Math.min(maxW, measure(c, en, { size: s2, weight: 500, fam: 'en' }))
      const y = SY(m)
      const k = m.k(0, 0.4, E.out3)
      if (k <= 0) return
      const dy = (1 - k) * u * 1.6
      const strip = m.s('look', 'strip') === 'strip'
      const lh = s1 * 1.35 + (en ? s2 * 1.5 : 0)
      const y1 = y - lh / 2 + s1 * 0.68 + dy
      const y2 = y1 + s1 * 0.68 + s2 * 0.85
      if (strip) {
        const bw = Math.max(w1, w2) + s1 * 1.2
        fillRR(c, z.cx - bw / 2, y - lh / 2 - s1 * 0.2 + dy, bw, lh + s1 * 0.4, s1 * 0.22, rgba('#000000', 0.55 * k))
      }
      const o = strip ? {} : { stroke: 'rgba(0,0,0,0.85)', sw: s1 * 0.16, shadow: 'rgba(0,0,0,0.6)', blur: u * 1.2 }
      text(c, zh, z.cx, y1, { size: s1, weight: 700, color: '#FFFFFF', a: k, maxW, ...o })
      if (en) text(c, en, z.cx, y2, { size: s2, weight: 500, fam: 'en', color: enC, a: k, maxW, ...(strip ? {} : { stroke: 'rgba(0,0,0,0.85)', sw: s2 * 0.18, shadow: 'rgba(0,0,0,0.6)', blur: u }) })
    }
  }),

  motion({
    id: 'low-karaoke-sub',
    name: '卡拉 OK 逐字字幕',
    cat: 'lower',
    sec: 5,
    build: 0.4,
    exit: 0.35,
    note: '像 KTV 歌词一样：整句字幕先以白字出现，强调色从左到右按语速一个字一个字「染」过去（染色边缘是柔和过渡），当前唱到的字上方有一颗小光点跟着跳。口播金句跟读、歌词 MV、朗读 / 诵读、「跟我念」类教学',
    params: [
      P.text('text', '字幕', '把每一个平凡的日子，过成自己喜欢的样子'),
      P.accent('#FACC15'),
      P.num('sweep', '染色用时', 3.2, 0.5, 15, 0.1, '秒', 'anim'),
      ypos()
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FACC15')
      const s = subSize(m, 1.05)
      const line = m.s('text')
      const maxW = z.W * 0.94
      const tw0 = measure(c, line, { size: s, weight: 800 })
      const size = tw0 > maxW ? s * (maxW / tw0) : s
      const tw = Math.min(maxW, tw0)
      const y = SY(m)
      const ka = m.k(0, 0.3)
      if (ka <= 0) return
      const o = { size, weight: 800, stroke: 'rgba(0,0,0,0.8)', sw: size * 0.16, shadow: 'rgba(0,0,0,0.5)', blur: u }
      text(c, line, z.cx, y, { ...o, color: '#FFFFFF', a: ka })
      const sweep = Math.max(0.3, m.n('sweep', 3.2))
      const kp = clamp((m.T - 0.35) / sweep)
      if (kp > 0) {
        const x0 = z.cx - tw / 2
        const edge = x0 + tw * kp
        const feather = size * 0.6
        c.save()
        c.beginPath()
        c.rect(x0 - size, y - size, edge - x0 + size + feather, size * 2)
        c.clip()
        // 染色：渐变尾部做羽化，看起来是一点点漫过去
        const g = lin(c, edge - feather * 0.2, 0, edge + feather, 0, [acc, rgba(acc, 0)])
        text(c, line, z.cx, y, { size, weight: 800, stroke: shade(acc, -0.55), sw: size * 0.16, color: kp >= 1 ? acc : g })
        c.restore()
        if (kp < 1) {
          const bounce = Math.abs(Math.sin(m.t * 9))
          c.save()
          c.globalCompositeOperation = 'lighter'
          const r = size * 0.35
          const gy = y - size * 0.85 - bounce * size * 0.18
          c.fillStyle = radial(c, edge, gy, 0, r, [rgba('#FFFFFF', 0.95), rgba(acc, 0.6), rgba(acc, 0)])
          c.fillRect(edge - r, gy - r, r * 2, r * 2)
          c.restore()
        }
      }
    }
  }),
  motion({
    id: 'low-keyword-sub',
    name: '重点词弹跳字幕',
    cat: 'lower',
    sec: 4,
    build: 1,
    note: '短视频爆款字幕：整句白字描边，用 **双星号** 包起来的重点词会换成强调色、字号放大一点并「弹」一下，背后一条荧光马克笔从左往右刷出来。知识博主、带货口播、观点输出、「划重点」',
    params: [P.text('text', '字幕（**包住重点词**）', '其实决定你收入的，是**认知**而不是努力'), P.accent('#FFE14A'), P.color('mark', '马克笔色', '#E11D48'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFE14A')
      const mk = m.col('mark', '#E11D48')
      const s0 = subSize(m, 1.05)
      const { list, hi } = richChars(m.s('text'))
      if (!list.length) return
      const big = 1.22
      const wOf = (sz: number): number[] => list.map((ch, i) => measure(c, ch, { size: sz * (hi[i] ? big : 1), weight: 900 }))
      let size = s0
      let ws = wOf(size)
      let total = ws.reduce((a, b) => a + b, 0)
      const maxW = z.W * 0.94
      if (total > maxW) {
        size *= maxW / total
        ws = wOf(size)
        total = maxW
      }
      const y = SY(m)
      const ka = m.k(0, 0.3, E.out3)
      if (ka <= 0) return
      let x = z.cx - total / 2
      const xs = ws.map((wd) => {
        const at = x
        x += wd
        return at
      })
      // 马克笔：每段连续的重点词一条
      const km = m.k(0.45, 0.4, E.out3)
      if (km > 0) {
        let i = 0
        while (i < list.length) {
          if (!hi[i]) {
            i++
            continue
          }
          let j = i
          while (j + 1 < list.length && hi[j + 1]) j++
          const mx = xs[i] - size * 0.2
          const mw = xs[j] + ws[j] - xs[i] + size * 0.4
          c.save()
          c.translate(mx, y)
          c.rotate(-0.025)
          fillRR(c, 0, -size * 0.66, mw * km, size * 1.36, size * 0.18, rgba(mk, 0.95))
          c.restore()
          i = j + 1
        }
      }
      const kp = m.k(0.35, 0.45, E.outBack)
      list.forEach((ch, i) => {
        const isHi = hi[i]
        const sz = size * (isHi ? big : 1)
        const sc = isHi ? lerp(0.6, 1, clamp(kp, 0, 1.2)) : 1
        const ki = m.k(i * 0.02, 0.25, E.out3)
        c.save()
        c.translate(xs[i] + ws[i] / 2, y + (1 - ki) * u * 1.2)
        c.scale(sc, sc)
        // 重点字压在马克笔上，只描一圈细的深色边；普通字用粗黑描边保证在任何画面上可读
        const st = isHi && km > 0 ? { stroke: shade(mk, -0.55), sw: sz * 0.06 } : { stroke: 'rgba(0,0,0,0.85)', sw: sz * 0.17 }
        text(c, ch, 0, 0, { size: sz, weight: 900, color: isHi ? acc : '#FFFFFF', ...st, a: ka * ki, shadow: 'rgba(0,0,0,0.45)', blur: u })
        c.restore()
      })
    }
  }),

  motion({
    id: 'low-boxed-sub',
    name: '白底分行字幕',
    cat: 'lower',
    sec: 4.5,
    build: 0.9,
    note: '短视频平台流行的「每行一块白底」字幕：字幕按换行或 / 分成几行，每行各自一块圆角白底（宽度跟着字走、相邻两块连成一体），一行一行弹出来，黑色粗字；也可切成黑底白字。生活分享、情绪文案、种草、vlog 旁白',
    params: [
      P.text('text', '字幕（/ 或换行分行）', '我花了三年才明白/日子是过给自己的/不是演给别人看的'),
      P.color('box', '底色', '#FFFFFF'),
      P.accent('#FF4D6D'),
      P.pick('align', '对齐', 'c', [
        ['l', '靠左'],
        ['c', '居中']
      ]),
      ypos()
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const box = m.col('box', '#FFFFFF')
      const acc = m.col('accent', '#FF4D6D')
      const ink = onColor(box)
      const lines = m
        .s('text')
        .split(/[/\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4)
      if (!lines.length) return
      const s = subSize(m, m.P ? 0.95 : 1)
      const maxW = z.W * 0.9
      const padX = s * 0.5
      const lh = s * 1.5
      const ws = lines.map((l) => Math.min(maxW, measure(c, l, { size: s, weight: 900 })) + padX * 2)
      const left = m.s('align', 'c') === 'l'
      const y0 = LY(m, 0.8, 0.66) - (lines.length * lh) / 2
      lines.forEach((l, i) => {
        const k = m.k(i * 0.18, 0.4, E.outBack)
        if (k <= 0) return
        const bw = ws[i]
        const bx = left ? z.L : z.cx - bw / 2
        const by = y0 + i * lh
        c.save()
        c.translate(left ? bx : bx + bw / 2, by + lh / 2)
        c.scale(clamp(k, 0, 1.1), clamp(k, 0, 1.1))
        c.translate(-(left ? bx : bx + bw / 2), -(by + lh / 2))
        c.shadowColor = 'rgba(0,0,0,0.25)'
        c.shadowBlur = u * 1.2
        c.shadowOffsetY = u * 0.3
        // 上下两块略微重叠（-1px），看起来连成一体
        fillRR(c, bx, by - 1, bw, lh + 2, s * 0.28, box)
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        c.shadowOffsetY = 0
        // 第一行左侧一小截强调色
        if (i === 0) fillRR(c, bx, by - 1, s * 0.22, lh + 2, [s * 0.28, 0, 0, lines.length === 1 ? s * 0.28 : 0], acc)
        text(c, l, left ? bx + padX : bx + bw / 2, by + lh / 2 + s * 0.04, { size: s, weight: 900, color: ink, align: left ? 'left' : 'center', a: clamp(k * 2), maxW })
        c.restore()
      })
    }
  }),
  motion({
    id: 'low-gold-luxury',
    name: '鎏金典雅名牌',
    cat: 'lower',
    sec: 5.5,
    build: 1.8,
    note: '奢侈品 / 颁奖礼质感：两条极细的金线从中间向两端画开，中间一颗菱形饰件旋转着落定，金色渐变衬线名字上缓缓扫过一道高光，下方身份字间距很宽；整体没有底板，只靠一层很淡的暗晕托字。婚礼、颁奖、珠宝 / 腕表 / 酒店品牌、晚宴主持、高端访谈',
    params: [P.text('text', '姓名', '沈清和'), P.text('text2', '身份', 'MAISON LUNE 创意总监'), P.accent('#E9C46A'), side('c'), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const gold = m.col('accent', '#E9C46A')
      const { ns, rs } = sizes(m, 1.1, 0.9)
      const name = m.s('text')
      const role = m.s('text2')
      const maxW = z.W * (m.P ? 0.86 : 0.55)
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 600, fam: 'serif', ls: ns * 0.12 }))
      const rw = Math.min(maxW, measure(c, role, { size: rs, weight: 500, ls: rs * 0.35 }))
      const bw = Math.max(nw, rw) + ns * 1.6
      const x0 = LX(m, bw, 'c')
      const cx = x0 + bw / 2
      const y = LY(m, 0.8, 0.62)
      const ka = m.k(0, 0.6)
      if (ka <= 0) return
      // 暗晕
      c.save()
      c.translate(cx, y)
      c.scale(1, (ns * 1.6) / (bw * 0.6))
      c.fillStyle = radial(c, 0, 0, 0, bw * 0.6, [rgba('#000000', 0.42 * ka), rgba('#000000', 0.2 * ka), rgba('#000000', 0)])
      c.fillRect(-bw * 0.6, -bw * 0.6, bw * 1.2, bw * 1.2)
      c.restore()
      const gl = (x0a: number, x1a: number): CanvasGradient => lin(c, x0a, 0, x1a, 0, [shade(gold, -0.35), mixColor(gold, '#FFFFFF', 0.55), gold, shade(gold, -0.3)])
      // 金线
      const kl = m.k(0.1, 0.9, E.io3)
      const ly = y - ns * 0.95
      const half = (bw / 2) * kl
      const lw = Math.max(1, u * 0.14)
      fillRR(c, cx - half, ly - lw * 1.6, half * 2, lw, 0, gl(cx - bw / 2, cx + bw / 2))
      fillRR(c, cx - half * 0.86, ly + lw * 0.8, half * 1.72, lw, 0, gl(cx - bw / 2, cx + bw / 2))
      const by = y + ns * 0.62 + (role ? rs * 1.9 : 0) + ns * 0.1
      fillRR(c, cx - half * 0.6, by, half * 1.2, lw, 0, gl(cx - bw / 2, cx + bw / 2))
      // 菱形饰件
      const kd = m.k(0.4, 0.6, E.outBack)
      if (kd > 0) {
        c.save()
        c.translate(cx, ly - lw * 0.4)
        c.rotate((1 - clamp(kd)) * Math.PI)
        c.scale(kd, kd)
        const d = ns * 0.24
        c.fillStyle = '#05060A'
        c.fillRect(-d * 1.4, -d * 0.2, d * 2.8, d * 0.4)
        c.beginPath()
        c.moveTo(0, -d)
        c.lineTo(d * 0.62, 0)
        c.lineTo(0, d)
        c.lineTo(-d * 0.62, 0)
        c.closePath()
        c.fillStyle = gl(-d, d)
        c.fill()
        c.restore()
      }
      const kn = m.k(0.6, 0.9, E.out3)
      const ny = y - ns * 0.05
      text(c, name, cx, ny + (1 - kn) * u * 0.8, { size: ns, weight: 600, fam: 'serif', ls: ns * 0.12, color: shineFill(c, cx - nw / 2, cx + nw / 2, gold, '#FFF8E1', m.k(1.4, 1.4, E.io2), 0.14), a: kn, maxW, shadow: 'rgba(0,0,0,0.5)', blur: u })
      const kr = m.k(0.9, 0.8, E.out3)
      if (role && kr > 0) text(c, role, cx, ny + ns * 0.6 + rs * 1.05, { size: rs, weight: 500, ls: lerp(rs * 0.6, rs * 0.35, kr), color: rgba('#F8F1DE', 0.88), a: kr, maxW, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'low-vhs-tape',
    name: '复古录像带标签',
    cat: 'lower',
    sec: 5,
    build: 1,
    note: '90 年代家用录像机画面里的屏显：左上角「▶ PLAY」，名字是方方正正的等宽大字、带一点红蓝错位和偶发的横向撕裂抖动，身份在下面，右边是一直在走的录像时间码，整块盖着细扫描线。复古 vlog、家庭录像、Y2K、怀旧、「多年以后」回忆类剪辑',
    params: [P.text('text', '名字', 'XIAO MING'), P.text('text2', '身份', '1998 夏天 · 外婆家'), P.text('tc', '起始时间码', '00:12:07'), P.color('osd', '屏显颜色', '#F5F5F5'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const osd = m.col('osd', '#F5F5F5')
      const { ns, rs } = sizes(m, 1.05, 1.05)
      const name = m.s('text')
      const role = m.s('text2')
      const maxW = z.W * (m.P ? 0.86 : 0.5)
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 800, fam: 'mono' }))
      const rw = Math.min(maxW, measure(c, role, { size: rs, weight: 600, fam: 'mono' }))
      const bw = Math.max(nw, rw) + ns * 0.4
      const x0 = LX(m, bw)
      const y = LY(m)
      if (m.T <= 0) return
      // 开机：先闪一下白线再出字
      const kon = m.k(0, 0.25, E.out2)
      if (kon < 1) {
        fillRR(c, x0, y - u * 0.15, bw * kon, u * 0.3, 0, rgba('#FFFFFF', 0.9 * (1 - kon * 0.5)))
        return
      }
      const glitch = Math.sin(m.t * 2.7) > 0.93 || (m.T < 0.6 && Math.sin(m.t * 40) > 0.4)
      const jx = glitch ? Math.sin(m.t * 91) * ns * 0.12 : 0
      const sh = { shadow: 'rgba(0,0,0,0.65)', blur: u * 0.8 }
      const play = blink(m.t, 1.4) || m.T < 1 ? '▶ PLAY' : 'PLAY'
      text(c, play, x0, y - ns * 1.35, { size: rs * 0.95, weight: 800, fam: 'mono', color: osd, align: 'left', ...sh })
      const ny = y - ns * 0.25
      text(c, name, x0 + jx - ns * 0.05, ny, { size: ns, weight: 800, fam: 'mono', color: 'rgba(255,40,80,0.75)', align: 'left', maxW })
      text(c, name, x0 + jx + ns * 0.05, ny, { size: ns, weight: 800, fam: 'mono', color: 'rgba(40,200,255,0.75)', align: 'left', maxW })
      text(c, name, x0 + jx, ny, { size: ns, weight: 800, fam: 'mono', color: osd, align: 'left', maxW, ...sh })
      if (role) text(c, role, x0, ny + ns * 0.62 + rs * 0.7, { size: rs, weight: 600, fam: 'mono', color: osd, align: 'left', maxW, ...sh })
      // 时间码
      const tc = m.s('tc', '00:00:00')
      const mm = tc.match(/(\d+):(\d+):(\d+)/)
      const base = mm ? Number(mm[1]) * 3600 + Number(mm[2]) * 60 + Number(mm[3]) : 0
      const now = Math.floor(base + m.t)
      const pad2 = (v: number): string => String(v).padStart(2, '0')
      const tcs = `${pad2(Math.floor(now / 3600))}:${pad2(Math.floor(now / 60) % 60)}:${pad2(now % 60)}`
      text(c, tcs, x0 + bw, y - ns * 1.35, { size: rs * 0.95, weight: 800, fam: 'mono', color: osd, align: 'right', ...sh })
      // 扫描线 + 撕裂带
      const top = y - ns * 1.9
      const hh = ns * 2.2 + rs * 1.6
      c.fillStyle = 'rgba(0,0,0,0.18)'
      for (let yy = top; yy < top + hh; yy += Math.max(2, u * 0.35)) c.fillRect(x0 - ns * 0.3, yy, bw + ns * 0.6, Math.max(1, u * 0.12))
      if (glitch) fillRR(c, x0 - ns * 0.3, ny - ns * 0.1 + Math.sin(m.t * 13) * ns * 0.3, bw + ns * 0.6, ns * 0.12, 0, 'rgba(255,255,255,0.25)')
    }
  }),
  motion({
    id: 'low-index-number',
    name: '大编号人名条',
    cat: 'lower',
    sec: 5,
    build: 1.3,
    note: '左边一个空心描边的大号编号（数字像老虎机一样从下往上滚到位），中间一根细竖线，右边名字 + 身份两行依次滑出。多位嘉宾轮流介绍、「第 N 位受访者」、榜单人物、系列访谈、选手入场',
    params: [P.text('num', '编号', '03'), P.text('text', '姓名', '赵一然'), P.text('text2', '身份', '第三位受访者 · 95 后外卖站长'), P.accent('#A78BFA'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#A78BFA')
      const { ns, rs } = sizes(m, 1, 1.05)
      const num = m.s('num')
      const name = m.s('text')
      const role = m.s('text2')
      const maxW = z.W * (m.P ? 0.62 : 0.42)
      const bs = ns * 2.3
      const numW = num ? measure(c, num, { size: bs, weight: 900, fam: 'num' }) : 0
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 800 }))
      const rw = Math.min(maxW, measure(c, role, { size: rs, weight: 500 }))
      const gap = ns * 0.5
      const bw = numW + gap * 2 + Math.max(nw, rw)
      const x0 = LX(m, bw)
      const y = LY(m)
      if (m.T <= 0) return
      // 编号：每一位从下往上滚到目标数字
      if (num) {
        clipRect(c, x0 - u, y - bs * 0.62, numW + u * 2, bs * 1.24)
        let dx = x0
        Array.from(num).forEach((ch, i) => {
          const cw = measure(c, ch, { size: bs, weight: 900, fam: 'num' })
          const k = m.k(i * 0.12, 0.7, E.out4)
          const d = Number(ch)
          const steps = Number.isFinite(d) ? 6 + i * 2 : 0
          const pos = (1 - k) * steps
          for (let s = 0; s <= 1; s++) {
            const idx = Math.floor(pos) + s
            const off = (pos - idx) * bs * 1.1
            const g = Number.isFinite(d) ? String((((d - idx) % 10) + 10) % 10) : ch
            if (Math.abs(off) > bs * 1.2) continue
            text(c, g, dx + cw / 2, y + off, { size: bs, weight: 900, fam: 'num', color: 'rgba(0,0,0,0)', stroke: acc, sw: Math.max(2, bs * 0.03), a: clamp(1 - Math.abs(off) / (bs * 1.1)), shadow: 'rgba(0,0,0,0.35)', blur: u })
          }
          dx += cw
        })
        c.restore()
      }
      // 竖线
      const kl = m.k(0.3, 0.45, E.out3)
      const lx = x0 + numW + gap
      const lh = ns * 1.15 + rs * 1.6
      fillRR(c, lx, y - (lh / 2) * kl, Math.max(1.5, u * 0.22), lh * kl, 0, rgba('#FFFFFF', 0.85))
      const tx = lx + gap
      const kn = m.k(0.45, 0.55, E.out4)
      clipRect(c, tx - u * 0.5, y - lh, bw, lh * 2)
      text(c, name, tx - (1 - kn) * ns * 2, y - lh / 2 + ns * 0.55, { size: ns, weight: 800, color: '#FFFFFF', align: 'left', maxW, shadow: HALO, blur: u * 1.2 })
      const kr = m.k(0.6, 0.55, E.out4)
      if (role) text(c, role, tx - (1 - kr) * rs * 3, y - lh / 2 + ns * 1.15 + rs * 0.7, { size: rs, weight: 500, color: mixColor(acc, '#FFFFFF', 0.55), align: 'left', maxW, shadow: HALO, blur: u })
      c.restore()
    }
  }),

  motion({
    id: 'low-career-line',
    name: '履历时间线人名条',
    cat: 'lower',
    sec: 6,
    build: 2.2,
    note: '名字和身份下面附一条小小的履历时间线：一根细线从左往右画出，上面几个节点（年份 + 一句话，用 ; 分隔）按顺序亮起，最后一个节点用强调色并带呼吸光圈表示「现在」。创业者 / 运动员 / 艺术家人物介绍、成长故事、个人品牌、述职',
    params: [P.text('text', '姓名', '梁晨'), P.text('text2', '身份', '连续创业者'), P.text('text3', '履历（年份 事件 ; 分隔）', '2014 大学辍学;2017 第一家公司;2021 被收购;2026 再出发'), P.accent('#10B981'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#10B981')
      const { ns, rs } = sizes(m, 0.95, 1.05)
      const name = m.s('text')
      const role = m.s('text2')
      const nodes = m
        .s('text3')
        .split(/[;；\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 5)
        .map((s) => {
          const mm = s.match(/^(\S+)\s+(.+)$/)
          return mm ? { yr: mm[1], ev: mm[2] } : { yr: s, ev: '' }
        })
      const es = rs * 0.82
      const maxW = z.W * (m.P ? 0.86 : 0.55)
      const n = Math.max(1, nodes.length)
      const stepW = Math.max(...nodes.map((d) => Math.max(measure(c, d.yr, { size: es * 1.1, weight: 800, fam: 'num' }), measure(c, d.ev, { size: es, weight: 500 }))), ns) + es * 1.4
      // 节点全部居中对齐，两端各留半个步长，事件文字互不重叠
      const sw = n > 1 ? Math.min(stepW, maxW / n) : 0
      const lineW = sw * (n - 1)
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 800 }))
      const bw = Math.max(nw + ns * 0.5 + measure(c, role, { size: rs, weight: 500 }), lineW + sw)
      const x0 = LX(m, bw)
      const y0 = LY(m) - (ns * 1.1 + es * 4.4) / 2
      const ko = m.k(0, 0.5, E.out3)
      if (ko <= 0) return
      // 半透明暗底
      fillRR(c, x0 - ns * 0.45, y0 - ns * 0.35, bw + ns * 0.9, ns * 1.1 + es * 4.4 + ns * 0.6, u * 0.8, rgba('#06080C', 0.55 * ko))
      const ny = y0 + ns * 0.5
      const nW = text(c, name, x0 + (1 - ko) * u * 2, ny, { size: ns, weight: 800, color: '#FFFFFF', align: 'left', a: ko, maxW })
      if (role) text(c, role, x0 + nW + ns * 0.5, ny + ns * 0.08, { size: rs, weight: 500, color: mixColor(acc, '#FFFFFF', 0.5), align: 'left', a: m.k(0.2, 0.5) })
      // 时间线
      const ly = ny + ns * 0.75 + es * 1.3
      const kl = m.k(0.4, 0.4 + n * 0.25, E.io2)
      const lx0 = x0 + sw / 2
      fillRR(c, lx0, ly - u * 0.1, lineW * kl, Math.max(1.5, u * 0.2), 0, rgba('#FFFFFF', 0.45))
      nodes.forEach((d, i) => {
        const nx = lx0 + i * sw
        const reach = n > 1 ? (nx - lx0) / Math.max(1, lineW) : 0
        if (kl < reach - 0.001) return
        const k = m.k(0.4 + (0.4 + n * 0.25) * reach, 0.35, E.outBack)
        const last = i === n - 1
        const col = last ? acc : '#FFFFFF'
        if (last && k >= 1) {
          const q = (m.t * 0.8) % 1
          c.beginPath()
          c.arc(nx, ly, es * (0.35 + q * 0.9), 0, Math.PI * 2)
          c.strokeStyle = rgba(acc, 0.8 * (1 - q))
          c.lineWidth = Math.max(1.5, u * 0.2)
          c.stroke()
        }
        dot(c, nx, ly, es * 0.32 * clamp(k, 0, 1.3), col)
        text(c, d.yr, nx, ly - es * 1.05, { size: es * 1.1, weight: 800, fam: 'num', color: col, a: clamp(k) })
        if (d.ev) text(c, d.ev, nx, ly + es * 1.1, { size: es, weight: 500, color: 'rgba(255,255,255,0.82)', a: clamp(k), maxW: sw > 0 ? sw * 0.92 : maxW })
      })
    }
  }),
  motion({
    id: 'low-live-host',
    name: '直播主播信息条',
    cat: 'lower',
    sec: 6,
    build: 1.6,
    note: '直播间风格的主播信息：红色「LIVE」角标带呼吸光，旁边眼睛图标 + 在线人数一路往上涨，下面是主播名字和「主播」小标签，右侧不断往上飘的小爱心。直播切片、带货、连麦、线上发布会、「正在直播」',
    params: [P.text('text', '主播名', '橙子姐姐'), P.text('tag', '小标签', '主播'), P.text('viewers', '在线人数', '12.8万'), P.accent('#FF2D55'), side(), ypos()],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF2D55')
      const { ns, rs } = sizes(m, 0.9, 1.1)
      const name = m.s('text')
      const tag = m.s('tag')
      const vw = m.s('viewers')
      const maxW = z.W * (m.P ? 0.6 : 0.4)
      const ls = rs * 0.9
      const liveW = measure(c, 'LIVE', { size: ls, weight: 900, fam: 'en', ls: ls * 0.08 }) + ls * 2.2
      const lh = ls * 1.8
      const nw = Math.min(maxW, measure(c, name, { size: ns, weight: 800 }))
      const tgw = tag ? measure(c, tag, { size: rs * 0.8, weight: 800 }) + rs * 1.2 : 0
      const bw = Math.max(nw + tgw + ns * 0.4, liveW + ls * 6)
      const x0 = LX(m, bw + ns * 1.2)
      const y0 = LY(m) - (lh + ns * 1.5) / 2
      const ko = m.k(0, 0.4, E.outBack)
      if (ko <= 0) return
      // LIVE 角标
      c.save()
      c.translate(x0, y0 + lh / 2)
      c.scale(clamp(ko, 0, 1.2), clamp(ko, 0, 1.2))
      const pulse = 0.5 + 0.5 * Math.sin(m.t * 4)
      c.shadowColor = rgba(acc, 0.4 + 0.5 * pulse)
      c.shadowBlur = u * (1 + pulse * 1.5)
      fillRR(c, 0, -lh / 2, liveW, lh, lh * 0.25, lin(c, 0, -lh / 2, liveW, lh / 2, [acc, shade(acc, -0.2)]))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      // 声波小竖条
      for (let i = 0; i < 3; i++) {
        const bh = ls * (0.35 + 0.45 * Math.abs(Math.sin(m.t * 6 + i * 1.3)))
        fillRR(c, ls * 0.55 + i * ls * 0.26, -bh / 2, ls * 0.15, bh, ls * 0.07, '#FFFFFF')
      }
      text(c, 'LIVE', ls * 1.5, ls * 0.04, { size: ls, weight: 900, fam: 'en', ls: ls * 0.08, color: '#FFFFFF', align: 'left' })
      c.restore()
      // 在线人数
      const kv = m.k(0.3, 1.4, E.out3)
      if (vw) {
        const vx = x0 + liveW + ls * 0.5
        const vbw = measure(c, vw, { size: ls, weight: 700, fam: 'num' }) + ls * 2.6
        fillRR(c, vx, y0, vbw, lh, lh * 0.25, rgba('#000000', 0.5 * clamp(ko)))
        icon(c, 'eye', vx + ls * 0.95, y0 + lh / 2, ls * 1.1, '#FFFFFF', { lw: 2.2, a: clamp(ko) })
        text(c, countUp(vw, kv), vx + ls * 1.75, y0 + lh / 2 + ls * 0.04, { size: ls, weight: 700, fam: 'num', color: '#FFFFFF', align: 'left', a: clamp(ko) })
      }
      // 主播名
      const kn = m.k(0.35, 0.5, E.out3)
      const ny = y0 + lh + ns * 0.85
      const nW = text(c, name, x0 + (1 - kn) * u * 2, ny, { size: ns, weight: 800, color: '#FFFFFF', align: 'left', a: kn, maxW, shadow: HALO, blur: u * 1.2 })
      if (tag && kn > 0) pill(c, tag, x0 + nW + ns * 0.35, ny + ns * 0.04, { size: rs * 0.8, bg: rgba(acc, 0.9), color: '#FFFFFF', weight: 800, padX: rs * 0.6, h: rs * 1.45, r: rs * 0.3, a: kn })
      // 飘爱心
      const hx = x0 + bw + ns * 0.6
      for (let i = 0; i < 6; i++) {
        const q = ((m.t * 0.45 + i / 6) % 1)
        if (m.T < 0.6 + i * 0.15) continue
        const xx = hx + Math.sin(q * 6 + i * 2.1) * ns * 0.35
        const yy = ny + ns * 0.2 - q * ns * 3.2
        const sc = ns * (0.36 + (i % 3) * 0.08) * (0.6 + 0.4 * Math.min(1, q * 4))
        const col = i % 3 === 0 ? acc : i % 3 === 1 ? '#FF8FB1' : '#FFD166'
        icon(c, 'heart', xx, yy, sc, col, { fill: true, a: (1 - q) * Math.min(1, q * 6) })
      }
    }
  }),

  motion({
    id: 'low-brand-strip',
    name: '品牌通栏名条',
    cat: 'lower',
    sec: 5.5,
    build: 1.3,
    note: '横跨整个画面底部的品牌通栏：一条深色毛玻璃宽条从画面下边沿升上来，顶边一道强调色渐变细线从左到右流动；左边是名字 + 身份，右边是品牌名 / 节目名和一句标语，中间用细竖线隔开。企业宣传、品牌节目、发布会、官方账号口播、栏目化内容',
    params: [P.text('text', '姓名', '吴思远'), P.text('text2', '身份', '首席执行官'), P.text('brand', '品牌 / 节目名', 'NORTHWIND'), P.text('slogan', '标语', '让每一次出发都更从容'), P.accent('#38BDF8'), P.color('accent2', '渐变第二色', '#A78BFA'), ypos()],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const a1 = m.col('accent', '#38BDF8')
      const a2 = m.col('accent2', '#A78BFA')
      const { ns, rs } = sizes(m, m.P ? 0.8 : 0.9, 1.05)
      const name = m.s('text')
      const role = m.s('text2')
      const brand = m.s('brand')
      const slogan = m.s('slogan')
      const bh = ns * 1.25 + rs * 1.5 + ns * 0.8
      const yc = m.n('ypos', 0) > 0.05 ? LY(m) : m.P ? h * 0.62 : h - bh / 2 - h * 0.05
      const y0 = yc - bh / 2
      const ku = m.k(0, 0.55, E.out4)
      if (ku <= 0) return
      const dy = (1 - ku) * (h - y0)
      c.save()
      c.translate(0, dy)
      glass(c, 0, y0, w, bh, 0, { a: 0.8, shadow: false })
      // 流动渐变细线
      const lw = Math.max(2, u * 0.3)
      const ph = (m.t * 0.25) % 1
      c.fillStyle = lin(c, -w + ph * w * 2, 0, ph * w * 2 + w, 0, [a1, a2, a1, a2, a1])
      c.fillRect(0, y0, w * m.k(0.3, 0.7, E.io2), lw)
      const half = m.P ? z.W * 0.62 : z.W * 0.5
      const kn = m.k(0.35, 0.5, E.out3)
      const tx = z.L
      text(c, name, tx + (1 - kn) * u * 3, y0 + ns * 0.4 + ns * 0.6, { size: ns, weight: 800, color: '#FFFFFF', align: 'left', a: kn, maxW: half * 0.9 })
      if (role) text(c, role, tx + (1 - kn) * u * 4, y0 + ns * 0.4 + ns * 1.25 + rs * 0.7, { size: rs, weight: 500, color: mixColor(a1, '#FFFFFF', 0.5), align: 'left', a: kn, maxW: half * 0.9 })
      if (!m.P && (brand || slogan)) {
        const kb = m.k(0.55, 0.5, E.out3)
        const rx = z.R
        fillRR(c, z.cx + z.W * 0.06, y0 + bh * 0.22, Math.max(1, u * 0.12), bh * 0.56 * kb, 0, 'rgba(255,255,255,0.3)')
        if (brand) text(c, brand, rx - (1 - kb) * u * 3, y0 + ns * 0.4 + ns * 0.6, { size: ns * 0.85, weight: 900, fam: 'en', ls: ns * 0.12, color: '#FFFFFF', align: 'right', a: kb, maxW: z.W * 0.38 })
        if (slogan) text(c, slogan, rx - (1 - kb) * u * 4, y0 + ns * 0.4 + ns * 1.25 + rs * 0.7, { size: rs, weight: 500, ls: rs * 0.1, color: 'rgba(255,255,255,0.75)', align: 'right', a: kb, maxW: z.W * 0.38 })
      } else if (m.P && brand) {
        const kb = m.k(0.55, 0.5, E.out3)
        text(c, brand, z.R, y0 + ns * 0.4 + ns * 0.6, { size: rs * 0.95, weight: 900, fam: 'en', ls: rs * 0.12, color: rgba('#FFFFFF', 0.85), align: 'right', a: kb, maxW: z.W * 0.35 })
      }
      c.restore()
    }
  })
  // C-NEXT
]

export const LOWER: MotionAssetDef[] = [...LOWER_A, ...LOWER_B, ...LOWER_C]
