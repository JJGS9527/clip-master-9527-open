/**
 * 题材动效 · 法律（lw-）：普法 / 律师口播 / 案例解读用的 30 个包装——法条、法槌、天平、判决书、印章、
 * 证据链、诉讼流程、刑期区间、赔偿公式、时效、律师函……配色以藏青、法金、印章红为主，字多用衬线体。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  TAU,
  arcText,
  check,
  clamp,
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
  measure,
  mixColor,
  motion,
  onColor,
  paper,
  polyline,
  rgba,
  richLineCount,
  richPara,
  rng,
  shade,
  shakeAt,
  shock,
  spring,
  star,
  strokeRR,
  text,
  zone
} from './kit'

const NAVY = '#14213D'
const GOLD = '#C9A227'
const SEAL = '#C0262D'

/** 藏青由深到浅的第 i 档（台阶、层级用） */
const mixNavy = (i: number): string => mixColor('#1C2C52', '#3E5C99', clamp(i / 3))

/** 刑期写法：不满一年写月数 */
const fmtYears = (v: number): string => (v > 0 && v < 1 ? `${Math.round(v * 12)} 个月` : `${Number(v.toFixed(1))} 年`)

export const LAW_A: MotionAssetDef[] = [
  motion({
    id: 'lw-statute',
    name: '法条引用卡',
    cat: 'law',
    sec: 6.5,
    build: 2.4,
    note: '引用法条：米白纸卡，顶部法律名称 + 条号（衬线体），左侧一道金线，条文逐行浮现，**词** 标出的关键字变红并被红笔划线。讲「法律怎么规定的」时用',
    params: [
      P.text('law', '法律名称', '《中华人民共和国民法典》'),
      P.text('article', '条号', '第一千零七十九条'),
      P.text('text', '条文（**词** 标重点）', '夫妻一方要求离婚的，可以由有关组织进行调解或者直接向人民法院提起**离婚诉讼**。'),
      P.accent(GOLD)
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const W = m.P ? z.W : m.w * 0.46
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 8 : m.h * 0.16
      const ts = m.P ? u * 3.7 : u * 3.1
      const bodyW = W - u * 10
      const lines = Math.min(6, richLineCount(c, m.s('text'), { size: ts, weight: 600, fam: 'serif', maxW: bodyW }))
      const H = u * 17 + lines * ts * 1.6
      const k = m.k(0, 0.55, E.out4)
      if (k <= 0) return
      c.save()
      c.translate(0, (1 - k) * u * 4)
      m.alpha(k)
      paper(c, x, y, W, H, u * 1.2, { seed: 11 })
      fillRR(c, x + u * 3, y + u * 3, u * 0.6, H - u * 6, u * 0.3, acc)
      text(c, m.s('law'), x + u * 5.6, y + u * 5.4, { size: m.P ? u * 3.4 : u * 2.9, weight: 800, fam: 'serif', color: NAVY, align: 'left', maxW: W - u * 9 })
      text(c, m.s('article'), x + u * 5.6, y + u * 10, { size: m.P ? u * 4.4 : u * 3.7, weight: 900, fam: 'serif', color: shade(acc, -0.25), align: 'left', maxW: W - u * 9, a: m.k(0.25, 0.4) })
      line(c, x + u * 5.6, y + u * 13, x + u * 5.6 + (W - u * 9) * m.k(0.35, 0.6, E.io2), y + u * 13, rgba(NAVY, 0.25), Math.max(1, u * 0.14))
      richPara(c, m.s('text'), x + u * 5.6, y + u * 15.6 + ts * 0.4, {
        size: ts,
        weight: 600,
        fam: 'serif',
        color: '#2A2E38',
        hi: SEAL,
        under: SEAL,
        underK: m.k(1.9, 0.5, E.io2),
        maxW: bodyW,
        lh: 1.6,
        lines: 6,
        reveal: m.k(0.5, 1.2, E.lin)
      })
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'lw-gavel',
    name: '法槌落锤',
    cat: 'law',
    sec: 4,
    build: 1.6,
    note: '木质法槌高高举起、重重落在底座上（落下那一下画面一震 + 冲击波），随后「依法判决」大字砸出来，下面一行小字。宣布结论 / 判决结果 / 「法院怎么判」时用',
    params: [P.text('text', '大字', '依法判决'), P.text('text2', '小字', '驳回原告全部诉讼请求'), P.accent(GOLD)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const S0 = m.P ? u * 1.25 : u * 1.05
      const cx = z.cx
      const by = m.P ? z.title + u * 4 : z.mid - u * 4
      const hit = 0.62
      const [sx, sy] = shakeAt(m.T, hit, u * 0.9, 0.3)
      c.save()
      c.translate(sx, sy)
      const kb = m.k(0, 0.4, E.out3)
      m.alpha(kb)
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 2
      fillRR(c, cx - S0 * 12, by, S0 * 24, S0 * 4.2, S0 * 1.4, lin(c, 0, by, 0, by + S0 * 4.2, ['#8B5A2B', '#5A3618']))
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      fillRR(c, cx - S0 * 10, by - S0 * 1.4, S0 * 20, S0 * 1.8, S0 * 0.8, lin(c, 0, by - S0 * 1.4, 0, by, ['#A87442', '#7A4A22']))
      const swing = m.T < hit ? lerp(-1.05, 0, E.in3(clamp(m.T / hit))) : -0.16 * Math.exp(-(m.T - hit) * 7) * Math.sin((m.T - hit) * 18)
      const px = cx + S0 * 16
      const py = by - S0 * 3.6
      c.save()
      c.translate(px, py)
      c.rotate(swing)
      fillRR(c, -S0 * 17, -S0 * 0.8, S0 * 17, S0 * 1.6, S0 * 0.8, lin(c, 0, -S0, 0, S0, ['#9C6A3A', '#6B4220']))
      fillRR(c, -S0 * 20.5, -S0 * 3.6, S0 * 7, S0 * 7.2, S0 * 1.4, lin(c, -S0 * 20, -S0 * 3.6, -S0 * 14, S0 * 3.6, ['#B07A45', '#6B4220']))
      fillRR(c, -S0 * 21, -S0 * 3.0, S0 * 1.2, S0 * 6, S0 * 0.5, acc)
      fillRR(c, -S0 * 14.6, -S0 * 3.0, S0 * 1.2, S0 * 6, S0 * 0.5, acc)
      c.restore()
      m.alpha(1)
      shock(c, cx - S0 * 1, by - S0 * 1.4, clamp((m.T - hit) / 0.6), S0 * 4, S0 * 20, acc, u * 0.7)
      c.restore()
      const kt = m.k(hit + 0.1, 0.3, E.outBack2)
      if (kt > 0) {
        c.save()
        c.translate(cx, by + S0 * 11)
        c.scale(lerp(1.6, 1, clamp(kt)), lerp(1.6, 1, clamp(kt)))
        text(c, m.s('text'), 0, 0, { size: m.P ? u * 9 : u * 7.6, weight: 900, fam: 'serif', color: '#FFFFFF', stroke: NAVY, sw: u * 0.9, shadow: HALO, blur: u * 1.5, a: clamp(kt), maxW: z.W })
        c.restore()
      }
      text(c, m.s('text2'), cx, by + S0 * 11 + (m.P ? u * 8 : u * 7), { size: m.P ? u * 3.6 : u * 3.1, weight: 700, color: acc, a: m.k(hit + 0.45, 0.4), maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'lw-scales',
    name: '天平称量',
    cat: 'law',
    sec: 5,
    build: 2.4,
    note: '金色线描天平：一开始一边沉下去，来回晃几下后停在平衡位置，两个托盘下挂着标签（权利 / 义务），上方标题。讲公平、权衡、利益平衡时用。想停在倾斜状态就调「最终倾斜」',
    params: [P.text('text', '标题', '权利与义务对等'), P.text('left', '左托盘', '权利'), P.text('right', '右托盘', '义务'), P.num('tilt', '最终倾斜', 0, -0.4, 0.4, 0.01), P.accent(GOLD)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const s = m.P ? u * 1.3 : u * 1.1
      const cx = z.cx
      const top = m.P ? z.title - u * 2 : z.mid - u * 12
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      glow(c, cx, top + s * 10, s * 22, acc, 0.12)
      const lw = s * 0.55
      line(c, cx, top, cx, top + s * 22, acc, lw)
      fillRR(c, cx - s * 7, top + s * 22, s * 14, s * 1.6, s * 0.6, acc)
      dot(c, cx, top, s * 1.2, acc)
      const final = m.n('tilt', 0)
      const swing = final + (0.42 - final) * (1 - spring(Math.max(0, m.T - 0.3), 6, 0.22))
      const L = s * 15
      const ex = Math.cos(swing) * L
      const ey = Math.sin(swing) * L
      line(c, cx - ex, top + s * 2 - ey, cx + ex, top + s * 2 + ey, acc, lw)
      const pans: Array<[number, number, string]> = [
        [cx - ex, top + s * 2 - ey, m.s('left')],
        [cx + ex, top + s * 2 + ey, m.s('right')]
      ]
      pans.forEach(([px, py, label], i) => {
        const hy = py + s * 8
        line(c, px, py, px - s * 4, hy, rgba(acc, 0.85), lw * 0.6)
        line(c, px, py, px + s * 4, hy, rgba(acc, 0.85), lw * 0.6)
        c.beginPath()
        c.moveTo(px - s * 5.2, hy)
        c.quadraticCurveTo(px, hy + s * 4.6, px + s * 5.2, hy)
        c.closePath()
        c.fillStyle = rgba(acc, 0.9)
        c.fill()
        text(c, label, px, hy + s * 6.2, { size: m.P ? u * 3.8 : u * 3.2, weight: 800, fam: 'serif', color: '#FFFFFF', a: m.k(0.6 + i * 0.12, 0.4), shadow: HALO, blur: u })
      })
      m.alpha(1)
      text(c, m.s('text'), cx, top - s * 4, { size: m.P ? u * 5 : u * 4.2, weight: 900, fam: 'serif', color: '#FFFFFF', a: m.k(0.2, 0.5), maxW: z.W, shadow: HALO, blur: u, stroke: rgba(NAVY, 0.7), sw: u * 0.4 })
    }
  }),

  motion({
    id: 'lw-verdict',
    name: '判决书盖章',
    cat: 'law',
    sec: 5.5,
    build: 2,
    note: '一页判决书斜着滑进来（标题 + 案号 + 正文行），随后红色公章「啪」地盖下：外圈法院名沿弧排列、中间五角星，带油墨不均的颗粒。讲判决结果 / 法律文书时用',
    params: [P.text('text', '文书标题', '民事判决书'), P.text('case', '案号', '（2024）京 0105 民初 12345 号'), P.text('court', '印章上的名称', '北京市某某区人民法院'), P.text('verdict', '判决要点', '被告于十日内支付货款 8.6 万元'), P.accent(SEAL)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', SEAL)
      const W = m.P ? z.W * 0.86 : m.w * 0.34
      const H = W * 1.18
      const x = m.P ? z.cx - W / 2 : z.R - W
      const y = m.P ? z.title - u * 9 : m.h * 0.12
      const k = m.k(0, 0.6, E.out4)
      if (k <= 0) return
      c.save()
      c.translate(x + W / 2, y + H / 2)
      c.rotate(-0.03 + (1 - k) * 0.1)
      c.translate(-(x + W / 2) + (1 - k) * u * 10, -(y + H / 2))
      paper(c, x, y, W, H, u * 0.6, { tone: ['#FFFFFF', '#F4F1EA'], seed: 3 })
      text(c, m.s('text'), x + W / 2, y + W * 0.12, { size: W * 0.075, weight: 900, fam: 'serif', color: '#1B1E26', ls: W * 0.012 })
      text(c, m.s('case'), x + W - W * 0.08, y + W * 0.2, { size: W * 0.032, weight: 500, fam: 'serif', color: '#3A3F4B', align: 'right', maxW: W * 0.84 })
      // 判决要点放在正文最前面（加粗），印章盖在页尾，不压住要点
      text(c, m.s('verdict'), x + W * 0.08, y + W * 0.3, { size: W * 0.046, weight: 800, fam: 'serif', color: '#1B1E26', align: 'left', maxW: W * 0.84, a: m.k(0.5, 0.4) })
      const R = rng(9)
      for (let i = 0; i < 8; i++) {
        const ly = y + W * 0.38 + i * W * 0.068
        const lw = (i === 7 ? 0.4 : 0.72 + R() * 0.12) * W
        fillRR(c, x + W * 0.08, ly, lw * m.k(0.3 + i * 0.05, 0.4), W * 0.014, W * 0.007, 'rgba(40,44,54,0.2)')
      }
      const ks = m.k(1.15, 0.22, E.in2)
      if (ks > 0) {
        const sx = x + W * 0.7
        const sy = y + H * 0.86
        const r = W * 0.2
        c.save()
        c.translate(sx, sy)
        c.rotate(-0.2)
        const sc = lerp(1.7, 1, ks)
        c.scale(sc, sc)
        c.globalAlpha = m.A * clamp(ks * 1.2) * 0.9
        c.strokeStyle = acc
        c.lineWidth = r * 0.06
        c.beginPath()
        c.arc(0, 0, r, 0, TAU)
        c.stroke()
        arcText(c, m.s('court'), 0, 0, r * 0.74, -Math.PI * 1.12, Math.PI * 0.12, { size: r * 0.19, weight: 800, fam: 'serif', color: acc })
        star(c, 0, 0, r * 0.3, r * 0.12)
        c.fillStyle = acc
        c.fill()
        const RR = rng(21)
        c.fillStyle = 'rgba(255,255,255,0.55)'
        for (let i = 0; i < 70; i++) {
          const a = RR() * TAU
          const d = Math.sqrt(RR()) * r
          c.fillRect(Math.cos(a) * d, Math.sin(a) * d, r * 0.03 * RR(), r * 0.03 * RR())
        }
        c.restore()
      }
      c.restore()
    }
  }),

  motion({
    id: 'lw-lawyer-bar',
    name: '律师身份条',
    cat: 'law',
    sec: 5,
    build: 1.6,
    note: '藏青 + 法金的正式人物条：左边盾形徽章里一架天平，姓名用衬线体，下面律所和执业年限，最下一行等宽小字执业证号，金线从左往右描出来。律师 / 法官 / 法学教授出镜用',
    params: [P.text('text', '姓名', '张明远 律师'), P.text('text2', '律所 / 头衔', '某某律师事务所 · 合伙人'), P.text('text3', '小字', '执业证号 1101 2015 1088 2345'), P.accent(GOLD)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const ns = m.P ? u * 4.6 : u * 3.8
      const H = ns * 3.6
      const W = Math.min(m.P ? z.W : m.w * 0.42, Math.max(measure(c, m.s('text'), { size: ns, weight: 800, fam: 'serif' }), measure(c, m.s('text2'), { size: ns * 0.56, weight: 600 })) + H * 1.5 + u * 6)
      const x = z.L
      const y = z.low - H / 2
      const k = m.k(0.1, 0.6, E.out4)
      c.save()
      c.beginPath()
      c.rect(x, y - u, W * k + u, H + u * 2)
      c.clip()
      fillRR(c, x, y, W, H, u * 0.8, lin(c, x, y, x + W, y, [rgba(NAVY, 0.96), rgba(shade(NAVY, -0.3), 0.92)]))
      line(c, x + H * 1.05, y + H - u * 1.2, x + H * 1.05 + (W - H * 1.05 - u * 2) * m.k(0.5, 0.6, E.io2), y + H - u * 1.2, acc, Math.max(1, u * 0.22))
      c.restore()
      const ka = m.k(0, 0.5, E.outBack)
      const bx = x + H * 0.52
      const byc = y + H / 2
      c.save()
      c.translate(bx, byc)
      c.scale(ka, ka)
      c.beginPath()
      const sw = H * 0.36
      c.moveTo(0, -H * 0.4)
      c.lineTo(sw, -H * 0.28)
      c.lineTo(sw, H * 0.04)
      c.quadraticCurveTo(sw, H * 0.3, 0, H * 0.42)
      c.quadraticCurveTo(-sw, H * 0.3, -sw, H * 0.04)
      c.lineTo(-sw, -H * 0.28)
      c.closePath()
      c.fillStyle = lin(c, 0, -H * 0.4, 0, H * 0.4, [shade(acc, 0.2), shade(acc, -0.25)])
      c.fill()
      icon(c, 'scale', 0, H * 0.01, H * 0.42, NAVY, { lw: 2.4 })
      c.restore()
      const tx = x + H * 1.05
      const k1 = m.k(0.45, 0.45)
      text(c, m.s('text'), tx + (1 - k1) * u * 3, y + H * 0.3, { size: ns, weight: 800, fam: 'serif', color: '#FFFFFF', align: 'left', a: k1, maxW: W - H * 1.1 - u * 2 })
      text(c, m.s('text2'), tx, y + H * 0.58, { size: ns * 0.56, weight: 600, color: rgba('#E8DDB5', 0.95), align: 'left', a: m.k(0.6, 0.4), maxW: W - H * 1.1 - u * 2 })
      text(c, m.s('text3'), tx, y + H * 0.8, { size: ns * 0.42, weight: 500, fam: 'mono', color: 'rgba(220,226,238,0.6)', align: 'left', a: m.k(0.75, 0.4), maxW: W - H * 1.1 - u * 2 })
    }
  }),

  motion({
    id: 'lw-case-timeline',
    name: '案情时间线',
    cat: 'law',
    sec: 7,
    build: 3.6,
    note: '竖向时间轴把案情讲清楚：一根线往下长，每个节点（日期 + 事件）依次点亮，最后一个节点（结果）用强调色加大。数据写 `日期:事件`，分号分隔，最多 5 个',
    params: [P.text('text', '标题', '案情经过'), P.text('data', '节点（日期:事件；分号分隔）', '2022.03:签订借款合同 20 万; 2022.09:借款到期未还; 2023.01:多次催收无果; 2023.06:向法院提起诉讼; 2024.02:判决全额还款并付利息'), P.accent(GOLD)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const items = m.s('data').split(/[;；\n]+/).map((s) => s.trim()).filter(Boolean).slice(0, 5).map((s) => {
        const mm = s.match(/^(.*?)[:：](.*)$/)
        return mm ? [mm[1].trim(), mm[2].trim()] : ['', s]
      })
      const n = items.length
      if (!n) return
      const W = m.P ? z.W : m.w * 0.42
      const x = m.P ? z.L : z.R - W
      const top = m.P ? z.title - u * 9 : m.h * 0.14
      const gap = m.P ? u * 9.5 : u * 9
      const ts = m.P ? u * 4.6 : u * 3.9
      const H = ts * 2.4 + gap * n + u * 2
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      glass(c, x, top, W, H, u * 1.6, { a: 0.84, tint: NAVY })
      text(c, m.s('text'), x + u * 3.4, top + ts * 1.1, { size: ts, weight: 900, fam: 'serif', color: '#FFFFFF', align: 'left', maxW: W - u * 6 })
      const lx = x + u * 6
      const y0 = top + ts * 2.4 + gap * 0.4
      const kl = m.k(0.4, 0.5 + n * 0.5, E.lin)
      line(c, lx, y0, lx, y0 + gap * (n - 1) * kl, rgba(acc, 0.6), u * 0.35)
      items.forEach(([date, ev], i) => {
        const yi = y0 + gap * i
        const ki = m.k(0.45 + i * 0.5, 0.4, E.outBack)
        if (ki <= 0) return
        const last = i === n - 1
        dot(c, lx, yi, u * (last ? 1.6 : 1.1) * clamp(ki, 0, 1.15), last ? acc : '#FFFFFF')
        if (last) dot(c, lx, yi, u * 2.6 * clamp(ki), rgba(acc, 0.25))
        text(c, date, lx + u * 3, yi - u * 1.7, { size: u * 2.3, weight: 700, fam: 'num', color: rgba(acc, 1), align: 'left', a: clamp(ki) })
        text(c, ev, lx + u * 3, yi + u * 1.5, { size: last ? ts * 0.78 : ts * 0.7, weight: last ? 900 : 700, color: last ? acc : '#FFFFFF', align: 'left', maxW: W - u * 11, a: clamp(ki) })
      })
      m.alpha(1)
    }
  }),

  motion({
    id: 'lw-evidence',
    name: '证据清单',
    cat: 'law',
    sec: 6,
    build: 2.8,
    note: '文件夹式卡片：「证据目录」标题，每条证据前面一个编号标签（证据 1 / 2 / 3）和文件图标，逐条滑入，最后右侧盖一个小章「已提交」。讲「要准备哪些证据」时用',
    params: [P.text('text', '标题', '证据目录'), P.text('e1', '证据 1', '借条原件'), P.text('e2', '证据 2', '银行转账记录'), P.text('e3', '证据 3', '微信催款聊天截图'), P.text('e4', '证据 4（可空）', '证人证言'), P.text('stamp', '印章字', '已提交'), P.accent('#2563EB')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#2563EB')
      const list = [m.s('e1'), m.s('e2'), m.s('e3'), m.s('e4')].filter((s) => s.trim())
      const n = list.length
      const W = m.P ? z.W : m.w * 0.42
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 8 : m.h * 0.16
      const rowH = m.P ? u * 8.6 : u * 7.6
      const H = u * 12 + rowH * n
      const k = m.k(0, 0.5, E.out4)
      if (k <= 0) return
      c.save()
      c.translate(0, (1 - k) * u * 5)
      m.alpha(k)
      fillRR(c, x, y - u * 2.4, W * 0.36, u * 4, [u * 1.2, u * 1.2, 0, 0], '#E9DFC6')
      paper(c, x, y, W, H, u * 1.2, { tone: ['#F7F1E1', '#EADFC4'], seed: 7 })
      icon(c, 'folder', x + u * 4.6, y + u * 5.4, u * 4, '#7A5C2E', { lw: 2.2 })
      text(c, m.s('text'), x + u * 8, y + u * 5.4, { size: m.P ? u * 4.2 : u * 3.6, weight: 900, fam: 'serif', color: '#3B2A10', align: 'left' })
      list.forEach((ev, i) => {
        const ki = m.k(0.45 + i * 0.4, 0.4, E.out3)
        if (ki <= 0) return
        const ry = y + u * 11 + rowH * i
        const rx = x + u * 3 + (1 - ki) * u * 6
        m.alpha(k * ki)
        fillRR(c, rx, ry, W - u * 6, rowH - u * 1.6, u * 0.8, '#FFFFFF')
        const tag = `证据 ${i + 1}`
        const tw = measure(c, tag, { size: u * 2.2, weight: 800 }) + u * 2
        fillRR(c, rx + u * 1.4, ry + (rowH - u * 1.6) / 2 - u * 1.6, tw, u * 3.2, u * 0.6, acc)
        text(c, tag, rx + u * 1.4 + tw / 2, ry + (rowH - u * 1.6) / 2, { size: u * 2.2, weight: 800, color: onColor(acc) })
        icon(c, 'file-text', rx + tw + u * 4.4, ry + (rowH - u * 1.6) / 2, u * 3.4, '#6B7280', { lw: 2 })
        text(c, ev, rx + tw + u * 7, ry + (rowH - u * 1.6) / 2, { size: m.P ? u * 3.2 : u * 2.8, weight: 700, color: '#1F2430', align: 'left', maxW: W - tw - u * 22 })
      })
      m.alpha(k)
      const ks = m.k(0.6 + n * 0.4, 0.25, E.in2)
      if (ks > 0) {
        const sx = x + W - u * 9
        const sy = y + u * 6
        c.save()
        c.translate(sx, sy)
        c.rotate(-0.25)
        const sc = lerp(1.8, 1, ks)
        c.scale(sc, sc)
        c.globalAlpha = m.A * k * clamp(ks) * 0.85
        strokeRR(c, -u * 6.5, -u * 2.6, u * 13, u * 5.2, u * 0.8, SEAL, u * 0.5)
        text(c, m.s('stamp'), 0, u * 0.1, { size: u * 2.8, weight: 900, fam: 'serif', color: SEAL, ls: u * 0.3 })
        c.restore()
      }
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'lw-risk',
    name: '法律风险等级',
    cat: 'law',
    sec: 5,
    build: 2.2,
    note: '一条绿 → 黄 → 红的风险刻度，三角指针从「低」滑到设定的位置（带回弹），上面写行为、下面写风险等级和后果。「这样做犯法吗 / 风险有多大」时用',
    params: [P.text('text', '行为', '帮朋友出借银行卡'), P.num('level', '风险位置（0 低 – 1 高）', 0.86, 0, 1, 0.01), P.text('text2', '后果说明', '可能构成帮助信息网络犯罪活动罪'), P.accent('#EF4444')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#EF4444')
      const W = m.P ? z.W : m.w * 0.48
      const x = m.P ? z.L : z.cx - W / 2
      const y = m.P ? z.title : m.h * 0.22
      const k = m.k(0, 0.5, E.out3)
      text(c, m.s('text'), x + W / 2, y - u * 6, { size: m.P ? u * 5 : u * 4.4, weight: 900, color: '#FFFFFF', a: k, maxW: W, shadow: HALO, blur: u, stroke: rgba(NAVY, 0.6), sw: u * 0.4 })
      const bh = u * 2.6
      const g = c.createLinearGradient(x, 0, x + W, 0)
      g.addColorStop(0, '#22C55E')
      g.addColorStop(0.5, '#FACC15')
      g.addColorStop(1, acc)
      c.save()
      c.beginPath()
      c.rect(x, y - u * 2, W * m.k(0.2, 0.6, E.io3), u * 4)
      c.clip()
      fillRR(c, x, y - bh / 2, W, bh, bh / 2, g)
      c.restore()
      const labels = ['低', '中', '高']
      labels.forEach((s, i) => text(c, s, x + W * (0.08 + i * 0.42), y + u * 3.8, { size: u * 2.6, weight: 800, color: 'rgba(255,255,255,0.85)', a: m.k(0.5, 0.4), shadow: HALO, blur: u }))
      const lv = clamp(m.n('level', 0.86))
      const kp = spring(Math.max(0, m.T - 0.7), 9, 0.4)
      const px = x + W * lv * kp
      if (m.T > 0.7) {
        c.beginPath()
        c.moveTo(px, y - bh / 2 - u * 0.4)
        c.lineTo(px - u * 1.8, y - bh / 2 - u * 3.4)
        c.lineTo(px + u * 1.8, y - bh / 2 - u * 3.4)
        c.closePath()
        c.fillStyle = '#FFFFFF'
        c.shadowColor = HALO
        c.shadowBlur = u
        c.fill()
        c.shadowBlur = 0
        c.shadowColor = 'rgba(0,0,0,0)'
      }
      const kr = m.k(1.6, 0.45, E.outBack)
      const lvText = lv >= 0.67 ? '高风险' : lv >= 0.34 ? '中风险' : '低风险'
      const col = lv >= 0.67 ? acc : lv >= 0.34 ? '#FACC15' : '#22C55E'
      if (kr > 0) {
        const ps = m.P ? u * 3.6 : u * 3.1
        const tw = measure(c, lvText, { size: ps, weight: 900 }) + u * 4
        c.save()
        c.translate(x + W / 2, y + u * 10.5)
        c.scale(clamp(kr, 0, 1.1), clamp(kr, 0, 1.1))
        fillRR(c, -tw / 2, -ps, tw, ps * 2, ps, col)
        text(c, lvText, 0, u * 0.1, { size: ps, weight: 900, color: onColor(col) })
        c.restore()
      }
      text(c, m.s('text2'), x + W / 2, y + u * 17, { size: m.P ? u * 3.4 : u * 3, weight: 700, color: '#FFFFFF', a: m.k(1.8, 0.4), maxW: W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'lw-contract',
    name: '合同条款批注',
    cat: 'law',
    sec: 6,
    build: 2.6,
    note: '一页合同的局部：上下是灰色文字行，中间那条条款用衬线体写出来，荧光笔扫过、红笔划线，页边一句红色手写批注带箭头指过去。「合同里这一条要注意」时用',
    params: [P.text('article', '条款号', '第八条  违约责任'), P.text('text', '条款原文', '乙方逾期付款的，每日按未付金额的 1% 支付违约金。'), P.text('note', '批注', '日息 1% ≈ 年化 365%，明显过高'), P.accent('#FDE047')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FDE047')
      const W = m.P ? z.W : m.w * 0.5
      const x = m.P ? z.L : z.cx - W / 2 + m.w * 0.12
      const y = m.P ? z.title - u * 9 : m.h * 0.14
      const H = m.P ? u * 44 : u * 40
      const k = m.k(0, 0.55, E.out4)
      if (k <= 0) return
      c.save()
      c.translate(0, (1 - k) * u * 5)
      m.alpha(k)
      paper(c, x, y, W, H, u * 0.8, { tone: ['#FFFFFF', '#F5F3EE'], seed: 15 })
      const R = rng(4)
      const bar = (yy: number, w: number): void => fillRR(c, x + u * 4, yy, w, u * 1.1, u * 0.55, 'rgba(40,44,54,0.16)')
      for (let i = 0; i < 3; i++) bar(y + u * 4 + i * u * 3.2, (W - u * 8) * (0.7 + R() * 0.3))
      const ty = y + u * 15
      text(c, m.s('article'), x + u * 4, ty, { size: m.P ? u * 3.4 : u * 3, weight: 900, fam: 'serif', color: '#15171C', align: 'left' })
      const cs = m.P ? u * 3.4 : u * 2.9
      richPara(c, `**${m.s('text')}**`, x + u * 4, ty + u * 5.4, { size: cs, weight: 600, fam: 'serif', color: '#20232B', hi: '#20232B', mark: rgba(acc, 0.85), markK: m.k(0.7, 0.8, E.io3), under: '#D92D20', underK: m.k(1.5, 0.5, E.io2), maxW: W - u * 8, lh: 1.7, lines: 3 })
      for (let i = 0; i < 3; i++) bar(y + H - u * 11 + i * u * 3.2, (W - u * 8) * (0.6 + R() * 0.35))
      const kn = m.k(1.9, 0.5, E.out3)
      if (kn > 0) {
        c.save()
        c.translate(x + W - u * 3, y + H - u * 15.5)
        c.rotate(-0.05)
        text(c, m.s('note'), 0, 0, { size: m.P ? u * 3.3 : u * 2.8, weight: 700, fam: 'hand', color: '#D92D20', align: 'right', a: kn, maxW: W * 0.86 })
        c.restore()
      }
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'lw-steps',
    name: '维权四步台阶',
    cat: 'law',
    sec: 6,
    build: 2.8,
    note: '四级台阶从左到右一级比一级高、依次升起，每级写一步（编号 + 动作），最高一级插着小旗。「遇到这种情况分四步维权」时用',
    params: [P.text('text', '标题', '被拖欠工资，这样维权'), P.text('s1', '第 1 步', '保留证据'), P.text('s2', '第 2 步', '协商沟通'), P.text('s3', '第 3 步', '劳动监察投诉'), P.text('s4', '第 4 步', '申请劳动仲裁'), P.accent(GOLD)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const W = m.P ? z.W : m.w * 0.56
      const x0 = z.cx - W / 2
      const base = m.P ? z.mid + u * 6 : z.low + u * 2
      const sw = W / 4
      const sh = m.P ? u * 7.5 : u * 6.5
      text(c, m.s('text'), z.cx, base - sh * 4 - u * 9, { size: m.P ? u * 5 : u * 4.3, weight: 900, fam: 'serif', color: '#FFFFFF', a: m.k(0, 0.45), maxW: z.W, shadow: HALO, blur: u, stroke: rgba(NAVY, 0.7), sw: u * 0.45 })
      for (let i = 0; i < 4; i++) {
        const k = m.k(0.35 + i * 0.4, 0.5, E.outBack)
        if (k <= 0) continue
        const h = sh * (i + 1)
        const x = x0 + sw * i
        const top = base - h * clamp(k, 0, 1.05)
        const col = mixNavy(i)
        fillRR(c, x + u * 0.3, top, sw - u * 0.6, base - top, [u * 1, u * 1, 0, 0], lin(c, 0, top, 0, base, [col, shade(col, -0.35)]))
        fillRR(c, x + u * 0.3, top, sw - u * 0.6, u * 0.7, [u * 1, u * 1, 0, 0], acc)
        text(c, `0${i + 1}`, x + sw / 2, top + u * 3.4, { size: u * 3, weight: 900, fam: 'num', color: acc })
        text(c, m.s(`s${i + 1}`), x + sw / 2, top - u * 2.6, { size: m.P ? u * 2.8 : u * 2.5, weight: 800, color: '#FFFFFF', maxW: sw - u * 0.6, a: m.k(0.55 + i * 0.4, 0.4), shadow: HALO, blur: u })
      }
      const kf = m.k(2.1, 0.45, E.outBack)
      if (kf > 0) {
        const fx = x0 + sw * 3.5
        const fy = base - sh * 4 - u * 5.5
        line(c, fx, fy + u * 4.8, fx, fy - u * 3, '#FFFFFF', u * 0.35)
        c.beginPath()
        c.moveTo(fx, fy - u * 3)
        const wave = Math.sin(m.t * 6) * u * 0.6
        c.quadraticCurveTo(fx + u * 2.5, fy - u * 2.4 + wave, fx + u * 5 * kf, fy - u * 1.6)
        c.lineTo(fx, fy - u * 0.2)
        c.closePath()
        c.fillStyle = SEAL
        c.fill()
      }
    }
  }),

  motion({
    id: 'lw-term',
    name: '法律名词释义',
    cat: 'law',
    sec: 6,
    build: 2.2,
    note: '词典词条样式：藏青卡片 + 双金线边框，大号衬线体词条、拼音、「法律术语」方括号标签，分隔线下释义逐行出现，最后一行灰色例句。解释专业名词时用',
    params: [P.text('term', '词条', '善意取得'), P.text('pinyin', '拼音 / 英文', 'shàn yì qǔ dé'), P.text('tag', '标签', '法律术语'), P.text('text', '释义', '无处分权人将财产转让给第三人，第三人出于善意、支付合理对价并已交付或登记的，取得该财产的所有权。'), P.text('example', '例句（可空）', '例：在二手平台以正常价格买到他人寄存的手机'), P.accent(GOLD)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const W = m.P ? z.W : m.w * 0.42
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 9 : m.h * 0.13
      const ds = m.P ? u * 3.2 : u * 2.7
      const lines = Math.min(5, richLineCount(c, m.s('text'), { size: ds, weight: 500, fam: 'serif', maxW: W - u * 8 }))
      const H = u * 22 + lines * ds * 1.6 + (m.s('example') ? u * 6 : 0)
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      fillRR(c, x, y, W, H, u * 0.8, rgba(NAVY, 0.94))
      strokeRR(c, x + u * 1, y + u * 1, W - u * 2, H - u * 2, u * 0.4, rgba(acc, 0.9), Math.max(1, u * 0.16))
      strokeRR(c, x + u * 1.6, y + u * 1.6, W - u * 3.2, H - u * 3.2, u * 0.3, rgba(acc, 0.45), Math.max(1, u * 0.1))
      const ts = m.P ? u * 7 : u * 6
      const kt = m.k(0.2, 0.5, E.out3)
      const tw = text(c, m.s('term'), x + u * 4, y + u * 7.5, { size: ts, weight: 900, fam: 'serif', color: '#FFFFFF', align: 'left', a: kt, maxW: W - u * 22 })
      const tag = `【${m.s('tag')}】`
      text(c, tag, x + u * 5 + tw, y + u * 8.2, { size: u * 2.6, weight: 700, fam: 'serif', color: acc, align: 'left', a: m.k(0.4, 0.4) })
      text(c, m.s('pinyin'), x + u * 4, y + u * 12.6, { size: u * 2.5, weight: 400, fam: 'en', italic: true, color: 'rgba(230,220,190,0.8)', align: 'left', a: m.k(0.45, 0.4) })
      line(c, x + u * 4, y + u * 15.6, x + u * 4 + (W - u * 8) * m.k(0.55, 0.5, E.io2), y + u * 15.6, rgba(acc, 0.6), Math.max(1, u * 0.14))
      const h = richPara(c, m.s('text'), x + u * 4, y + u * 19.4, { size: ds, weight: 500, fam: 'serif', color: 'rgba(240,242,246,0.95)', hi: acc, maxW: W - u * 8, lh: 1.6, lines: 5, reveal: m.k(0.7, 1.1, E.lin) })
      if (m.s('example')) text(c, m.s('example'), x + u * 4, y + u * 19.4 + h + u * 1.6, { size: ds * 0.86, weight: 500, fam: 'serif', color: 'rgba(200,206,218,0.7)', align: 'left', maxW: W - u * 8, a: m.k(1.9, 0.4) })
      m.alpha(1)
    }
  }),

  motion({
    id: 'lw-sentence',
    name: '刑期区间',
    cat: 'law',
    sec: 5.5,
    build: 2.4,
    note: '一条 0–N 年的刻度尺，罪名在上方，量刑区间的方括号从中间向两边张开到「最低–最高」，两端标年数，下面一行情节说明。讲「会判几年」时用',
    params: [P.text('text', '罪名', '诈骗罪（数额巨大）'), P.num('min', '最低（年）', 3, 0, 30, 0.5), P.num('max', '最高（年）', 10, 0, 30, 0.5), P.num('axis', '刻度尺总长（年）', 15, 3, 30, 1), P.text('text2', '说明', '并处罚金；情节特别严重的，十年以上'), P.accent(SEAL)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', SEAL)
      const W = m.P ? z.W : m.w * 0.56
      const x = z.cx - W / 2
      const y = m.P ? z.title + u * 4 : m.h * 0.3
      const sMax = Math.max(1, m.n('axis', 15))
      const lo = clamp(m.n('min', 3), 0, sMax)
      const hi = clamp(m.n('max', 10), lo, sMax)
      const X = (v: number): number => x + (v / sMax) * W
      const k0 = m.k(0, 0.45)
      text(c, m.s('text'), z.cx, y - u * 17, { size: m.P ? u * 5 : u * 4.4, weight: 900, fam: 'serif', color: '#FFFFFF', a: k0, maxW: z.W, shadow: HALO, blur: u, stroke: rgba(NAVY, 0.6), sw: u * 0.4 })
      const kr = m.k(0.2, 0.6, E.io3)
      line(c, x, y, x + W * kr, y, 'rgba(255,255,255,0.85)', u * 0.35)
      for (let v = 0; v <= sMax; v++) {
        if (v / sMax > kr) break
        const major = v % 5 === 0 || v === sMax
        line(c, X(v), y, X(v), y + (major ? u * 2.4 : u * 1.2), 'rgba(255,255,255,0.8)', Math.max(1, u * 0.2))
        if (major) text(c, `${v}`, X(v), y + u * 4.4, { size: u * 2.3, weight: 700, fam: 'num', color: 'rgba(255,255,255,0.8)', shadow: HALO, blur: u * 0.6 })
      }
      const kb = m.k(0.8, 0.8, E.out4)
      if (kb > 0) {
        const mid = (lo + hi) / 2
        const a = X(lerp(mid, lo, kb))
        const b = X(lerp(mid, hi, kb))
        fillRR(c, a, y - u * 1.4, b - a, u * 2.8, u * 0.4, rgba(acc, 0.85))
        line(c, a, y - u * 5, a, y + u * 1.4, acc, u * 0.5)
        line(c, b, y - u * 5, b, y + u * 1.4, acc, u * 0.5)
        line(c, a, y - u * 5, a + u * 1.6, y - u * 5, acc, u * 0.5)
        line(c, b, y - u * 5, b - u * 1.6, y - u * 5, acc, u * 0.5)
        const kv = m.k(1.4, 0.4, E.outBack)
        text(c, `${fmtYears(lo)}`, a, y - u * 7.5, { size: m.P ? u * 4 : u * 3.4, weight: 900, color: '#FFFFFF', a: clamp(kv), shadow: HALO, blur: u })
        text(c, `${fmtYears(hi)}`, b, y - u * 7.5, { size: m.P ? u * 4 : u * 3.4, weight: 900, color: '#FFFFFF', a: clamp(kv), shadow: HALO, blur: u })
      }
      text(c, m.s('text2'), z.cx, y + u * 10, { size: m.P ? u * 3.3 : u * 2.9, weight: 700, color: 'rgba(255,255,255,0.9)', a: m.k(1.7, 0.4), maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'lw-compensation',
    name: '赔偿金计算',
    cat: 'law',
    sec: 6,
    build: 3,
    note: '把赔偿怎么算写成公式：三个数值方块依次出现，× 号弹出，最后「=」后面的结果方块发光、数字滚动到结果。经济补偿 / 违约金 / 赔偿标准讲解用（结果自己算好填进去）',
    params: [
      P.text('text', '标题', '违法解除劳动合同赔偿金'),
      P.text('l1', '项 1 名称', '月工资'),
      P.text('v1', '项 1 数值', '¥8,000'),
      P.text('l2', '项 2 名称', '工作年限'),
      P.text('v2', '项 2 数值', '5 年'),
      P.text('l3', '项 3 名称', '倍数'),
      P.text('v3', '项 3 数值', '2 倍'),
      P.text('lr', '结果名称', '赔偿金'),
      P.text('vr', '结果数值', '¥80,000'),
      P.accent(GOLD)
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const bw = m.P ? (z.W - u * 8) / 3 : u * 22
      const bh = m.P ? u * 13 : u * 12
      const ops = m.P ? u * 4 : u * 5
      const rowW = bw * 3 + ops * 2
      const x0 = z.cx - rowW / 2
      const y = m.P ? z.title + u * 2 : m.h * 0.3
      text(c, m.s('text'), z.cx, y - u * 5, { size: m.P ? u * 4.6 : u * 4, weight: 900, fam: 'serif', color: '#FFFFFF', a: m.k(0, 0.45), maxW: z.W, shadow: HALO, blur: u, stroke: rgba(NAVY, 0.6), sw: u * 0.4 })
      const box = (bx: number, by: number, label: string, value: string, k: number, hot: boolean, w = bw): void => {
        if (k <= 0) return
        c.save()
        c.translate(bx + w / 2, by + bh / 2)
        c.scale(clamp(k, 0, 1.1), clamp(k, 0, 1.1))
        c.translate(-(bx + w / 2), -(by + bh / 2))
        if (hot) {
          c.shadowColor = rgba(acc, 0.6)
          c.shadowBlur = u * 4
          fillRR(c, bx, by, w, bh, u * 1.4, lin(c, bx, by, bx, by + bh, [shade(acc, 0.15), shade(acc, -0.2)]))
          c.shadowBlur = 0
          c.shadowColor = 'rgba(0,0,0,0)'
        } else glass(c, bx, by, w, bh, u * 1.4, { a: 0.88, tint: NAVY })
        const fg = hot ? onColor(acc) : '#FFFFFF'
        text(c, label, bx + w / 2, by + bh * 0.3, { size: u * 2.5, weight: 600, color: hot ? fg : 'rgba(225,230,240,0.75)', maxW: w - u * 2 })
        text(c, value, bx + w / 2, by + bh * 0.66, { size: Math.min(u * 4.6, w * 0.2), weight: 900, fam: 'num', color: fg, maxW: w - u * 2 })
        c.restore()
      }
      for (let i = 0; i < 3; i++) {
        const bx = x0 + i * (bw + ops)
        box(bx, y, m.s(`l${i + 1}`), m.s(`v${i + 1}`), m.k(0.35 + i * 0.45, 0.45, E.outBack), false)
        if (i < 2) {
          const ko = m.k(0.55 + i * 0.45, 0.3, E.outBack)
          text(c, '×', bx + bw + ops / 2, y + bh / 2, { size: u * 4.6 * clamp(ko, 0, 1.1), weight: 900, color: acc, shadow: HALO, blur: u })
        }
      }
      const ry = m.P ? y + bh + u * 9 : y + bh + u * 8
      const ke = m.k(1.75, 0.3, E.outBack)
      text(c, '=', z.cx, ry - u * 4.2, { size: u * 5 * clamp(ke, 0, 1.1), weight: 900, color: acc, shadow: HALO, blur: u })
      const kr = m.k(1.95, 0.5, E.outBack)
      const rw = Math.min(z.W, bw * 1.8)
      const kn = m.k(2.0, 0.9, E.out3)
      box(z.cx - rw / 2, ry, m.s('lr'), countUp(m.s('vr'), kn), kr, true, rw)
    }
  }),

  motion({
    id: 'lw-qa',
    name: '法律咨询问答',
    cat: 'law',
    sec: 7,
    build: 3,
    note: '一问一答：藏青圆章「问」带出问题卡，金色圆章「答」带出回答卡（回答逐行浮现，**词** 标重点），两枚圆章之间一根细线连起来。粉丝提问解答用',
    params: [P.text('q', '问题', '试用期被辞退，公司需要赔偿吗？'), P.text('a', '回答（**词** 标重点）', '如果公司**不能证明你不符合录用条件**，属于违法解除，需支付**两倍经济补偿**作为赔偿金。'), P.accent(GOLD)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const W = m.P ? z.W : m.w * 0.44
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 9 : m.h * 0.15
      const R = m.P ? u * 3.4 : u * 3
      const qs = m.P ? u * 3.8 : u * 3.2
      const as = m.P ? u * 3.3 : u * 2.8
      const qH = u * 6 + qs * 1.4
      const aLines = Math.min(5, richLineCount(c, m.s('a'), { size: as, weight: 600, maxW: W - R * 2 - u * 7 }))
      const aH = u * 5 + aLines * as * 1.55
      const badge = (bx: number, by: number, ch: string, col: string, k: number): void => {
        if (k <= 0) return
        c.save()
        c.translate(bx, by)
        c.scale(clamp(k, 0, 1.1), clamp(k, 0, 1.1))
        dot(c, 0, 0, R, col)
        c.strokeStyle = rgba('#FFFFFF', 0.6)
        c.lineWidth = u * 0.25
        c.beginPath()
        c.arc(0, 0, R * 0.82, 0, TAU)
        c.stroke()
        text(c, ch, 0, R * 0.05, { size: R * 1.05, weight: 900, fam: 'serif', color: onColor(col) })
        c.restore()
      }
      const k1 = m.k(0, 0.45, E.outBack)
      const k2 = m.k(1.0, 0.45, E.outBack)
      const bx = x + R
      const ay = y + qH + u * 3
      const kl = m.k(0.6, 0.5, E.io2)
      line(c, bx, y + R * 2, bx, y + R * 2 + (ay - y - R * 2) * kl, rgba(acc, 0.7), u * 0.3)
      badge(bx, y + R, '问', '#2B4A8A', k1)
      badge(bx, ay + R, '答', acc, k2)
      const cx0 = x + R * 2 + u * 2
      const cw = W - R * 2 - u * 2
      const kq = m.k(0.15, 0.45, E.out3)
      if (kq > 0) {
        m.alpha(kq)
        glass(c, cx0, y, cw, qH, u * 1.4, { a: 0.88, tint: NAVY })
        text(c, m.s('q'), cx0 + u * 2.6, y + qH / 2, { size: qs, weight: 800, color: '#FFFFFF', align: 'left', maxW: cw - u * 5 })
        m.alpha(1)
      }
      const ka = m.k(1.15, 0.45, E.out3)
      if (ka > 0) {
        m.alpha(ka)
        paper(c, cx0, ay, cw, aH, u * 1.4, { tone: ['#FFFBF0', '#F4ECD8'], seed: 13 })
        richPara(c, m.s('a'), cx0 + u * 2.6, ay + u * 2.5 + as * 0.55, { size: as, weight: 600, color: '#22252E', hi: '#9A2A1E', under: rgba(SEAL, 0.7), underK: m.k(2.4, 0.5), maxW: cw - u * 5, lh: 1.55, lines: 5, reveal: m.k(1.3, 1.1, E.lin) })
        m.alpha(1)
      }
    }
  }),

  motion({
    id: 'lw-disclaimer',
    name: '普法免责声明',
    cat: 'law',
    sec: 8,
    build: 0.8,
    note: '一条细长的半透明声明条（竖屏贴在顶部、横屏贴在底部）：信息图标 + 小字声明，文字太长时自动缓慢滚动。普法 / 案例类视频全程挂着用',
    params: [P.text('text', '声明', '本视频为普法科普，案例已做化名处理，不构成法律意见；具体问题请咨询执业律师'), P.accent('#93C5FD')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#93C5FD')
      const ts = m.P ? u * 2.3 : u * 1.9
      const H = ts * 2.1
      const y = m.P ? m.h * 0.122 : m.h * 0.94 - H
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      fillRR(c, z.L, y, z.W, H, H / 2, 'rgba(8,10,16,0.55)')
      icon(c, 'info-circle', z.L + H * 0.62, y + H / 2, ts * 1.2, acc, { lw: 2.2 })
      const tx = z.L + H * 1.2
      const room = z.W - H * 1.6
      const s = m.s('text')
      const tw = measure(c, s, { size: ts, weight: 500 })
      c.save()
      c.beginPath()
      c.rect(tx, y, room, H)
      c.clip()
      if (tw <= room) text(c, s, tx, y + H / 2, { size: ts, weight: 500, color: 'rgba(235,240,248,0.88)', align: 'left' })
      else {
        const gap = u * 12
        const off = ((m.t * u * 6) % (tw + gap))
        text(c, s, tx - off, y + H / 2, { size: ts, weight: 500, color: 'rgba(235,240,248,0.88)', align: 'left' })
        text(c, s, tx - off + tw + gap, y + H / 2, { size: ts, weight: 500, color: 'rgba(235,240,248,0.88)', align: 'left' })
      }
      c.restore()
      m.alpha(1)
    }
  }),

  motion({
    id: 'lw-notice',
    name: '公告文书',
    cat: 'law',
    sec: 6.5,
    build: 2.6,
    note: '正式公告版式：白纸上方一粗一细两道红线，红色衬线大字「公 告」，正文逐行出现，右下落款（单位 + 日期）旁盖一枚红色圆章。讲法院公告 / 通知 / 声明原文时用',
    params: [P.text('text', '标题', '公 告'), P.text('body', '正文', '本院受理原告某某公司与被告某某买卖合同纠纷一案，因被告下落不明，现依法向你公告送达起诉状副本及开庭传票。'), P.text('org', '落款单位', '某某区人民法院'), P.text('date', '日期', '二〇二四年九月十八日'), P.accent(SEAL)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', SEAL)
      const W = m.P ? z.W * 0.9 : m.w * 0.38
      const x = m.P ? z.cx - W / 2 : z.R - W
      const y = m.P ? z.title - u * 10 : m.h * 0.1
      const bs = W * 0.046
      const lines = Math.min(7, richLineCount(c, m.s('body'), { size: bs, weight: 500, fam: 'serif', maxW: W * 0.84 }))
      const H = W * 0.36 + lines * bs * 1.75 + W * 0.3
      const k = m.k(0, 0.55, E.out4)
      if (k <= 0) return
      c.save()
      c.translate(0, (1 - k) * u * 5)
      m.alpha(k)
      paper(c, x, y, W, H, u * 0.5, { tone: ['#FFFFFF', '#F7F4EE'], seed: 19 })
      const kr = m.k(0.2, 0.5, E.io2)
      fillRR(c, x + W * 0.08, y + W * 0.06, W * 0.84 * kr, W * 0.012, 0, acc)
      fillRR(c, x + W * 0.08, y + W * 0.085, W * 0.84 * kr, W * 0.004, 0, acc)
      text(c, m.s('text'), x + W / 2, y + W * 0.19, { size: W * 0.1, weight: 900, fam: 'serif', color: acc, a: m.k(0.3, 0.4) })
      const by = y + W * 0.32
      richPara(c, m.s('body'), x + W * 0.08, by, { size: bs, weight: 500, fam: 'serif', color: '#22252E', hi: '#22252E', maxW: W * 0.84, lh: 1.75, lines: 7, reveal: m.k(0.6, 1.2, E.lin) })
      const sy = by + lines * bs * 1.75 + W * 0.08
      const ks = m.k(1.9, 0.4)
      text(c, m.s('org'), x + W * 0.92, sy, { size: bs, weight: 600, fam: 'serif', color: '#22252E', align: 'right', a: ks })
      text(c, m.s('date'), x + W * 0.92, sy + bs * 1.8, { size: bs, weight: 500, fam: 'serif', color: '#22252E', align: 'right', a: ks })
      const kst = m.k(2.25, 0.22, E.in2)
      if (kst > 0) {
        const r = W * 0.12
        c.save()
        c.translate(x + W * 0.8, sy + bs * 0.9)
        c.rotate(0.18)
        c.scale(lerp(1.6, 1, kst), lerp(1.6, 1, kst))
        c.globalAlpha = m.A * k * clamp(kst) * 0.82
        c.strokeStyle = acc
        c.lineWidth = r * 0.07
        c.beginPath()
        c.arc(0, 0, r, 0, TAU)
        c.stroke()
        arcText(c, m.s('org'), 0, 0, r * 0.72, -Math.PI * 1.12, Math.PI * 0.12, { size: r * 0.2, weight: 800, fam: 'serif', color: acc })
        star(c, 0, 0, r * 0.28, r * 0.11)
        c.fillStyle = acc
        c.fill()
        c.restore()
      }
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'lw-chain',
    name: '证据链闭合',
    cat: 'law',
    sec: 6,
    build: 3,
    note: '三个证据方块排成一排（竖屏竖排），中间的锁链环一节节滑过去扣上，每扣上一节闪一下，最后亮起「证据链完整」横幅。讲「证据要能互相印证」时用',
    params: [P.text('e1', '证据 1', '借条'), P.text('i1', '图标 1', 'file-text'), P.text('e2', '证据 2', '转账记录'), P.text('i2', '图标 2', 'credit-card'), P.text('e3', '证据 3', '聊天记录'), P.text('i3', '图标 3', 'message-dots'), P.text('text', '结论', '证据链完整，事实清楚'), P.accent(GOLD)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const vert = m.P
      const bs = vert ? u * 15 : u * 14
      const gap = vert ? u * 9 : u * 12
      const total = bs * 3 + gap * 2
      const x0 = vert ? z.cx - bs / 2 : z.cx - total / 2
      const y0 = vert ? z.title - u * 10 : z.mid - bs / 2 - u * 4
      const pos = (i: number): [number, number] => (vert ? [x0, y0 + i * (bs + gap)] : [x0 + i * (bs + gap), y0])
      for (let i = 0; i < 3; i++) {
        const [bx, by] = pos(i)
        const k = m.k(0.2 + i * 0.25, 0.45, E.outBack)
        if (k <= 0) continue
        c.save()
        c.translate(bx + bs / 2, by + bs / 2)
        c.scale(clamp(k, 0, 1.1), clamp(k, 0, 1.1))
        glass(c, -bs / 2, -bs / 2, bs, bs, u * 2, { a: 0.9, tint: NAVY })
        icon(c, m.s(`i${i + 1}`, 'file-text'), 0, -bs * 0.1, bs * 0.4, '#FFFFFF', { lw: 1.8 })
        text(c, m.s(`e${i + 1}`), 0, bs * 0.3, { size: Math.min(u * 3, bs * 0.17), weight: 800, color: '#FFFFFF', maxW: bs - u * 2 })
        c.restore()
      }
      for (let i = 0; i < 2; i++) {
        const [ax, ay] = pos(i)
        const kc = m.k(1.1 + i * 0.5, 0.4, E.io3)
        if (kc <= 0) continue
        const cx = vert ? ax + bs / 2 : ax + bs + gap / 2
        const cy = vert ? ay + bs + gap / 2 : ay + bs / 2
        const lw = u * 0.9
        const rl = gap * 0.42
        c.save()
        c.translate(cx, cy)
        if (vert) c.rotate(Math.PI / 2)
        c.strokeStyle = acc
        c.lineWidth = lw
        const off = (1 - kc) * gap * 0.5
        for (const sgn of [-1, 1]) {
          c.beginPath()
          c.ellipse(sgn * (rl * 0.42 + off), 0, rl * 0.62, rl * 0.36, 0, 0, TAU)
          c.stroke()
        }
        c.restore()
        const fl = clamp(1 - Math.abs(m.T - (1.5 + i * 0.5)) / 0.18)
        if (fl > 0) glow(c, cx, cy, gap * 0.8, acc, fl * 0.7)
      }
      const kb = m.k(2.3, 0.5, E.outBack)
      if (kb > 0) {
        const s = m.s('text')
        const ts = m.P ? u * 3.8 : u * 3.3
        const tw = measure(c, s, { size: ts, weight: 900 }) + u * 9
        const by = vert ? y0 + total + u * 6 : y0 + bs + u * 8
        c.save()
        c.translate(z.cx, by)
        c.scale(clamp(kb, 0, 1.1), clamp(kb, 0, 1.1))
        fillRR(c, -tw / 2, -ts * 1.05, tw, ts * 2.1, ts * 0.3, acc)
        icon(c, 'link', -tw / 2 + u * 3.4, 0, ts * 1.1, onColor(acc), { lw: 2.4 })
        text(c, s, u * 1.6, u * 0.1, { size: ts, weight: 900, color: onColor(acc) })
        c.restore()
      }
    }
  }),

  motion({
    id: 'lw-redline',
    name: '法律红线',
    cat: 'law',
    sec: 6,
    build: 2.8,
    note: '一条红线从左到右划开画面，左端「法律红线」标签：线上方绿色「可以做」的事浮上来，线下方红色「不能碰」的事沉下去。讲合法与违法的边界时用',
    params: [P.text('tag', '线上标签', '法律红线'), P.text('ok1', '可以 1', '正当防卫'), P.text('ok2', '可以 2', '保留证据报警'), P.text('no1', '不能 1', '私自扣押他人'), P.text('no2', '不能 2', '以暴制暴'), P.accent('#EF4444'), P.color('okColor', '可以做的颜色', '#22C55E')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#EF4444')
      const okC = m.col('okColor', '#22C55E')
      const y = m.P ? z.mid - u * 6 : z.mid
      const kl = m.k(0, 0.7, E.io3)
      c.shadowColor = rgba(acc, 0.7)
      c.shadowBlur = u * 2
      fillRR(c, z.L, y - u * 0.5, z.W * kl, u * 1, u * 0.5, acc)
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      const tag = m.s('tag')
      const kt = m.k(0.5, 0.4, E.outBack)
      if (kt > 0) {
        const ts = m.P ? u * 3 : u * 2.6
        const tw = measure(c, tag, { size: ts, weight: 900 }) + u * 6
        fillRR(c, z.L, y - ts, tw * clamp(kt), ts * 2, ts * 0.3, acc)
        if (kt > 0.7) {
          icon(c, 'alert-octagon', z.L + u * 2.6, y, ts * 1.1, '#FFFFFF', { lw: 2.4 })
          text(c, tag, z.L + u * 4.6, y + u * 0.1, { size: ts, weight: 900, color: '#FFFFFF', align: 'left' })
        }
      }
      const items: Array<[string, boolean, number]> = [
        [m.s('ok1'), true, 0],
        [m.s('ok2'), true, 1],
        [m.s('no1'), false, 0],
        [m.s('no2'), false, 1]
      ]
      const colW = z.W / 2
      items.forEach(([s, ok, j], idx) => {
        if (!s) return
        const k = m.k(0.9 + idx * 0.3, 0.6, E.out3)
        if (k <= 0) return
        const ix = z.L + colW * j + colW / 2
        const iy = ok ? y - u * (9 + j * 0) - (1 - 0) * u * 0 : y + u * 9
        const dy = ok ? -(1 - k) * u * -6 : (1 - k) * -u * 6
        const col = ok ? okC : acc
        const fs = m.P ? u * 3.8 : u * 3.3
        const tw = measure(c, s, { size: fs, weight: 800 }) + fs * 3.4
        m.alpha(k)
        fillRR(c, ix - tw / 2, iy + dy - fs * 1.1, tw, fs * 2.2, fs * 1.1, rgba(col, 0.2))
        c.strokeStyle = rgba(col, 0.9)
        c.lineWidth = u * 0.25
        c.beginPath()
        c.roundRect(ix - tw / 2, iy + dy - fs * 1.1, tw, fs * 2.2, fs * 1.1)
        c.stroke()
        if (ok) check(c, ix - tw / 2 + fs * 1.3, iy + dy, fs * 1.1, 1, col, u * 0.6)
        else cross(c, ix - tw / 2 + fs * 1.3, iy + dy, fs * 1.0, 1, col, u * 0.6)
        text(c, s, ix + fs * 0.8, iy + dy + u * 0.1, { size: fs, weight: 800, color: '#FFFFFF', maxW: tw - fs * 3, shadow: HALO, blur: u })
        m.alpha(1)
      })
    }
  }),

  motion({
    id: 'lw-flow',
    name: '诉讼流程图',
    cat: 'law',
    sec: 7,
    build: 3.2,
    note: '五个节点的流程（起诉 → 立案 → 开庭 → 判决 → 执行）：横屏一排、竖屏之字形排布，箭头一段段画过去，「当前」那一步外圈呼吸闪烁。讲办事流程 / 走到哪一步了时用',
    params: [P.text('text', '标题', '民事诉讼怎么走'), P.text('list', '步骤（/ 分隔）', '起诉/立案/开庭/判决/执行'), P.num('cur', '当前第几步', 3, 1, 8, 1), P.accent(GOLD)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const steps = m.s('list').split(/[/／,，、|]+/).map((s) => s.trim()).filter(Boolean).slice(0, 8)
      const n = steps.length
      if (!n) return
      const cur = Math.round(clamp(m.n('cur', 3), 1, n)) - 1
      const R = m.P ? u * 4.6 : u * 4
      const pts: Array<[number, number]> = []
      if (m.P) {
        const top = z.title - u * 2
        const gap = Math.min(u * 11, (m.h * 0.36) / Math.max(1, n - 1))
        for (let i = 0; i < n; i++) pts.push([z.cx + (i % 2 ? 1 : -1) * z.W * 0.22, top + gap * i])
      } else {
        const W = Math.min(z.W, n * u * 24)
        for (let i = 0; i < n; i++) pts.push([z.cx - W / 2 + (W * (i + 0.5)) / n, m.h * 0.72])
      }
      text(c, m.s('text'), z.cx, m.P ? pts[0][1] - u * 9 : pts[0][1] - u * 11, { size: m.P ? u * 4.8 : u * 4.2, weight: 900, fam: 'serif', color: '#FFFFFF', a: m.k(0, 0.45), maxW: z.W, shadow: HALO, blur: u, stroke: rgba(NAVY, 0.6), sw: u * 0.4 })
      for (let i = 0; i < n - 1; i++) {
        const ka = m.k(0.6 + i * 0.45, 0.4, E.io2)
        if (ka <= 0) continue
        const [x0, y0] = pts[i]
        const [x1, y1] = pts[i + 1]
        const d = Math.hypot(x1 - x0, y1 - y0) || 1
        const ux = (x1 - x0) / d
        const uy = (y1 - y0) / d
        const sx = x0 + ux * (R + u * 1.2)
        const sy = y0 + uy * (R + u * 1.2)
        const ex = x1 - ux * (R + u * 1.6)
        const ey = y1 - uy * (R + u * 1.6)
        const tx = lerp(sx, ex, ka)
        const ty = lerp(sy, ey, ka)
        line(c, sx, sy, tx, ty, i < cur ? acc : 'rgba(255,255,255,0.6)', u * 0.45)
        if (ka >= 1) {
          const ang = Math.atan2(uy, ux)
          c.save()
          c.translate(ex, ey)
          c.rotate(ang)
          c.beginPath()
          c.moveTo(u * 0.4, 0)
          c.lineTo(-u * 1.6, -u * 1.2)
          c.lineTo(-u * 1.6, u * 1.2)
          c.closePath()
          c.fillStyle = i < cur ? acc : 'rgba(255,255,255,0.75)'
          c.fill()
          c.restore()
        }
      }
      pts.forEach(([x, y], i) => {
        const k = m.k(0.35 + i * 0.45, 0.4, E.outBack)
        if (k <= 0) return
        const done = i < cur
        const on = i === cur
        if (on) {
          const br = 1 + 0.12 * (0.5 + 0.5 * Math.sin(m.t * 5))
          dot(c, x, y, R * 1.45 * br, rgba(acc, 0.25))
        }
        dot(c, x, y, R * clamp(k, 0, 1.1), on || done ? acc : 'rgba(20,33,61,0.9)')
        c.strokeStyle = on || done ? '#FFFFFF' : rgba(acc, 0.8)
        c.lineWidth = u * 0.3
        c.beginPath()
        c.arc(x, y, R * clamp(k, 0, 1.1), 0, TAU)
        c.stroke()
        text(c, String(i + 1), x, y + u * 0.15, { size: R * 0.95, weight: 900, fam: 'num', color: on || done ? onColor(acc) : '#FFFFFF', a: clamp(k) })
        const lx = m.P ? x + (i % 2 ? -1 : 1) * (R + u * 2) : x
        const ly = m.P ? y : y + R + u * 3.4
        text(c, steps[i], lx, ly, { size: m.P ? u * 3.6 : u * 3, weight: on ? 900 : 700, color: on ? acc : '#FFFFFF', align: m.P ? (i % 2 ? 'right' : 'left') : 'center', a: clamp(k), shadow: HALO, blur: u })
      })
    }
  }),

  motion({
    id: 'lw-case-card',
    name: '典型案例卡',
    cat: 'law',
    sec: 6,
    build: 2.4,
    note: '案例卡片：等宽字体的案号像打印机一样逐字打出来，下面案件名称和法院 / 日期，右上角斜盖一枚「典型案例」印章。讲真实判例 / 指导案例时用',
    params: [P.text('case', '案号', '（2023）沪 01 民终 4567 号'), P.text('text', '案件名称', '外卖骑手与平台劳动关系确认纠纷'), P.text('court', '法院 · 日期', '上海市第一中级人民法院 · 2023-11-08'), P.text('stamp', '印章字', '典型案例'), P.accent(SEAL)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', SEAL)
      const W = m.P ? z.W : m.w * 0.44
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 7 : m.h * 0.2
      const H = m.P ? u * 26 : u * 23
      const k = m.k(0, 0.5, E.out3)
      if (k <= 0) return
      m.alpha(k)
      glass(c, x, y + (1 - k) * u * 3, W, H, u * 1.6, { a: 0.9, tint: NAVY })
      fillRR(c, x, y + u * 2, u * 0.7, H - u * 4, u * 0.35, GOLD)
      const cs = m.P ? u * 3.2 : u * 2.8
      const kc = m.k(0.3, 1.0, E.lin)
      const full = Array.from(m.s('case'))
      const shown = full.slice(0, Math.round(full.length * kc)).join('')
      const cw = text(c, shown, x + u * 4, y + u * 5.5, { size: cs, weight: 700, fam: 'mono', color: rgba(GOLD, 1), align: 'left', maxW: W - u * 22 })
      if (kc < 1 || Math.floor(m.t * 2) % 2 === 0) fillRR(c, x + u * 4.4 + cw, y + u * 5.5 - cs * 0.55, cs * 0.5, cs * 1.1, 0, rgba(GOLD, 0.8))
      richPara(c, m.s('text'), x + u * 4, y + u * 12, { size: m.P ? u * 4.4 : u * 3.8, weight: 900, color: '#FFFFFF', hi: GOLD, maxW: W - u * 8, lines: 2, lh: 1.3, reveal: m.k(1.1, 0.5, E.lin) })
      text(c, m.s('court'), x + u * 4, y + H - u * 3.4, { size: u * 2.3, weight: 500, color: 'rgba(220,226,238,0.7)', align: 'left', maxW: W - u * 26, a: m.k(1.4, 0.4) })
      const ks = m.k(1.5, 0.22, E.in2)
      if (ks > 0) {
        c.save()
        c.translate(x + W - u * 10, y + H - u * 5.5)
        c.rotate(-0.12)
        c.scale(lerp(1.8, 1, ks), lerp(1.8, 1, ks))
        c.globalAlpha = m.A * k * clamp(ks) * 0.9
        strokeRR(c, -u * 7, -u * 2.8, u * 14, u * 5.6, u * 0.6, acc, u * 0.55)
        strokeRR(c, -u * 6.2, -u * 2.0, u * 12.4, u * 4.0, u * 0.4, acc, u * 0.18)
        text(c, m.s('stamp'), 0, u * 0.1, { size: u * 2.7, weight: 900, fam: 'serif', color: acc, ls: u * 0.25 })
        c.restore()
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'lw-typewriter',
    name: '法条逐字打出',
    cat: 'law',
    sec: 7,
    build: 4,
    note: '屏幕中央一段法条原文用衬线体逐字打出（带闪烁光标），上方「— 第 X 条 —」金色条号两边拉出细线，下方小字法律名称，打完那一刻下划线亮一下。郑重宣读条文时用',
    params: [P.text('article', '条号', '第二百三十二条'), P.text('text', '条文', '故意杀人的，处死刑、无期徒刑或者十年以上有期徒刑；情节较轻的，处三年以上十年以下有期徒刑。'), P.text('law', '法律名称', '《中华人民共和国刑法》'), P.accent(GOLD)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const W = m.P ? z.W : m.w * 0.62
      const y = m.P ? z.title - u * 2 : m.h * 0.3
      const ts = m.P ? u * 4.6 : u * 4
      const ka = m.k(0, 0.6, E.out3)
      const art = m.s('article')
      const aw = measure(c, art, { size: u * 3.2, weight: 800, fam: 'serif' })
      text(c, art, z.cx, y - u * 7, { size: u * 3.2, weight: 800, fam: 'serif', color: acc, a: ka, shadow: HALO, blur: u })
      line(c, z.cx - aw / 2 - u * 2, y - u * 7, z.cx - aw / 2 - u * 2 - u * 10 * ka, y - u * 7, rgba(acc, 0.8), Math.max(1, u * 0.2))
      line(c, z.cx + aw / 2 + u * 2, y - u * 7, z.cx + aw / 2 + u * 2 + u * 10 * ka, y - u * 7, rgba(acc, 0.8), Math.max(1, u * 0.2))
      const full = Array.from(m.s('text'))
      const dur = Math.max(1.2, full.length * 0.055)
      const kt = clamp((m.T - 0.5) / dur)
      const shown = full.slice(0, Math.round(full.length * kt)).join('')
      const caret = kt < 1 || Math.floor(m.t * 2) % 2 === 0 ? '▍' : ''
      const h = richPara(c, shown + caret, z.cx, y + ts * 0.6, { size: ts, weight: 700, fam: 'serif', color: '#FFFFFF', hi: acc, maxW: W, align: 'center', lh: 1.62, lines: 6, shadow: HALO, blur: u * 1.2 })
      const totalH = Math.max(h, richLineCount(c, m.s('text'), { size: ts, weight: 700, fam: 'serif', maxW: W }) * ts * 1.62)
      const flash = clamp(1 - Math.abs(m.T - (0.5 + dur + 0.15)) / 0.3)
      const ly = y + totalH + u * 1.6
      line(c, z.cx - W * 0.2, ly, z.cx + W * 0.2, ly, rgba(acc, 0.35 + flash * 0.65), Math.max(1, u * (0.2 + flash * 0.3)))
      text(c, m.s('law'), z.cx, ly + u * 3.4, { size: u * 2.7, weight: 500, fam: 'serif', color: 'rgba(240,236,226,0.85)', a: m.k(0.5 + dur, 0.5), shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'lw-class-title',
    name: '普法小课堂',
    cat: 'law',
    sec: 4.5,
    build: 1.8,
    note: '栏目标题：一本书翻开（书页翻动一下），书上方飘带写「普法小课堂」，下面大字本期题目和「第 N 课」角标。普法系列每期片头用',
    params: [P.text('brand', '栏目名', '普法小课堂'), P.text('ep', '期数', '第 12 课'), P.text('text', '本期题目', '借钱不还怎么办？'), P.accent(GOLD)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const s = m.P ? u * 1.2 : u * 1.05
      const cx = z.cx
      const cy = m.P ? z.title - u * 2 : m.h * 0.3
      const kb = m.k(0, 0.6, E.outBack)
      c.save()
      c.translate(cx, cy)
      c.scale(clamp(kb, 0, 1.1), clamp(kb, 0, 1.1))
      const pw = s * 13
      const ph = s * 16
      for (const side of [-1, 1]) {
        c.beginPath()
        c.moveTo(0, -ph * 0.42)
        c.quadraticCurveTo(side * pw * 0.5, -ph * 0.56, side * pw, -ph * 0.46)
        c.lineTo(side * pw, ph * 0.46)
        c.quadraticCurveTo(side * pw * 0.5, ph * 0.36, 0, ph * 0.5)
        c.closePath()
        c.fillStyle = side < 0 ? '#F6EFDC' : '#FBF6E9'
        c.fill()
        c.strokeStyle = rgba(NAVY, 0.25)
        c.lineWidth = s * 0.2
        c.stroke()
        for (let i = 0; i < 5; i++) {
          const ly = -ph * 0.26 + i * ph * 0.14
          line(c, side * pw * 0.18, ly, side * pw * 0.82, ly - s * 0.6 * (side < 0 ? 1 : 0.6), rgba(NAVY, 0.18), s * 0.35)
        }
      }
      const flip = clamp((m.T - 0.5) / 0.6)
      if (flip > 0 && flip < 1) {
        const sx = Math.cos(flip * Math.PI)
        c.save()
        c.scale(sx, 1)
        c.beginPath()
        c.moveTo(0, -ph * 0.42)
        c.quadraticCurveTo(pw * 0.5, -ph * 0.56, pw, -ph * 0.46)
        c.lineTo(pw, ph * 0.46)
        c.quadraticCurveTo(pw * 0.5, ph * 0.36, 0, ph * 0.5)
        c.closePath()
        c.fillStyle = sx > 0 ? '#FFFDF6' : '#EFE6CF'
        c.fill()
        c.restore()
      }
      fillRR(c, -pw * 1.06, ph * 0.46, pw * 2.12, s * 1.4, s * 0.6, NAVY)
      c.restore()
      const kr = m.k(0.35, 0.5, E.out4)
      const brand = m.s('brand')
      const bs = m.P ? u * 4 : u * 3.4
      const bw = measure(c, brand, { size: bs, weight: 900, fam: 'serif' }) + u * 8
      const ry = cy - s * 11
      c.save()
      c.beginPath()
      c.rect(cx - bw / 2 - u * 4, ry - bs * 1.4, (bw + u * 8) * kr, bs * 2.8)
      c.clip()
      c.beginPath()
      c.moveTo(cx - bw / 2 - u * 3, ry - bs * 0.8)
      c.lineTo(cx - bw / 2 - u * 1.4, ry)
      c.lineTo(cx - bw / 2 - u * 3, ry + bs * 0.8)
      c.lineTo(cx + bw / 2 + u * 3, ry + bs * 0.8)
      c.lineTo(cx + bw / 2 + u * 1.4, ry)
      c.lineTo(cx + bw / 2 + u * 3, ry - bs * 0.8)
      c.closePath()
      c.fillStyle = lin(c, 0, ry - bs, 0, ry + bs, [SEAL, shade(SEAL, -0.3)])
      c.fill()
      text(c, brand, cx, ry + u * 0.1, { size: bs, weight: 900, fam: 'serif', color: '#FFF6DE', ls: u * 0.3 })
      c.restore()
      const kt = m.k(0.8, 0.5, E.out3)
      const ty = cy + s * 13
      text(c, m.s('text'), cx, ty + (1 - kt) * u * 3, { size: m.P ? u * 6.4 : u * 5.4, weight: 900, color: '#FFFFFF', a: kt, maxW: z.W, shadow: HALO, blur: u * 1.2, stroke: rgba(NAVY, 0.7), sw: u * 0.6 })
      const ke = m.k(1.1, 0.4, E.outBack)
      if (ke > 0) {
        const es = u * 2.6
        const ew = measure(c, m.s('ep'), { size: es, weight: 800 }) + u * 3
        c.save()
        c.translate(cx, ty + (m.P ? u * 6.6 : u * 5.8))
        c.scale(clamp(ke, 0, 1.1), clamp(ke, 0, 1.1))
        fillRR(c, -ew / 2, -es * 0.85, ew, es * 1.7, es * 0.85, acc)
        text(c, m.s('ep'), 0, u * 0.08, { size: es, weight: 800, color: onColor(acc) })
        c.restore()
      }
    }
  }),

  motion({
    id: 'lw-signature',
    name: '签字按手印',
    cat: 'law',
    sec: 5.5,
    build: 2.8,
    note: '签字栏：钢笔沿签名线写出一个连笔签名，签完旁边按下一个红色指印（指纹纹路 + 油墨颗粒），下面日期浮现。讲签合同 / 签收 / 「签了字就要负责」时用',
    params: [P.text('label', '签名栏', '乙方（签字）：'), P.text('date', '日期', '2024 年 9 月 18 日'), P.accent(SEAL)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', SEAL)
      const W = m.P ? z.W : m.w * 0.42
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 4 : m.h * 0.3
      const H = u * 24
      const k = m.k(0, 0.5, E.out3)
      if (k <= 0) return
      m.alpha(k)
      paper(c, x, y, W, H, u * 1, { tone: ['#FFFFFF', '#F5F3EE'], seed: 23 })
      const ls = m.P ? u * 3 : u * 2.6
      const lw0 = measure(c, m.s('label'), { size: ls, weight: 700, fam: 'serif' })
      text(c, m.s('label'), x + u * 3, y + H * 0.46, { size: ls, weight: 700, fam: 'serif', color: '#22252E', align: 'left' })
      const sx = x + u * 3.4 + lw0
      const sw = W * 0.5
      line(c, sx, y + H * 0.46 + ls * 0.6, sx + sw, y + H * 0.46 + ls * 0.6, 'rgba(30,34,44,0.5)', Math.max(1, u * 0.14))
      // 连笔签名：横向匀速前进 + 振幅大于前进速度的正弦 → 自然打圈（像 e / l 的连写），末尾一笔上挑的收笔
      const pts: Array<[number, number]> = []
      const sy = y + H * 0.42
      const N = 220
      const om = Math.PI * 2 * 9
      const A = (sw * 0.84) / om * 1.45
      for (let i = 0; i <= N; i++) {
        const t = i / N
        const env = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.7 + 0.3
        const px = sx + sw * 0.05 + sw * 0.84 * t - A * Math.sin(om * t)
        const py = sy - Math.cos(om * t) * u * 2.1 * env - Math.sin(t * Math.PI * 1.6) * u * 1.4 + (t > 0.9 ? -(t - 0.9) * u * 30 : 0)
        pts.push([px, py])
      }
      const kp = m.k(0.5, 1.3, E.io2)
      const head = polyline(c, pts, kp, '#1B2A4E', u * 0.42, true)
      if (kp > 0 && kp < 1) icon(c, 'pencil', head[0] + u * 2.2, head[1] - u * 2.2, u * 5, '#2A2F3A', { lw: 2 })
      const kf = m.k(2.0, 0.22, E.in2)
      if (kf > 0) {
        const fx = x + W - u * 8
        const fy = y + H * 0.45
        c.save()
        c.translate(fx, fy)
        c.rotate(-0.3)
        c.scale(lerp(1.4, 1, kf), lerp(1.4, 1, kf))
        c.globalAlpha = m.A * k * clamp(kf) * 0.85
        c.strokeStyle = acc
        c.lineWidth = u * 0.35
        for (let i = 0; i < 9; i++) {
          c.beginPath()
          c.ellipse(0, i * u * 0.12, u * (0.8 + i * 0.55), u * (1.1 + i * 0.72), 0, Math.PI * (0.05 + (i % 3) * 0.03), Math.PI * (1.95 - (i % 2) * 0.1))
          c.stroke()
        }
        c.restore()
      }
      text(c, m.s('date'), x + W - u * 3, y + H * 0.82, { size: ls * 0.86, weight: 600, fam: 'serif', color: '#22252E', align: 'right', a: m.k(2.3, 0.4) })
      m.alpha(1)
    }
  }),

  motion({
    id: 'lw-burden',
    name: '举证责任转移',
    cat: 'law',
    sec: 5.5,
    build: 2.6,
    note: '左右两方（原告 / 被告）各一个身份块，中间一枚金色「举证责任」令牌先停在一方，再沿弧线飞到另一方并落下发光，上方写规则。讲「谁主张谁举证」「举证责任倒置」时用',
    params: [P.text('text', '规则', '举证责任倒置：由用人单位举证'), P.text('left', '左方', '劳动者'), P.text('right', '右方', '用人单位'), P.text('token', '令牌字', '举证责任'), P.pick('dir', '令牌方向', 'lr', [['lr', '从左到右'], ['rl', '从右到左']]), P.accent(GOLD)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const W = m.P ? z.W : m.w * 0.56
      const y = m.P ? z.title + u * 4 : m.h * 0.36
      const bx = [z.cx - W / 2 + W * 0.18, z.cx + W / 2 - W * 0.18]
      const R = m.P ? u * 7 : u * 6
      text(c, m.s('text'), z.cx, y - R - u * 8, { size: m.P ? u * 4.4 : u * 3.8, weight: 900, color: '#FFFFFF', a: m.k(0, 0.45), maxW: z.W, shadow: HALO, blur: u, stroke: rgba(NAVY, 0.6), sw: u * 0.4 })
        ;[0, 1].forEach((i) => {
          const k = m.k(0.2 + i * 0.15, 0.45, E.outBack)
          if (k <= 0) return
          c.save()
          c.translate(bx[i], y)
          c.scale(clamp(k, 0, 1.1), clamp(k, 0, 1.1))
          dot(c, 0, 0, R, rgba(NAVY, 0.92))
          c.strokeStyle = rgba(acc, 0.7)
          c.lineWidth = u * 0.3
          c.beginPath()
          c.arc(0, 0, R, 0, TAU)
          c.stroke()
          icon(c, i ? 'building' : 'user', 0, -R * 0.12, R * 0.8, '#FFFFFF', { lw: 1.8 })
          c.restore()
          text(c, m.s(i ? 'right' : 'left'), bx[i], y + R + u * 3.4, { size: m.P ? u * 3.6 : u * 3.1, weight: 800, color: '#FFFFFF', a: clamp(k), shadow: HALO, blur: u })
        })
      const from = m.s('dir', 'lr') === 'rl' ? 1 : 0
      const to = 1 - from
      const kf = m.k(1.1, 0.9, E.io3)
      const tx = lerp(bx[from], bx[to], kf)
      const ty = y - R - u * 2.4 - Math.sin(kf * Math.PI) * u * 10
      const ka = m.k(0.6, 0.4, E.outBack)
      if (ka > 0) {
        const ts = u * 2.4
        const tw = measure(c, m.s('token'), { size: ts, weight: 900 }) + u * 4
        if (kf >= 1) glow(c, tx, ty, tw * 0.8, acc, 0.5 * bell01(m.T - 2.0))
        c.save()
        c.translate(tx, ty)
        c.rotate(Math.sin(kf * Math.PI) * (to > from ? 0.25 : -0.25))
        c.scale(clamp(ka, 0, 1.1), clamp(ka, 0, 1.1))
        fillRR(c, -tw / 2, -ts * 1.1, tw, ts * 2.2, ts * 0.5, lin(c, 0, -ts, 0, ts, [shade(acc, 0.2), shade(acc, -0.2)]))
        text(c, m.s('token'), 0, u * 0.1, { size: ts, weight: 900, color: NAVY })
        c.restore()
      }
    }
  }),

  motion({
    id: 'lw-limitation',
    name: '诉讼时效',
    cat: 'law',
    sec: 6,
    build: 2.6,
    note: '沙漏图标 + 「诉讼时效 3 年」，下面一根时间条：起点「知道权利受损」到终点「时效届满」，已过去的部分按比例填色，指针停在「现在」并标出还剩多久，快到期时变红。提醒「别拖过时效」用',
    params: [P.text('text', '标题', '诉讼时效：3 年'), P.text('start', '起点', '知道权利受损'), P.text('end', '终点', '时效届满'), P.num('used', '已过去（比例）', 0.78, 0, 1, 0.01), P.text('left', '还剩多久', '还剩约 8 个月'), P.accent('#F59E0B')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F59E0B')
      const W = m.P ? z.W : m.w * 0.5
      const x = z.cx - W / 2
      const y = m.P ? z.title + u * 4 : m.h * 0.34
      const used = clamp(m.n('used', 0.78))
      const ki = m.k(0, 0.5, E.outBack)
      const ix = x + u * 4
      const iy = y - u * 9
      c.save()
      c.translate(ix, iy)
      c.rotate(Math.sin(clamp((m.T - 0.4) / 0.6) * Math.PI) * Math.PI)
      icon(c, 'hourglass', 0, 0, u * 7 * clamp(ki, 0, 1.1), acc, { lw: 2 })
      c.restore()
      text(c, m.s('text'), ix + u * 5, iy, { size: m.P ? u * 5 : u * 4.4, weight: 900, color: '#FFFFFF', align: 'left', a: clamp(ki), maxW: W - u * 10, shadow: HALO, blur: u, stroke: rgba(NAVY, 0.6), sw: u * 0.4 })
      const bh = u * 2.2
      const kb = m.k(0.4, 0.5, E.io3)
      fillRR(c, x, y - bh / 2, W * kb, bh, bh / 2, 'rgba(255,255,255,0.18)')
      const kf = m.k(0.9, 1.0, E.out3)
      const fw = W * used * kf
      const col = used > 0.85 ? '#EF4444' : acc
      fillRR(c, x, y - bh / 2, fw, bh, bh / 2, lin(c, x, 0, x + W, 0, ['#22C55E', '#FACC15', col]))
      dot(c, x, y, u * 1.2, '#FFFFFF')
      dot(c, x + W, y, u * 1.2 * kb, '#EF4444')
      const px = x + fw
      if (kf > 0) {
        line(c, px, y - u * 4.6, px, y + u * 1.2, '#FFFFFF', u * 0.35)
        text(c, '现在', px, y - u * 6.2, { size: u * 2.4, weight: 800, color: '#FFFFFF', a: kf, shadow: HALO, blur: u })
      }
      const kl = m.k(0.6, 0.4)
      text(c, m.s('start'), x, y + u * 4, { size: u * 2.4, weight: 600, color: 'rgba(255,255,255,0.8)', align: 'left', a: kl, shadow: HALO, blur: u })
      text(c, m.s('end'), x + W, y + u * 4, { size: u * 2.4, weight: 600, color: '#FCA5A5', align: 'right', a: kl, shadow: HALO, blur: u })
      const kr = m.k(1.9, 0.45, E.outBack)
      if (kr > 0) {
        const s = m.s('left')
        const ps = m.P ? u * 3.4 : u * 3
        const pw = measure(c, s, { size: ps, weight: 900 }) + u * 4
        c.save()
        c.translate(z.cx, y + u * 11)
        c.scale(clamp(kr, 0, 1.1), clamp(kr, 0, 1.1))
        fillRR(c, -pw / 2, -ps, pw, ps * 2, ps, col)
        text(c, s, 0, u * 0.1, { size: ps, weight: 900, color: onColor(col) })
        c.restore()
      }
    }
  }),

  motion({
    id: 'lw-table',
    name: '权利义务对照表',
    cat: 'law',
    sec: 7,
    build: 3,
    note: '两列表格：表头「权利 | 义务」（可改），表格线先画出来，再一行一行填字，隔行浅色底纹。讲双方各自的权利义务 / 两种身份的区别时用',
    params: [P.text('h1', '左列表头', '房东的义务'), P.text('h2', '右列表头', '租客的义务'), P.text('r1', '第 1 行（左|右）', '按时交付房屋|按时交租'), P.text('r2', '第 2 行', '负责主体维修|爱护房屋设施'), P.text('r3', '第 3 行', '不得随意涨租|不得擅自转租'), P.text('r4', '第 4 行（可空）', '退租退还押金|退租恢复原状'), P.accent(GOLD)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const rows = [m.s('r1'), m.s('r2'), m.s('r3'), m.s('r4')].filter((s) => s.trim()).map((s) => s.split(/[|｜]/).map((t) => t.trim()))
      const n = rows.length
      const W = m.P ? z.W : m.w * 0.5
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 6 : m.h * 0.18
      const hh = m.P ? u * 8 : u * 7
      const rh = m.P ? u * 7.6 : u * 6.6
      const H = hh + rh * n
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      fillRR(c, x, y, W, H, u * 1.2, 'rgba(250,248,242,0.96)')
      fillRR(c, x, y, W, hh, [u * 1.2, u * 1.2, 0, 0], NAVY)
      const kg = m.k(0.3, 0.6, E.io2)
      line(c, x + W / 2, y, x + W / 2, y + H * kg, rgba(NAVY, 0.25), Math.max(1, u * 0.14))
      for (let i = 1; i < n; i++) line(c, x, y + hh + rh * i, x + W * kg, y + hh + rh * i, rgba(NAVY, 0.15), Math.max(1, u * 0.12))
      const hs = m.P ? u * 3.6 : u * 3.1
      text(c, m.s('h1'), x + W / 4, y + hh / 2, { size: hs, weight: 900, fam: 'serif', color: acc, maxW: W / 2 - u * 2 })
      text(c, m.s('h2'), x + (W * 3) / 4, y + hh / 2, { size: hs, weight: 900, fam: 'serif', color: '#FFFFFF', maxW: W / 2 - u * 2 })
      rows.forEach((cells, i) => {
        const ry = y + hh + rh * i
        if (i % 2 === 1) fillRR(c, x, ry, W, rh, i === n - 1 ? [0, 0, u * 1.2, u * 1.2] : 0, 'rgba(201,162,39,0.08)')
        for (let j = 0; j < 2; j++) {
          const kc = m.k(0.7 + i * 0.4 + j * 0.15, 0.35)
          text(c, cells[j] ?? '', x + W / 4 + (j * W) / 2 + (1 - kc) * u * 2, ry + rh / 2, { size: m.P ? u * 3.1 : u * 2.7, weight: 700, color: '#22252E', maxW: W / 2 - u * 3, a: kc })
        }
      })
      m.alpha(1)
    }
  }),

  motion({
    id: 'lw-wording',
    name: '法律用语强度',
    cat: 'law',
    sec: 6,
    build: 2.6,
    note: '三个词排一排（可以 / 应当 / 必须），每个词下面一根强度条依次长到不同高度、颜色由浅到深，下面一句解释。讲法条里用词的区别（义务强弱）时用',
    params: [P.text('text', '标题', '法条里的三个词，分量不一样'), P.text('w1', '词 1', '可以'), P.text('d1', '词 1 说明', '有选择权'), P.text('w2', '词 2', '应当'), P.text('d2', '词 2 说明', '原则上要做'), P.text('w3', '词 3', '必须'), P.text('d3', '词 3 说明', '没有例外'), P.accent(SEAL)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', SEAL)
      const W = m.P ? z.W : m.w * 0.5
      const x0 = z.cx - W / 2
      const base = m.P ? z.mid + u * 4 : z.low - u * 2
      const colW = W / 3
      const maxH = m.P ? u * 22 : u * 18
      text(c, m.s('text'), z.cx, base - maxH - u * 15, { size: m.P ? u * 4.6 : u * 4, weight: 900, color: '#FFFFFF', a: m.k(0, 0.45), maxW: z.W, shadow: HALO, blur: u, stroke: rgba(NAVY, 0.6), sw: u * 0.4 })
      for (let i = 0; i < 3; i++) {
        const cx = x0 + colW * (i + 0.5)
        const kw = m.k(0.3 + i * 0.3, 0.4, E.outBack)
        const kb = m.k(0.6 + i * 0.3, 0.7, E.out4)
        const h = maxH * (0.34 + i * 0.33) * kb
        const col = mixColor('#FCA5A5', acc, i / 2)
        fillRR(c, cx - colW * 0.18, base - h, colW * 0.36, h, [u * 1, u * 1, 0, 0], col)
        for (let j = 1; j <= 3; j++) if (h > (maxH * j) / 3.2) line(c, cx - colW * 0.18, base - (maxH * j) / 3.2, cx + colW * 0.18, base - (maxH * j) / 3.2, 'rgba(255,255,255,0.35)', Math.max(1, u * 0.12))
        c.save()
        c.translate(cx, base - h - u * 6)
        c.scale(clamp(kw, 0, 1.1), clamp(kw, 0, 1.1))
        text(c, m.s(`w${i + 1}`), 0, 0, { size: m.P ? u * 6 : u * 5, weight: 900, fam: 'serif', color: '#FFFFFF', shadow: HALO, blur: u, stroke: rgba(NAVY, 0.6), sw: u * 0.5 })
        c.restore()
        text(c, m.s(`d${i + 1}`), cx, base + u * 3.4, { size: m.P ? u * 3 : u * 2.6, weight: 700, color: 'rgba(255,255,255,0.9)', maxW: colW - u, a: m.k(1.3 + i * 0.15, 0.4), shadow: HALO, blur: u })
      }
      line(c, x0, base, x0 + W * m.k(0.2, 0.5, E.io2), base, 'rgba(255,255,255,0.7)', u * 0.3)
    }
  }),

  motion({
    id: 'lw-basis',
    name: '法律依据角标',
    cat: 'law',
    sec: 6,
    build: 1.2,
    note: '左上角一枚小角标从左边滑进来：书本图标 + 「法律依据」+ 法律名称和条号（金色），整体藏青半透明。说结论时顺手标出依据，全程挂着也不挡画面',
    params: [P.text('tag', '标签', '法律依据'), P.text('text', '依据', '《劳动合同法》第四十七条'), P.accent(GOLD)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const ts = m.P ? u * 2.7 : u * 2.3
      const W = Math.min(z.W * 0.8, Math.max(measure(c, m.s('text'), { size: ts * 1.1, weight: 800, fam: 'serif' }), measure(c, m.s('tag'), { size: ts * 0.8, weight: 700 })) + u * 11)
      const H = ts * 3.6
      const k = m.k(0, 0.5, E.out4)
      const x = z.L - (1 - k) * (W + u * 6)
      const y = m.P ? m.h * 0.135 : m.h * 0.08
      fillRR(c, x, y, W, H, [u * 0.5, H / 2, H / 2, u * 0.5], rgba(NAVY, 0.88))
      fillRR(c, x, y, u * 0.6, H, 0, acc)
      icon(c, 'book', x + u * 4, y + H / 2, ts * 1.6, acc, { lw: 1.8 })
      text(c, m.s('tag'), x + u * 7.2, y + H * 0.32, { size: ts * 0.8, weight: 700, color: 'rgba(230,224,200,0.8)', align: 'left' })
      text(c, m.s('text'), x + u * 7.2, y + H * 0.66, { size: ts * 1.1, weight: 800, fam: 'serif', color: acc, align: 'left', maxW: W - u * 9 })
    }
  }),

  motion({
    id: 'lw-live',
    name: '庭审直播角标',
    cat: 'law',
    sec: 8,
    build: 1,
    note: '左上角新闻式角标：红底「庭审直播」+ 一直在闪的 LIVE 圆点，右侧法院名称与案由，下面一行实时走动的时码。庭审片段 / 案件现场画面用',
    params: [P.text('tag', '标签', '庭审直播'), P.text('text', '法院', '某某市中级人民法院'), P.text('text2', '案由', '一起合同诈骗案公开审理'), P.text('clock', '起始时间（时:分:秒）', '09:30:00'), P.accent('#E11D2E')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#E11D2E')
      const ts = m.P ? u * 2.8 : u * 2.4
      const k = m.k(0, 0.45, E.out4)
      const x = z.L
      const y = m.P ? m.h * 0.135 : m.h * 0.08
      const tag = m.s('tag')
      const tw = measure(c, tag, { size: ts, weight: 900 }) + u * 7
      const H = ts * 2.2
      c.save()
      c.beginPath()
      c.rect(x, y - u, (z.W + u) * k, H * 2.6)
      c.clip()
      fillRR(c, x, y, tw, H, [u * 0.5, 0, 0, u * 0.5], acc)
      const on = Math.floor(m.t * 1.6) % 2 === 0
      dot(c, x + u * 2.4, y + H / 2, u * 0.9, on ? '#FFFFFF' : 'rgba(255,255,255,0.35)')
      text(c, tag, x + u * 4.2, y + H / 2 + u * 0.05, { size: ts, weight: 900, color: '#FFFFFF', align: 'left' })
      const iw = Math.max(measure(c, m.s('text'), { size: ts * 0.92, weight: 800 }), measure(c, m.s('text2'), { size: ts * 0.8, weight: 500 })) + u * 4
      fillRR(c, x + tw, y, iw, H, [0, u * 0.5, u * 0.5, 0], 'rgba(10,12,18,0.82)')
      text(c, m.s('text'), x + tw + u * 2, y + H / 2, { size: ts * 0.92, weight: 800, color: '#FFFFFF', align: 'left', maxW: iw - u * 3 })
      fillRR(c, x, y + H + u * 0.5, tw + iw, H * 0.9, u * 0.4, 'rgba(10,12,18,0.6)')
      text(c, m.s('text2'), x + u * 2, y + H * 1.45 + u * 0.5, { size: ts * 0.8, weight: 500, color: 'rgba(230,236,245,0.85)', align: 'left', maxW: (tw + iw) * 0.66 })
      const [hh, mm, ss] = m.s('clock', '09:30:00').split(':').map((s2) => Number(s2) || 0)
      const sec = (hh * 3600 + mm * 60 + ss + Math.floor(m.t)) % 86400
      const pad = (v: number): string => String(Math.floor(v)).padStart(2, '0')
      text(c, `${pad(sec / 3600)}:${pad((sec % 3600) / 60)}:${pad(sec % 60)}`, x + tw + iw - u * 1.6, y + H * 1.45 + u * 0.5, { size: ts * 0.8, weight: 700, fam: 'mono', color: '#FFFFFF', align: 'right' })
      c.restore()
    }
  })
]

LAW_A.push(
  motion({
    id: 'lw-letter',
    name: '律师函',
    cat: 'law',
    sec: 6,
    build: 2.6,
    note: '牛皮纸信封从下方滑上来，封口翻开，一封「律师函」信纸抽出来升起：红色抬头、致函对象、正文第一句，底部律所落款。讲发律师函 / 正式警告 / 维权第一步时用',
    params: [P.text('text', '抬头', '律 师 函'), P.text('to', '致', '致：某某科技有限公司'), P.text('body', '正文首句', '受委托人张某委托，就贵司拖欠劳动报酬一事，特致函如下：'), P.text('org', '落款', '某某律师事务所'), P.accent(SEAL)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', SEAL)
      const W = m.P ? z.W * 0.84 : m.w * 0.34
      const x = m.P ? z.cx - W / 2 : z.R - W
      const eh = W * 0.62
      const ke = m.k(0, 0.55, E.out4)
      const ey = (m.P ? z.title + u * 14 : m.h * 0.5) + (1 - ke) * u * 30
      const kf = m.k(0.55, 0.4, E.io2)
      const kl = m.k(0.9, 0.8, E.out3)
      const lh = W * 0.95
      const ly = ey - lh * 0.82 * kl + eh * 0.15
      m.alpha(ke)
      fillRR(c, x, ey, W, eh, u * 0.8, lin(c, x, ey, x, ey + eh, ['#C9A774', '#B08A55']))
      c.save()
      c.beginPath()
      c.rect(x - u, ly - u, W + u * 2, ey + eh * 0.5 - ly + u)
      c.clip()
      paper(c, x + W * 0.05, ly, W * 0.9, lh, u * 0.5, { tone: ['#FFFFFF', '#F7F4EE'], seed: 29, shadow: false })
      text(c, m.s('text'), x + W / 2, ly + W * 0.1, { size: W * 0.075, weight: 900, fam: 'serif', color: acc, ls: W * 0.01 })
      fillRR(c, x + W * 0.12, ly + W * 0.16, W * 0.76, W * 0.006, 0, acc)
      text(c, m.s('to'), x + W * 0.12, ly + W * 0.24, { size: W * 0.04, weight: 700, fam: 'serif', color: '#22252E', align: 'left', maxW: W * 0.76 })
      richPara(c, m.s('body'), x + W * 0.12, ly + W * 0.33, { size: W * 0.036, weight: 500, fam: 'serif', color: '#30343E', hi: '#30343E', maxW: W * 0.76, lh: 1.6, lines: 3 })
      text(c, m.s('org'), x + W * 0.88, ly + W * 0.56, { size: W * 0.036, weight: 600, fam: 'serif', color: '#22252E', align: 'right' })
      c.restore()
      // 信封前片（盖住信纸下半截）+ 翻开的封口
      // 前片的 V 口从两个上角开始：信纸只能从 V 口里露出来（封口合着时正好被封口盖住）
      c.beginPath()
      c.moveTo(x, ey)
      c.lineTo(x + W / 2, ey + eh * 0.56)
      c.lineTo(x + W, ey)
      c.lineTo(x + W, ey + eh)
      c.lineTo(x, ey + eh)
      c.closePath()
      c.fillStyle = lin(c, x, ey, x, ey + eh, ['#D7B886', '#BE9862'])
      c.fill()
      c.save()
      c.translate(0, ey)
      c.scale(1, lerp(1, -1, kf))
      c.beginPath()
      c.moveTo(x, 0)
      c.lineTo(x + W / 2, eh * 0.5)
      c.lineTo(x + W, 0)
      c.closePath()
      c.fillStyle = kf < 0.5 ? '#C29D66' : '#E2C796'
      c.fill()
      c.restore()
      if (kf < 0.6) dot(c, x + W / 2, ey + eh * 0.42 * (1 - kf * 2), W * 0.05 * (1 - kf), acc)
      m.alpha(1)
    }
  })
)

/** 发光一下：t 从 0 到 0.6 秒先亮后暗 */
function bell01(t: number): number {
  return t <= 0 || t >= 0.6 ? 0 : Math.sin((t / 0.6) * Math.PI)
}

export const LAW: MotionAssetDef[] = LAW_A
