/**
 * 题材动效 · 工作 / 职场（wk-）：打工人 vlog、职场干货、求职面试、管理复盘、办公室日常的包装动作。
 * 每个都是独立设计（打卡机、看板拖卡、会议邀请、邮件清零、OKR 目标树、加班夜景、工资条、组织架构……），
 * 视觉统一在「深色玻璃 + 办公室冷灰 + 一个强调色」上。参数名避开外层通用控制（见 kit RESERVED_PARAM_KEYS）。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  TAU,
  arcText,
  arrowPath,
  clamp,
  countUp,
  dot,
  fillRR,
  fract,
  glass,
  glow,
  hash,
  icon,
  lerp,
  lin,
  line,
  measure,
  mixColor,
  motion,
  noShadow,
  onColor,
  paper,
  pill,
  polyline,
  radial,
  rays,
  rgba,
  ring,
  rr,
  scribbleArrow,
  scribbleRing,
  shade,
  shadow,
  shakeAt,
  spring,
  star,
  strokeRR,
  text,
  twinkles,
  zone,
  type C
} from './kit'

const INK = '#14161C'
const PAPER = '#FBF8F1'

/** 按「;；|\n」切条目 */
const items = (s: string, n = 8): string[] =>
  s
    .split(/[;；|\n]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, n)

/** 「08:59」→ 分钟数；读不出来按 9:00 */
function toMin(s: string): number {
  const mm = s.match(/(\d{1,2})\s*[:：]\s*(\d{1,2})/)
  if (!mm) return 9 * 60
  return (Number(mm[1]) % 24) * 60 + (Number(mm[2]) % 60)
}

const hhmm = (min: number): string => {
  const v = ((Math.round(min) % 1440) + 1440) % 1440
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`
}

/** 翻页数字卡：q 0..1 从 a 翻到 b（上半片向下折、下半片翻出来） */
function flipDigit(c: C, x: number, y: number, cw: number, ch: number, a: string, b: string, q: number, bg: string, fg: string): void {
  const r = cw * 0.12
  const mid = y + ch / 2
  const half = (s: string, top: boolean, sy = 1): void => {
    c.save()
    c.beginPath()
    if (top) c.rect(x, y, cw, ch / 2)
    else c.rect(x, mid, cw, ch / 2)
    c.clip()
    c.translate(0, mid)
    c.scale(1, sy)
    c.translate(0, -mid)
    fillRR(c, x, y, cw, ch, r, bg)
    text(c, s, x + cw / 2, mid + ch * 0.03, { size: ch * 0.78, weight: 800, fam: 'num', color: fg })
    if (!top) {
      c.fillStyle = 'rgba(0,0,0,0.12)'
      c.fillRect(x, mid, cw, ch / 2)
    }
    c.restore()
  }
  const t = clamp(q)
  if (t <= 0 || a === b) {
    half(a === b || t <= 0 ? a : b, true)
    half(a === b || t <= 0 ? a : b, false)
  } else if (t >= 1) {
    half(b, true)
    half(b, false)
  } else {
    half(b, true)
    half(a, false)
    if (t < 0.5) half(a, true, 1 - t * 2)
    else half(b, false, (t - 0.5) * 2)
  }
  line(c, x, mid, x + cw, mid, 'rgba(0,0,0,0.55)', Math.max(1, ch * 0.02))
}

/** 鼠标箭头（尖端在 x,y） */
function cursor(c: C, x: number, y: number, s: number, press = 0): void {
  c.save()
  c.translate(x, y)
  c.scale(1 - press * 0.12, 1 - press * 0.12)
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(0, s)
  c.lineTo(s * 0.28, s * 0.74)
  c.lineTo(s * 0.48, s * 1.12)
  c.lineTo(s * 0.62, s * 1.05)
  c.lineTo(s * 0.43, s * 0.68)
  c.lineTo(s * 0.78, s * 0.68)
  c.closePath()
  shadow(c, 'rgba(0,0,0,0.35)', s * 0.25, s * 0.08)
  c.fillStyle = '#FFFFFF'
  c.fill()
  noShadow(c)
  c.strokeStyle = INK
  c.lineWidth = Math.max(1, s * 0.07)
  c.lineJoin = 'round'
  c.stroke()
  c.restore()
}

const WORK_A: MotionAssetDef[] = [
  motion({
    id: 'wk-punch-clock',
    name: '打卡机',
    cat: 'work',
    sec: 6,
    build: 2.6,
    note: '复古打卡机：一台米灰色金属打卡机弹出来，顶部翻页数字钟从 08:58 「啪嗒」翻到打卡时间，一张写着名字的考勤卡从上方插进卡槽，机器「咔嚓」一震、指示灯闪绿，卡片弹回来时上面多了一枚红色时间戳；最后弹出「准时打卡」状态胶囊。上班 vlog 开头、打工人日常、早八通勤用',
    params: [P.text('time', '打卡时间', '08:59'), P.text('name', '考勤卡姓名', '运营部 · 林晓'), P.text('text', '状态文字', '准时打卡 · 今日第 3 位'), P.accent('#22C55E')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#22C55E')
      const kIn = m.k(0, 0.55, E.outBack)
      if (kIn <= 0) return
      const tm = toMin(m.s('time', '08:59'))
      const W = m.P ? w * 0.6 : h * 0.42
      const H = W * 1.1
      const cx = w / 2
      const cy = m.P ? h * 0.5 : h * 0.56
      const x0 = cx - W / 2
      const y0 = cy - H / 2 + H * 0.06
      const thump = 1.75
      const [sx, sy] = shakeAt(m.T, thump, W * 0.012, 0.3)
      c.save()
      c.globalAlpha = m.A * clamp(kIn)
      c.translate(cx + sx, cy + sy)
      c.scale(kIn, kIn)
      c.translate(-cx, -cy)
      // 机身
      shadow(c, 'rgba(0,0,0,0.45)', W * 0.08, W * 0.03)
      fillRR(c, x0, y0, W, H, W * 0.07, lin(c, x0, 0, x0 + W, 0, ['#B9B4A8', '#E7E2D6', '#D8D2C4', '#A39E92']))
      noShadow(c)
      strokeRR(c, x0 + 1, y0 + 1, W - 2, H - 2, W * 0.07, 'rgba(255,255,255,0.35)', 1.2)
      // 铭牌 + 螺丝
      fillRR(c, x0 + W * 0.28, y0 + H * 0.84, W * 0.44, H * 0.07, H * 0.012, '#3A3A3E')
      text(c, 'TIME RECORDER', cx, y0 + H * 0.875, { size: H * 0.032, weight: 800, fam: 'en', color: '#E9D9A6', ls: H * 0.004 })
      for (const [px, py] of [
        [x0 + W * 0.07, y0 + W * 0.07],
        [x0 + W * 0.93, y0 + W * 0.07],
        [x0 + W * 0.07, y0 + H - W * 0.07],
        [x0 + W * 0.93, y0 + H - W * 0.07]
      ]) {
        dot(c, px, py, W * 0.018, '#8C877C')
        line(c, px - W * 0.012, py, px + W * 0.012, py, '#5C584F', Math.max(1, W * 0.005))
      }
      // 翻页钟
      const dx = x0 + W * 0.1
      const dy = y0 + H * 0.26
      const dw = W * 0.8
      const dh = H * 0.28
      fillRR(c, dx, dy, dw, dh, W * 0.03, '#1B1C20')
      const kf = clamp((m.T - 0.8) / 0.32)
      const kf0 = clamp((m.T - 0.35) / 0.3)
      const prev = hhmm(tm - 1)
      const cur = hhmm(tm)
      const prev2 = hhmm(tm - 2)
      const cw = dw * 0.18
      const ch = dh * 0.78
      const pos = [0, 1, 3, 4]
      pos.forEach((ci, j) => {
        const xx = dx + dw * 0.06 + j * (cw + dw * 0.035) + (j > 1 ? dw * 0.08 : 0)
        const a = kf0 < 1 ? prev2[ci] : prev[ci]
        const b = kf0 < 1 ? prev[ci] : cur[ci]
        const q = kf0 < 1 ? kf0 : kf
        flipDigit(c, xx, dy + (dh - ch) / 2, cw, ch, a, b, q, '#2A2C32', '#F4F1E8')
      })
      const colonX = dx + dw * 0.06 + 2 * (cw + dw * 0.035) + dw * 0.005
      dot(c, colonX, dy + dh * 0.38, dh * 0.04, 'rgba(244,241,232,0.8)')
      dot(c, colonX, dy + dh * 0.62, dh * 0.04, 'rgba(244,241,232,0.8)')
      // 指示灯
      const led = m.T > thump && m.T < thump + 0.8 ? 1 : 0.15
      for (let i = 0; i < 2; i++) {
        const lx = x0 + W * (0.4 + i * 0.2)
        const on = i === 0 ? led : 0.15
        dot(c, lx, y0 + H * 0.65, W * 0.025, mixLed(i === 0 ? acc : '#EF4444', on))
        if (on > 0.5) glow(c, lx, y0 + H * 0.65, W * 0.08, acc, 0.6)
        text(c, i === 0 ? 'IN' : 'OUT', lx, y0 + H * 0.71, { size: H * 0.03, weight: 800, fam: 'en', color: '#5C584F' })
      }
      // 卡槽（在机身顶部，卡从上方插入，不挡住时钟）
      const slotY = y0 + H * 0.13
      const slotW = W * 0.56
      fillRR(c, cx - slotW / 2, slotY - H * 0.015, slotW, H * 0.03, H * 0.015, '#141518')
      // 考勤卡：下插 → 弹回（带红色时间戳）
      const kd = m.k(1.15, 0.5, E.in3)
      const ku = m.k(2.05, 0.45, E.out3)
      const cardW = slotW * 0.86
      const cardH = H * 0.46
      const insert = kd * (1 - ku * 0.75)
      const cardTop = slotY - cardH - H * 0.02 + insert * cardH * 0.82 - (1 - m.k(0.9, 0.35, E.out3)) * H * 0.3
      if (m.T > 0.9) {
        c.save()
        c.beginPath()
        c.rect(x0 - W, y0 - H, W * 3, slotY - (y0 - H))
        c.clip()
        fillRR(c, cx - cardW / 2, cardTop, cardW, cardH, W * 0.012, PAPER)
        c.beginPath()
        for (let i = 1; i < 8; i++) {
          const yy = cardTop + cardH * (0.16 + i * 0.1)
          c.moveTo(cx - cardW * 0.44, yy)
          c.lineTo(cx + cardW * 0.44, yy)
        }
        c.strokeStyle = 'rgba(60,90,160,0.25)'
        c.lineWidth = 1
        c.stroke()
        fillRR(c, cx - cardW / 2, cardTop, cardW, cardH * 0.13, [W * 0.012, W * 0.012, 0, 0], shade(acc, -0.1))
        text(c, m.s('name'), cx, cardTop + cardH * 0.065, { size: cardH * 0.065, weight: 800, fam: 'sans', color: onColor(acc), maxW: cardW * 0.9 })
        if (ku > 0) {
          const sa = clamp(ku * 2)
          c.save()
          c.translate(cx + cardW * 0.08, cardTop + cardH * 0.33)
          c.rotate(-0.08)
          c.globalAlpha *= sa
          text(c, `IN  ${cur}`, 0, 0, { size: cardH * 0.11, weight: 800, fam: 'mono', color: '#D7263D' })
          c.restore()
        }
        c.restore()
      }
      // 震动线
      const dt = m.T - thump
      if (dt > 0 && dt < 0.35) {
        const q = dt / 0.35
        c.save()
        c.globalAlpha *= 1 - q
        for (const sd of [-1, 1]) {
          for (let i = 0; i < 3; i++) {
            const lx = cx + sd * (W * 0.58 + q * W * 0.06)
            const ly = slotY - H * 0.1 + i * H * 0.08
            line(c, lx, ly, lx + sd * W * 0.08, ly - H * 0.02, '#FFFFFF', Math.max(2, W * 0.012))
          }
        }
        c.restore()
      }
      c.restore()
      // 状态胶囊
      const ks = m.k(2.5, 0.45, E.outBack)
      const st = m.s('text')
      if (ks > 0 && st) {
        const fs = m.P ? u * 4.2 : u * 3.6
        const tw = measure(c, st, { size: fs, weight: 800, fam: 'sans' })
        const bw = tw + fs * 3.4
        const bh = fs * 2.3
        const by = cy + H / 2 + bh * 0.9
        c.save()
        c.globalAlpha = m.A
        c.translate(cx, by)
        c.scale(ks, ks)
        glass(c, -bw / 2, -bh / 2, bw, bh, bh / 2, { a: 0.85 })
        dot(c, -bw / 2 + bh * 0.55, 0, bh * 0.32, acc)
        icon(c, 'check', -bw / 2 + bh * 0.55, 0, bh * 0.4, onColor(acc), { lw: 3 })
        text(c, st, -bw / 2 + bh * 1.05, fs * 0.04, { size: fs, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left' })
        c.restore()
      }
    }
  }),

  motion({
    id: 'wk-kanban',
    name: '看板拖卡',
    cat: 'work',
    sec: 6,
    build: 4,
    note: '项目看板：深色玻璃看板三列（待办 / 进行中 / 已完成，列头带数量徽标），任务卡片依次落位（彩色标签条、标题、负责人头像、截止日期）；鼠标指针飞过来按住一张卡、卡片抬起倾斜带阴影，被拖到右边一列放下，原列下面的卡往上补位、列头数量跟着变；接着再拖第二张。项目管理、敏捷开发、团队协作、效率工具介绍用',
    params: [
      P.text('cols', '列名（分号分隔 3 个）', '待办；进行中；已完成'),
      P.text('todo', '待办卡片', '竞品调研；用户访谈；埋点方案'),
      P.text('doing', '进行中卡片', '首页改版；周会 PPT'),
      P.text('done', '已完成卡片', '需求评审；接口联调'),
      P.accent('#5B8CFF')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#5B8CFF')
      const kIn = m.k(0, 0.55, E.out3)
      if (kIn <= 0) return
      const names = items(m.s('cols'), 3)
      while (names.length < 3) names.push(['待办', '进行中', '已完成'][names.length])
      const titles: string[] = []
      const cols: number[][] = [[], [], []]
        ;[m.s('todo'), m.s('doing'), m.s('done')].forEach((s, ci) => {
          for (const t of items(s, 4)) {
            cols[ci].push(titles.length)
            titles.push(t)
          }
        })
      const TAGS = ['#FF7A45', '#22C55E', '#A855F7', '#06B6D4', '#F59E0B', '#EF4444', '#5B8CFF']
      const BW = m.P ? z.W : Math.min(z.W, h * 1.25)
      const pad = BW * 0.025
      const colW = (BW - pad * 4) / 3
      const cardH = m.P ? colW * 0.62 : colW * 0.3
      const gap = cardH * 0.18
      const headH = m.P ? cardH * 0.55 : cardH * 0.7
      const rowsMax = Math.max(3, ...cols.map((cc) => cc.length)) + 1
      const BH = pad * 2 + headH + rowsMax * (cardH + gap)
      const bx = w / 2 - BW / 2
      const by = (m.P ? h * 0.45 : h * 0.5) - BH / 2
      const slot = (ci: number, r: number): [number, number] => [bx + pad + ci * (colW + pad), by + pad + headH + r * (cardH + gap)]
      // 拖动计划
      const moves = [
        { from: 1, idx: 0, to: 2, t0: 1.7 },
        { from: 0, idx: 0, to: 1, t0: 3.1 }
      ]
      const dur = 1.1
      const st = cols.map((cc) => cc.slice())
      let live: { id: number; from: number; idx: number; to: number; q: number } | null = null
      for (const mv of moves) {
        if (m.T < mv.t0) break
        if (st[mv.from].length <= mv.idx) continue
        const q = (m.T - mv.t0) / dur
        if (q < 1) {
          live = { id: st[mv.from][mv.idx], from: mv.from, idx: mv.idx, to: mv.to, q }
          break
        }
        const [id] = st[mv.from].splice(mv.idx, 1)
        st[mv.to].push(id)
      }
      const fs = m.P ? cardH * 0.2 : cardH * 0.22
      const drawCard = (id: number, x: number, y: number, lift: number, kk: number): void => {
        c.save()
        c.translate(x + colW / 2, y + cardH / 2)
        c.rotate(lift * 0.05)
        c.scale(kk * (1 + lift * 0.05), kk * (1 + lift * 0.05))
        if (lift > 0) shadow(c, 'rgba(0,0,0,0.45)', cardH * 0.4 * lift, cardH * 0.25 * lift)
        fillRR(c, -colW / 2, -cardH / 2, colW, cardH, cardH * 0.1, '#FFFFFF')
        noShadow(c)
        const tag = TAGS[id % TAGS.length]
        fillRR(c, -colW / 2 + colW * 0.06, -cardH / 2 + cardH * 0.14, colW * 0.22, cardH * 0.1, cardH * 0.05, tag)
        text(c, titles[id], -colW / 2 + colW * 0.06, -cardH * 0.02, { size: fs, weight: 800, fam: 'sans', color: INK, align: 'left', maxW: colW * 0.88 })
        dot(c, -colW / 2 + colW * 0.06 + cardH * 0.11, cardH * 0.28, cardH * 0.11, shade(TAGS[(id + 3) % TAGS.length], 0.1))
        text(c, String.fromCharCode(65 + ((id * 7) % 26)), -colW / 2 + colW * 0.06 + cardH * 0.11, cardH * 0.285, { size: cardH * 0.13, weight: 900, fam: 'en', color: '#FFFFFF' })
        const due = `${10 + (id % 3)}/${12 + id * 3}`
        const dw = measure(c, due, { size: fs * 0.72, weight: 700, fam: 'num' }) + fs * 0.9
        fillRR(c, colW / 2 - colW * 0.06 - dw, cardH * 0.28 - fs * 0.5, dw, fs, fs * 0.5, '#F1F3F7')
        text(c, due, colW / 2 - colW * 0.06 - dw / 2, cardH * 0.285, { size: fs * 0.72, weight: 700, fam: 'num', color: '#6B7280' })
        c.restore()
      }
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, bx, by + (1 - kIn) * u * 4, BW, BH, BW * 0.025, { a: 0.82 })
      // 列
      for (let ci = 0; ci < 3; ci++) {
        const [x, y] = slot(ci, 0)
        fillRR(c, x, y - headH, colW, BH - pad * 2, BW * 0.015, 'rgba(255,255,255,0.05)')
        // 拖动中的卡还留在来源列的 st 里：抬起后从来源列减掉，落下后加到目标列
        const cnt = st[ci].length - (live && live.from === ci && live.q > 0.25 ? 1 : 0) + (live && live.to === ci && live.q > 0.85 ? 1 : 0)
        const dotCol = ci === 2 ? '#22C55E' : ci === 1 ? acc : '#9CA3AF'
        dot(c, x + headH * 0.35, y - headH * 0.5, headH * 0.12, dotCol)
        text(c, names[ci], x + headH * 0.62, y - headH * 0.48, { size: fs * 1.05, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: colW * 0.6 })
        const bw2 = fs * 1.6
        fillRR(c, x + colW - bw2 - colW * 0.04, y - headH * 0.5 - fs * 0.55, bw2, fs * 1.1, fs * 0.55, 'rgba(255,255,255,0.14)')
        text(c, String(Math.max(0, cnt)), x + colW - bw2 / 2 - colW * 0.04, y - headH * 0.48, { size: fs * 0.8, weight: 800, fam: 'num', color: '#FFFFFF' })
      }
      // 静止的卡
      let order = 0
      for (let ci = 0; ci < 3; ci++) {
        st[ci].forEach((id, r) => {
          const kk = E.outBack(clamp((m.T - 0.35 - order++ * 0.08) / 0.35))
          if (kk <= 0) return
          if (live && live.id === id) return
          let rr2 = r
          if (live && live.from === ci && r > live.idx) rr2 = lerp(r, r - 1, E.io2(clamp((live.q - 0.3) / 0.5)))
          const [x, y] = slot(ci, rr2)
          drawCard(id, x, y, 0, kk)
        })
      }
      // 正在拖的卡 + 鼠标
      if (live) {
        const q = live.q
        const pick = E.out3(clamp((q - 0.12) / 0.15))
        const tr = E.io3(clamp((q - 0.25) / 0.5))
        const drop = E.out3(clamp((q - 0.75) / 0.15))
        const [ax, ay] = slot(live.from, live.idx)
        const [tx, ty] = slot(live.to, st[live.to].length)
        const x = lerp(ax, tx, tr)
        const y = lerp(ay, ty, tr) - Math.sin(tr * Math.PI) * cardH * 0.4
        const lift = pick * (1 - drop)
        // 目标位虚线框
        if (tr > 0.1 && drop < 1) {
          c.save()
          c.setLineDash([u * 0.8, u * 0.6])
          strokeRR(c, tx, ty, colW, cardH, cardH * 0.1, rgba('#FFFFFF', 0.45 * (1 - drop)), Math.max(1, u * 0.2))
          c.restore()
        }
        drawCard(live.id, x, y, lift, 1)
        const hover = E.io2(clamp(q / 0.12))
        const cxp = x + colW * 0.62 + (1 - hover) * colW * 0.6
        const cyp = y + cardH * 0.55 + (1 - hover) * cardH * 1.2
        const ca = clamp(q / 0.06) * (1 - clamp((q - 0.92) / 0.08))
        c.save()
        c.globalAlpha *= ca
        cursor(c, cxp, cyp, cardH * 0.36, lift)
        c.restore()
      }
      c.restore()
    }
  }),

  motion({
    id: 'wk-calendar-invite',
    name: '会议邀请',
    cat: 'work',
    sec: 6,
    build: 3.4,
    note: '日程会议邀请：一块深色玻璃日历日视图（日期抬头、整点刻度、已有的站会/午饭色块、一根红色「当前时间」线），右边（竖屏在下方）弹出一张白色会议邀请卡：会议名、时间、会议室、参会人头像叠排；鼠标移过去点下「接受」，邀请卡缩小飞进日历对应的时间格，变成一块带对勾的彩色日程。职场日常、会议吐槽、时间管理、效率工具用',
    params: [
      P.text('text', '会议名', '季度复盘会'),
      P.text('time', '时间', '14:00 – 15:00'),
      P.text('place', '地点', '3F 会议室 A · 腾讯会议'),
      P.text('date', '日期抬头', '10月9日 周五'),
      P.accent('#7C5CFF')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#7C5CFF')
      const kIn = m.k(0, 0.55, E.out3)
      if (kIn <= 0) return
      const PW = m.P ? z.W : h * 0.62
      const PH = m.P ? h * 0.4 : h * 0.78
      const px = m.P ? w / 2 - PW / 2 : w * 0.34 - PW / 2
      const py = m.P ? h * 0.13 : h * 0.11
      const head = PH * 0.14
      const hours = [10, 11, 12, 13, 14, 15, 16]
      const rowH = (PH - head - PH * 0.04) / (hours.length - 0.4)
      const gx = px + PW * 0.18
      const gw = PW * 0.76
      const yOf = (hr: number): number => py + head + PH * 0.02 + (hr - hours[0]) * rowH
      const fs = Math.min(rowH * 0.3, PW * 0.05)
      const st = toMin(m.s('time', '14:00')) / 60
      const en = (() => {
        const mm = m.s('time').match(/(\d{1,2})\s*[:：]\s*(\d{2})\D+(\d{1,2})\s*[:：]\s*(\d{2})/)
        return mm ? Number(mm[3]) + Number(mm[4]) / 60 : st + 1
      })()
      const sY = yOf(clamp(st, hours[0], hours[hours.length - 1]))
      const eY = yOf(clamp(en, hours[0], hours[hours.length - 1] + 0.5))
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, px, py + (1 - kIn) * u * 4, PW, PH, PW * 0.04, { a: 0.86 })
      text(c, m.s('date'), px + PW * 0.06, py + head * 0.55, { size: head * 0.36, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: PW * 0.6 })
      const tw = measure(c, '今天', { size: head * 0.24, weight: 800, fam: 'sans' }) + head * 0.4
      fillRR(c, px + PW * 0.94 - tw, py + head * 0.55 - head * 0.2, tw, head * 0.4, head * 0.2, acc)
      text(c, '今天', px + PW * 0.94 - tw / 2, py + head * 0.56, { size: head * 0.24, weight: 800, fam: 'sans', color: onColor(acc) })
      line(c, px, py + head, px + PW, py + head, 'rgba(255,255,255,0.1)', 1)
      // 刻度
      c.beginPath()
      hours.forEach((hr) => {
        const y = yOf(hr)
        c.moveTo(gx, y)
        c.lineTo(gx + gw, y)
        text(c, `${hr}:00`, gx - PW * 0.03, y, { size: fs * 0.85, weight: 600, fam: 'num', color: 'rgba(255,255,255,0.5)', align: 'right' })
      })
      c.strokeStyle = 'rgba(255,255,255,0.08)'
      c.lineWidth = 1
      c.stroke()
      // 已有日程
      const evs: Array<[number, number, string, string]> = [
        [10, 10.5, '晨会站会', '#06B6D4'],
        [12, 13, '午饭 · 休息', '#F59E0B']
      ]
      evs.forEach(([a, b, s, col], i) => {
        const k = m.k(0.4 + i * 0.15, 0.4, E.out3)
        if (k <= 0) return
        const y0 = yOf(a) + 2
        const hh = yOf(b) - yOf(a) - 4
        fillRR(c, gx + 4, y0, (gw - 8) * k, hh, rowH * 0.12, rgba(col, 0.28))
        fillRR(c, gx + 4, y0, Math.max(2, rowH * 0.06), hh, [rowH * 0.12, 0, 0, rowH * 0.12], col)
        text(c, s, gx + rowH * 0.3, y0 + Math.min(hh / 2, rowH * 0.32), { size: fs, weight: 700, fam: 'sans', color: '#FFFFFF', align: 'left', a: k, maxW: gw * 0.8 })
      })
      // 当前时间线
      const nowY = yOf(11.35)
      dot(c, gx, nowY, rowH * 0.08, '#FF4D5E')
      line(c, gx, nowY, gx + gw, nowY, '#FF4D5E', Math.max(1.5, rowH * 0.03))
      // 邀请卡
      const CW = m.P ? z.W * 0.86 : w * 0.34
      const CH = CW * (m.P ? 0.56 : 0.6)
      const cx0 = m.P ? w / 2 - CW / 2 : w * 0.56
      const cy0 = m.P ? py + PH + h * 0.05 : h * 0.3
      const kc = m.k(1, 0.5, E.outBack)
      const km = m.k(2.75, 0.55, E.io3)
      const slotR = [gx + 4, sY + 2, gw - 8, Math.max(rowH * 0.5, eY - sY - 4)]
      const accepted = m.T > 2.55
      if (kc > 0) {
        const rx = lerp(cx0, slotR[0], km)
        const ry = lerp(cy0 + (1 - kc) * u * 6, slotR[1], km)
        const rw = lerp(CW, slotR[2], km)
        const rh = lerp(CH, slotR[3], km)
        const rad = lerp(CW * 0.05, rowH * 0.12, km)
        c.save()
        c.globalAlpha *= clamp(kc * 1.5)
        if (km < 1) shadow(c, 'rgba(0,0,0,0.4)', CW * 0.08 * (1 - km), CW * 0.03 * (1 - km))
        fillRR(c, rx, ry, rw, rh, rad, km > 0.5 ? rgba(acc, lerp(1, 0.32, clamp((km - 0.5) * 2))) : '#FFFFFF')
        noShadow(c)
        if (km < 0.4) {
          // 卡片内容
          const ca = 1 - km / 0.4
          const L = rx + CW * 0.07
          const tfs = CH * 0.11
          c.save()
          c.globalAlpha *= ca
          fillRR(c, L, ry + CH * 0.1, CW * 0.2, CH * 0.075, CH * 0.0375, rgba(acc, 0.15))
          text(c, '会议邀请', L + CW * 0.1, ry + CH * 0.138, { size: CH * 0.045, weight: 800, fam: 'sans', color: acc })
          text(c, m.s('text'), L, ry + CH * 0.29, { size: tfs, weight: 900, fam: 'sans', color: INK, align: 'left', maxW: CW * 0.86 })
          icon(c, 'clock', L + CH * 0.035, ry + CH * 0.45, CH * 0.07, '#6B7280')
          text(c, m.s('time'), L + CH * 0.1, ry + CH * 0.455, { size: CH * 0.058, weight: 700, fam: 'sans', color: '#374151', align: 'left', maxW: CW * 0.7 })
          icon(c, 'map-pin', L + CH * 0.035, ry + CH * 0.56, CH * 0.07, '#6B7280')
          text(c, m.s('place'), L + CH * 0.1, ry + CH * 0.565, { size: CH * 0.058, weight: 700, fam: 'sans', color: '#374151', align: 'left', maxW: CW * 0.75 })
          // 参会人
          const AV = ['#F97316', '#22C55E', '#3B82F6', '#EC4899']
          AV.forEach((col, i) => {
            const ax = L + CH * 0.06 + i * CH * 0.09
            dot(c, ax, ry + CH * 0.73, CH * 0.06, '#FFFFFF')
            dot(c, ax, ry + CH * 0.73, CH * 0.052, col)
            text(c, '王李张陈'[i], ax, ry + CH * 0.733, { size: CH * 0.05, weight: 800, fam: 'sans', color: '#FFFFFF' })
          })
          text(c, '+3', L + CH * 0.42, ry + CH * 0.733, { size: CH * 0.05, weight: 800, fam: 'num', color: '#6B7280', align: 'left' })
          // 按钮
          const bw = CW * 0.24
          const bh = CH * 0.13
          const bx2 = rx + CW * 0.93 - bw
          const by2 = ry + CH * 0.8 - bh / 2
          const press = clamp(1 - Math.abs(m.T - 2.55) / 0.12)
          strokeRR(c, bx2 - bw - CW * 0.03, by2, bw, bh, bh / 2, '#D1D5DB', 1.2)
          text(c, '拒绝', bx2 - bw / 2 - CW * 0.03, by2 + bh / 2, { size: bh * 0.42, weight: 800, fam: 'sans', color: '#6B7280' })
          c.save()
          c.translate(bx2 + bw / 2, by2 + bh / 2)
          c.scale(1 - press * 0.08, 1 - press * 0.08)
          fillRR(c, -bw / 2, -bh / 2, bw, bh, bh / 2, accepted ? shade(acc, -0.15) : acc)
          text(c, accepted ? '已接受' : '接受', 0, bh * 0.02, { size: bh * 0.42, weight: 800, fam: 'sans', color: onColor(acc) })
          c.restore()
          // 鼠标
          const kcur = m.k(1.8, 0.6, E.io3)
          if (kcur > 0) {
            const tx = bx2 + bw * 0.6
            const ty = by2 + bh * 0.6
            cursor(c, lerp(tx + CW * 0.3, tx, kcur), lerp(ty + CH * 0.5, ty, kcur), CH * 0.11, press)
          }
          c.restore()
        } else {
          // 已变成日程块
          const ca = clamp((km - 0.5) * 2)
          fillRR(c, rx, ry, Math.max(2, rowH * 0.06), rh, [rowH * 0.12, 0, 0, rowH * 0.12], acc)
          text(c, m.s('text'), rx + rowH * 0.3, ry + Math.min(rh / 2, rowH * 0.32), { size: fs, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left', a: ca, maxW: rw * 0.7 })
          icon(c, 'check', rx + rw - rowH * 0.35, ry + Math.min(rh / 2, rowH * 0.32), rowH * 0.3, '#FFFFFF', { a: ca, lw: 3 })
        }
        c.restore()
      }
      // 落位闪一下
      const fl = m.T - 3.3
      if (fl > 0 && fl < 0.5) {
        strokeRR(c, slotR[0] - 2, slotR[1] - 2, slotR[2] + 4, slotR[3] + 4, rowH * 0.14, rgba(acc, 1 - fl / 0.5), Math.max(1.5, u * 0.35))
      }
      c.restore()
    }
  }),

  motion({
    id: 'wk-inbox-zero',
    name: '邮件清零',
    cat: 'work',
    sec: 6,
    build: 3.8,
    note: '收件箱清零：深色邮件客户端列表（头像、发件人、主题、时间、未读蓝点），抬头的未读数从 128 开始往下掉；邮件一封接一封向左滑走、露出绿色「归档」底和对勾，下面的邮件往上补位；最后列表空了，中间出现一个打开的信封图标和「Inbox Zero」、一圈小彩点散开。效率提升、周一清邮件、打工人日常、时间管理技巧用',
    params: [
      P.text('text', '邮件主题（分号分隔）', '【提醒】周报今天 18:00 截止；Re: 方案第三版意见；报销单已驳回，请补充发票；下周团建投票；客户需求变更确认；系统维护通知；面试安排确认；季度预算审批'),
      P.num('unread', '起始未读数', 128, 1, 9999, 1),
      P.text('done', '清空后标题', 'Inbox Zero'),
      P.accent('#3B82F6')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#3B82F6')
      const subs = items(m.s('text'), 8)
      const kIn = m.k(0, 0.55, E.out3)
      if (kIn <= 0 || !subs.length) return
      const FROM = ['HR 小王', '产品 · 阿杰', '财务部', '行政小助手', '客户 · 张总', 'IT 运维', '招聘组', '老板']
      const AV = ['#F97316', '#8B5CF6', '#10B981', '#EC4899', '#0EA5E9', '#64748B', '#EAB308', '#EF4444']
      const n = subs.length
      const PW = m.P ? z.W : h * 0.95
      const head = m.P ? u * 12 : h * 0.1
      const rowH = m.P ? u * 13 : h * 0.105
      const V = 5
      const PH = head + rowH * V + rowH * 0.2
      const px = w / 2 - PW / 2
      const py = (m.P ? h * 0.44 : h * 0.5) - PH / 2
      const t0 = 1.1
      const per = 0.3
      // 每封邮件：滑走 0..0.55、收起 0.55..1
      const prog = (j: number): number => clamp((m.T - t0 - j * per) / 0.42)
      let gone = 0
      for (let j = 0; j < n; j++) gone += E.io2(clamp((prog(j) - 0.55) / 0.45))
      const N0 = Math.round(clamp(m.n('unread', 128), 1, 9999))
      const unread = Math.max(0, Math.round(N0 * (1 - gone / n)))
      const fs = rowH * 0.2
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, px, py + (1 - kIn) * u * 4, PW, PH, PW * 0.035, { a: 0.88 })
      // 抬头
      icon(c, 'mail', px + head * 0.5, py + head * 0.5, head * 0.36, '#FFFFFF')
      text(c, '收件箱', px + head * 0.9, py + head * 0.52, { size: head * 0.3, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left' })
      const us = String(unread)
      const bw = measure(c, us, { size: head * 0.24, weight: 800, fam: 'num' }) + head * 0.36
      fillRR(c, px + head * 0.9 + head * 1.55, py + head * 0.52 - head * 0.17, bw, head * 0.34, head * 0.17, unread ? '#EF4444' : '#22C55E')
      text(c, us, px + head * 0.9 + head * 1.55 + bw / 2, py + head * 0.53, { size: head * 0.24, weight: 800, fam: 'num', color: '#FFFFFF' })
      icon(c, 'search', px + PW - head * 0.5, py + head * 0.5, head * 0.32, 'rgba(255,255,255,0.6)')
      line(c, px, py + head, px + PW, py + head, 'rgba(255,255,255,0.08)', 1)
      // 列表
      c.save()
      c.beginPath()
      c.rect(px, py + head, PW, PH - head)
      c.clip()
      let shift = 0
      for (let j = 0; j < n; j++) {
        const p = prog(j)
        const col = E.io2(clamp((p - 0.55) / 0.45))
        const y = py + head + (j - shift) * rowH
        shift += col
        if (col >= 1) continue
        if (y > py + PH) continue
        const rh = rowH * (1 - col)
        const sw = E.in3(clamp(p / 0.55))
        const ox = -sw * PW * 1.05
        c.save()
        c.beginPath()
        c.rect(px, y, PW, rh)
        c.clip()
        if (sw > 0) {
          fillRR(c, px, y + 1, PW, rowH - 2, 0, '#16A34A')
          const ix = Math.max(px + PW * 0.82, px + PW + ox + rowH * 0.2)
          icon(c, 'check', ix, y + rowH / 2, rowH * 0.3, '#FFFFFF', { lw: 3 })
          text(c, '归档', ix - rowH * 0.32, y + rowH / 2, { size: fs, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'right' })
        }
        c.translate(ox, 0)
        fillRR(c, px, y, PW, rowH, 0, sw > 0 ? '#1B1F2A' : 'rgba(0,0,0,0)')
        const ax = px + rowH * 0.55
        dot(c, ax, y + rowH / 2, rowH * 0.27, AV[j % AV.length])
        text(c, FROM[j % FROM.length].slice(0, 1), ax, y + rowH / 2 + fs * 0.05, { size: rowH * 0.24, weight: 800, fam: 'sans', color: '#FFFFFF' })
        const tx = px + rowH * 1.05
        text(c, FROM[j % FROM.length], tx, y + rowH * 0.34, { size: fs * 1.05, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left' })
        text(c, subs[j], tx, y + rowH * 0.66, { size: fs * 0.95, weight: 500, fam: 'sans', color: 'rgba(255,255,255,0.62)', align: 'left', maxW: PW - rowH * 1.6 })
        text(c, `${9 + (j % 3)}:${String((j * 17) % 60).padStart(2, '0')}`, px + PW - rowH * 0.3, y + rowH * 0.34, { size: fs * 0.8, weight: 600, fam: 'num', color: 'rgba(255,255,255,0.45)', align: 'right' })
        dot(c, px + PW - rowH * 0.4, y + rowH * 0.66, rowH * 0.06, acc)
        line(c, tx, y + rowH, px + PW, y + rowH, 'rgba(255,255,255,0.06)', 1)
        c.restore()
      }
      c.restore()
      // 清空状态
      const kz = m.k(t0 + (n - 1) * per + 0.5, 0.55, E.outBack)
      if (kz > 0) {
        const ecx = px + PW / 2
        const ecy = py + head + (PH - head) * 0.42
        const R = rowH * 0.75
        c.save()
        c.translate(ecx, ecy)
        c.scale(kz, kz)
        dot(c, 0, 0, R, rgba(acc, 0.2))
        icon(c, 'mail-opened', 0, 0, R * 1.05, '#FFFFFF', { lw: 1.6 })
        c.restore()
        text(c, m.s('done'), ecx, ecy + R * 1.65, { size: rowH * 0.36, weight: 900, fam: 'en', color: '#FFFFFF', a: clamp(kz) })
        text(c, '今日邮件已全部处理', ecx, ecy + R * 2.3, { size: rowH * 0.2, weight: 600, fam: 'sans', color: 'rgba(255,255,255,0.6)', a: clamp(kz) })
        const db = m.T - (t0 + (n - 1) * per + 0.5)
        if (db > 0 && db < 1.2) {
          const q = db / 1.2
          c.beginPath()
          for (let i = 0; i < 18; i++) {
            const a = (i / 18) * TAU + hash(i, 3) * 0.3
            const d = R * (1.2 + E.out3(q) * 1.8)
            const pr = R * 0.06 * (1 - q)
            c.moveTo(ecx + Math.cos(a) * d + pr, ecy + Math.sin(a) * d)
            c.arc(ecx + Math.cos(a) * d, ecy + Math.sin(a) * d, pr, 0, TAU)
          }
          c.fillStyle = rgba('#FFD34D', 0.9)
          c.fill()
        }
      }
      c.restore()
    }
  }),

  motion({
    id: 'wk-okr-tree',
    name: 'OKR 目标树',
    cat: 'work',
    sec: 7,
    build: 3,
    note: 'OKR 目标拆解：左边（竖屏在上方）一张目标卡「O」带总进度环，三根曲线从目标卡长出来连到三张关键结果卡「KR1/2/3」，连线上有光点不停往下游跑；每张 KR 卡里进度条依次涨到各自的百分比，右侧状态胶囊按进度自动变色（<60% 有风险、≥90% 已达成、其余进行中），目标卡的总进度环跟着涨到平均值。季度规划、目标管理、团队复盘、管理干货用',
    params: [
      P.text('text', '目标 O', '让 10 万用户爱上新版本'),
      P.text('krs', '关键结果（名称:百分比，分号分隔）', 'DAU 提升到 3 万:72；次日留存达到 45%:54；NPS 达到 50:92'),
      P.accent('#10B981')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#10B981')
      const kIn = m.k(0, 0.55, E.outBack)
      if (kIn <= 0) return
      const krs = items(m.s('krs'), 4).map((s) => {
        const mm = s.match(/^(.*?)[:：]\s*(\d+(?:\.\d+)?)\s*%?\s*$/)
        return mm ? { name: mm[1].trim(), p: clamp(Number(mm[2]) / 100) } : { name: s, p: 0.5 }
      })
      const n = Math.max(1, krs.length)
      const avg = krs.reduce((a, b) => a + b.p, 0) / n
      const status = (p: number): [string, string] => (p >= 0.9 ? ['已达成', '#22C55E'] : p < 0.6 ? ['有风险', '#F97316'] : ['进行中', '#3B82F6'])
      // 布局
      const OW = m.P ? z.W * 0.9 : w * 0.3
      const OH = m.P ? h * 0.15 : h * 0.34
      const ox = m.P ? w / 2 - OW / 2 : z.L + w * 0.02
      const oy = m.P ? h * 0.13 : h / 2 - OH / 2
      const KW = m.P ? z.W * 0.78 : w * 0.38
      const KH = m.P ? h * 0.1 : h * 0.17
      const kx = m.P ? z.R - KW : z.R - KW - w * 0.02
      const ky = (i: number): number => (m.P ? oy + OH + h * 0.06 + i * (KH + h * 0.035) : h / 2 + (i - (n - 1) / 2) * (KH + h * 0.05) - KH / 2)
      c.save()
      c.globalAlpha = m.A * clamp(kIn)
      // 连线 + 光点
      krs.forEach((_, i) => {
        const kl = m.k(0.6 + i * 0.15, 0.6, E.io2)
        if (kl <= 0) return
        const [x0, y0] = m.P ? [ox + OW * 0.08, oy + OH] : [ox + OW, oy + OH / 2]
        const [x1, y1] = m.P ? [kx, ky(i) + KH / 2] : [kx, ky(i) + KH / 2]
        const bez = (t: number): [number, number] => {
          if (m.P) {
            const c1: [number, number] = [x0, lerp(y0, y1, 0.8)]
            const c2: [number, number] = [lerp(x0, x1, 0.3), y1]
            const mt = 1 - t
            return [mt ** 3 * x0 + 3 * mt * mt * t * c1[0] + 3 * mt * t * t * c2[0] + t ** 3 * x1, mt ** 3 * y0 + 3 * mt * mt * t * c1[1] + 3 * mt * t * t * c2[1] + t ** 3 * y1]
          }
          const mx = (x0 + x1) / 2
          const mt = 1 - t
          return [mt ** 3 * x0 + 3 * mt * mt * t * mx + 3 * mt * t * t * mx + t ** 3 * x1, mt ** 3 * y0 + 3 * mt * mt * t * y0 + 3 * mt * t * t * y1 + t ** 3 * y1]
        }
        c.beginPath()
        for (let s = 0; s <= 30; s++) {
          const [px, py] = bez((s / 30) * kl)
          if (s) c.lineTo(px, py)
          else c.moveTo(px, py)
        }
        c.strokeStyle = rgba(acc, 0.55)
        c.lineWidth = Math.max(1.5, u * 0.35)
        c.stroke()
        if (kl >= 1) {
          for (let j = 0; j < 2; j++) {
            const [px, py] = bez(fract(m.t * 0.45 + j * 0.5 + i * 0.17))
            dot(c, px, py, u * 0.7, '#FFFFFF')
            glow(c, px, py, u * 2.4, acc, 0.6)
          }
        }
        dot(c, x1, y1, u * 0.6, acc)
      })
      // 目标卡
      glass(c, ox, oy, OW, OH, Math.min(OW, OH) * 0.1, { a: 0.88 })
      const R = m.P ? OH * 0.32 : OH * 0.24
      const rcx = m.P ? ox + OW - R * 1.5 : ox + OW / 2
      const rcy = m.P ? oy + OH / 2 : oy + OH * 0.66
      const kr = m.k(1.2, 1.4 + n * 0.25, E.out3)
      c.beginPath()
      c.arc(rcx, rcy, R, 0, TAU)
      c.strokeStyle = 'rgba(255,255,255,0.1)'
      c.lineWidth = R * 0.18
      c.stroke()
      c.beginPath()
      c.arc(rcx, rcy, R, -Math.PI / 2, -Math.PI / 2 + TAU * avg * kr)
      c.strokeStyle = acc
      c.lineCap = 'round'
      c.stroke()
      c.lineCap = 'butt'
      text(c, `${Math.round(avg * kr * 100)}%`, rcx, rcy + R * 0.05, { size: R * 0.55, weight: 900, fam: 'num', color: '#FFFFFF' })
      const tagS = m.P ? OH * 0.16 : OH * 0.09
      const tagX = ox + OW * 0.06
      const tagY = m.P ? oy + OH * 0.28 : oy + OH * 0.13
      fillRR(c, tagX, tagY - tagS * 0.7, tagS * 1.6, tagS * 1.4, tagS * 0.35, acc)
      text(c, 'O', tagX + tagS * 0.8, tagY + tagS * 0.04, { size: tagS, weight: 900, fam: 'en', color: onColor(acc) })
      text(c, 'Q4 目标', tagX + tagS * 2.1, tagY, { size: tagS * 0.75, weight: 700, fam: 'sans', color: 'rgba(255,255,255,0.6)', align: 'left' })
      const ofs = m.P ? OH * 0.17 : OH * 0.1
      text(c, m.s('text'), m.P ? tagX : ox + OW / 2, m.P ? oy + OH * 0.66 : oy + OH * 0.32, { size: ofs, weight: 900, fam: 'sans', color: '#FFFFFF', align: m.P ? 'left' : 'center', maxW: m.P ? OW - R * 3.4 : OW * 0.88 })
      // KR 卡
      krs.forEach((kr0, i) => {
        const kk = E.outBack(clamp((m.T - 0.9 - i * 0.15) / 0.45))
        if (kk <= 0) return
        const y = ky(i)
        c.save()
        c.translate(kx + KW / 2, y + KH / 2)
        c.scale(kk, kk)
        c.translate(-(kx + KW / 2), -(y + KH / 2))
        glass(c, kx, y, KW, KH, KH * 0.16, { a: 0.85 })
        const fs = KH * 0.2
        fillRR(c, kx + KW * 0.04, y + KH * 0.16, fs * 2.4, fs * 1.3, fs * 0.3, 'rgba(255,255,255,0.12)')
        text(c, `KR${i + 1}`, kx + KW * 0.04 + fs * 1.2, y + KH * 0.16 + fs * 0.67, { size: fs * 0.8, weight: 900, fam: 'en', color: acc })
        text(c, kr0.name, kx + KW * 0.04 + fs * 2.9, y + KH * 0.16 + fs * 0.65, { size: fs, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: KW * 0.56 })
        const kp = m.k(1.3 + i * 0.25, 1.2, E.out3) * kr0.p
        const [sl, sc] = status(kr0.p)
        const showS = kp >= kr0.p - 0.001
        const sw = measure(c, sl, { size: fs * 0.75, weight: 800, fam: 'sans' }) + fs
        fillRR(c, kx + KW * 0.96 - sw, y + KH * 0.16, sw, fs * 1.3, fs * 0.65, showS ? rgba(sc, 0.22) : 'rgba(255,255,255,0.06)')
        text(c, showS ? sl : '…', kx + KW * 0.96 - sw / 2, y + KH * 0.16 + fs * 0.67, { size: fs * 0.75, weight: 800, fam: 'sans', color: showS ? sc : 'rgba(255,255,255,0.5)' })
        const bx = kx + KW * 0.04
        const bw = KW * 0.76
        const byy = y + KH * 0.68
        fillRR(c, bx, byy - KH * 0.06, bw, KH * 0.12, KH * 0.06, 'rgba(255,255,255,0.1)')
        if (kp > 0) fillRR(c, bx, byy - KH * 0.06, Math.max(KH * 0.12, bw * kp), KH * 0.12, KH * 0.06, lin(c, bx, 0, bx + bw, 0, [shade(acc, -0.2), shade(acc, 0.2)]))
        text(c, `${Math.round(kp * 100)}%`, kx + KW * 0.96, byy, { size: fs * 1.05, weight: 900, fam: 'num', color: '#FFFFFF', align: 'right' })
        c.restore()
      })
      c.restore()
    }
  }),

  motion({
    id: 'wk-weekly-report',
    name: '周报提交',
    cat: 'work',
    sec: 7,
    build: 3.6,
    note: '周报文档：一页白色文档滑上来（抬头「周报 · 第 41 周」、姓名日期），「本周完成」一条条打字出现并打上绿勾，「下周计划」列出要点，底部三个数据小卡数字滚动、带迷你折线；最后鼠标点下「提交」，一只纸飞机从按钮飞出、拖着虚线飞向右上角，顶部弹出「已发送给 主管」提示。周五写周报、工作复盘、职场汇报技巧用',
    params: [
      P.text('title', '抬头', '周报 · 第 41 周'),
      P.text('done', '本周完成（分号分隔）', '完成首页改版上线；修复 12 个线上问题；输出竞品分析报告'),
      P.text('plan', '下周计划（分号分隔）', '启动会员体系设计；推进埋点方案落地'),
      P.text('stats', '数据（名称:数值，分号分隔）', '转化率:+18%；工时:42h；需求:9 个'),
      P.text('to', '提交提示', '已发送给 主管 · 王总'),
      P.accent('#2563EB')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#2563EB')
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const done = items(m.s('done'), 4)
      const plan = items(m.s('plan'), 3)
      const stats = items(m.s('stats'), 3).map((s) => {
        const mm = s.match(/^(.*?)[:：](.*)$/)
        return mm ? [mm[1].trim(), mm[2].trim()] : [s, '']
      })
      const DW = m.P ? w * 0.86 : h * 0.72
      const fs = DW * 0.036
      const lh = fs * 1.9
      const DH = fs * 7 + done.length * lh + fs * 2.6 + plan.length * lh + fs * 9.8
      const dx = w / 2 - DW / 2
      const dy = (m.P ? h * 0.46 : h * 0.52) - DH / 2 + (1 - kIn) * h * 0.3
      c.save()
      c.globalAlpha = m.A * clamp(kIn * 1.3)
      shadow(c, 'rgba(0,0,0,0.4)', DW * 0.06, DW * 0.02)
      fillRR(c, dx, dy, DW, DH, DW * 0.025, '#FFFFFF')
      noShadow(c)
      fillRR(c, dx, dy, DW, fs * 0.5, [DW * 0.025, DW * 0.025, 0, 0], acc)
      const L = dx + DW * 0.07
      text(c, m.s('title'), L, dy + fs * 2.4, { size: fs * 1.6, weight: 900, fam: 'sans', color: INK, align: 'left', maxW: DW * 0.6 })
      text(c, '运营部 林晓 · 10.06 – 10.10', L, dy + fs * 4.1, { size: fs * 0.85, weight: 600, fam: 'sans', color: '#6B7280', align: 'left' })
      icon(c, 'file-text', dx + DW * 0.9, dy + fs * 2.6, fs * 2, rgba(acc, 0.8))
      line(c, L, dy + fs * 5.2, dx + DW * 0.93, dy + fs * 5.2, '#E5E7EB', 1)
      let y = dy + fs * 6.6
      const sec = (title: string, col: string): void => {
        fillRR(c, L, y - fs * 0.6, fs * 0.25, fs * 1.2, fs * 0.12, col)
        text(c, title, L + fs * 0.6, y, { size: fs * 1.05, weight: 900, fam: 'sans', color: INK, align: 'left' })
        y += lh
      }
      sec('本周完成', '#22C55E')
      done.forEach((s, i) => {
        const t0 = 0.7 + i * 0.35
        const kt = clamp((m.T - t0) / 0.3)
        if (kt <= 0) {
          y += lh
          return
        }
        const chs = Array.from(s)
        const shown = chs.slice(0, Math.round(chs.length * kt)).join('')
        text(c, shown, L + fs * 1.9, y, { size: fs, weight: 600, fam: 'sans', color: '#1F2937', align: 'left', maxW: DW * 0.78 })
        const kc = clamp((m.T - t0 - 0.3) / 0.2)
        dot(c, L + fs * 0.75, y, fs * 0.55, kc > 0 ? rgba('#22C55E', 0.15 + 0.85 * kc) : '#F3F4F6')
        if (kc > 0) icon(c, 'check', L + fs * 0.75, y, fs * 0.8, '#FFFFFF', { lw: 3.2, k: kc })
        y += lh
      })
      y += fs * 0.6
      sec('下周计划', acc)
      plan.forEach((s, i) => {
        const kt = clamp((m.T - 0.8 - done.length * 0.35 - i * 0.25) / 0.3)
        dot(c, L + fs * 0.75, y, fs * 0.22, rgba(acc, kt))
        text(c, s, L + fs * 1.9, y, { size: fs, weight: 600, fam: 'sans', color: '#1F2937', align: 'left', a: kt, maxW: DW * 0.78 })
        y += lh
      })
      // 数据小卡
      const sy = y + fs * 0.4
      const sn = Math.max(1, stats.length)
      const sgap = fs * 0.7
      const sw = (DW * 0.86 - sgap * (sn - 1)) / sn
      const sh = fs * 3.6
      stats.forEach(([name, val], i) => {
        const ks = E.outBack(clamp((m.T - 1.9 - i * 0.12) / 0.4))
        if (ks <= 0) return
        const sx = L + i * (sw + sgap)
        c.save()
        c.translate(sx + sw / 2, sy + sh / 2)
        c.scale(ks, ks)
        fillRR(c, -sw / 2, -sh / 2, sw, sh, fs * 0.5, '#F5F7FB')
        text(c, name, -sw / 2 + fs * 0.6, -sh * 0.22, { size: fs * 0.75, weight: 700, fam: 'sans', color: '#6B7280', align: 'left' })
        const kc = clamp((m.T - 2 - i * 0.12) / 0.8)
        const mm = val.match(/^(.*?)(\d+(?:\.\d+)?)(.*)$/)
        const shownV = mm ? `${mm[1]}${(Number(mm[2]) * E.out3(kc)).toFixed(mm[2].includes('.') ? 1 : 0)}${mm[3]}` : val
        text(c, shownV, -sw / 2 + fs * 0.6, sh * 0.18, { size: fs * 1.25, weight: 900, fam: 'num', color: INK, align: 'left', maxW: sw * 0.62 })
        c.beginPath()
        for (let j = 0; j < 7; j++) {
          const px = sw * 0.12 + j * sw * 0.055
          const py = sh * 0.2 - (0.2 + 0.8 * (0.5 + 0.5 * Math.sin(j * 1.3 + i * 2))) * sh * 0.3 * (j / 6 + 0.4) * kc
          if (j) c.lineTo(px, py)
          else c.moveTo(px, py)
        }
        c.strokeStyle = acc
        c.lineWidth = Math.max(1.2, fs * 0.12)
        c.lineJoin = 'round'
        c.stroke()
        c.restore()
      })
      // 提交按钮 + 鼠标
      const bw = fs * 6
      const bh = fs * 2
      const bx = dx + DW * 0.93 - bw
      const byy = dy + DH - fs * 2.2
      const press = clamp(1 - Math.abs(m.T - 3.2) / 0.12)
      const sent = m.T > 3.2
      c.save()
      c.translate(bx + bw / 2, byy)
      c.scale(1 - press * 0.08, 1 - press * 0.08)
      fillRR(c, -bw / 2, -bh / 2, bw, bh, bh / 2, sent ? '#22C55E' : acc)
      icon(c, sent ? 'check' : 'send', -bw * 0.24, 0, bh * 0.5, '#FFFFFF', { lw: 2.6 })
      text(c, sent ? '已提交' : '提交', bw * 0.08, fs * 0.04, { size: fs * 0.95, weight: 800, fam: 'sans', color: '#FFFFFF' })
      c.restore()
      const kcur = m.k(2.6, 0.55, E.io3)
      if (kcur > 0 && m.T < 3.7) cursor(c, lerp(bx + bw * 1.4, bx + bw * 0.6, kcur), lerp(byy + bh * 2, byy + bh * 0.2, kcur), fs * 1.6, press)
      c.restore()
      // 纸飞机
      const kp = m.k(3.25, 1, E.in2)
      if (kp > 0 && kp < 1) {
        const sx0 = bx + bw / 2
        const sy0 = byy
        const ex = w * 1.05
        const ey = h * 0.05
        const pt = (t: number): [number, number] => [lerp(sx0, ex, t) - Math.sin(t * Math.PI) * w * 0.12, lerp(sy0, ey, t) + Math.sin(t * Math.PI) * h * 0.06]
        c.save()
        c.globalAlpha = m.A
        c.setLineDash([u * 0.8, u * 0.7])
        c.beginPath()
        for (let i = 0; i <= 20; i++) {
          const [px, py] = pt((i / 20) * kp)
          if (i) c.lineTo(px, py)
          else c.moveTo(px, py)
        }
        c.strokeStyle = 'rgba(255,255,255,0.7)'
        c.lineWidth = Math.max(1, u * 0.25)
        c.stroke()
        c.setLineDash([])
        const [px, py] = pt(kp)
        const [qx, qy] = pt(Math.min(1, kp + 0.02))
        const s = u * 3
        c.translate(px, py)
        c.rotate(Math.atan2(qy - py, qx - px))
        c.beginPath()
        c.moveTo(s, 0)
        c.lineTo(-s * 0.8, -s * 0.6)
        c.lineTo(-s * 0.4, 0)
        c.lineTo(-s * 0.8, s * 0.55)
        c.closePath()
        c.fillStyle = '#FFFFFF'
        c.fill()
        c.beginPath()
        c.moveTo(s, 0)
        c.lineTo(-s * 0.4, 0)
        c.lineTo(-s * 0.55, s * 0.3)
        c.closePath()
        c.fillStyle = '#C7D2FE'
        c.fill()
        c.restore()
      }
      // 提示条
      const kt = m.k(3.6, 0.45, E.outBack)
      const to = m.s('to')
      if (kt > 0 && to) {
        const tfs = m.P ? u * 3.8 : u * 3.2
        const tw = measure(c, to, { size: tfs, weight: 800, fam: 'sans' }) + tfs * 3.2
        const th = tfs * 2.3
        const ty = (m.P ? h * 0.1 : h * 0.08) + (1 - clamp(kt)) * -u * 6
        c.save()
        c.globalAlpha = m.A * clamp(kt)
        glass(c, w / 2 - tw / 2, ty - th / 2, tw, th, th / 2, { a: 0.9 })
        dot(c, w / 2 - tw / 2 + th * 0.55, ty, th * 0.3, '#22C55E')
        icon(c, 'check', w / 2 - tw / 2 + th * 0.55, ty, th * 0.36, '#FFFFFF', { lw: 3 })
        text(c, to, w / 2 - tw / 2 + th * 1.05, ty + tfs * 0.04, { size: tfs, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left' })
        c.restore()
      }
    }
  }),

  motion({
    id: 'wk-overtime-night',
    name: '加班夜景',
    cat: 'work',
    sec: 7,
    build: 3.6,
    note: '加班到深夜：一张圆角夜景卡片（深蓝夜空、带光晕的月亮、闪烁星星、远处城市剪影），中间一栋写字楼满是亮着的窗户，随着左上角时钟从 21:58 一路跳到 23:47，窗户一扇扇熄灭，最后只剩一扇还亮着——窗里有个对着电脑屏幕的小人，屏幕蓝光一闪一闪；卡片下面一行「又是最后一个走的」。打工人加班吐槽、深夜 vlog、职场情绪类口播用',
    params: [P.text('text', '下方文字', '又是最后一个走的'), P.text('from', '开始时间', '21:58'), P.text('to', '结束时间', '23:47'), P.accent('#FFD27A')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFD27A')
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const CW = m.P ? z.W : h * 0.8
      const CH = m.P ? h * 0.48 : h * 0.68
      const cx0 = w / 2 - CW / 2
      const cy0 = (m.P ? h * 0.4 : h * 0.44) - CH / 2 + (1 - kIn) * u * 5
      const rad = CW * 0.04
      c.save()
      c.globalAlpha = m.A * kIn
      shadow(c, 'rgba(0,0,0,0.5)', CW * 0.06, CW * 0.02)
      fillRR(c, cx0, cy0, CW, CH, rad, '#0B1230')
      noShadow(c)
      c.save()
      rr(c, cx0, cy0, CW, CH, rad)
      c.clip()
      c.fillStyle = lin(c, 0, cy0, 0, cy0 + CH, ['#0A0F2C', '#1A2457', '#2E2F6B'])
      c.fillRect(cx0, cy0, CW, CH)
      // 星星（合批）
      c.beginPath()
      for (let i = 0; i < 40; i++) {
        const sx = cx0 + hash(i, 11) * CW
        const sy = cy0 + hash(i, 12) * CH * 0.55
        const tw = 0.5 + 0.5 * Math.sin(m.t * (1 + hash(i, 13) * 2) + i)
        const r = CW * (0.0015 + hash(i, 14) * 0.002) * (0.5 + tw * 0.6)
        c.moveTo(sx + r, sy)
        c.arc(sx, sy, r, 0, TAU)
      }
      c.fillStyle = 'rgba(255,255,255,0.8)'
      c.fill()
      // 月亮
      const mx = cx0 + CW * 0.8
      const my = cy0 + CH * 0.2
      const mr = CW * 0.05
      glow(c, mx, my, mr * 4, '#BFD0FF', 0.35)
      dot(c, mx, my, mr, '#F4F1DE')
      dot(c, mx - mr * 0.3, my - mr * 0.2, mr * 0.18, 'rgba(200,196,170,0.6)')
      dot(c, mx + mr * 0.25, my + mr * 0.3, mr * 0.12, 'rgba(200,196,170,0.6)')
      // 远处天际线
      c.beginPath()
      c.moveTo(cx0, cy0 + CH)
      let x = cx0
      for (let i = 0; x < cx0 + CW; i++) {
        const bw = CW * (0.04 + hash(i, 21) * 0.06)
        const bh = CH * (0.12 + hash(i, 22) * 0.2)
        c.lineTo(x, cy0 + CH - bh)
        c.lineTo(x + bw, cy0 + CH - bh)
        x += bw
      }
      c.lineTo(cx0 + CW, cy0 + CH)
      c.closePath()
      c.fillStyle = '#141A3F'
      c.fill()
      // 远处零星灯（合批）
      c.beginPath()
      for (let i = 0; i < 30; i++) {
        const lx = cx0 + hash(i, 23) * CW
        const ly = cy0 + CH * (0.85 + hash(i, 24) * 0.12)
        if (fract(m.t * 0.1 + hash(i, 25)) > 0.7) continue
        c.rect(lx, ly, CW * 0.006, CW * 0.006)
      }
      c.fillStyle = rgba(acc, 0.55)
      c.fill()
      // 主楼
      const BW = CW * 0.42
      const BH = CH * 0.78
      const bx = cx0 + CW * 0.29
      const by = cy0 + CH - BH
      fillRR(c, bx, by, BW, BH + 4, [CW * 0.01, CW * 0.01, 0, 0], lin(c, bx, 0, bx + BW, 0, ['#232B5C', '#1B2250', '#151A40']))
      fillRR(c, bx + BW * 0.4, by - CH * 0.05, BW * 0.2, CH * 0.05, 0, '#1B2250')
      line(c, bx + BW / 2, by - CH * 0.05, bx + BW / 2, by - CH * 0.12, '#2A3370', Math.max(1, CW * 0.004))
      dot(c, bx + BW / 2, by - CH * 0.12, CW * 0.004, Math.sin(m.t * 4) > 0 ? '#FF4D5E' : '#5A1A26')
      const cols = 6
      const rows = 9
      const gx = BW * 0.08
      const gy = BH * 0.05
      const ww = (BW - gx * 2) / cols
      const wh = (BH * 0.9 - gy) / rows
      const mine = [5, 3]
      const tOff = (i: number): number => 0.7 + hash(i, 31) * 2.6
      // 亮窗（合批）+ 暗窗
      const lit = new Path2D()
      const dark = new Path2D()
      for (let r = 0; r < rows; r++) {
        for (let cc = 0; cc < cols; cc++) {
          const i = r * cols + cc
          const wx = bx + gx + cc * ww + ww * 0.14
          const wy = by + gy + r * wh + wh * 0.16
          const isMine = r === mine[0] && cc === mine[1]
          const on = isMine || (hash(i, 32) < 0.85 && m.T < tOff(i))
            ; (on ? lit : dark).rect(wx, wy, ww * 0.72, wh * 0.6)
        }
      }
      c.fillStyle = '#10142F'
      c.fill(dark)
      c.fillStyle = lin(c, 0, by, 0, by + BH, [shade(acc, 0.2), acc])
      c.fill(lit)
      // 我的那扇窗：小人 + 屏幕
      const wx = bx + gx + mine[1] * ww + ww * 0.14
      const wy = by + gy + mine[0] * wh + wh * 0.16
      const W2 = ww * 0.72
      const H2 = wh * 0.6
      const alone = clamp((m.T - 3.2) / 0.5)
      glow(c, wx + W2 / 2, wy + H2 / 2, ww * (1.2 + alone), acc, 0.25 + alone * 0.25)
      const flick = 0.75 + 0.25 * Math.sin(m.t * 9) * Math.sin(m.t * 3.3)
      fillRR(c, wx + W2 * 0.52, wy + H2 * 0.3, W2 * 0.32, H2 * 0.32, 1, rgba('#7FB4FF', flick))
      dot(c, wx + W2 * 0.32, wy + H2 * 0.38, H2 * 0.13, '#2A2440')
      fillRR(c, wx + W2 * 0.2, wy + H2 * 0.5, W2 * 0.24, H2 * 0.5, H2 * 0.08, '#2A2440')
      c.restore()
      // 时钟
      const f0 = toMin(m.s('from', '21:58'))
      let f1 = toMin(m.s('to', '23:47'))
      if (f1 < f0) f1 += 1440
      const kt = m.k(0.6, 2.8, E.io2)
      const tm = hhmm(lerp(f0, f1, kt))
      const cfs = CW * 0.055
      const tw = measure(c, tm, { size: cfs, weight: 800, fam: 'num' }) + cfs * 1.8
      glass(c, cx0 + CW * 0.04, cy0 + CW * 0.04, tw, cfs * 1.7, cfs * 0.4, { a: 0.6 })
      icon(c, 'moon', cx0 + CW * 0.04 + cfs * 0.75, cy0 + CW * 0.04 + cfs * 0.85, cfs * 0.8, acc)
      text(c, tm, cx0 + CW * 0.04 + cfs * 1.4, cy0 + CW * 0.04 + cfs * 0.87, { size: cfs, weight: 800, fam: 'num', color: '#FFFFFF', align: 'left' })
      c.restore()
      // 下方文字
      const ks = m.k(3.5, 0.6, E.out3)
      const s = m.s('text')
      if (ks > 0 && s) {
        const fs = m.P ? u * 6.5 : u * 5.2
        text(c, s, w / 2, cy0 + CH + fs * 1.2 + (1 - ks) * u * 2, { size: fs, weight: 800, fam: 'sans', color: '#FFFFFF', a: ks * m.A, shadow: HALO, blur: u * 2, maxW: z.W })
      }
    }
  }),

  motion({
    id: 'wk-payslip',
    name: '工资条打印',
    cat: 'work',
    sec: 7,
    build: 3.4,
    note: '工资条：画面下方一台小票打印机，白色工资条「滋滋」一截一截往上吐出来，顶上是锯齿撕口，依次打出月份抬头、基本工资、绩效、加班费、社保公积金、个税等明细（扣款是红色负数），一道虚线后「实发工资」大数字从 0 滚到最终金额，最后盖上红色「已发放」章。发工资日、薪资拆解、打工人账单、理财类口播用',
    params: [
      P.text('title', '抬头', '工资条 · 2026 年 9 月'),
      P.text('rows', '明细（名称:金额，分号分隔）', '基本工资:12000；绩效奖金:3200；加班费:0；社保个人:-1180；公积金个人:-1440；个人所得税:-620'),
      P.text('stamp', '印章文字', '已发放'),
      P.accent('#E11D48')
    ],
    draw(m) {
      const { c, w, h } = m
      const acc = m.col('accent', '#E11D48')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const rows = items(m.s('rows'), 8).map((s) => {
        const mm = s.match(/^(.*?)[:：]\s*([-+]?\d+(?:\.\d+)?)\s*$/)
        return mm ? { name: mm[1].trim(), v: Number(mm[2]) } : { name: s, v: 0 }
      })
      const total = rows.reduce((a, b) => a + b.v, 0)
      const RW = m.P ? w * 0.62 : h * 0.5
      const fs = RW * 0.055
      const lh = fs * 1.9
      const full = fs * 4.4 + rows.length * lh + fs * 6.4
      const slotY = m.P ? h * 0.8 : h * 0.9
      const cx = w / 2
      const money = (v: number): string => `${v < 0 ? '-' : ''}¥${Math.abs(Math.round(v)).toLocaleString('en-US')}`
      // 打印进度：一截一截往外吐
      const kp = clamp((m.T - 0.5) / 2.2)
      const steps = 14
      const st = Math.floor(kp * steps)
      const len = full * Math.min(1, (st + E.out3(clamp((kp * steps - st) * 2.5))) / steps)
      const top = slotY - len
      c.save()
      c.globalAlpha = m.A * kIn
      // 纸
      c.save()
      c.beginPath()
      c.rect(0, 0, w, slotY)
      c.clip()
      const jag = fs * 0.5
      c.beginPath()
      c.moveTo(cx - RW / 2, slotY + 2)
      c.lineTo(cx - RW / 2, top + jag)
      const nz = 16
      for (let i = 0; i <= nz; i++) c.lineTo(cx - RW / 2 + (RW * i) / nz, top + (i % 2 ? 0 : jag))
      c.lineTo(cx + RW / 2, slotY + 2)
      c.closePath()
      shadow(c, 'rgba(0,0,0,0.35)', fs, fs * 0.3)
      c.fillStyle = lin(c, cx - RW / 2, 0, cx + RW / 2, 0, ['#F1F1EE', '#FFFFFF', '#F4F4F1'])
      c.fill()
      noShadow(c)
      const L = cx - RW * 0.42
      const R = cx + RW * 0.42
      let y = top + fs * 2.4
      text(c, m.s('title'), cx, y, { size: fs * 1.1, weight: 900, fam: 'sans', color: INK, maxW: RW * 0.86 })
      y += fs * 1.3
      text(c, '员工：林晓  工号：A0918', cx, y, { size: fs * 0.7, weight: 600, fam: 'mono', color: '#6B7280' })
      y += fs * 0.9
      line(c, L, y, R, y, '#9CA3AF', 1, [fs * 0.3, fs * 0.25])
      y += lh * 0.7
      rows.forEach((r0) => {
        text(c, r0.name, L, y, { size: fs * 0.9, weight: 600, fam: 'sans', color: '#374151', align: 'left' })
        text(c, money(r0.v), R, y, { size: fs * 0.95, weight: 700, fam: 'mono', color: r0.v < 0 ? acc : INK, align: 'right' })
        y += lh
      })
      y -= lh * 0.3
      line(c, L, y, R, y, '#9CA3AF', 1, [fs * 0.3, fs * 0.25])
      y += lh * 0.9
      const kt = m.k(2.8, 0.9, E.out3)
      text(c, '实发工资', L, y, { size: fs * 1.0, weight: 800, fam: 'sans', color: INK, align: 'left' })
      text(c, money(total * kt), R, y, { size: fs * 1.6, weight: 900, fam: 'num', color: INK, align: 'right' })
      y += lh * 1.1
      // 条码
      let bx = L
      c.fillStyle = INK
      for (let i = 0; bx < R; i++) {
        const bw = fs * (0.08 + hash(i, 41) * 0.18)
        if (i % 2 === 0) c.fillRect(bx, y - fs * 0.5, bw, fs)
        bx += bw + fs * 0.08
      }
      // 章
      const ks = m.k(3.7, 0.3, E.in3)
      const stamp = m.s('stamp')
      if (ks > 0 && stamp) {
        const sc = lerp(1.8, 1, ks)
        c.save()
        c.translate(cx + RW * 0.18, top + fs * 4.4 + rows.length * lh * 0.55)
        c.rotate(-0.25)
        c.scale(sc, sc)
        c.globalAlpha *= clamp(ks * 2) * 0.85
        const sw = measure(c, stamp, { size: fs * 1.4, weight: 900, fam: 'sans' }) + fs * 1.2
        strokeRR(c, -sw / 2, -fs * 1.1, sw, fs * 2.2, fs * 0.3, acc, Math.max(2, fs * 0.15))
        text(c, stamp, 0, fs * 0.05, { size: fs * 1.4, weight: 900, fam: 'sans', color: acc })
        c.restore()
      }
      c.restore()
      // 打印机
      const PW2 = RW * 1.25
      const PH2 = fs * 3.2
      shadow(c, 'rgba(0,0,0,0.45)', fs * 1.5, fs * 0.5)
      fillRR(c, cx - PW2 / 2, slotY - PH2 * 0.25, PW2, PH2, fs * 0.6, lin(c, 0, slotY, 0, slotY + PH2, ['#3A3F4B', '#22252E']))
      noShadow(c)
      fillRR(c, cx - RW * 0.53, slotY - fs * 0.15, RW * 1.06, fs * 0.3, fs * 0.15, '#0B0C10')
      const busy = kp > 0 && kp < 1
      dot(c, cx + PW2 * 0.4, slotY + PH2 * 0.35, fs * 0.22, busy && Math.sin(m.t * 20) > 0 ? '#22C55E' : '#14532D')
      text(c, 'PAYROLL', cx - PW2 * 0.38, slotY + PH2 * 0.36, { size: fs * 0.6, weight: 800, fam: 'en', color: 'rgba(255,255,255,0.4)', align: 'left', ls: fs * 0.1 })
      c.restore()
    }
  }),

  motion({
    id: 'wk-org-chart',
    name: '组织架构图',
    cat: 'work',
    sec: 7,
    build: 3.2,
    note: '组织架构：从最上面的负责人卡片开始，直角连线一层层往下长出来，二级部门、三级成员卡片逐层弹出（圆头像 + 名字 + 职位）；最后「我」的卡片亮起强调色描边，头上一个跳动的「我在这」定位标，一束光点沿着连线从「我」一路往上跑到顶层。介绍公司 / 团队、汇报关系、新人入职、职场关系吐槽用',
    params: [
      P.text('ceo', '顶层（名字:职位）', '张总:CEO'),
      P.text('mid', '二级（分号分隔）', '王磊:产品 VP；李娜:技术 VP；陈曦:市场 VP'),
      P.text('team', '三级（挂在第二个下面）', '林晓:前端；我:产品经理；周航:设计'),
      P.text('me', '「我」的名字', '我'),
      P.accent('#F59E0B')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#F59E0B')
      const kIn = m.k(0, 0.4)
      if (kIn <= 0) return
      const parse = (s: string): [string, string] => {
        const mm = s.match(/^(.*?)[:：](.*)$/)
        return mm ? [mm[1].trim(), mm[2].trim()] : [s.trim(), '']
      }
      const top = parse(m.s('ceo'))
      const mid = items(m.s('mid'), 3).map(parse)
      const team = items(m.s('team'), 4).map(parse)
      const me = m.s('me', '我').trim()
      const AV = ['#6366F1', '#0EA5E9', '#10B981', '#EC4899', '#F97316', '#8B5CF6', '#14B8A6']
      const NW = m.P ? z.W * 0.31 : w * 0.18
      const RAT = m.P ? 0.5 : 0.42
      const NH = NW * RAT
      const ys = m.P ? [h * 0.2, h * 0.38, h * 0.56] : [h * 0.2, h * 0.47, h * 0.74]
      const spread = (n: number, i: number, wd: number): number => w / 2 + (i - (n - 1) / 2) * wd
      const midX = mid.map((_, i) => spread(mid.length, i, m.P ? z.W / mid.length : NW * 1.25))
      const pIdx = Math.min(1, mid.length - 1)
      const teamX = team.map((_, i) => {
        const wd = m.P ? z.W / Math.max(3, team.length) : NW * 1.15
        const base = m.P ? w / 2 : midX[pIdx]
        return base + (i - (team.length - 1) / 2) * wd
      })
      const NWs = m.P ? Math.min(NW, (z.W / Math.max(3, team.length)) * 0.92) : NW
      const node = (x: number, y: number, nm: string, role: string, k: number, idx: number, hi: boolean, nw = NW): void => {
        if (k <= 0) return
        const nh = nw * RAT
        c.save()
        c.translate(x, y)
        c.scale(k, k)
        glass(c, -nw / 2, -nh / 2, nw, nh, nh * 0.25, { a: 0.88 })
        if (hi) strokeRR(c, -nw / 2 - 2, -nh / 2 - 2, nw + 4, nh + 4, nh * 0.28, acc, Math.max(2, u * 0.4))
        const ar = nh * 0.3
        const ax = -nw / 2 + nh * 0.45
        dot(c, ax, 0, ar, hi ? acc : AV[idx % AV.length])
        text(c, Array.from(nm)[0] ?? '', ax, nh * 0.02, { size: ar * 1.05, weight: 800, fam: 'sans', color: '#FFFFFF' })
        const tx = ax + ar * 1.5
        text(c, nm, tx, -nh * 0.13, { size: nh * 0.24, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: nw / 2 - tx - nw * 0.05 })
        text(c, role, tx, nh * 0.18, { size: nh * 0.18, weight: 600, fam: 'sans', color: hi ? acc : 'rgba(255,255,255,0.55)', align: 'left', maxW: nw / 2 - tx - nw * 0.05 })
        c.restore()
      }
      // 直角连线（按进度画）
      const elbow = (x0: number, y0: number, x1: number, y1: number, k: number, col: string, lw: number): void => {
        if (k <= 0) return
        const my = (y0 + y1) / 2
        const seg = [Math.abs(my - y0), Math.abs(x1 - x0), Math.abs(y1 - my)]
        const tot = seg[0] + seg[1] + seg[2] || 1
        let left = tot * clamp(k)
        c.beginPath()
        c.moveTo(x0, y0)
        const a = Math.min(left, seg[0])
        c.lineTo(x0, y0 + Math.sign(my - y0) * a)
        left -= a
        if (left > 0) {
          const b = Math.min(left, seg[1])
          c.lineTo(x0 + Math.sign(x1 - x0) * b, my)
          left -= b
          if (left > 0) c.lineTo(x1, my + Math.sign(y1 - my) * Math.min(left, seg[2]))
        }
        c.strokeStyle = col
        c.lineWidth = lw
        c.lineJoin = 'round'
        c.stroke()
      }
      c.save()
      c.globalAlpha = m.A * kIn
      const lw = Math.max(1.5, u * 0.3)
      const lc = 'rgba(255,255,255,0.45)'
      midX.forEach((x, i) => elbow(w / 2, ys[0] + NH / 2, x, ys[1] - NH / 2, m.k(0.5 + i * 0.05, 0.5, E.io2), lc, lw))
      teamX.forEach((x, i) => elbow(midX[pIdx], ys[1] + NH / 2, x, ys[2] - (NWs * RAT) / 2, m.k(1.3 + i * 0.05, 0.5, E.io2), lc, lw))
      node(w / 2, ys[0], top[0], top[1], E.outBack(clamp(m.T / 0.4)), 0, false)
      mid.forEach(([nm, role], i) => node(midX[i], ys[1], nm, role, E.outBack(clamp((m.T - 0.95 - i * 0.1) / 0.4)), i + 1, false))
      let meIdx = -1
      team.forEach(([nm, role], i) => {
        const hi = nm === me && m.T > 2.2
        if (nm === me) meIdx = i
        node(teamX[i], ys[2], nm, role, E.outBack(clamp((m.T - 1.75 - i * 0.1) / 0.4)), i + 4, hi, NWs)
      })
      // 「我在这」+ 往上跑的光点
      if (meIdx >= 0 && m.T > 2.2) {
        const mx = teamX[meIdx]
        const my = ys[2] - (NWs * RAT) / 2
        const kp = m.k(2.2, 0.4, E.outBack)
        const bob = Math.sin(m.t * 4) * u * 0.6
        const ps = m.P ? u * 3.2 : u * 2.6
        const lbl = '我在这'
        const pw = measure(c, lbl, { size: ps, weight: 800, fam: 'sans' }) + ps * 1.4
        c.save()
        c.translate(mx, my - ps * 1.9 + bob)
        c.scale(kp, kp)
        fillRR(c, -pw / 2, -ps * 0.85, pw, ps * 1.7, ps * 0.85, acc)
        c.beginPath()
        c.moveTo(-ps * 0.35, ps * 0.8)
        c.lineTo(0, ps * 1.3)
        c.lineTo(ps * 0.35, ps * 0.8)
        c.closePath()
        c.fillStyle = acc
        c.fill()
        text(c, lbl, 0, ps * 0.04, { size: ps, weight: 800, fam: 'sans', color: onColor(acc) })
        c.restore()
        // 汇报线高亮：我 → 二级 → 顶层
        const kh = m.k(2.6, 0.9, E.io2)
        elbow(mx, ys[2] - (NWs * RAT) / 2, midX[pIdx], ys[1] + NH / 2, clamp(kh * 2), acc, lw * 1.6)
        elbow(midX[pIdx], ys[1] - NH / 2, w / 2, ys[0] + NH / 2, clamp(kh * 2 - 1), acc, lw * 1.6)
      }
      c.restore()
    }
  }),

  motion({
    id: 'wk-slide-deck',
    name: 'PPT 汇报',
    cat: 'work',
    sec: 8,
    build: 2,
    note: '汇报投影：一块带细边框的 16:9 投影幕布，PPT 一页页推着切换——封面大标题 → 柱状图页（柱子依次长高、数值滚动）→ 要点页（三条要点逐条飞入）；图表页上有一个红色激光笔光点带着拖尾在柱子间划来划去、最后圈住最高那根；底部有页码和细进度条。季度汇报、述职答辩、方案讲解、职场 PPT 技巧用',
    params: [
      P.text('text', '封面标题', '2026 Q3 业务复盘'),
      P.text('sub', '封面副标题', '增长团队 · 林晓'),
      P.text('bars', '柱状图（名称:数值，分号分隔）', '7月:320；8月:410；9月:560；10月:680'),
      P.text('points', '要点（分号分隔）', '新用户增长 112%；留存提升 9 个百分点；获客成本下降 23%'),
      P.accent('#E85D2A')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#E85D2A')
      const kIn = m.k(0, 0.55, E.out3)
      if (kIn <= 0) return
      const SW = m.P ? z.W : Math.min(w * 0.62, h * 1.2)
      const SH = SW * 0.5625
      const sx = w / 2 - SW / 2
      const sy = (m.P ? h * 0.4 : h * 0.47) - SH / 2
      const bars = items(m.s('bars'), 6).map((s) => {
        const mm = s.match(/^(.*?)[:：]\s*(\d+(?:\.\d+)?)/)
        return mm ? { k: mm[1].trim(), v: Number(mm[2]) } : { k: s, v: 0 }
      })
      const pts = items(m.s('points'), 4)
      const ts = [0, 2.2, 4.6]
      const tr = 0.5
      const pageAt = (t: number): number => (t >= ts[2] ? 2 : t >= ts[1] ? 1 : 0)
      const pg = pageAt(m.T)
      const q = pg > 0 ? clamp((m.T - ts[pg]) / tr) : 1
      const slide = (i: number, off: number): void => {
        const lt = m.T - ts[i]
        c.save()
        c.translate(off * SW, 0)
        fillRR(c, sx, sy, SW, SH, SW * 0.008, '#FFFFFF')
        fillRR(c, sx, sy, SW * 0.012, SH, 0, acc)
        const fs = SH * 0.06
        if (i === 0) {
          c.fillStyle = lin(c, sx, sy, sx + SW, sy + SH, ['#FFF7F2', '#FFFFFF'])
          c.fillRect(sx + SW * 0.012, sy, SW * 0.988, SH)
          dot(c, sx + SW * 0.86, sy + SH * 0.2, SH * 0.32, rgba(acc, 0.12))
          dot(c, sx + SW * 0.95, sy + SH * 0.48, SH * 0.18, rgba(acc, 0.2))
          const ka = E.out3(clamp((lt - 0.3) / 0.6))
          const t1 = m.s('text')
          const fs1 = Math.min(SH * 0.13, (SH * 0.13 * SW * 0.7) / Math.max(1, measure(c, t1, { size: SH * 0.13, weight: 900, fam: 'sans' })))
          text(c, t1, sx + SW * 0.08 - (1 - ka) * SW * 0.04, sy + SH * 0.44, { size: fs1, weight: 900, fam: 'sans', color: INK, align: 'left', a: ka })
          line(c, sx + SW * 0.08, sy + SH * 0.56, sx + SW * (0.08 + 0.16 * ka), sy + SH * 0.56, acc, Math.max(2, SH * 0.012))
          text(c, m.s('sub'), sx + SW * 0.08, sy + SH * 0.66, { size: fs * 1.05, weight: 600, fam: 'sans', color: '#6B7280', align: 'left', a: E.out3(clamp((lt - 0.6) / 0.5)) })
        } else if (i === 1) {
          text(c, '月度营收（万元）', sx + SW * 0.06, sy + SH * 0.12, { size: fs * 1.25, weight: 900, fam: 'sans', color: INK, align: 'left' })
          const gx = sx + SW * 0.1
          const gw = SW * 0.82
          const gb = sy + SH * 0.85
          const gh = SH * 0.58
          const vmax = Math.max(1, ...bars.map((b) => b.v)) * 1.1
          c.beginPath()
          for (let g = 0; g <= 4; g++) {
            const y = gb - (gh * g) / 4
            c.moveTo(gx, y)
            c.lineTo(gx + gw, y)
          }
          c.strokeStyle = '#EEF0F3'
          c.lineWidth = 1
          c.stroke()
          const n = Math.max(1, bars.length)
          const bw = (gw / n) * 0.5
          let best = 0
          bars.forEach((b, j) => {
            if (b.v > bars[best].v) best = j
            const kb = E.out3(clamp((lt - 0.4 - j * 0.15) / 0.6))
            const bx = gx + (gw / n) * (j + 0.25)
            const bh = (gh * b.v * kb) / vmax
            fillRR(c, bx, gb - bh, bw, bh, [bw * 0.12, bw * 0.12, 0, 0], j === n - 1 ? acc : rgba(acc, 0.35))
            text(c, String(Math.round(b.v * kb)), bx + bw / 2, gb - bh - fs * 0.8, { size: fs * 0.95, weight: 800, fam: 'num', color: INK, a: kb })
            text(c, b.k, bx + bw / 2, gb + fs * 0.9, { size: fs * 0.85, weight: 600, fam: 'sans', color: '#6B7280' })
          })
          // 激光笔：在柱顶间划动，最后圈住最高的那根
          const kl = clamp((lt - 1.1) / 1.1)
          if (kl > 0 && lt < 2.6) {
            const tip = (t: number): [number, number] => {
              const pos = t * (n - 1 + 0.6)
              const j = Math.min(n - 1, Math.floor(pos))
              const f = pos - j
              const bx = gx + (gw / n) * (j + 0.5)
              const by = gb - (gh * bars[j].v) / vmax - fs * 1.8
              const nx = gx + (gw / n) * (Math.min(n - 1, j + 1) + 0.5)
              const ny = gb - (gh * bars[Math.min(n - 1, j + 1)].v) / vmax - fs * 1.8
              return [lerp(bx, nx, E.io2(Math.min(1, f))), lerp(by, ny, E.io2(Math.min(1, f))) + Math.sin(t * 20) * fs * 0.3]
            }
            const kc = clamp((kl - 0.8) / 0.2)
            const bxB = gx + (gw / n) * (best + 0.5)
            const byB = gb - (gh * bars[best].v) / vmax - fs * 0.8
            let lx: number
            let ly: number
            if (kc <= 0) [lx, ly] = tip(kl / 0.8)
            else {
              const a = -Math.PI / 2 + kc * TAU * 1.1
              lx = bxB + Math.cos(a) * bw * 0.9
              ly = byB + Math.sin(a) * fs * 1.3
              c.beginPath()
              c.ellipse(bxB, byB, bw * 0.9, fs * 1.3, 0, -Math.PI / 2, -Math.PI / 2 + kc * TAU * 1.1)
              c.strokeStyle = 'rgba(255,40,40,0.55)'
              c.lineWidth = Math.max(1.5, fs * 0.12)
              c.stroke()
            }
            glow(c, lx, ly, fs * 1.2, '#FF2A2A', 0.55)
            dot(c, lx, ly, fs * 0.22, '#FF3B3B')
            dot(c, lx, ly, fs * 0.09, '#FFE0E0')
          }
        } else {
          text(c, '本季度三个关键结论', sx + SW * 0.06, sy + SH * 0.14, { size: fs * 1.25, weight: 900, fam: 'sans', color: INK, align: 'left' })
          pts.forEach((p, j) => {
            const kp = E.out3(clamp((lt - 0.4 - j * 0.3) / 0.45))
            const y = sy + SH * (0.34 + j * 0.19)
            const x = sx + SW * 0.08 + (1 - kp) * SW * 0.1
            c.save()
            c.globalAlpha *= kp
            fillRR(c, x, y - SH * 0.07, SW * 0.84, SH * 0.14, SH * 0.03, j === 0 ? rgba(acc, 0.1) : '#F6F7F9')
            dot(c, x + SH * 0.07, y, SH * 0.035, acc)
            text(c, String(j + 1), x + SH * 0.07, y + SH * 0.003, { size: SH * 0.04, weight: 900, fam: 'num', color: '#FFFFFF' })
            text(c, p, x + SH * 0.14, y, { size: fs * 1.05, weight: 700, fam: 'sans', color: INK, align: 'left', maxW: SW * 0.7 })
            c.restore()
          })
        }
        c.restore()
      }
      c.save()
      c.globalAlpha = m.A * kIn
      // 幕布外框
      shadow(c, 'rgba(0,0,0,0.45)', SW * 0.04, SW * 0.012)
      fillRR(c, sx - SW * 0.015, sy - SW * 0.015, SW * 1.03, SH + SW * 0.03, SW * 0.012, '#1C1F26')
      noShadow(c)
      c.save()
      c.beginPath()
      c.rect(sx, sy, SW, SH)
      c.clip()
      if (pg > 0 && q < 1) {
        const e = E.io3(q)
        slide(pg - 1, -e)
        slide(pg, 1 - e)
      } else slide(pg, 0)
      c.restore()
      // 页码 + 进度
      const pfs = SH * 0.045
      const prog = clamp((pg + (pg < 2 ? clamp((m.T - ts[pg]) / (ts[pg + 1] - ts[pg])) : 1)) / 3)
      fillRR(c, sx, sy + SH + SW * 0.028, SW, SW * 0.006, SW * 0.003, 'rgba(255,255,255,0.15)')
      fillRR(c, sx, sy + SH + SW * 0.028, SW * prog, SW * 0.006, SW * 0.003, acc)
      text(c, `${pg + 1} / 3`, sx + SW, sy + SH + SW * 0.06, { size: pfs, weight: 800, fam: 'num', color: '#FFFFFF', align: 'right', shadow: HALO, blur: u })
      c.restore()
    }
  })
]

/** 伪二维码：三个定位角 + 按 hash 撒的模块（只做装饰，不可扫） */
function fakeQR(c: C, x: number, y: number, s: number, seed: number, fg = INK): void {
  const n = 21
  const q = s / n
  c.fillStyle = fg
  c.beginPath()
  for (let r = 0; r < n; r++) {
    for (let cc = 0; cc < n; cc++) {
      const inF = (r < 8 && cc < 8) || (r < 8 && cc >= n - 8) || (r >= n - 8 && cc < 8)
      if (inF) continue
      if (hash(r * n + cc, seed) > 0.52) c.rect(x + cc * q, y + r * q, q + 0.3, q + 0.3)
    }
  }
  c.fill()
  for (const [fx, fy] of [
    [0, 0],
    [n - 7, 0],
    [0, n - 7]
  ]) {
    c.fillStyle = fg
    c.fillRect(x + fx * q, y + fy * q, q * 7, q * 7)
    c.fillStyle = '#FFFFFF'
    c.fillRect(x + (fx + 1) * q, y + (fy + 1) * q, q * 5, q * 5)
    c.fillStyle = fg
    c.fillRect(x + (fx + 2) * q, y + (fy + 2) * q, q * 3, q * 3)
  }
}

/** 「1-7；9，12」→ 日期集合（只保留 1..max） */
function parseDays(s: string, max: number): Set<number> {
  const out = new Set<number>()
  for (const part of s.split(/[;；,，、|\s]+/)) {
    const mm = part.match(/^(\d{1,2})(?:[-~～到](\d{1,2}))?$/)
    if (!mm) continue
    const a = Number(mm[1])
    const b = Number(mm[2] ?? mm[1])
    for (let d = Math.min(a, b); d <= Math.max(a, b); d++) if (d >= 1 && d <= max) out.add(d)
  }
  return out
}

const WORK_B: MotionAssetDef[] = [
  motion({
    id: 'wk-approval-flow',
    name: '审批流转',
    cat: 'work',
    sec: 7,
    build: 4.2,
    note: 'OA 审批流：顶部一张申请单抬头（类型 + 金额），下面一排审批节点（提交 → 主管 → HR → 财务），一个文件小胶囊沿着连线一站站往前走，连线跟着被填满；到达的节点先转圈「审批中」，再变成绿色对勾「已同意」，节点下写审批人和时间；全部走完后弹出绿色「审批通过」横幅。报销、请假、转正、采购流程吐槽和职场流程讲解用',
    params: [
      P.text('text', '申请单', '差旅报销 · ¥3,280'),
      P.text('steps', '节点（名称:审批人，分号分隔）', '提交申请:我；直属主管:王磊；HR 复核:李娜；财务打款:陈曦'),
      P.text('done', '完成横幅', '审批通过'),
      P.accent('#16A34A')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#16A34A')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const steps = items(m.s('steps'), 5).map((s) => {
        const mm = s.match(/^(.*?)[:：](.*)$/)
        return mm ? [mm[1].trim(), mm[2].trim()] : [s, '']
      })
      const n = Math.max(2, steps.length)
      const ICONS = ['file-text', 'user', 'id', 'coin', 'flag']
      const vert = m.P
      const R = vert ? u * 6 : u * 4.8
      const p0: [number, number] = vert ? [z.L + R * 3.4, h * 0.33] : [z.L + R * 2.4, h * 0.55]
      const p1: [number, number] = vert ? [z.L + R * 3.4, h * 0.71] : [z.R - R * 2.4, h * 0.55]
      const at = (i: number): [number, number] => [lerp(p0[0], p1[0], i / (n - 1)), lerp(p0[1], p1[1], i / (n - 1))]
      const t0 = 0.9
      const hop = 0.75
      const arrive = (i: number): number => t0 + i * hop
      // 文件当前位置（0..n-1 连续）
      const pos = clamp((m.T - t0) / hop, 0, n - 1)
      const seg = Math.floor(pos)
      const f = pos - seg
      const travel = seg + E.io2(clamp((f - 0.45) / 0.55))
      c.save()
      c.globalAlpha = m.A * kIn
      // 抬头卡
      const hw = vert ? z.W : w * 0.5
      const hh = vert ? u * 14 : u * 11
      const hx = w / 2 - hw / 2
      const hy = vert ? h * 0.13 : h * 0.18
      glass(c, hx, hy, hw, hh, hh * 0.22, { a: 0.88 })
      dot(c, hx + hh * 0.55, hy + hh / 2, hh * 0.3, rgba(acc, 0.2))
      icon(c, 'file-text', hx + hh * 0.55, hy + hh / 2, hh * 0.34, acc)
      text(c, m.s('text'), hx + hh * 1.05, hy + hh * 0.4, { size: hh * 0.26, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: hw - hh * 1.4 })
      text(c, `单号 OA-20261009-0418 · ${n} 级审批`, hx + hh * 1.05, hy + hh * 0.72, { size: hh * 0.15, weight: 600, fam: 'sans', color: 'rgba(255,255,255,0.55)', align: 'left' })
      // 连线：底轨 + 已走过的部分
      line(c, p0[0], p0[1], p1[0], p1[1], 'rgba(255,255,255,0.18)', Math.max(2, R * 0.12))
      const [tx, ty] = [lerp(p0[0], p1[0], travel / (n - 1)), lerp(p0[1], p1[1], travel / (n - 1))]
      if (m.T > t0) line(c, p0[0], p0[1], tx, ty, acc, Math.max(2, R * 0.12))
      // 节点
      steps.forEach(([name, who], i) => {
        const [x, y] = at(i)
        const kk = E.outBack(clamp((m.T - 0.3 - i * 0.1) / 0.4))
        if (kk <= 0) return
        const ta = arrive(i)
        const state = m.T < ta ? 0 : m.T < ta + 0.45 && i > 0 ? 1 : 2
        c.save()
        c.translate(x, y)
        c.scale(kk, kk)
        dot(c, 0, 0, R, state === 2 ? acc : '#1F2430')
        c.beginPath()
        c.arc(0, 0, R, 0, TAU)
        c.strokeStyle = state === 0 ? 'rgba(255,255,255,0.25)' : acc
        c.lineWidth = Math.max(1.5, R * 0.08)
        c.stroke()
        if (state === 1) {
          const a = m.t * 7
          c.beginPath()
          c.arc(0, 0, R * 1.22, a, a + Math.PI * 1.2)
          c.strokeStyle = acc
          c.lineWidth = Math.max(2, R * 0.1)
          c.lineCap = 'round'
          c.stroke()
          c.lineCap = 'butt'
        }
        if (state === 2) icon(c, 'check', 0, 0, R * 1.1, '#FFFFFF', { lw: 3, k: clamp((m.T - ta - (i > 0 ? 0.45 : 0)) / 0.25) })
        else icon(c, ICONS[i % ICONS.length], 0, 0, R * 1.0, state === 1 ? acc : 'rgba(255,255,255,0.65)')
        c.restore()
        // 文字
        const fs = vert ? R * 0.5 : R * 0.55
        const lx = vert ? x + R * 1.6 : x
        const ly = vert ? y - fs * 0.55 : y + R * 1.75
        const al: CanvasTextAlign = vert ? 'left' : 'center'
        // 标签底板：深色玻璃，保证在亮背景上可读
        {
          const lw = Math.max(measure(c, name, { size: fs * 1.05, weight: 800, fam: 'sans' }), measure(c, `${who} · 审批中…`, { size: fs * 0.82, weight: 700, fam: 'sans' })) + fs * 1.2
          const lh = fs * 2.9
          const bx = vert ? lx - fs * 0.6 : lx - lw / 2
          c.save()
          c.globalAlpha *= clamp(kk) * 0.9
          glass(c, bx, ly - fs * 0.95, lw, lh, fs * 0.5, { a: 0.78 })
          c.restore()
        }
        text(c, name, lx, ly, { size: fs * 1.05, weight: 800, fam: 'sans', color: '#FFFFFF', align: al, a: clamp(kk), shadow: HALO, blur: u })
        const stTxt = state === 2 ? (i === 0 ? '已提交' : '已同意') : state === 1 ? '审批中…' : '待审批'
        const stCol = state === 2 ? acc : state === 1 ? '#FBBF24' : 'rgba(255,255,255,0.5)'
        text(c, `${who} · ${stTxt}`, lx, ly + fs * 1.35, { size: fs * 0.82, weight: 700, fam: 'sans', color: stCol, align: al, a: clamp(kk), shadow: HALO, blur: u })
      })
      // 移动中的文件胶囊
      if (m.T > t0 && pos < n - 1 + 0.001) {
        const moving = f > 0.45 && seg < n - 1
        const pw = R * 1.6
        const ph = R * 0.9
        const ox = vert ? -R * 2.4 : 0
        const oy = vert ? 0 : -R * 1.9
        c.save()
        c.translate(tx + ox, ty + oy + (moving ? Math.sin(m.t * 14) * R * 0.05 : 0))
        fillRR(c, -pw / 2, -ph / 2, pw, ph, ph / 2, '#FFFFFF')
        icon(c, 'file-text', -pw * 0.18, 0, ph * 0.6, acc)
        text(c, `${Math.min(n, seg + 1)}/${n}`, pw * 0.2, ph * 0.04, { size: ph * 0.4, weight: 900, fam: 'num', color: INK })
        c.restore()
      }
      // 通过横幅
      const kd = m.k(arrive(n - 1) + 0.7, 0.5, E.outBack)
      const ds = m.s('done')
      if (kd > 0 && ds) {
        const fs = vert ? u * 6.5 : u * 5.5
        const bw = measure(c, ds, { size: fs, weight: 900, fam: 'sans' }) + fs * 3.6
        const bh = fs * 2
        const by = vert ? h * 0.83 : h * 0.8
        c.save()
        c.translate(w / 2, by)
        c.scale(kd, kd)
        shadow(c, 'rgba(0,0,0,0.35)', fs * 0.6, fs * 0.2)
        fillRR(c, -bw / 2, -bh / 2, bw, bh, bh / 2, acc)
        noShadow(c)
        dot(c, -bw / 2 + bh * 0.55, 0, bh * 0.32, '#FFFFFF')
        icon(c, 'check', -bw / 2 + bh * 0.55, 0, bh * 0.4, acc, { lw: 3.4 })
        text(c, ds, bh * 0.25, fs * 0.04, { size: fs, weight: 900, fam: 'sans', color: '#FFFFFF' })
        c.restore()
      }
      c.restore()
    }
  }),

  motion({
    id: 'wk-business-card',
    name: '名片翻转',
    cat: 'work',
    sec: 7,
    build: 1.6,
    note: '立体名片：一张哑光深色名片带着透视感飞入并缓缓悬浮，正面是公司标志、名字、职位和一条强调色细线，然后绕竖轴翻到背面——白色底上二维码和电话 / 邮箱 / 地址三行带图标的联系方式，翻转时有明暗变化，卡面定时扫过一道高光，再翻回正面循环。个人介绍、自媒体商务合作、职场社交、求职自我介绍用',
    params: [
      P.text('text', '名字', '林晓'),
      P.text('role', '职位', '高级产品经理'),
      P.text('company', '公司', 'NOVA 科技'),
      P.text('phone', '电话', '138 0000 0000'),
      P.text('mail', '邮箱', 'linxiao@nova.com'),
      P.text('addr', '地址', '上海市徐汇区漕河泾 88 号'),
      P.accent('#D4AF37')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#D4AF37')
      const kIn = m.k(0, 0.8, E.out3)
      if (kIn <= 0) return
      const CW = m.P ? w * 0.8 : h * 0.86
      const CH = CW * 0.58
      const cx = w / 2
      const cy = (m.P ? h * 0.44 : h * 0.5) + Math.sin(m.t * 1.2) * u * 0.8 + (1 - kIn) * h * 0.25
      // 翻转角：正面停 2.2s → 翻 0.8s → 背面停 2.2s → 翻回
      const cyc = 6
      const ph = ((m.T - 1) % cyc + cyc) % cyc
      let ang = 0
      if (m.T > 1) {
        if (ph < 2.2) ang = 0
        else if (ph < 3) ang = E.io3((ph - 2.2) / 0.8) * Math.PI
        else if (ph < 5.2) ang = Math.PI
        else ang = Math.PI + E.io3((ph - 5.2) / 0.8) * Math.PI
      }
      ang += (1 - kIn) * -0.9
      const sx = Math.cos(ang)
      const back = sx < 0
      const tilt = Math.sin(m.t * 0.7) * 0.03 - 0.04
      c.save()
      c.globalAlpha = m.A * clamp(kIn * 1.4)
      // 地面投影
      c.beginPath()
      c.ellipse(cx, cy + CH * 0.72, CW * 0.42 * Math.max(0.3, Math.abs(sx)), CH * 0.06, 0, 0, TAU)
      c.fillStyle = 'rgba(0,0,0,0.28)'
      c.fill()
      c.translate(cx, cy)
      c.rotate(tilt)
      c.scale(Math.max(0.01, Math.abs(sx)), 1)
      // 透视：翻到一半时上下边略收（用倾斜近似）
      c.transform(1, Math.sin(ang) * 0.08 * (back ? -1 : 1), 0, 1, 0, 0)
      const x0 = -CW / 2
      const y0 = -CH / 2
      const r = CW * 0.035
      // 斜切变换下 shadowBlur 很贵：用一层偏移的半透明底代替投影
      fillRR(c, x0 + CW * 0.012, y0 + CW * 0.02, CW, CH, r, 'rgba(0,0,0,0.3)')
      fillRR(c, x0, y0, CW, CH, r, back ? '#FAFAF7' : lin(c, x0, y0, x0 + CW, y0 + CH, ['#2A2D35', '#16181D']))
      if (!back) {
        // 正面
        const lx = x0 + CW * 0.09
        const s = CH * 0.16
        c.beginPath()
        c.moveTo(lx, y0 + CH * 0.18 + s)
        c.lineTo(lx + s * 0.5, y0 + CH * 0.18)
        c.lineTo(lx + s, y0 + CH * 0.18 + s)
        c.closePath()
        c.fillStyle = acc
        c.fill()
        dot(c, lx + s * 1.35, y0 + CH * 0.18 + s * 0.62, s * 0.38, rgba(acc, 0.6))
        text(c, m.s('company'), lx + s * 2, y0 + CH * 0.18 + s * 0.55, { size: CH * 0.075, weight: 800, fam: 'en', color: '#FFFFFF', align: 'left', ls: CH * 0.01 })
        text(c, m.s('text'), lx, y0 + CH * 0.6, { size: CH * 0.17, weight: 900, fam: 'serif', color: '#FFFFFF', align: 'left', maxW: CW * 0.8 })
        line(c, lx, y0 + CH * 0.72, lx + CW * 0.12, y0 + CH * 0.72, acc, Math.max(2, CH * 0.012))
        text(c, m.s('role'), lx, y0 + CH * 0.82, { size: CH * 0.07, weight: 600, fam: 'sans', color: rgba(acc, 0.95), align: 'left', ls: CH * 0.01, maxW: CW * 0.8 })
        // 细纹理
        c.beginPath()
        for (let i = 0; i < 9; i++) {
          c.moveTo(x0 + CW * (0.62 + i * 0.05), y0)
          c.lineTo(x0 + CW * (0.52 + i * 0.05), y0 + CH)
        }
        c.strokeStyle = 'rgba(255,255,255,0.03)'
        c.lineWidth = CW * 0.012
        c.stroke()
      } else {
        // 背面（scale 用的是 |cos|，本身不镜像）
        const qs = CH * 0.6
        fakeQR(c, x0 + CW * 0.07, y0 + (CH - qs) / 2, qs, 7)
        const tx = x0 + CW * 0.07 + qs + CW * 0.06
        const rows: Array<[string, string]> = [
          ['phone', m.s('phone')],
          ['mail', m.s('mail')],
          ['map-pin', m.s('addr')]
        ]
        rows.forEach(([ic, s], i) => {
          const y = y0 + CH * (0.3 + i * 0.2)
          dot(c, tx + CH * 0.05, y, CH * 0.055, rgba(acc, 0.18))
          icon(c, ic, tx + CH * 0.05, y, CH * 0.065, shade(acc, -0.3))
          text(c, s, tx + CH * 0.14, y, { size: CH * 0.058, weight: 700, fam: 'sans', color: INK, align: 'left', maxW: x0 + CW - (tx + CH * 0.14) - CW * 0.04 })
        })
        fillRR(c, x0, y0 + CH * 0.92, CW, CH * 0.08, [0, 0, r, r], acc)
      }
      // 明暗：转到侧面时变暗
      const dim = 1 - Math.abs(sx)
      if (dim > 0.02) fillRR(c, x0, y0, CW, CH, r, `rgba(0,0,0,${0.45 * dim})`)
      // 扫光
      const q = fract((m.t - 0.5) / 3)
      if (q < 0.35) {
        c.save()
        rr(c, x0, y0, CW, CH, r)
        c.clip()
        const bx = lerp(x0 - CW * 0.3, x0 + CW * 1.3, q / 0.35)
        c.fillStyle = lin(c, bx - CW * 0.12, 0, bx + CW * 0.12, 0, ['rgba(255,255,255,0)', back ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0)'])
        c.fillRect(x0, y0, CW, CH)
        c.restore()
      }
      c.restore()
    }
  }),

  motion({
    id: 'wk-hiring-funnel',
    name: '招聘漏斗',
    cat: 'work',
    sec: 7,
    build: 3.2,
    note: '招聘漏斗：一个立体分层漏斗从上到下逐层亮起（投递 → 初筛 → 面试 → Offer），每层宽度按人数收窄、数字从 0 滚到目标值，右侧标出每一层的转化率；一串代表候选人的小圆点不断从漏斗口掉进去、越往下越少，最后落进底部的 Offer 层发光。HR 招聘复盘、求职难度科普、「千里挑一」类口播用',
    params: [P.text('text', '层级（名称:人数，分号分隔）', '简历投递:1286；HR 初筛:342；业务面试:86；发放 Offer:12'), P.text('title', '标题', '2026 秋招 · 产品岗'), P.accent('#8B5CF6')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#8B5CF6')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const lv = items(m.s('text'), 5).map((s) => {
        const mm = s.match(/^(.*?)[:：]\s*(\d+(?:\.\d+)?)/)
        return mm ? { k: mm[1].trim(), v: Number(mm[2]) } : { k: s, v: 0 }
      })
      const n = Math.max(1, lv.length)
      const FW = m.P ? z.W * 0.72 : h * 0.62
      const LH = (m.P ? h * 0.44 : h * 0.6) / n
      const fcx = m.P ? w / 2 - z.W * 0.12 : w * 0.4
      const top = m.P ? h * 0.24 : h * 0.22
      const wAt = (i: number): number => FW * lerp(1, 0.26, i / n)
      c.save()
      c.globalAlpha = m.A * kIn
      const title = m.s('title')
      if (title) text(c, title, m.P ? w / 2 : fcx, top - LH * 0.55, { size: m.P ? u * 5 : u * 4, weight: 900, fam: 'sans', color: '#FFFFFF', shadow: HALO, blur: u * 2, maxW: z.W })
      lv.forEach((l, i) => {
        const kk = E.out3(clamp((m.T - 0.4 - i * 0.3) / 0.5))
        const y0 = top + i * LH
        const y1 = y0 + LH * 0.86
        const w0 = wAt(i)
        const w1 = wAt(i + 0.86)
        const col = mixColor(acc, '#22D3EE', i / Math.max(1, n - 1))
        c.save()
        c.globalAlpha *= 0.25 + 0.75 * kk
        c.beginPath()
        c.moveTo(fcx - w0 / 2, y0)
        c.lineTo(fcx + w0 / 2, y0)
        c.lineTo(fcx + w1 / 2, y1)
        c.lineTo(fcx - w1 / 2, y1)
        c.closePath()
        c.fillStyle = lin(c, fcx - w0 / 2, 0, fcx + w0 / 2, 0, [shade(col, -0.35), col, shade(col, 0.15), shade(col, -0.3)])
        c.fill()
        c.beginPath()
        c.ellipse(fcx, y0, w0 / 2, LH * 0.09, 0, 0, TAU)
        c.fillStyle = shade(col, 0.35)
        c.fill()
        c.restore()
        const fs = Math.min(LH * 0.3, w1 * 0.18)
        const shown = Math.round(l.v * E.out3(clamp((m.T - 0.5 - i * 0.3) / 0.8)))
        text(c, shown.toLocaleString('en-US'), fcx, y0 + LH * 0.36, { size: fs, weight: 900, fam: 'num', color: '#FFFFFF', a: kk })
        text(c, l.k, fcx, y0 + LH * 0.36 + fs * 0.8, { size: fs * 0.5, weight: 700, fam: 'sans', color: 'rgba(255,255,255,0.85)', a: kk, maxW: w1 * 0.9 })
        // 转化率
        if (i > 0) {
          const ka = E.out3(clamp((m.T - 0.7 - i * 0.3) / 0.4))
          const rate = lv[i - 1].v ? (l.v / lv[i - 1].v) * 100 : 0
          const ax = fcx + FW / 2 + (m.P ? u * 2 : u * 3)
          const ay = y0 - LH * 0.05
          line(c, fcx + w0 / 2 + u, ay, ax - u * 0.5, ay, rgba('#FFFFFF', 0.35 * ka), 1, [u * 0.6, u * 0.5])
          const rs = m.P ? u * 3.4 : u * 3
          const rt = `${rate.toFixed(rate < 10 ? 1 : 0)}%`
          const rw = measure(c, rt, { size: rs, weight: 900, fam: 'num' }) + rs * 2.2
          c.save()
          c.globalAlpha *= ka
          glass(c, ax, ay - rs * 0.9, rw, rs * 1.8, rs * 0.9, { a: 0.8 })
          icon(c, 'arrow-right', ax + rs * 0.8, ay, rs * 0.9, acc, { rot: Math.PI / 2, lw: 2.6 })
          text(c, rt, ax + rs * 1.5, ay + rs * 0.04, { size: rs, weight: 900, fam: 'num', color: '#FFFFFF', align: 'left' })
          c.restore()
        }
      })
      // 候选人小圆点往下掉（越往下越少）
      const bottom = top + n * LH - LH * 0.14
      c.beginPath()
      for (let i = 0; i < 46; i++) {
        const p = fract(m.t * 0.32 + hash(i, 51))
        const depth = p * n
        const keep = hash(i, 52) < Math.pow(0.55, Math.floor(depth))
        if (!keep || m.T < 1) continue
        const y = lerp(top - LH * 0.4, bottom, p)
        const half = wAt(clamp((y - top) / LH, 0, n)) / 2
        const x = fcx + (hash(i, 53) - 0.5) * 1.6 * half * 0.8
        const r = u * 0.45
        c.moveTo(x + r, y)
        c.arc(x, y, r, 0, TAU)
      }
      c.fillStyle = 'rgba(255,255,255,0.85)'
      c.fill()
      // Offer 层发光
      const kg = m.k(0.4 + n * 0.3 + 0.4, 0.6)
      if (kg > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, fcx, top + (n - 0.55) * LH, wAt(n - 1) * 0.9, '#22D3EE', 0.35 * kg * (0.8 + 0.2 * Math.sin(m.t * 3)))
        c.restore()
      }
      c.restore()
    }
  }),

  motion({
    id: 'wk-video-call',
    name: '视频会议宫格',
    cat: 'work',
    sec: 8,
    build: 1.4,
    note: '线上视频会议：顶部会议名 + 计时 + 红点录制，中间参会人宫格（每格渐变底 + 圆头像 + 名字标签 + 麦克风状态），正在说话的人格子亮起绿色描边、头像外一圈声波起伏、角上音量条跳动，发言人隔一会儿轮换；「我」那格是静音红图标，中途弹出「你已静音，点击解除」提示；底部一排圆形控制按钮（麦克风 / 摄像头 / 共享 / 红色挂断）。远程办公、线上开会吐槽、腾讯会议 / Zoom 教程用',
    params: [P.text('text', '会议名', '产品周会 · 第 41 周'), P.text('people', '参会人（分号分隔，第一个是我）', '我；王磊；李娜；陈曦；周航；Amy'), P.accent('#22C55E')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#22C55E')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const ppl = items(m.s('people'), 6)
      while (ppl.length < 4) ppl.push(`成员${ppl.length + 1}`)
      const n = ppl.length
      const cols = m.P ? 2 : n > 4 ? 3 : 2
      const rows = Math.ceil(n / cols)
      const GW = m.P ? z.W : Math.min(z.W, h * 1.35)
      const gap = GW * 0.015
      const tw = (GW - gap * (cols - 1)) / cols
      const th = tw * (m.P ? 0.78 : 0.6)
      const barH = m.P ? u * 7 : u * 6
      const GH = barH + rows * th + (rows - 1) * gap + barH * 2.6
      const gx = w / 2 - GW / 2
      const gy = (m.P ? h * 0.45 : h * 0.5) - GH / 2
      const BGS = [
        ['#3B2F63', '#1E1838'],
        ['#1F3B57', '#10202F'],
        ['#3A2A1F', '#1F1510'],
        ['#1F4033', '#0F2019'],
        ['#40213A', '#210F1D'],
        ['#2A3442', '#141A22']
      ]
      const AV = ['#F59E0B', '#3B82F6', '#EC4899', '#10B981', '#8B5CF6', '#EF4444']
      const speaker = 1 + (Math.floor(Math.max(0, m.t - 0.5) / 1.8) % (n - 1))
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, gx - gap * 2, gy - gap * 2, GW + gap * 4, GH + gap * 4, GW * 0.025, { a: 0.92, tint: '#0E1016' })
      // 顶栏
      const fs = barH * 0.32
      text(c, m.s('text'), gx + gap, gy + barH * 0.45, { size: fs, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: GW * 0.55 })
      const secs = Math.floor(m.t + 2537)
      const tm = `${String(Math.floor(secs / 3600)).padStart(2, '0')}:${String(Math.floor(secs / 60) % 60).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`
      text(c, tm, gx + GW - gap, gy + barH * 0.45, { size: fs * 0.95, weight: 700, fam: 'num', color: 'rgba(255,255,255,0.75)', align: 'right' })
      const tmw = measure(c, tm, { size: fs * 0.95, weight: 700, fam: 'num' })
      dot(c, gx + GW - gap - tmw - fs * 0.9, gy + barH * 0.45, fs * 0.28, Math.sin(m.t * 4) > -0.3 ? '#EF4444' : '#5A1A1A')
      text(c, 'REC', gx + GW - gap - tmw - fs * 1.4, gy + barH * 0.46, { size: fs * 0.7, weight: 800, fam: 'en', color: '#EF4444', align: 'right' })
      // 宫格
      ppl.forEach((name, i) => {
        const r = Math.floor(i / cols)
        const cc = i % cols
        const x = gx + cc * (tw + gap)
        const y = gy + barH + r * (th + gap)
        const kk = E.out3(clamp((m.T - 0.2 - i * 0.08) / 0.4))
        if (kk <= 0) return
        c.save()
        c.globalAlpha *= kk
        const bg = BGS[i % BGS.length]
        fillRR(c, x, y, tw, th, tw * 0.04, lin(c, x, y, x + tw, y + th, bg))
        const talking = i === speaker && m.T > 0.6
        const lvl = talking ? 0.5 + 0.5 * Math.abs(Math.sin(m.t * 9) * Math.sin(m.t * 3.7 + 1)) : 0
        const ar = Math.min(tw, th) * 0.2
        const acx = x + tw / 2
        const acy = y + th * 0.46
        if (talking) {
          for (let j = 0; j < 2; j++) {
            c.beginPath()
            c.arc(acx, acy, ar * (1.15 + j * 0.18 + lvl * 0.12), 0, TAU)
            c.strokeStyle = rgba(acc, 0.45 - j * 0.18)
            c.lineWidth = Math.max(1.5, ar * 0.06)
            c.stroke()
          }
        }
        dot(c, acx, acy, ar, AV[i % AV.length])
        text(c, Array.from(name)[0] ?? '', acx, acy + ar * 0.04, { size: ar * 0.9, weight: 800, fam: 'sans', color: '#FFFFFF' })
        // 名字标签 + 麦克风
        const ns = th * 0.08
        const nw = measure(c, name, { size: ns, weight: 700, fam: 'sans' }) + ns * 2.8
        fillRR(c, x + tw * 0.04, y + th - ns * 2.4, nw, ns * 1.8, ns * 0.5, 'rgba(0,0,0,0.5)')
        const muted = i === 0
        icon(c, muted ? 'microphone-off' : 'microphone', x + tw * 0.04 + ns * 0.95, y + th - ns * 1.5, ns * 1.2, muted ? '#EF4444' : talking ? acc : '#FFFFFF', { lw: 2.4 })
        text(c, name, x + tw * 0.04 + ns * 1.8, y + th - ns * 1.48, { size: ns, weight: 700, fam: 'sans', color: '#FFFFFF', align: 'left' })
        if (talking) {
          // 音量条
          c.beginPath()
          for (let j = 0; j < 3; j++) {
            const bh = ns * (0.5 + lvl * (0.8 + j * 0.3) * Math.abs(Math.sin(m.t * 11 + j * 1.7)))
            c.rect(x + tw - ns * (3.2 - j * 0.9), y + ns * 2 - bh, ns * 0.5, bh)
          }
          c.fillStyle = acc
          c.fill()
          strokeRR(c, x + 1, y + 1, tw - 2, th - 2, tw * 0.04, acc, Math.max(2, u * 0.35))
        }
        c.restore()
      })
      // 底部控制栏
      const gridB = gy + barH + rows * th + (rows - 1) * gap
      const by = gridB + barH * 1.9
      const br = barH * 0.42
      const btns: Array<[string, string, string]> = [
        ['microphone-off', '#3A3D46', '#EF4444'],
        ['video', '#3A3D46', '#FFFFFF'],
        ['presentation', '#3A3D46', '#FFFFFF'],
        ['phone', '#EF4444', '#FFFFFF']
      ]
      btns.forEach(([ic, bg, fg], i) => {
        const bx = w / 2 + (i - (btns.length - 1) / 2) * br * 2.8
        dot(c, bx, by, br, bg)
        icon(c, ic, bx, by, br * 1.05, fg, { lw: 2.2, rot: i === 3 ? Math.PI * 0.75 : 0 })
      })
      // 静音提示
      const kt = clamp((m.T - 2.6) / 0.3) * (1 - clamp((m.T - 4.6) / 0.3))
      if (kt > 0) {
        const s = '你已静音，点击解除'
        const ts = m.P ? u * 3.4 : u * 2.8
        const tw2 = measure(c, s, { size: ts, weight: 700, fam: 'sans' }) + ts * 3
        const ty = gridB + barH * 0.75 + (1 - E.out3(kt)) * ts * 0.8
        c.save()
        c.globalAlpha *= kt
        fillRR(c, w / 2 - tw2 / 2, ty - ts, tw2, ts * 2, ts, 'rgba(20,20,26,0.92)')
        icon(c, 'microphone-off', w / 2 - tw2 / 2 + ts * 1.2, ty, ts * 1.2, '#EF4444', { lw: 2.4 })
        text(c, s, w / 2 - tw2 / 2 + ts * 2.1, ty + ts * 0.04, { size: ts, weight: 700, fam: 'sans', color: '#FFFFFF', align: 'left' })
        c.restore()
      }
      c.restore()
    }
  }),

  motion({
    id: 'wk-iced-coffee',
    name: '咖啡续命',
    cat: 'work',
    sec: 7,
    build: 4,
    note: '冰拿铁续命：一只透明玻璃杯里浮着冰块、插着吸管，上方一道咖啡细流倒进来，液面从杯底一路升高（上层浓缩、下层牛奶的渐变分层），冰块跟着液面浮起、杯壁挂着水珠；旁边一块电池「续命进度」随液面从红色 8% 充到绿色 100%，充满后下方「今日第 N 杯」的小杯子图标弹出最后一个。打工人日常、早八、周一综合症、熬夜赶工口播用',
    params: [P.text('text', '标题', '打工人续命中'), P.text('count', '今日第几杯', '3'), P.text('unit', '电量标签', '续命进度'), P.accent('#C08457')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#C08457')
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const GH = m.P ? h * 0.3 : h * 0.46
      const GW = GH * 0.56
      const gx = m.P ? w * 0.38 : w * 0.43
      const gy = (m.P ? h * 0.42 : h * 0.47) + (1 - kIn) * u * 8
      const top = gy - GH / 2
      const bot = gy + GH / 2
      const half = (y: number): number => lerp(GW / 2, GW * 0.4, clamp((y - top) / GH))
      const fill0 = 0.9
      const lv = 0.05 + 0.85 * E.io2(clamp((m.T - fill0) / 2.8))
      const ly = bot - GH * 0.05 - GH * 0.92 * lv
      const glassPath = (): void => {
        const rb = GW * 0.08
        c.beginPath()
        c.moveTo(gx - GW / 2, top)
        c.lineTo(gx - GW * 0.4, bot - rb)
        c.quadraticCurveTo(gx - GW * 0.4, bot, gx - GW * 0.4 + rb, bot)
        c.lineTo(gx + GW * 0.4 - rb, bot)
        c.quadraticCurveTo(gx + GW * 0.4, bot, gx + GW * 0.4, bot - rb)
        c.lineTo(gx + GW / 2, top)
        c.closePath()
      }
      c.save()
      c.globalAlpha = m.A * kIn
      // 桌面投影
      c.beginPath()
      c.ellipse(gx, bot + GH * 0.015, GW * 0.55, GH * 0.035, 0, 0, TAU)
      c.fillStyle = 'rgba(0,0,0,0.35)'
      c.fill()
      // 杯身（背面）
      glassPath()
      c.fillStyle = 'rgba(255,255,255,0.09)'
      c.fill()
      // 吸管（下半截会被液体盖住）
      line(c, gx + GW * 0.1, bot - GH * 0.08, gx + GW * 0.34, top - GH * 0.2, shade(acc, 0.1), GW * 0.075)
      line(c, gx + GW * 0.1, bot - GH * 0.08, gx + GW * 0.34, top - GH * 0.2, 'rgba(255,255,255,0.25)', GW * 0.022)
      // 液体 + 冰块
      c.save()
      glassPath()
      c.clip()
      c.fillStyle = lin(c, 0, ly, 0, bot, [[0, '#4A2A17'], [0.35, '#7B4C2C'], [0.75, '#C9A27F'], [1, '#E8D6C0']])
      c.fillRect(gx - GW, ly, GW * 2, bot - ly + 2)
      c.beginPath()
      c.ellipse(gx, ly, half(ly), GW * 0.06, 0, 0, TAU)
      c.fillStyle = '#9A6842'
      c.fill()
      // 液体里往上冒的小气泡
      c.beginPath()
      for (let i = 0; i < 14; i++) {
        const q = fract(m.t * 0.35 + hash(i, 61))
        const by = lerp(bot - GH * 0.06, ly + GH * 0.03, q)
        if (by < ly + GH * 0.02) continue
        const bx = gx + (hash(i, 62) - 0.5) * GW * 0.6 + Math.sin(m.t * 3 + i) * GW * 0.01
        const r = GW * (0.008 + hash(i, 63) * 0.01)
        c.moveTo(bx + r, by)
        c.arc(bx, by, r, 0, TAU)
      }
      c.fillStyle = 'rgba(255,255,255,0.3)'
      c.fill()
      for (let i = 0; i < 3; i++) {
        const s = GW * (0.26 - i * 0.03)
        const ix = gx + [-0.16, 0.12, -0.02][i] * GW
        const iy = Math.min(bot - s * 0.75, ly + s * (0.05 + i * 0.22) + Math.sin(m.t * 1.6 + i * 2) * GW * 0.012)
        c.save()
        c.translate(ix, iy)
        c.rotate(0.35 * (hash(i, 64) - 0.5) + Math.sin(m.t + i) * 0.04)
        fillRR(c, -s / 2, -s / 2, s, s, s * 0.18, 'rgba(235,245,255,0.28)')
        strokeRR(c, -s / 2, -s / 2, s, s, s * 0.18, 'rgba(255,255,255,0.6)', Math.max(1, s * 0.04))
        line(c, -s * 0.3, -s * 0.25, -s * 0.05, -s * 0.33, 'rgba(255,255,255,0.75)', Math.max(1, s * 0.05))
        c.restore()
      }
      c.restore()
      // 杯身（正面）：轮廓、口沿、高光、水珠、贴标
      glassPath()
      c.strokeStyle = 'rgba(255,255,255,0.55)'
      c.lineWidth = Math.max(1.5, GW * 0.018)
      c.stroke()
      c.beginPath()
      c.ellipse(gx, top, GW / 2, GW * 0.07, 0, 0, TAU)
      c.strokeStyle = 'rgba(255,255,255,0.6)'
      c.stroke()
      line(c, gx - GW * 0.37, top + GH * 0.1, gx - GW * 0.3, bot - GH * 0.14, 'rgba(255,255,255,0.32)', GW * 0.04)
      c.beginPath()
      for (let i = 0; i < 26; i++) {
        const yy = lerp(top + GH * 0.12, bot - GH * 0.06, hash(i, 65))
        const xx = gx + (hash(i, 66) - 0.5) * 2 * half(yy) * 0.85
        const r = GW * (0.008 + hash(i, 67) * 0.012)
        c.moveTo(xx + r, yy)
        c.arc(xx, yy, r, 0, TAU)
      }
      c.fillStyle = 'rgba(255,255,255,0.4)'
      c.fill()
      dot(c, gx, gy + GH * 0.08, GW * 0.16, 'rgba(255,255,255,0.9)')
      icon(c, 'coffee', gx, gy + GH * 0.08, GW * 0.18, shade(acc, -0.25), { lw: 2.4 })
      // 倒入的细流
      const kp = clamp((m.T - 0.7) / 0.2) * (1 - clamp((m.T - 3.7) / 0.25))
      if (kp > 0) {
        const sx = gx - GW * 0.08 + Math.sin(m.t * 9) * GW * 0.006
        const sy0 = top - GH * 0.34
        const sw = GW * 0.045 * kp
        c.beginPath()
        c.moveTo(sx - sw * 0.6, sy0)
        c.lineTo(sx + sw * 0.6, sy0)
        c.lineTo(sx + sw * 0.4, ly)
        c.lineTo(sx - sw * 0.4, ly)
        c.closePath()
        c.fillStyle = lin(c, 0, sy0, 0, ly, ['rgba(74,42,23,0)', 'rgba(74,42,23,0.95)', '#5A341D'])
        c.fill()
        const sq = fract(m.t * 3)
        c.beginPath()
        c.ellipse(sx, ly, GW * (0.04 + sq * 0.12), GW * (0.01 + sq * 0.025), 0, 0, TAU)
        c.strokeStyle = `rgba(255,236,214,${0.5 * (1 - sq) * kp})`
        c.lineWidth = Math.max(1, GW * 0.01)
        c.stroke()
      }
      // 续命电池
      const f = clamp(0.08 + (0.92 * (lv - 0.05)) / 0.85)
      const BW = GW * 0.42
      const BH = GH * 0.5
      const bx = m.P ? w * 0.74 : w * 0.6
      const fs = m.P ? u * 3.2 : u * 2.8
      const panH = BH + fs * 6.4
      const panW = Math.max(BW * 1.9, measure(c, m.s('unit'), { size: fs, weight: 800, fam: 'sans' }) + fs * 2)
      const panY = gy - panH / 2
      const kb = E.outBack(clamp((m.T - 0.4) / 0.5))
      c.save()
      c.translate(bx, gy)
      c.scale(kb, kb)
      c.translate(-bx, -gy)
      glass(c, bx - panW / 2, panY, panW, panH, fs, { a: 0.85 })
      text(c, m.s('unit'), bx, panY + fs * 1.4, { size: fs, weight: 800, fam: 'sans', color: 'rgba(255,255,255,0.8)', maxW: panW - fs })
      const by0 = panY + fs * 2.9
      const bcol = mixColor('#EF4444', '#22C55E', clamp(f * 1.3 - 0.15))
      fillRR(c, bx - BW * 0.2, by0 - BW * 0.12, BW * 0.4, BW * 0.16, BW * 0.05, 'rgba(255,255,255,0.8)')
      strokeRR(c, bx - BW / 2, by0, BW, BH, BW * 0.14, 'rgba(255,255,255,0.85)', Math.max(2, BW * 0.06))
      const ins = BW * 0.1
      const fh = (BH - ins * 2) * f
      fillRR(c, bx - BW / 2 + ins, by0 + BH - ins - fh, BW - ins * 2, fh, BW * 0.07, bcol)
      if (f < 0.999) icon(c, 'bolt', bx, by0 + BH / 2, BW * 0.5, '#FFFFFF', { fill: true, a: 0.6 + 0.4 * Math.sin(m.t * 6) })
      else icon(c, 'check', bx, by0 + BH / 2, BW * 0.55, '#FFFFFF', { lw: 3.2, k: clamp((m.T - fill0 - 2.8) / 0.3) })
      text(c, `${Math.round(f * 100)}%`, bx, by0 + BH + fs * 1.75, { size: fs * 1.5, weight: 900, fam: 'num', color: bcol })
      c.restore()
      // 标题 + 今日第 N 杯
      const ty = bot + (m.P ? h * 0.07 : h * 0.1)
      text(c, m.s('text'), w / 2, ty, { size: m.P ? u * 6.4 : u * 5.4, weight: 900, fam: 'sans', color: '#FFFFFF', shadow: HALO, blur: u * 2, maxW: w * 0.86 })
      const nCup = Math.max(1, Math.min(8, Math.round(Number(m.s('count')) || 1)))
      const cs = m.P ? u * 4.4 : u * 3.6
      const lbl = `今日第 ${nCup} 杯`
      const lw = measure(c, lbl, { size: cs * 0.8, weight: 800, fam: 'sans' })
      const rowW = lw + cs * 0.8 + nCup * cs * 1.25
      const rx = w / 2 - rowW / 2
      const ry = ty + (m.P ? u * 7.5 : u * 6.5)
      const kr = m.k(1.2, 0.4, E.out3)
      if (kr > 0) {
        c.save()
        c.globalAlpha *= kr
        glass(c, rx - cs * 0.7, ry - cs * 0.85, rowW + cs * 1.4, cs * 1.7, cs * 0.85, { a: 0.75 })
        text(c, lbl, rx, ry, { size: cs * 0.8, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left' })
        for (let i = 0; i < nCup; i++) {
          const last = i === nCup - 1
          const kk = last ? E.outBack(clamp((m.T - fill0 - 2.9) / 0.4)) : 1
          if (kk <= 0) continue
          icon(c, 'coffee', rx + lw + cs * 0.8 + cs * 0.6 + i * cs * 1.25, ry, cs * kk, last ? acc : 'rgba(255,255,255,0.75)', { lw: 2.2 })
        }
        c.restore()
      }
      c.restore()
    }
  }),

  motion({
    id: 'wk-im-burst',
    name: '群消息轰炸',
    cat: 'work',
    sec: 8,
    build: 4.5,
    note: '工作群消息轰炸：一个深色 IM 聊天窗口（群名 + 成员图标），同事的消息气泡一条接一条往上顶，而且越来越快；带「@你」的消息变成强调色气泡，同时顶部滑下「[有人@我]」提醒条；右上角红色未读角标一路涨到「99+」并且每来一条就抖一下；底部是输入框和「对方正在输入…」三个跳动的点。下班被群消息淹没、周末被 @、沟通效率吐槽用',
    params: [
      P.text('text', '群名', '项目冲刺群（48）'),
      P.text(
        'msgs',
        '消息（名字:内容，分号分隔；含 @你 会高亮）',
        '王磊:这个需求今天能上线吗；李娜:@你 方案再改一版；陈曦:收到；周航:+1；Amy:@你 客户说颜色再亮一点；王磊:晚上 9 点线上过一下；李娜:收到收到；陈曦:@所有人 周报今晚 12 点前交'
      ),
      P.accent('#3B82F6')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#3B82F6')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const list = items(m.s('msgs'), 12).map((s) => {
        const mm = s.match(/^(.*?)[:：](.*)$/)
        return mm ? { who: mm[1].trim(), say: mm[2].trim() } : { who: '同事', say: s }
      })
      if (!list.length) list.push({ who: '同事', say: '在吗？' })
      const AV = ['#3B82F6', '#EC4899', '#10B981', '#F59E0B', '#8B5CF6', '#EF4444', '#14B8A6']
      const avCol = (s: string): string => AV[Array.from(s).reduce((a, ch) => a + ch.charCodeAt(0), 0) % AV.length]
      const PW = m.P ? z.W : Math.min(w * 0.46, h * 0.86)
      const PH = m.P ? h * 0.58 : h * 0.78
      const px = w / 2 - PW / 2
      const py = (m.P ? h * 0.47 : h * 0.5) - PH / 2 + (1 - kIn) * u * 6
      const fs = m.P ? u * 3.7 : u * 3
      const head = fs * 3.4
      const rowH = fs * 4.7
      // 到达时间：间隔越来越短
      const times: number[] = []
      let tt = 0.6
      for (let i = 0; i < 48; i++) {
        times.push(tt)
        tt += Math.max(0.17, 0.75 * Math.pow(0.83, i))
      }
      let cnt = 0
      while (cnt < times.length && m.T >= times[cnt]) cnt++
      const lastT = cnt > 0 ? times[cnt - 1] : 0
      const push = cnt > 0 ? 1 - E.out3(clamp((m.T - lastT) / 0.22)) : 0
      const isAtMe = (s: string): boolean => /@你|@所有人/.test(s)
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, px, py, PW, PH, fs * 1.1, { a: 0.94, tint: '#111318' })
      // 顶栏
      dot(c, px + fs * 1.9, py + head / 2, fs * 1.05, rgba(acc, 0.22))
      icon(c, 'users', px + fs * 1.9, py + head / 2, fs * 1.2, acc, { lw: 2.2 })
      text(c, m.s('text'), px + fs * 3.4, py + head / 2, { size: fs * 1.1, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: PW - fs * 9 })
      if (cnt > 0) {
        const unread = cnt * 7 + 2
        const [sx, sy] = shakeAt(m.T, lastT, fs * 0.22, 0.22)
        pill(c, unread > 99 ? '99+' : String(unread), px + PW - fs * 1 + sx, py + head / 2 + sy, { size: fs * 0.9, bg: '#EF4444', color: '#FFFFFF', weight: 900, fam: 'num', align: 'right', padX: fs * 0.55 })
      }
      line(c, px, py + head, px + PW, py + head, 'rgba(255,255,255,0.08)', 1)
      // 消息区
      const vy0 = py + head
      const vy1 = py + PH - fs * 3.8
      c.save()
      c.beginPath()
      c.rect(px, vy0, PW, vy1 - vy0)
      c.clip()
      const first = Math.max(0, cnt - Math.ceil((vy1 - vy0) / rowH) - 2)
      const ar = fs * 1.2
      for (let i = first; i < cnt; i++) {
        const msg = list[i % list.length]
        const y = vy1 - (cnt - i) * rowH + push * rowH
        if (y > vy1 || y + rowH < vy0) continue
        const ka = clamp((m.T - times[i]) / 0.18)
        const atMe = isAtMe(msg.say)
        c.save()
        c.globalAlpha *= ka
        const ax = px + fs * 1.1 + ar
        const ay = y + fs * 1.1 + ar * 0.6
        dot(c, ax, ay, ar, avCol(msg.who))
        text(c, Array.from(msg.who)[0] ?? '', ax, ay + ar * 0.05, { size: ar * 0.95, weight: 800, fam: 'sans', color: '#FFFFFF' })
        const tx = ax + ar + fs * 0.8
        text(c, msg.who, tx, y + fs * 0.9, { size: fs * 0.78, weight: 600, fam: 'sans', color: 'rgba(255,255,255,0.5)', align: 'left' })
        const maxW = px + PW - fs * 1.2 - tx - fs * 1.6
        const bw = Math.min(maxW, measure(c, msg.say, { size: fs, weight: 600, fam: 'sans' })) + fs * 1.6
        const bh = fs * 2.2
        const byy = y + fs * 1.55
        const bubble = atMe ? acc : '#2A2E37'
        fillRR(c, tx, byy, bw, bh, [fs * 0.25, fs * 0.9, fs * 0.9, fs * 0.9], bubble)
        text(c, msg.say, tx + fs * 0.8, byy + bh / 2 + fs * 0.04, { size: fs, weight: 600, fam: 'sans', color: atMe ? onColor(acc) : '#FFFFFF', align: 'left', maxW })
        c.restore()
      }
      c.restore()
      // 「有人@我」提醒条
      let lastMe = -1
      for (let i = 0; i < cnt; i++) if (/@你/.test(list[i % list.length].say)) lastMe = i
      if (lastMe >= 0) {
        const km = E.out3(clamp((m.T - times[lastMe]) / 0.25)) * (1 - clamp((m.T - times[lastMe] - 1.5) / 0.3))
        if (km > 0) {
          const msg = list[lastMe % list.length]
          const sh = fs * 2.3
          const sy = vy0 + fs * 0.5 - (1 - km) * sh
          c.save()
          c.globalAlpha *= km
          c.beginPath()
          c.rect(px, vy0, PW, vy1 - vy0)
          c.clip()
          fillRR(c, px + fs * 0.7, sy, PW - fs * 1.4, sh, sh / 2, rgba(shade(acc, -0.45), 0.96))
          strokeRR(c, px + fs * 0.7, sy, PW - fs * 1.4, sh, sh / 2, rgba(acc, 0.9), 1.5)
          icon(c, 'bell-ringing', px + fs * 2, sy + sh / 2, fs * 1.1, '#FBBF24', { lw: 2.2, rot: Math.sin(m.t * 18) * 0.25 })
          text(c, `[有人@我] ${msg.who}：${msg.say}`, px + fs * 3, sy + sh / 2 + fs * 0.04, { size: fs * 0.88, weight: 700, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: PW - fs * 4.4 })
          c.restore()
        }
      }
      // 输入栏 + 对方正在输入
      const iy = vy1 + fs * 0.7
      fillRR(c, px + fs * 0.8, iy, PW - fs * 1.6, fs * 2.4, fs * 1.2, 'rgba(255,255,255,0.07)')
      text(c, '对方正在输入', px + fs * 1.8, iy + fs * 1.24, { size: fs * 0.85, weight: 600, fam: 'sans', color: 'rgba(255,255,255,0.45)', align: 'left' })
      const dw = measure(c, '对方正在输入', { size: fs * 0.85, weight: 600, fam: 'sans' })
      for (let i = 0; i < 3; i++) {
        const b = Math.max(0, Math.sin(m.t * 7 - i * 0.9))
        dot(c, px + fs * 2.4 + dw + i * fs * 0.6, iy + fs * 1.2 - b * fs * 0.3, fs * 0.16, 'rgba(255,255,255,0.6)')
      }
      icon(c, 'send', px + PW - fs * 2, iy + fs * 1.2, fs * 1.1, acc, { lw: 2.2 })
      c.restore()
    }
  }),

  motion({
    id: 'wk-off-countdown',
    name: '下班倒计时',
    cat: 'work',
    sec: 8,
    build: 2.2,
    note: '下班倒计时：一道从「上班」到「下班」的半圆日程弧，弧上按小时刻度，进度部分是从晨蓝到落日橙的渐变；一颗小太阳先快进着从上班时间划到「现在」，然后中间的大号倒计时开始逐秒真实跳动（变化的数字上下滚动），弧的终点是一个闪动的「下班」奔跑图标，底部写已上班多久和今日进度百分比。摸鱼等下班、打工人日常、周五下班前口播用',
    params: [
      P.text('text', '标题', '距离下班还有'),
      P.text('start', '上班时间', '09:00'),
      P.text('now', '现在时间', '17:58'),
      P.text('off', '下班时间', '18:00'),
      P.accent('#F97316')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#F97316')
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const sMin = toMin(m.s('start'))
      let oMin = toMin(m.s('off'))
      if (oMin <= sMin) oMin += 1440
      let nMin = toMin(m.s('now'))
      if (nMin < sMin) nMin += 1440
      nMin = clamp(nMin, sMin, oMin)
      const R = m.P ? w * 0.38 : h * 0.34
      const cx = w / 2
      const cy = (m.P ? h * 0.5 : h * 0.64) + (1 - kIn) * u * 6
      const lw = R * 0.11
      const ks = E.io3(clamp((m.T - 0.5) / 1.6))
      const live = Math.max(0, m.T - 2.1)
      const cur = Math.min(oMin, lerp(sMin, nMin, ks) + live / 60)
      const prog = (cur - sMin) / (oMin - sMin)
      const angAt = (p: number): number => Math.PI + p * Math.PI
      c.save()
      c.globalAlpha = m.A * kIn
      // 底板
      glass(c, cx - R * 1.32, cy - R * 1.3, R * 2.64, R * 1.95, R * 0.16, { a: 0.82 })
      // 轨道 + 进度
      c.lineCap = 'round'
      c.beginPath()
      c.arc(cx, cy, R, Math.PI, TAU)
      c.strokeStyle = 'rgba(255,255,255,0.12)'
      c.lineWidth = lw
      c.stroke()
      if (prog > 0.002) {
        c.beginPath()
        c.arc(cx, cy, R, Math.PI, angAt(prog))
        c.strokeStyle = lin(c, cx - R, 0, cx + R, 0, ['#60A5FA', '#FBBF24', acc])
        c.stroke()
      }
      c.lineCap = 'butt'
      // 小时刻度
      const hours = (oMin - sMin) / 60
      const step = hours > 10 ? 3 : hours > 5 ? 1 : 0.5
      for (let k = 0; k <= hours + 1e-6; k += step) {
        const a = angAt(k / hours)
        const major = Math.abs(k - Math.round(k)) < 1e-6 && (Math.round(k) % (hours > 5 ? 3 : 1) === 0 || k >= hours - 1e-6)
        const r0 = R + lw * 0.75
        const r1 = r0 + (major ? lw * 0.6 : lw * 0.35)
        line(c, cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, major ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.3)', Math.max(1, lw * 0.12))
        const isEnd = k < 1e-6 || k >= hours - 1e-6
        if (major && !isEnd) {
          const rl = r1 + lw * 0.85
          text(c, hhmm(sMin + k * 60), cx + Math.cos(a) * rl, cy + Math.sin(a) * rl, { size: lw * 0.62, weight: 700, fam: 'num', color: 'rgba(255,255,255,0.6)' })
        }
      }
      // 两端：上班 / 下班时间写在弧脚下面
      text(c, `上班 ${hhmm(sMin)}`, cx - R, cy + lw * 1.6, { size: lw * 0.55, weight: 700, fam: 'sans', color: 'rgba(255,255,255,0.6)' })
      // 终点：下班图标
      const ex = cx + R
      const ey = cy
      const pulse = 0.5 + 0.5 * Math.sin(m.t * 5)
      dot(c, ex, ey, lw * (0.95 + pulse * 0.12), acc)
      icon(c, 'run', ex, ey, lw * 1.2, '#FFFFFF', { lw: 2.4 })
      text(c, `下班 ${hhmm(oMin)}`, ex, ey + lw * 1.6, { size: lw * 0.55, weight: 900, fam: 'sans', color: acc })
      // 太阳
      const sa = angAt(prog)
      const sx = cx + Math.cos(sa) * R
      const sy = cy + Math.sin(sa) * R
      c.save()
      c.globalCompositeOperation = 'lighter'
      glow(c, sx, sy, lw * 2.4, '#FBBF24', 0.55)
      c.restore()
      c.beginPath()
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + m.t * 0.8
        c.moveTo(sx + Math.cos(a) * lw * 0.78, sy + Math.sin(a) * lw * 0.78)
        c.lineTo(sx + Math.cos(a) * lw * 1.05, sy + Math.sin(a) * lw * 1.05)
      }
      c.strokeStyle = '#FDE68A'
      c.lineWidth = Math.max(1.5, lw * 0.12)
      c.lineCap = 'round'
      c.stroke()
      c.lineCap = 'butt'
      dot(c, sx, sy, lw * 0.6, '#FBBF24')
      dot(c, sx - lw * 0.15, sy - lw * 0.15, lw * 0.25, 'rgba(255,255,255,0.55)')
      // 倒计时（变化的位上下滚动）
      const remF = Math.max(0, (oMin - cur) * 60)
      const remS = Math.ceil(remF - 1e-6)
      const fmt = (v: number): string => `${String(Math.floor(v / 3600)).padStart(2, '0')}:${String(Math.floor(v / 60) % 60).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`
      const q = m.T > 2.1 ? E.out3(clamp((remS - remF) / 0.28)) : 1
      const now = fmt(remS)
      const prev = fmt(remS + 1)
      const ds = R * 0.33
      const cw = ds * 0.64
      const colW = ds * 0.32
      const totalW = Array.from(now).reduce((a, ch) => a + (ch === ':' ? colW : cw), 0)
      const dy = cy - R * 0.28
      text(c, m.s('text'), cx, dy - ds * 1.05, { size: ds * 0.34, weight: 800, fam: 'sans', color: 'rgba(255,255,255,0.75)', ls: ds * 0.03, maxW: R * 1.6 })
      let xx = cx - totalW / 2
      Array.from(now).forEach((ch, i) => {
        const cwi = ch === ':' ? colW : cw
        const mx = xx + cwi / 2
        if (ch === ':') {
          text(c, ':', mx, dy - ds * 0.04, { size: ds * 0.8, weight: 800, fam: 'num', color: 'rgba(255,255,255,0.55)' })
        } else {
          fillRR(c, xx + cwi * 0.05, dy - ds * 0.58, cwi * 0.9, ds * 1.16, ds * 0.12, 'rgba(255,255,255,0.07)')
          const p = prev[i]
          const col = remS <= 60 ? acc : '#FFFFFF'
          if (p !== ch && q < 1) {
            c.save()
            c.beginPath()
            c.rect(xx, dy - ds * 0.58, cwi, ds * 1.16)
            c.clip()
            text(c, p, mx, dy - q * ds * 1.1, { size: ds, weight: 800, fam: 'num', color: col, a: 1 - q })
            text(c, ch, mx, dy + (1 - q) * ds * 1.1, { size: ds, weight: 800, fam: 'num', color: col })
            c.restore()
          } else text(c, ch, mx, dy, { size: ds, weight: 800, fam: 'num', color: col })
        }
        xx += cwi
      })
      // 底部：已上班 + 进度
      const worked = Math.floor(cur - sMin)
      const info = `已上班 ${Math.floor(worked / 60)} 小时 ${worked % 60} 分 · 今日进度 ${Math.floor(prog * 100)}%`
      pill(c, info, cx, cy + R * 0.3, { size: lw * 0.55, bg: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.85)', weight: 700, align: 'center' })
      c.restore()
    }
  }),

  motion({
    id: 'wk-bonus-counter',
    name: '年终奖点钞机',
    cat: 'work',
    sec: 7,
    build: 4.2,
    note: '年终奖点钞机：一台深色点钞机上方料斗里码着一叠红色百元钞，前面的透视窗里钞票边缘飞快地往下翻，料斗那叠越来越薄、前面出钞口那叠越来越厚；右侧绿色 LED 屏实时跳张数和金额，上方大号金色金额同步滚动，数完后「年终奖到账」标题落定、弹出「×N 个月」印章，金色碎屑洒落。年终奖、发工资、搞钱、副业收入展示口播用',
    params: [P.text('text', '标题', '年终奖到账'), P.text('amount', '金额（元）', '36000'), P.text('months', '印章', '× 6 个月'), P.accent('#F5C451')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#F5C451')
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const amount = Math.max(100, Math.round(Number(m.s('amount').replace(/[^\d.]/g, '')) || 36000))
      const N = Math.ceil(amount / 100)
      const c0 = 0.9
      const cd = 3
      const kc = E.io2(clamp((m.T - c0) / cd))
      const counting = m.T > c0 && m.T < c0 + cd
      const MW = m.P ? z.W * 0.74 : h * 0.62
      const MH = MW * 0.5
      const mx = w / 2
      const my = (m.P ? h * 0.56 : h * 0.63) + (1 - kIn) * u * 8
      const [jx, jy] = counting ? [Math.sin(m.t * 60) * u * 0.08, Math.cos(m.t * 47) * u * 0.08] : [0, 0]
      const NW = MW * 0.6
      const NH = MW * 0.15
      const note = (x: number, y: number, ww: number, hh: number): void => {
        fillRR(c, x, y, ww, hh, hh * 0.06, lin(c, x, y, x + ww, y + hh, ['#E8505B', '#C7303C', '#E25A64']))
        strokeRR(c, x + hh * 0.08, y + hh * 0.08, ww - hh * 0.16, hh - hh * 0.16, hh * 0.04, 'rgba(255,220,220,0.45)', Math.max(1, hh * 0.03))
        dot(c, x + ww * 0.28, y + hh / 2, hh * 0.3, 'rgba(255,230,230,0.25)')
        text(c, '100', x + ww * 0.78, y + hh * 0.5, { size: hh * 0.38, weight: 900, fam: 'num', color: 'rgba(255,240,240,0.85)' })
      }
      c.save()
      c.globalAlpha = m.A * kIn
      c.translate(jx, jy)
      // 料斗里的钞票（越来越少）
      const hopN = Math.round(lerp(14, 1, kc))
      const hy = my - MH / 2
      for (let i = 0; i < hopN; i++) {
        const yy = hy - NH * 0.55 - i * NH * 0.07
        const x0 = mx - NW / 2
        if (i < hopN - 1) fillRR(c, x0, yy, NW, NH * 0.12, NH * 0.04, i % 2 ? '#B32834' : '#D8434E')
        else {
          c.save()
          c.translate(mx, yy)
          c.transform(1, 0, -0.25, 0.55, 0, 0)
          note(-NW / 2, -NH, NW, NH)
          c.restore()
        }
      }
      // 机身
      fillRR(c, mx - MW / 2, hy, MW, MH, MW * 0.07, lin(c, 0, hy, 0, hy + MH, ['#363A44', '#1D2026', '#121418']))
      fillRR(c, mx - MW / 2, hy, MW, MH * 0.12, [MW * 0.07, MW * 0.07, 0, 0], 'rgba(255,255,255,0.08)')
      // 透视窗：钞票边缘飞快下翻
      const wx = mx - MW * 0.43
      const wy = hy + MH * 0.15
      const ww = MW * 0.46
      const wh = MH * 0.38
      fillRR(c, wx, wy, ww, wh, MW * 0.02, '#0A0B0E')
      c.save()
      rr(c, wx, wy, ww, wh, MW * 0.02)
      c.clip()
      if (counting || kc < 1) {
        for (let i = 0; i < 7; i++) {
          const q = fract(m.t * (counting ? 9 : 0.3) + i / 7)
          const yy = wy + q * wh
          const curve = Math.sin(q * Math.PI) * wh * 0.12
          c.beginPath()
          c.moveTo(wx + ww * 0.06, yy)
          c.quadraticCurveTo(wx + ww / 2, yy - curve, wx + ww * 0.94, yy)
          c.strokeStyle = i % 2 ? '#E8505B' : '#F38A92'
          c.lineWidth = Math.max(1.5, wh * 0.05)
          c.stroke()
        }
      }
      c.fillStyle = lin(c, 0, wy, 0, wy + wh, ['rgba(10,11,14,0.85)', 'rgba(10,11,14,0)', 'rgba(10,11,14,0.85)'])
      c.fillRect(wx, wy, ww, wh)
      c.restore()
      strokeRR(c, wx, wy, ww, wh, MW * 0.02, 'rgba(255,255,255,0.18)', 1.5)
      // LED 屏
      const lx = mx + MW * 0.08
      const lww = MW * 0.36
      const lh = MH * 0.38
      fillRR(c, lx, wy, lww, lh, MW * 0.02, '#07120A')
      strokeRR(c, lx, wy, lww, lh, MW * 0.02, 'rgba(74,222,128,0.25)', 1.5)
      const cnt = Math.round(N * kc)
      const ls = lh * 0.3
      text(c, '张', lx + lww * 0.08, wy + lh * 0.3, { size: ls * 0.6, weight: 700, fam: 'sans', color: 'rgba(74,222,128,0.6)', align: 'left' })
      text(c, '888', lx + lww * 0.92, wy + lh * 0.3, { size: ls, weight: 800, fam: 'num', color: 'rgba(74,222,128,0.08)', align: 'right' })
      text(c, String(cnt), lx + lww * 0.92, wy + lh * 0.3, { size: ls, weight: 800, fam: 'num', color: '#4ADE80', align: 'right' })
      text(c, '¥', lx + lww * 0.08, wy + lh * 0.72, { size: ls * 0.6, weight: 700, fam: 'sans', color: 'rgba(74,222,128,0.6)', align: 'left' })
      text(c, (cnt * 100).toLocaleString('en-US'), lx + lww * 0.92, wy + lh * 0.72, { size: ls * 0.8, weight: 800, fam: 'num', color: '#4ADE80', align: 'right', maxW: lww * 0.75 })
      // 按键
      // 出钞口：机身下部的凹槽，里面那叠越来越厚
      const rx0 = mx - MW * 0.38
      const rw0 = MW * 0.76
      const ry0 = hy + MH * 0.62
      const rh0 = MH * 0.3
      fillRR(c, rx0, ry0, rw0, rh0, MW * 0.025, lin(c, 0, ry0, 0, ry0 + rh0, ['#050608', '#121418']))
      strokeRR(c, rx0, ry0, rw0, rh0, MW * 0.025, 'rgba(255,255,255,0.1)', 1.5)
      const outN = Math.round(kc * 16)
      const th = (rh0 * 0.8) / 16
      for (let i = 0; i < outN; i++) {
        const yy = ry0 + rh0 - rh0 * 0.08 - (i + 1) * th
        const dx = (hash(i, 71) - 0.5) * NW * 0.03
        fillRR(c, mx - NW / 2 + dx, yy, NW, th * 0.9, th * 0.3, i % 2 ? '#C7303C' : '#E8505B')
        line(c, mx - NW / 2 + dx, yy, mx + NW / 2 + dx, yy, 'rgba(255,230,230,0.35)', 1)
      }
      for (let i = 0; i < 3; i++) dot(c, mx + MW * (0.43 - i * 0.05), hy + MH * 0.57, MH * 0.025, i === 2 ? acc : 'rgba(255,255,255,0.25)')
      c.restore()
      // 上方标题 + 金额
      c.save()
      c.globalAlpha = m.A * kIn
      const topY = hy - NH * 2.6
      const as = m.P ? u * 11 : u * 9.5
      const amt = `¥${Math.round(amount * kc).toLocaleString('en-US')}`
      const done = m.T > c0 + cd
      const kt = m.k(c0 + cd, 0.5, E.outBack)
      text(c, m.s('text'), w / 2, topY - as * 1.5, { size: as * 0.45, weight: 900, fam: 'sans', color: '#FFFFFF', shadow: HALO, blur: u * 2, a: done ? 1 : 0.7, maxW: z.W })
      text(c, amt, w / 2, topY - as * 0.45, { size: as * (1 + 0.06 * Math.sin(clamp(kt) * Math.PI)), weight: 900, fam: 'num', color: lin(c, 0, topY - as, 0, topY, ['#FFF3C4', acc, shade(acc, -0.25)]), shadow: 'rgba(0,0,0,0.5)', blur: u * 2, maxW: z.W })
      // 印章
      const mo = m.s('months')
      if (kt > 0 && mo) {
        const ss = as * 0.34
        const sw2 = measure(c, mo, { size: ss, weight: 900, fam: 'sans' }) + ss * 1.6
        const amtW = Math.min(z.W, measure(c, amt, { size: as, weight: 900, fam: 'num' }))
        c.save()
        c.translate(w / 2 + amtW / 2 - sw2 * 0.15, topY - as * 1.05)
        c.rotate(-0.2)
        c.scale(lerp(1.8, 1, clamp(kt)), lerp(1.8, 1, clamp(kt)))
        c.globalAlpha *= clamp(kt * 1.5)
        fillRR(c, -sw2 / 2, -ss * 0.85, sw2, ss * 1.7, ss * 0.3, 'rgba(255,248,240,0.92)')
        strokeRR(c, -sw2 / 2, -ss * 0.85, sw2, ss * 1.7, ss * 0.3, '#EF4444', Math.max(2, ss * 0.12))
        text(c, mo, 0, ss * 0.04, { size: ss, weight: 900, fam: 'sans', color: '#EF4444' })
        c.restore()
      }
      // 金色碎屑
      if (done) {
        const tt = m.T - c0 - cd
        c.beginPath()
        for (let i = 0; i < 40; i++) {
          const fx = w / 2 + (hash(i, 72) - 0.5) * z.W
          const fy = topY - as * 2 + (tt * (0.25 + hash(i, 73) * 0.35) * h) % (h * 0.8)
          const r = u * (0.3 + hash(i, 74) * 0.4)
          const sq = Math.abs(Math.sin(m.t * 4 + i))
          c.rect(fx - r, fy - r * sq, r * 2, r * 2 * sq + 0.5)
        }
        c.fillStyle = rgba(acc, clamp(tt * 2) * 0.9)
        c.fill()
      }
      c.restore()
    }
  }),

  motion({
    id: 'wk-contract-sign',
    name: '合同签约',
    cat: 'work',
    sec: 7,
    build: 4.6,
    note: '合同签约：一份米白纸质合同带着轻微角度滑入摆正，标题、编号、条款行和底部「甲方（盖章）/ 乙方（签字）」签署栏；一支钢笔落下，在乙方栏里一笔写出连笔签名（笔尖跟着墨迹走）；笔抬走后甲方栏「咚」地盖下一枚红色圆形公章（环形公司名 + 五角星 + 合同专用章，带落章震动），签订日期逐字填上，最后顶部弹出「签约成功」。签合同、入职、商务合作官宣、法务科普口播用',
    params: [
      P.text('text', '合同名', '商务合作协议'),
      P.text('party', '甲方（公章上的名字）', 'NOVA 科技有限公司'),
      P.text('date', '签订日期', '2026 年 10 月 9 日'),
      P.text('done', '完成提示', '签约成功'),
      P.accent('#DC2626')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#DC2626')
      const kIn = m.k(0, 0.7, E.out3)
      if (kIn <= 0) return
      const PH = m.P ? Math.min(h * 0.6, z.W * 0.86 * 1.3) : h * 0.8
      const PW = PH * 0.77
      const pcx = w / 2
      const pcy = (m.P ? h * 0.5 : h * 0.52) + (1 - kIn) * h * 0.3
      const x0 = -PW / 2
      const y0 = -PH / 2
      const tSign = 1.0
      const dSign = 1.6
      const tSeal = 3.1
      const [shx, shy] = shakeAt(m.T, tSeal + 0.22, PH * 0.006, 0.3)
      c.save()
      c.globalAlpha = m.A * clamp(kIn * 1.5)
      c.translate(pcx + shx, pcy + shy)
      c.rotate((1 - kIn) * -0.12 - 0.015)
      paper(c, x0, y0, PW, PH, PH * 0.012, { seed: 9 })
      // 标题 + 编号
      text(c, m.s('text'), 0, y0 + PH * 0.09, { size: PH * 0.045, weight: 900, fam: 'serif', color: INK, maxW: PW * 0.8, ls: PH * 0.004 })
      text(c, '合同编号：NV-2026-1009-07', 0, y0 + PH * 0.135, { size: PH * 0.018, weight: 600, fam: 'sans', color: 'rgba(20,22,28,0.5)' })
      line(c, x0 + PW * 0.08, y0 + PH * 0.165, x0 + PW * 0.92, y0 + PH * 0.165, 'rgba(20,22,28,0.25)', 1)
      // 条款行
      const NUM = ['一', '二', '三', '四', '五', '六']
      c.fillStyle = 'rgba(20,22,28,0.16)'
      for (let i = 0; i < 6; i++) {
        const ly = y0 + PH * (0.21 + i * 0.075)
        text(c, `${NUM[i]}、`, x0 + PW * 0.08, ly, { size: PH * 0.019, weight: 800, fam: 'serif', color: 'rgba(20,22,28,0.7)', align: 'left' })
        c.fillStyle = 'rgba(20,22,28,0.16)'
        const rows = i % 3 === 1 ? 2 : 1
        for (let r = 0; r < rows + 1; r++) {
          const len = r === rows ? 0.35 + hash(i * 3 + r, 81) * 0.3 : 1
          c.fillRect(x0 + PW * 0.15, ly - PH * 0.005 + r * PH * 0.022, PW * 0.77 * len, Math.max(1.5, PH * 0.008))
        }
      }
      // 签署栏
      const sy = y0 + PH * 0.7
      text(c, '甲方（盖章）：', x0 + PW * 0.08, sy, { size: PH * 0.021, weight: 800, fam: 'serif', color: INK, align: 'left' })
      text(c, '乙方（签字）：', x0 + PW * 0.54, sy, { size: PH * 0.021, weight: 800, fam: 'serif', color: INK, align: 'left' })
      text(c, m.s('party'), x0 + PW * 0.08, sy + PH * 0.035, { size: PH * 0.017, weight: 600, fam: 'sans', color: 'rgba(20,22,28,0.6)', align: 'left', maxW: PW * 0.4 })
      line(c, x0 + PW * 0.56, y0 + PH * 0.84, x0 + PW * 0.92, y0 + PH * 0.84, 'rgba(20,22,28,0.35)', 1)
      // 日期
      const dy = y0 + PH * 0.92
      text(c, '签订日期：', x0 + PW * 0.08, dy, { size: PH * 0.019, weight: 700, fam: 'serif', color: INK, align: 'left' })
      const ds = m.s('date')
      const dk = clamp((m.T - 3.6) / 0.7)
      const dch = Array.from(ds)
      const dShown = dch.slice(0, Math.floor(dch.length * dk)).join('')
      const dlx = x0 + PW * 0.08 + measure(c, '签订日期：', { size: PH * 0.019, weight: 700, fam: 'serif' })
      text(c, dShown, dlx, dy, { size: PH * 0.022, weight: 700, fam: 'hand', color: '#1E3A8A', align: 'left' })
      // 签名笔迹（连笔圈圈）
      const sx0 = x0 + PW * 0.58
      const sw = PW * 0.32
      const sY = y0 + PH * 0.795
      const sr = PH * 0.026
      const pts: Array<[number, number]> = []
      for (let i = 0; i <= 90; i++) {
        const s = i / 90
        const a = s * TAU * 4.5
        const amp = sr * (0.7 + 0.45 * Math.sin(s * 7.3))
        pts.push([sx0 + sw * s + Math.sin(a) * sr * 0.55, sY - Math.cos(a) * amp + Math.sin(s * 3.1) * sr * 0.6])
      }
      for (let i = 0; i <= 12; i++) {
        const s = i / 12
        pts.push([sx0 + sw * (1.02 - s * 1.05), sY + sr * 1.15 - s * sr * 0.25])
      }
      const ks = E.io2(clamp((m.T - tSign) / dSign))
      let tip: [number, number] = pts[0]
      if (ks > 0) tip = polyline(c, pts, ks, '#1E3A8A', Math.max(1.5, PH * 0.0055), true)
      // 公章
      const kSeal = clamp((m.T - tSeal) / 0.22)
      if (kSeal > 0) {
        const scx = x0 + PW * 0.27
        const scy = y0 + PH * 0.79
        const R = PH * 0.085
        const sc = lerp(1.7, 1, E.in2(kSeal))
        c.save()
        c.translate(scx, scy)
        c.rotate(-0.18)
        c.scale(sc, sc)
        c.globalAlpha *= kSeal < 1 ? 0.35 + 0.4 * kSeal : 0.85
        c.beginPath()
        c.arc(0, 0, R, 0, TAU)
        c.strokeStyle = acc
        c.lineWidth = R * 0.07
        c.stroke()
        c.beginPath()
        c.arc(0, 0, R * 0.9, 0, TAU)
        c.lineWidth = R * 0.015
        c.stroke()
        star(c, 0, -R * 0.05, R * 0.24, R * 0.095)
        c.fillStyle = acc
        c.fill()
        arcText(c, m.s('party'), 0, 0, R * 0.7, Math.PI * 1.15, Math.PI * 1.85, { size: R * 0.19, weight: 900, fam: 'serif', color: acc })
        text(c, '合同专用章', 0, R * 0.5, { size: R * 0.15, weight: 900, fam: 'serif', color: acc })
        c.restore()
      }
      c.restore()
      // 钢笔（在纸面坐标外画，避免被纸面旋转影响笔的角度）
      const kPen = clamp((m.T - 0.75) / 0.25) * (1 - clamp((m.T - tSign - dSign - 0.05) / 0.35))
      if (kPen > 0) {
        const rot = (1 - kIn) * -0.12 - 0.015
        const cr = Math.cos(rot)
        const sn = Math.sin(rot)
        const lift = (1 - kPen) * PH * 0.12
        const bx = pcx + tip[0] * cr - tip[1] * sn + shx + lift * 0.6
        const by = pcy + tip[0] * sn + tip[1] * cr + shy - lift
        const s = PH * 0.2
        c.save()
        c.globalAlpha = m.A * kPen
        c.translate(bx, by)
        c.rotate(0.6)
        shadow(c, 'rgba(0,0,0,0.3)', s * 0.12, s * 0.05, -s * 0.04)
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(-s * 0.07, -s * 0.22)
        c.lineTo(s * 0.07, -s * 0.22)
        c.closePath()
        c.fillStyle = lin(c, -s * 0.07, 0, s * 0.07, 0, ['#9CA3AF', '#F3F4F6', '#6B7280'])
        c.fill()
        noShadow(c)
        fillRR(c, -s * 0.085, -s * 1.2, s * 0.17, s * 0.98, s * 0.06, lin(c, -s * 0.085, 0, s * 0.085, 0, ['#0B0C10', '#3A3D46', '#111317']))
        fillRR(c, -s * 0.09, -s * 0.36, s * 0.18, s * 0.05, s * 0.01, '#D4AF37')
        fillRR(c, s * 0.06, -s * 1.12, s * 0.035, s * 0.42, s * 0.015, '#D4AF37')
        c.restore()
      }
      // 签约成功
      const kd = m.k(4.3, 0.45, E.outBack)
      const dn = m.s('done')
      if (kd > 0 && dn) {
        const fs = m.P ? u * 5 : u * 4.4
        const bw = measure(c, dn, { size: fs, weight: 900, fam: 'sans' }) + fs * 3.4
        const bh = fs * 1.9
        c.save()
        c.globalAlpha = m.A
        c.translate(w / 2, pcy - PH / 2 - bh * 0.2)
        c.scale(kd, kd)
        shadow(c, 'rgba(0,0,0,0.35)', fs * 0.6, fs * 0.2)
        fillRR(c, -bw / 2, -bh / 2, bw, bh, bh / 2, acc)
        noShadow(c)
        dot(c, -bw / 2 + bh * 0.55, 0, bh * 0.32, '#FFFFFF')
        icon(c, 'check', -bw / 2 + bh * 0.55, 0, bh * 0.4, acc, { lw: 3.4 })
        text(c, dn, bh * 0.25, fs * 0.04, { size: fs, weight: 900, fam: 'sans', color: onColor(acc) })
        c.restore()
      }
    }
  }),

  motion({
    id: 'wk-sticky-wall',
    name: '便利贴墙',
    cat: 'work',
    sec: 7,
    build: 3,
    note: '便利贴墙：一张张彩色便利贴「啪」地拍到画面上（从大到小落定、投影收紧、轻微回弹），各自带一点歪斜角度和一条半透明胶带，上面是手写体待办；全部贴好后红色马克笔把其中一张圈起来、旁边画一个箭头写「最重要」，最后一张的右下角被风吹得一卷一卷翘起来。头脑风暴、周计划、待办清单、复盘要点、知识点罗列用',
    params: [
      P.text('text', '便利贴（分号分隔，最多 6 张）', '周一交方案；约客户吃饭；改第 8 版 PPT；健身 3 次；读完一本书；早睡！'),
      P.text('hl', '圈出第几张', '3'),
      P.text('mark', '马克笔批注', '最重要'),
      P.accent('#EF4444')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#EF4444')
      const list = items(m.s('text'), 6)
      if (!list.length) return
      const n = list.length
      const cols = m.P ? 2 : Math.min(3, n)
      const rows = Math.ceil(n / cols)
      const S = m.P ? Math.min(z.W * 0.42, (h * 0.56) / rows) : Math.min((z.W * 0.62) / cols, (h * 0.64) / rows)
      const gap = S * 0.14
      const gw = cols * S + (cols - 1) * gap
      const gh = rows * S + (rows - 1) * gap
      const gx = w / 2 - gw / 2
      const gy = (m.P ? h * 0.48 : h * 0.52) - gh / 2
      const COLS = ['#FDE68A', '#FBCFE8', '#BFDBFE', '#BBF7D0', '#FED7AA', '#DDD6FE']
      const hl = clamp(Math.round(Number(m.s('hl')) || 0) - 1, -1, n - 1)
      const tAll = 0.3 + n * 0.28 + 0.4
      const hlC: { p: [number, number] | null } = { p: null }
      c.save()
      c.globalAlpha = m.A
      list.forEach((s, i) => {
        const r = Math.floor(i / cols)
        const cc = i % cols
        const rowN = Math.min(cols, n - r * cols)
        const off = ((cols - rowN) * (S + gap)) / 2
        const cx = gx + off + cc * (S + gap) + S / 2
        const cy = gy + r * (S + gap) + S / 2
        const t0 = 0.3 + i * 0.28
        const q = clamp((m.T - t0) / 0.3)
        if (q <= 0) return
        const land = E.in2(q)
        const bounce = q >= 1 ? Math.exp(-(m.T - t0 - 0.3) * 9) * Math.sin((m.T - t0 - 0.3) * 30) * 0.03 : 0
        const sc = lerp(1.35, 1, land) + bounce
        const ang = (hash(i, 91) - 0.5) * 0.14
        const col = COLS[i % COLS.length]
        c.save()
        c.translate(cx, cy)
        c.rotate(ang + (1 - land) * 0.12)
        c.scale(sc, sc)
        c.globalAlpha *= clamp(q * 2)
        const x0 = -S / 2
        const y0 = -S / 2
        // 投影：落定前更远更淡
        fillRR(c, x0 + S * (0.02 + (1 - land) * 0.06), y0 + S * (0.04 + (1 - land) * 0.1), S, S, S * 0.02, `rgba(0,0,0,${0.18 + 0.1 * land})`)
        // 最后一张的卷角
        const curl = i === n - 1 && m.T > tAll ? S * (0.1 + 0.07 * (0.5 + 0.5 * Math.sin((m.T - tAll) * 4.2))) * clamp((m.T - tAll) / 0.4) : S * 0.06
        c.beginPath()
        c.moveTo(x0, y0)
        c.lineTo(x0 + S, y0)
        c.lineTo(x0 + S, y0 + S - curl)
        c.lineTo(x0 + S - curl, y0 + S)
        c.lineTo(x0, y0 + S)
        c.closePath()
        c.fillStyle = lin(c, 0, y0, 0, y0 + S, [shade(col, 0.08), col, shade(col, -0.06)])
        c.fill()
        // 卷起的角（背面颜色更深）
        c.beginPath()
        c.moveTo(x0 + S, y0 + S - curl)
        c.lineTo(x0 + S - curl * 1.05, y0 + S - curl * 1.05)
        c.lineTo(x0 + S - curl, y0 + S)
        c.closePath()
        c.fillStyle = lin(c, x0 + S - curl, y0 + S - curl, x0 + S, y0 + S, [shade(col, -0.22), shade(col, 0.1)])
        c.fill()
        // 胶带
        c.save()
        c.translate(0, y0 + S * 0.02)
        c.rotate(-ang * 1.5 + (hash(i, 92) - 0.5) * 0.2)
        fillRR(c, -S * 0.2, -S * 0.06, S * 0.4, S * 0.12, S * 0.01, 'rgba(255,255,255,0.45)')
        c.restore()
        // 手写字
        const fs = S * 0.15
        const lines: string[] = []
        const ch = Array.from(s)
        const per = 6
        for (let k = 0; k < ch.length && lines.length < 3; k += per) lines.push(ch.slice(k, k + per).join(''))
        lines.forEach((ln, k) => {
          text(c, ln, 0, (k - (lines.length - 1) / 2) * fs * 1.3 + S * 0.04, { size: fs, weight: 700, fam: 'hand', color: '#2B2B2B', maxW: S * 0.84 })
        })
        text(c, String(i + 1).padStart(2, '0'), x0 + S * 0.1, y0 + S * 0.14, { size: S * 0.07, weight: 800, fam: 'num', color: 'rgba(0,0,0,0.3)', align: 'left' })
        c.restore()
        if (i === hl) hlC.p = [cx, cy]
      })
      // 马克笔圈（所有便利贴画完再画，避免被后面的便利贴盖住）
      if (hlC.p) {
        const [cx, cy] = hlC.p
        {
          const kr = clamp((m.T - tAll) / 0.6)
          if (kr > 0) {
            scribbleRing(c, cx, cy, S * 0.66, S * 0.62, kr, acc, Math.max(2.5, S * 0.03), 7)
            const ka = clamp((m.T - tAll - 0.5) / 0.4)
            // 侧面有空位就画箭头 + 批注，否则把批注做成斜贴在便利贴右上角的红色小标签
            const roomR = w - (cx + S * 0.66)
            const roomL = cx - S * 0.66
            const right = roomR >= roomL
            const room = Math.max(roomR, roomL)
            const mk = m.s('mark')
            if (ka > 0 && mk) {
              const lw = Math.max(2.5, S * 0.03)
              if (room > S * 0.75) {
                const dir = right ? 1 : -1
                const ax0 = cx + dir * S * 1.0
                const ay0 = cy - S * 0.55
                scribbleArrow(c, ax0, ay0, cx + dir * S * 0.6, cy - S * 0.3, 0.3 * dir, ka, acc, lw)
                text(c, mk, ax0, ay0 - S * 0.14, { size: S * 0.17, weight: 800, fam: 'hand', color: acc, a: clamp(ka * 1.5), shadow: 'rgba(0,0,0,0.6)', blur: u, maxW: room * 0.95 })
              } else {
                const ts = S * 0.15
                const tw = measure(c, mk, { size: ts, weight: 800, fam: 'hand' }) + ts * 1.2
                const kb = E.outBack(ka)
                c.save()
                c.translate(cx + S * 0.38, cy - S * 0.52)
                c.rotate(0.22)
                c.scale(kb, kb)
                shadow(c, 'rgba(0,0,0,0.3)', ts * 0.5, ts * 0.15)
                fillRR(c, -tw / 2, -ts * 0.8, tw, ts * 1.6, ts * 0.3, acc)
                noShadow(c)
                text(c, mk, 0, ts * 0.04, { size: ts, weight: 800, fam: 'hand', color: '#FFFFFF' })
                c.restore()
              }
            }
          }
        }
      }
      c.restore()
    }
  }),

  motion({
    id: 'wk-resume-scan',
    name: '简历筛选',
    cat: 'work',
    sec: 7,
    build: 4.4,
    note: 'AI 简历筛选：一张白色简历卡（头像、姓名、求职意向、联系方式，教育 / 工作经历条目，技能标签）飞入，一道强调色扫描光带从上往下扫过，扫过的板块标题旁打上对勾、命中的技能标签被涂成强调色；旁边的匹配度圆环从 0 涨到目标分数，下面学历 / 经验 / 技能三根细条依次长出，最后简历上「啪」地盖一个「进入面试」印章。求职干货、HR 视角、简历优化、AI 招聘科普用',
    params: [
      P.text('text', '姓名', '林晓'),
      P.text('role', '求职意向', '求职意向：高级产品经理'),
      P.text('tags', '技能标签（分号分隔）', '用户研究；数据分析；SQL；Axure；增长策略；英语六级'),
      P.text('score', '匹配度', '92'),
      P.text('stamp', '印章', '进入面试'),
      P.accent('#2563EB')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#2563EB')
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const RW = m.P ? z.W * 0.84 : h * 0.6
      const RH = RW * (m.P ? 1.02 : 1.2)
      const rcx = m.P ? w / 2 : w * 0.4
      const rcy = (m.P ? h * 0.4 : h * 0.5) + (1 - kIn) * u * 10
      const x0 = rcx - RW / 2
      const y0 = rcy - RH / 2
      const ks = E.io2(clamp((m.T - 0.9) / 1.8))
      const scanY = y0 + RH * ks
      const scanned = (yy: number): boolean => ks > 0 && scanY >= yy
      c.save()
      c.globalAlpha = m.A * kIn
      c.save()
      c.translate(rcx, rcy)
      c.rotate((1 - kIn) * 0.08)
      c.translate(-rcx, -rcy)
      paper(c, x0, y0, RW, RH, RW * 0.03, { tone: ['#FFFFFF', '#F3F4F6'], seed: 4 })
      // 头部
      const ar = RW * 0.085
      const ax = x0 + RW * 0.14
      const ay = y0 + RW * 0.15
      dot(c, ax, ay, ar, lin(c, ax - ar, ay - ar, ax + ar, ay + ar, [shade(acc, 0.2), shade(acc, -0.2)]))
      text(c, Array.from(m.s('text'))[0] ?? '', ax, ay + ar * 0.05, { size: ar * 0.95, weight: 800, fam: 'sans', color: '#FFFFFF' })
      const nx = ax + ar + RW * 0.05
      text(c, m.s('text'), nx, ay - ar * 0.38, { size: RW * 0.062, weight: 900, fam: 'sans', color: INK, align: 'left', maxW: RW * 0.6 })
      text(c, m.s('role'), nx, ay + ar * 0.3, { size: RW * 0.032, weight: 700, fam: 'sans', color: shade(acc, -0.1), align: 'left', maxW: RW * 0.62 })
      icon(c, 'phone', nx + RW * 0.015, ay + ar * 0.85, RW * 0.03, 'rgba(20,22,28,0.45)', { lw: 2 })
      fillRR(c, nx + RW * 0.04, ay + ar * 0.85 - RW * 0.006, RW * 0.16, RW * 0.012, RW * 0.006, 'rgba(20,22,28,0.15)')
      icon(c, 'mail', nx + RW * 0.25, ay + ar * 0.85, RW * 0.03, 'rgba(20,22,28,0.45)', { lw: 2 })
      fillRR(c, nx + RW * 0.275, ay + ar * 0.85 - RW * 0.006, RW * 0.2, RW * 0.012, RW * 0.006, 'rgba(20,22,28,0.15)')
      line(c, x0 + RW * 0.06, y0 + RW * 0.29, x0 + RW * 0.94, y0 + RW * 0.29, 'rgba(20,22,28,0.1)', 1)
      // 板块
      const sec = (title: string, yy: number, rows: number): void => {
        fillRR(c, x0 + RW * 0.06, yy - RW * 0.018, RW * 0.012, RW * 0.036, RW * 0.006, acc)
        text(c, title, x0 + RW * 0.09, yy, { size: RW * 0.036, weight: 800, fam: 'sans', color: INK, align: 'left' })
        if (scanned(yy + RW * 0.02)) {
          const kc = clamp((scanY - yy - RW * 0.02) / (RH * 0.08))
          dot(c, x0 + RW * 0.9, yy, RW * 0.026, '#16A34A')
          icon(c, 'check', x0 + RW * 0.9, yy, RW * 0.032, '#FFFFFF', { lw: 3, k: kc })
        }
        c.fillStyle = 'rgba(20,22,28,0.12)'
        for (let r = 0; r < rows; r++) {
          const len = r === rows - 1 ? 0.55 : 0.82 - (r % 2) * 0.1
          c.fillRect(x0 + RW * 0.09, yy + RW * (0.05 + r * 0.04), RW * len, Math.max(2, RW * 0.014))
        }
      }
      sec('教育经历', y0 + RW * 0.35, 2)
      sec('工作经历', y0 + RW * 0.52, 3)
      const tagY = y0 + RW * 0.74
      fillRR(c, x0 + RW * 0.06, tagY - RW * 0.018, RW * 0.012, RW * 0.036, RW * 0.006, acc)
      text(c, '技能标签', x0 + RW * 0.09, tagY, { size: RW * 0.036, weight: 800, fam: 'sans', color: INK, align: 'left' })
      const tags = items(m.s('tags'), 8)
      const ts = RW * 0.03
      let tx = x0 + RW * 0.09
      let ty = tagY + RW * 0.075
      tags.forEach((tg, i) => {
        const tw = measure(c, tg, { size: ts, weight: 700, fam: 'sans' }) + ts * 1.4
        if (tx + tw > x0 + RW * 0.94) {
          tx = x0 + RW * 0.09
          ty += ts * 2.1
        }
        const hit = hash(i, 101) < 0.72 && scanned(ty)
        const kh = hit ? clamp((scanY - ty) / (RH * 0.06)) : 0
        fillRR(c, tx, ty - ts * 0.8, tw, ts * 1.6, ts * 0.8, kh > 0 ? mixColor('#E5E7EB', acc, kh) : '#E5E7EB')
        text(c, tg, tx + tw / 2, ty + ts * 0.04, { size: ts, weight: 700, fam: 'sans', color: kh > 0.5 ? '#FFFFFF' : 'rgba(20,22,28,0.7)' })
        tx += tw + ts * 0.6
      })
      // 扫描光带
      if (ks > 0 && ks < 1) {
        c.save()
        rr(c, x0, y0, RW, RH, RW * 0.03)
        c.clip()
        c.fillStyle = lin(c, 0, scanY - RH * 0.14, 0, scanY, [rgba(acc, 0), rgba(acc, 0.22)])
        c.fillRect(x0, scanY - RH * 0.14, RW, RH * 0.14)
        line(c, x0, scanY, x0 + RW, scanY, acc, Math.max(2, RW * 0.006))
        c.restore()
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, x0 + RW * 0.5, scanY, RW * 0.18, acc, 0.35)
        c.restore()
      }
      // 印章
      const kS = clamp((m.T - 4.1) / 0.22)
      const st = m.s('stamp')
      if (kS > 0 && st) {
        const ss = RW * 0.06
        const sw = measure(c, st, { size: ss, weight: 900, fam: 'sans' }) + ss * 1.6
        const sc = lerp(1.7, 1, E.in2(kS))
        c.save()
        c.translate(x0 + RW * 0.7, y0 + RH * 0.86)
        c.rotate(-0.16)
        c.scale(sc, sc)
        c.globalAlpha *= 0.3 + 0.6 * kS
        strokeRR(c, -sw / 2, -ss * 0.9, sw, ss * 1.8, ss * 0.3, '#16A34A', Math.max(2, ss * 0.12))
        strokeRR(c, -sw / 2 + ss * 0.2, -ss * 0.7, sw - ss * 0.4, ss * 1.4, ss * 0.2, '#16A34A', Math.max(1, ss * 0.04))
        text(c, st, 0, ss * 0.04, { size: ss, weight: 900, fam: 'sans', color: '#16A34A', ls: ss * 0.1 })
        c.restore()
      }
      c.restore()
      // 匹配度面板
      const score = clamp(Number(m.s('score')) || 0, 0, 100)
      const kr = E.out3(clamp((m.T - 1.6) / 1.6))
      const pw = m.P ? z.W * 0.84 : h * 0.42
      const ph = m.P ? RW * 0.42 : h * 0.62
      const pcx = m.P ? w / 2 : w * 0.4 + RW / 2 + h * 0.06 + pw / 2
      const pcy = m.P ? y0 + RH + ph / 2 + u * 3 : h * 0.5
      const kp = m.k(1.2, 0.5, E.out3)
      if (kp > 0) {
        c.save()
        c.globalAlpha *= kp
        c.translate(0, (1 - kp) * u * 4)
        glass(c, pcx - pw / 2, pcy - ph / 2, pw, ph, u * 2, { a: 0.88 })
        const Rr = m.P ? ph * 0.32 : pw * 0.26
        const rcx2 = m.P ? pcx - pw / 2 + Rr + ph * 0.18 : pcx
        const rcy2 = m.P ? pcy : pcy - ph / 2 + Rr + pw * 0.14
        const col = score >= 80 ? '#22C55E' : score >= 60 ? '#F59E0B' : '#EF4444'
        ring(c, rcx2, rcy2, Rr, (score / 100) * kr, Rr * 0.16, col, 'rgba(255,255,255,0.1)')
        text(c, `${Math.round(score * kr)}`, rcx2, rcy2 - Rr * 0.08, { size: Rr * 0.62, weight: 900, fam: 'num', color: '#FFFFFF' })
        text(c, '匹配度 %', rcx2, rcy2 + Rr * 0.42, { size: Rr * 0.2, weight: 700, fam: 'sans', color: 'rgba(255,255,255,0.6)' })
        const dims: Array<[string, number]> = [
          ['学历', clamp(score + 4, 0, 100)],
          ['经验', clamp(score - 6, 0, 100)],
          ['技能', clamp(score + 1, 0, 100)]
        ]
        const bx = m.P ? rcx2 + Rr + ph * 0.18 : pcx - pw * 0.38
        const bw = m.P ? pcx + pw / 2 - bx - ph * 0.15 : pw * 0.76
        const by0 = m.P ? pcy - ph * 0.26 : rcy2 + Rr + pw * 0.16
        const bstep = m.P ? ph * 0.26 : pw * 0.17
        const fs = m.P ? ph * 0.1 : pw * 0.06
        dims.forEach(([k, v], i) => {
          const kb = E.out3(clamp((m.T - 2.2 - i * 0.25) / 0.6))
          const yy = by0 + i * bstep
          text(c, k, bx, yy, { size: fs, weight: 700, fam: 'sans', color: 'rgba(255,255,255,0.75)', align: 'left' })
          text(c, String(Math.round(v * kb)), bx + bw, yy, { size: fs, weight: 800, fam: 'num', color: '#FFFFFF', align: 'right' })
          fillRR(c, bx, yy + fs * 0.85, bw, fs * 0.35, fs * 0.18, 'rgba(255,255,255,0.1)')
          if (kb > 0) fillRR(c, bx, yy + fs * 0.85, bw * (v / 100) * kb, fs * 0.35, fs * 0.18, acc)
        })
        c.restore()
      }
      c.restore()
    }
  }),

  motion({
    id: 'wk-gantt',
    name: '项目甘特图',
    cat: 'work',
    sec: 8,
    build: 3.6,
    note: '项目甘特图：深色玻璃面板，左列任务名、上方周次表头和竖向网格，任务条按开始周依次从左往右长出（每条两层：浅色计划 + 实色已完成进度，条内写百分比），相邻任务之间画出折线依赖箭头，最后一项单周任务显示成里程碑菱形并闪动；一条强调色「今天」竖线落在当前周，之前的任务全部完成、跨今天的任务显示部分完成。项目管理、排期复盘、产品上线计划、团队汇报用',
    params: [
      P.text('text', '标题', 'Q4 新版本上线计划'),
      P.text('tasks', '任务（名称:起始周-结束周，分号分隔）', '需求评审:1-2；UI 设计:2-3；前端开发:3-6；后端开发:3-5；联调测试:6-7；正式上线:8-8'),
      P.text('today', '今天在第几周', '5'),
      P.accent('#6366F1')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#6366F1')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const tasks = items(m.s('tasks'), 8).map((s) => {
        const mm = s.match(/^(.*?)[:：]\s*(\d+)\s*(?:[-~～到]\s*(\d+))?/)
        if (!mm) return { k: s, a: 1, b: 1 }
        const a = Math.max(1, Number(mm[2]))
        return { k: mm[1].trim(), a, b: Math.max(a, Number(mm[3] ?? mm[2])) }
      })
      if (!tasks.length) return
      const n = tasks.length
      const W = Math.max(4, Math.min(16, Math.max(...tasks.map((t) => t.b))))
      const today = clamp(Number(m.s('today')) || 0, 0, W)
      const PW = m.P ? z.W : Math.min(z.W, h * 1.45)
      const PH = m.P ? Math.min(h * 0.52, PW * 1.1) : h * 0.74
      const px = w / 2 - PW / 2
      const py = (m.P ? h * 0.47 : h * 0.5) - PH / 2 + (1 - kIn) * u * 6
      const fs = m.P ? u * 3 : u * 2.6
      const titleH = fs * 3.2
      const headH = fs * 2.2
      const nameW = PW * (m.P ? 0.27 : 0.22)
      const gx = px + nameW
      const gw = PW - nameW - fs * 1.2
      const colW = gw / W
      const gy = py + titleH + headH
      const rowH = (PH - titleH - headH - fs * 1.2) / n
      const bh = Math.min(rowH * 0.5, fs * 2.2)
      const PHASE = [acc, '#22D3EE', '#F59E0B', '#EC4899', '#10B981', '#A78BFA', '#F97316', '#60A5FA']
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, px, py, PW, PH, fs, { a: 0.92 })
      icon(c, 'timeline', px + fs * 1.7, py + titleH / 2, fs * 1.3, acc, { lw: 2.2 })
      text(c, m.s('text'), px + fs * 3, py + titleH / 2, { size: fs * 1.15, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: PW - fs * 4 })
      // 表头 + 网格
      for (let i = 0; i < W; i++) {
        const x = gx + i * colW
        if (i % 2 === 1) {
          c.fillStyle = 'rgba(255,255,255,0.025)'
          c.fillRect(x, gy, colW, rowH * n)
        }
        line(c, x, gy - headH * 0.2, x, gy + rowH * n, 'rgba(255,255,255,0.06)', 1)
        text(c, `W${i + 1}`, x + colW / 2, gy - headH * 0.5, { size: fs * 0.78, weight: 700, fam: 'num', color: i + 1 === Math.ceil(today) ? acc : 'rgba(255,255,255,0.45)' })
      }
      line(c, px + fs * 0.6, gy, px + PW - fs * 0.6, gy, 'rgba(255,255,255,0.1)', 1)
      // 任务条
      const ends: Array<[number, number, number]> = []
      tasks.forEach((t, i) => {
        const yy = gy + i * rowH + rowH / 2
        const t0 = 0.5 + i * 0.32
        const kb = E.out3(clamp((m.T - t0) / 0.7))
        text(c, t.k, px + fs * 1.1, yy, { size: fs * 0.95, weight: 700, fam: 'sans', color: kb > 0 ? '#FFFFFF' : 'rgba(255,255,255,0.4)', align: 'left', maxW: nameW - fs * 1.6 })
        if (i > 0) line(c, px + fs * 0.6, yy - rowH / 2, px + PW - fs * 0.6, yy - rowH / 2, 'rgba(255,255,255,0.04)', 1)
        if (kb <= 0) return
        const col = PHASE[i % PHASE.length]
        const bx = gx + (t.a - 1) * colW + colW * 0.08
        const bwFull = (t.b - t.a + 1) * colW - colW * 0.16
        const milestone = t.a === t.b && i === n - 1
        ends.push([bx + bwFull, yy, bx])
        if (milestone) {
          const ms = bh * 0.75 * E.outBack(clamp((m.T - t0) / 0.5))
          const mx = bx + bwFull / 2
          const pulse = m.T > t0 + 0.6 ? 0.5 + 0.5 * Math.sin(m.t * 5) : 0
          c.save()
          c.globalCompositeOperation = 'lighter'
          glow(c, mx, yy, ms * 2.2, col, 0.3 + 0.3 * pulse)
          c.restore()
          c.save()
          c.translate(mx, yy)
          c.rotate(Math.PI / 4)
          fillRR(c, -ms / 2, -ms / 2, ms, ms, ms * 0.15, col)
          c.restore()
          icon(c, 'flag', mx, yy, ms * 0.6, '#FFFFFF', { lw: 2.4 })
          return
        }
        const bw = bwFull * kb
        const done = today >= t.b ? 1 : today < t.a ? 0 : clamp((today - t.a + 0.5) / (t.b - t.a + 1))
        fillRR(c, bx, yy - bh / 2, bw, bh, bh * 0.3, rgba(col, 0.28))
        if (done > 0) fillRR(c, bx, yy - bh / 2, Math.min(bw, bwFull * done), bh, bh * 0.3, lin(c, 0, yy - bh / 2, 0, yy + bh / 2, [shade(col, 0.15), col]))
        const pct = `${Math.round(done * 100)}%`
        const ps = Math.min(bh * 0.5, fs * 0.85)
        if (kb > 0.9 && measure(c, pct, { size: ps, weight: 800, fam: 'num' }) < bwFull - ps) {
          if (done >= 1) icon(c, 'check', bx + ps * 1.1, yy, ps * 1.2, '#FFFFFF', { lw: 3, a: clamp((kb - 0.9) * 10) })
          else text(c, pct, bx + ps * 0.6, yy + ps * 0.04, { size: ps, weight: 800, fam: 'num', color: '#FFFFFF', align: 'left', a: clamp((kb - 0.9) * 10) })
        }
      })
      // 依赖箭头
      for (let i = 0; i < ends.length - 1; i++) {
        const [ex, ey] = ends[i]
        const [, ny, nx] = ends[i + 1]
        const ka = clamp((m.T - (0.5 + (i + 1) * 0.32) - 0.5) / 0.4)
        if (ka <= 0) continue
        const elbowX = Math.max(ex + colW * 0.12, nx - colW * 0.12)
        const pts: Array<[number, number]> =
          nx >= ex + colW * 0.1
            ? [[ex, ey], [elbowX, ey], [elbowX, ny], [nx, ny]]
            : [[ex - colW * 0.3, ey + bh / 2], [ex - colW * 0.3, ey + (ny - ey) / 2], [nx + colW * 0.25, ey + (ny - ey) / 2], [nx + colW * 0.25, ny - bh / 2]]
        arrowPath(c, pts, ka, 'rgba(255,255,255,0.45)', Math.max(1.2, fs * 0.09), fs * 0.45)
      }
      // 今天竖线
      const kt = m.k(0.5 + n * 0.32 + 0.3, 0.5, E.out3)
      if (kt > 0 && today > 0) {
        const tx = gx + (today - 0.5) * colW
        const top = gy - headH * 0.1
        const bot = gy + rowH * n
        line(c, tx, top, tx, lerp(top, bot, kt), acc, Math.max(2, fs * 0.12), [fs * 0.4, fs * 0.25])
        pill(c, '今天', tx, top - fs * 0.05, { size: fs * 0.72, bg: acc, color: onColor(acc), weight: 800, align: 'center', a: kt })
      }
      c.restore()
    }
  }),

  motion({
    id: 'wk-pomodoro',
    name: '番茄钟',
    cat: 'work',
    sec: 8,
    build: 1.6,
    note: '番茄钟：一颗带绿叶果蒂的立体番茄（径向高光）外面套一圈厨房定时器表盘，表盘先「咔咔」拧到 25 分钟（刻度和数字跟着转、指针下方是剩余时间的扇形色块），然后开始真实逐秒倒数，番茄每秒轻轻一摆；番茄肚子上是大号数字时间和「专注中」，下面四个小番茄圆点表示今天第几轮，底部胶囊写「专注 · 第 N 个番茄」。专注学习、时间管理、效率工具推荐、深度工作口播用',
    params: [P.text('text', '状态', '专注中'), P.text('mins', '时长（分钟）', '25'), P.text('round', '第几个番茄', '2'), P.accent('#EF4444')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#EF4444')
      const kIn = m.k(0, 0.6, E.outBack)
      if (kIn <= 0) return
      const total = clamp(Math.round(Number(m.s('mins')) || 25), 1, 59)
      const R = m.P ? w * 0.3 : h * 0.26
      const cx = w / 2
      const cy = m.P ? h * 0.44 : h * 0.47
      const tw0 = 0.4
      const tw1 = 1.5
      const kw = E.out3(clamp((m.T - tw0) / (tw1 - tw0)))
      const runSec = Math.max(0, m.T - tw1 - 0.2)
      const remain = Math.max(0, total * kw - runSec / 60)
      const ang = (v: number): number => -Math.PI / 2 + (v - remain) * (TAU / 60)
      const tick = m.T > tw1 + 0.2 ? Math.exp(-fract(m.T - tw1 - 0.2) * 7) * 0.025 * (Math.floor(m.T) % 2 ? 1 : -1) : 0
      c.save()
      c.globalAlpha = m.A * clamp(kIn)
      c.translate(cx, cy)
      c.scale(kIn, kIn)
      // 表盘
      const r0 = R * 1.06
      const r1 = R * 1.36
      c.beginPath()
      c.arc(0, 0, r1, 0, TAU)
      c.arc(0, 0, r0, 0, TAU, true)
      c.fillStyle = 'rgba(16,18,24,0.78)'
      c.fill()
      // 剩余时间扇形
      if (remain > 0.01) {
        c.beginPath()
        c.arc(0, 0, r1 - R * 0.02, ang(0), -Math.PI / 2)
        c.arc(0, 0, r0 + R * 0.02, -Math.PI / 2, ang(0), true)
        c.closePath()
        c.fillStyle = rgba(acc, 0.55)
        c.fill()
      }
      // 刻度 + 数字（跟着转）
      c.beginPath()
      for (let i = 0; i < 60; i++) {
        const a = ang(i)
        const big = i % 5 === 0
        const ra = r1 - R * 0.03
        const rb = ra - (big ? R * 0.09 : R * 0.045)
        c.moveTo(Math.cos(a) * ra, Math.sin(a) * ra)
        c.lineTo(Math.cos(a) * rb, Math.sin(a) * rb)
      }
      c.strokeStyle = 'rgba(255,255,255,0.7)'
      c.lineWidth = Math.max(1, R * 0.012)
      c.stroke()
      for (let i = 0; i < 60; i += 5) {
        const a = ang(i)
        const rt = (r0 + r1) / 2 - R * 0.03
        text(c, String(i), Math.cos(a) * rt, Math.sin(a) * rt, { size: R * 0.09, weight: 800, fam: 'num', color: '#FFFFFF' })
      }
      // 顶部固定指针
      c.beginPath()
      c.moveTo(0, -r0 + R * 0.01)
      c.lineTo(-R * 0.06, -r0 - R * 0.1)
      c.lineTo(R * 0.06, -r0 - R * 0.1)
      c.closePath()
      c.fillStyle = '#FFFFFF'
      c.fill()
      // 番茄本体（每秒轻摆）
      c.save()
      c.rotate(tick)
      const bw = R
      const bh = R * 0.9
      c.beginPath()
      c.ellipse(0, R * 0.04, bw, bh, 0, 0, TAU)
      c.fillStyle = radial(c, -R * 0.35, -R * 0.3, R * 0.1, R * 1.25, [shade(acc, 0.35), acc, shade(acc, -0.4)])
      c.fill()
      // 竖向浅棱
      c.beginPath()
      for (const k of [-0.5, 0, 0.5]) {
        c.moveTo(k * bw * 0.7, -bh * 0.75)
        c.quadraticCurveTo(k * bw * 1.05, R * 0.04, k * bw * 0.7, bh * 0.9)
      }
      c.strokeStyle = 'rgba(0,0,0,0.08)'
      c.lineWidth = R * 0.03
      c.stroke()
      c.beginPath()
      c.ellipse(-R * 0.42, -R * 0.38, R * 0.22, R * 0.12, -0.6, 0, TAU)
      c.fillStyle = 'rgba(255,255,255,0.32)'
      c.fill()
      // 叶子 + 果蒂
      c.save()
      c.translate(0, -bh * 0.84)
      c.beginPath()
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i / 5) * TAU + 0.3
        const a1 = a + TAU / 10
        c.lineTo(Math.cos(a) * R * 0.34, Math.sin(a) * R * 0.14)
        c.lineTo(Math.cos(a1) * R * 0.08, Math.sin(a1) * R * 0.05)
      }
      c.closePath()
      c.fillStyle = lin(c, 0, -R * 0.14, 0, R * 0.14, ['#4ADE80', '#15803D'])
      c.fill()
      fillRR(c, -R * 0.03, -R * 0.2, R * 0.06, R * 0.18, R * 0.03, '#166534')
      c.restore()
      // 数字时间 + 状态
      const secs = Math.ceil(remain * 60 - 1e-6)
      const tm = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`
      text(c, tm, 0, R * 0.06, { size: R * 0.42, weight: 900, fam: 'num', color: '#FFFFFF', shadow: 'rgba(80,0,0,0.45)', blur: R * 0.05 })
      text(c, m.s('text'), 0, R * 0.42, { size: R * 0.13, weight: 800, fam: 'sans', color: 'rgba(255,255,255,0.9)', ls: R * 0.02 })
      c.restore()
      c.restore()
      // 今日番茄 + 状态胶囊
      const rd = clamp(Math.round(Number(m.s('round')) || 1), 1, 8)
      const nDots = Math.max(4, rd)
      const ka = m.k(1, 0.5, E.out3)
      if (ka > 0) {
        c.save()
        c.globalAlpha = m.A * ka
        const dy = cy + R * 1.62
        const ds = R * 0.09
        for (let i = 0; i < nDots; i++) {
          const x = cx + (i - (nDots - 1) / 2) * ds * 3
          const on = i < rd - 1
          const cur = i === rd - 1
          dot(c, x, dy, ds, on ? acc : cur ? rgba(acc, 0.35 + 0.35 * (0.5 + 0.5 * Math.sin(m.t * 3))) : 'rgba(255,255,255,0.18)')
          if (on || cur) fillRR(c, x - ds * 0.12, dy - ds * 1.25, ds * 0.24, ds * 0.4, ds * 0.1, '#22C55E')
        }
        const fs = m.P ? u * 3.4 : u * 3
        pill(c, `专注 · 第 ${rd} 个番茄`, cx, dy + ds * 3.2, { size: fs, bg: 'rgba(16,18,24,0.8)', color: '#FFFFFF', weight: 800, align: 'center' })
        c.restore()
      }
    }
  }),

  motion({
    id: 'wk-elevator',
    name: '电梯到达',
    cat: 'work',
    sec: 7,
    build: 4.2,
    note: '电梯到达：一扇拉丝不锈钢电梯门，门楣上的橙色 LED 楼层屏带着上行箭头，从起始楼层一路加速再减速跳到目标楼层；侧边召唤按钮的上键亮着；到达时「叮」一声（屏幕旁冒出「叮」字和声波），两扇门向两侧滑开，里面是暖光轿厢——灯带、地面透视、后墙上写着大号楼层和标题。升职、入职第一天、换部门、「直达顶层」类口播或章节转场用',
    params: [P.text('text', '标题', '欢迎来到 · 总裁办'), P.text('floor', '目标楼层', '23'), P.text('from', '起始楼层', '1'), P.accent('#F59E0B')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#F59E0B')
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const to = Math.round(Number(m.s('floor')) || 23)
      const from = Math.round(Number(m.s('from')) || 1)
      const DH = m.P ? h * 0.5 : h * 0.62
      const DW = DH * 0.78
      const cx = w / 2
      const top = (m.P ? h * 0.3 : h * 0.27) + (1 - kIn) * u * 6
      const x0 = cx - DW / 2
      const kF = E.io3(clamp((m.T - 0.6) / 2.1))
      const floor = Math.round(lerp(from, to, kF))
      const moving = m.T > 0.6 && kF < 1
      const tDing = 2.8
      const kO = E.io3(clamp((m.T - 3.05) / 0.9))
      const FR = DW * 0.07
      c.save()
      c.globalAlpha = m.A * kIn
      // 门框
      fillRR(c, x0 - FR, top - FR, DW + FR * 2, DH + FR, [FR * 0.4, FR * 0.4, 0, 0], lin(c, x0 - FR, 0, x0 + DW + FR, 0, ['#4B5058', '#9AA0A8', '#5E636B', '#A6ACB4', '#4B5058']))
      // 轿厢内部（门开了才看得见）
      if (kO > 0) {
        c.save()
        c.beginPath()
        c.rect(x0, top, DW, DH)
        c.clip()
        c.fillStyle = lin(c, 0, top, 0, top + DH, ['#FFF4DE', '#F2D3A2', '#B98551'])
        c.fillRect(x0, top, DW, DH)
        // 地面透视
        c.beginPath()
        c.moveTo(x0, top + DH)
        c.lineTo(x0 + DW * 0.18, top + DH * 0.78)
        c.lineTo(x0 + DW * 0.82, top + DH * 0.78)
        c.lineTo(x0 + DW, top + DH)
        c.closePath()
        c.fillStyle = lin(c, 0, top + DH * 0.78, 0, top + DH, ['#6B4A2B', '#3A2716'])
        c.fill()
        line(c, x0 + DW * 0.18, top, x0 + DW * 0.18, top + DH * 0.78, 'rgba(120,80,40,0.25)', Math.max(1, DW * 0.006))
        line(c, x0 + DW * 0.82, top, x0 + DW * 0.82, top + DH * 0.78, 'rgba(120,80,40,0.25)', Math.max(1, DW * 0.006))
        // 灯带
        fillRR(c, x0 + DW * 0.22, top + DH * 0.035, DW * 0.56, DH * 0.018, DH * 0.009, '#FFFFFF')
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, cx, top + DH * 0.05, DW * 0.45, '#FFE8B0', 0.5 * kO)
        c.restore()
        // 后墙文字
        const ka = clamp((kO - 0.4) / 0.6)
        text(c, `${to}F`, cx, top + DH * 0.36, { size: DW * 0.26, weight: 900, fam: 'num', color: shade(acc, -0.45), a: ka })
        text(c, m.s('text'), cx, top + DH * 0.55, { size: DW * 0.07, weight: 900, fam: 'sans', color: '#3A2716', a: ka, maxW: DW * 0.86 })
        c.restore()
      }
      // 两扇门
      const half = DW / 2
      const slide = half * 0.96 * kO
      const door = (dx: number, sgn: number): void => {
        c.save()
        c.beginPath()
        c.rect(x0, top, DW, DH)
        c.clip()
        const lx = dx
        c.fillStyle = lin(c, lx, 0, lx + half, 0, ['#8E949C', '#D7DBE0', '#A3A9B1', '#E3E6EA', '#8E949C'])
        c.fillRect(lx, top, half, DH)
        // 拉丝纹
        c.beginPath()
        for (let i = 0; i < 26; i++) {
          const xx = lx + hash(i, 111 + sgn) * half
          c.moveTo(xx, top)
          c.lineTo(xx, top + DH)
        }
        c.strokeStyle = 'rgba(255,255,255,0.12)'
        c.lineWidth = 1
        c.stroke()
        line(c, sgn < 0 ? lx + half - 1 : lx + 1, top, sgn < 0 ? lx + half - 1 : lx + 1, top + DH, 'rgba(0,0,0,0.35)', 2)
        c.restore()
      }
      door(x0 - slide, -1)
      door(cx + slide, 1)
      // 门楣楼层屏
      const sw = DW * 0.42
      const sh = FR * 2.2
      const sy = top - FR - sh - FR * 0.4
      fillRR(c, cx - sw / 2 - FR * 0.3, sy - FR * 0.3, sw + FR * 0.6, sh + FR * 0.6, FR * 0.4, '#3A3F46')
      fillRR(c, cx - sw / 2, sy, sw, sh, FR * 0.3, '#0A0A0A')
      const ac = moving ? acc : rgba(acc, 0.5)
      c.save()
      c.beginPath()
      c.rect(cx - sw / 2, sy, sw * 0.3, sh)
      c.clip()
      const ay = sy + sh / 2 - (moving ? (fract(m.t * 1.6) - 0.5) * sh * 0.8 : 0)
      icon(c, 'arrow-up', cx - sw / 2 + sw * 0.16, ay, sh * 0.62, ac, { lw: 3.2 })
      c.restore()
      text(c, String(floor), cx + sw * 0.14, sy + sh / 2 + sh * 0.04, { size: sh * 0.72, weight: 800, fam: 'num', color: acc })
      // 召唤按钮
      const bx = x0 + DW + FR * 2.4
      const by = top + DH * 0.48
      if (bx + FR * 1.2 < w) {
        fillRR(c, bx - FR * 0.8, by - FR * 1.7, FR * 1.6, FR * 3.4, FR * 0.4, '#3A3F46')
        dot(c, bx, by - FR * 0.75, FR * 0.55, kF < 1 ? acc : '#5A5F66')
        icon(c, 'chevron-right', bx, by - FR * 0.75, FR * 0.6, '#FFFFFF', { rot: -Math.PI / 2, lw: 3 })
        dot(c, bx, by + FR * 0.75, FR * 0.55, '#5A5F66')
        icon(c, 'chevron-right', bx, by + FR * 0.75, FR * 0.6, '#FFFFFF', { rot: Math.PI / 2, lw: 3 })
      }
      // 叮
      const kd = clamp((m.T - tDing) / 0.9)
      if (kd > 0 && kd < 1) {
        const dx = cx + sw / 2 + FR * 2.2
        const dy = sy + sh / 2
        for (let i = 0; i < 2; i++) {
          const q = clamp(kd * 1.4 - i * 0.25)
          if (q <= 0 || q >= 1) continue
          c.beginPath()
          c.arc(dx - FR, dy, FR * (0.6 + q * 1.6), -0.7, 0.7)
          c.strokeStyle = rgba(acc, 1 - q)
          c.lineWidth = Math.max(2, FR * 0.2)
          c.stroke()
        }
        const kb = E.outBack(clamp(kd * 3))
        c.save()
        c.translate(dx + FR * 1.4, dy)
        c.scale(kb, kb)
        text(c, '叮', 0, 0, { size: FR * 1.9, weight: 900, fam: 'sans', color: '#FFFFFF', stroke: acc, sw: FR * 0.35, a: 1 - clamp((kd - 0.7) / 0.3) })
        c.restore()
      }
      c.restore()
    }
  }),

  motion({
    id: 'wk-promotion-stairs',
    name: '晋升阶梯',
    cat: 'work',
    sec: 8,
    build: 4.8,
    note: '晋升阶梯：一组立体台阶（正面 + 顶面）从地面依次升起，每级正面写职级名；一个带公文包图标的小人头像从第一级开始一级一级往上跳（抛物线跳跃 + 落地压扁回弹），落到哪一级哪一级就亮成强调色、并显示那一年，落地时冒一圈小光芒；跳到最高一级后头顶升起皇冠、插上小旗、周围闪起金色星光。职业成长复盘、升职加薪、个人履历、「从实习生到总监」类口播用',
    params: [P.text('text', '标题', '我的晋升之路'), P.text('steps', '台阶（职级:年份，分号分隔）', '实习生:2021；专员:2022；主管:2023；经理:2025；总监:2026'), P.accent('#F59E0B')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#F59E0B')
      const kIn = m.k(0, 0.4, E.out3)
      if (kIn <= 0) return
      const st = items(m.s('steps'), 7).map((s) => {
        const mm = s.match(/^(.*?)[:：](.*)$/)
        return mm ? { k: mm[1].trim(), y: mm[2].trim() } : { k: s, y: '' }
      })
      if (!st.length) return
      const n = st.length
      const SW = m.P ? z.W * 0.84 : Math.min(z.W * 0.7, h * 1.25)
      const stepW = SW / n
      const depth = stepW * 0.32
      const ddx = depth * 0.75
      const ddy = -depth * 0.5
      const baseY = m.P ? h * 0.72 : h * 0.86
      const stepH = (m.P ? h * 0.4 : h * 0.54) / n
      const sx = w / 2 - (SW + ddx) / 2
      const hop0 = 1.1
      const hopD = 0.62
      const land = (i: number): number => hop0 + i * hopD
      c.save()
      c.globalAlpha = m.A * kIn
      text(c, m.s('text'), w / 2, m.P ? h * 0.22 : h * 0.13, { size: m.P ? u * 6.4 : u * 5.6, weight: 900, fam: 'sans', color: '#FFFFFF', shadow: HALO, blur: u * 2, maxW: z.W })
      // 台阶
      st.forEach((s, i) => {
        const kr = E.out3(clamp((m.T - 0.15 - i * 0.12) / 0.5))
        if (kr <= 0) return
        const x = sx + i * stepW
        const fullH = (i + 1) * stepH
        const bh = fullH * kr
        const y = baseY - bh
        const lit = m.T >= land(i)
        const kl = clamp((m.T - land(i)) / 0.25)
        const front = lit ? lin(c, 0, y, 0, baseY, [mixColor('#2A2F3A', acc, kl), mixColor('#1A1D24', shade(acc, -0.35), kl)]) : lin(c, 0, y, 0, baseY, ['#2A2F3A', '#16191F'])
        c.fillStyle = front
        c.fillRect(x, y, stepW, bh)
        // 顶面
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + ddx, y + ddy)
        c.lineTo(x + stepW + ddx, y + ddy)
        c.lineTo(x + stepW, y)
        c.closePath()
        c.fillStyle = lit ? mixColor('#4A505C', shade(acc, 0.3), kl) : '#4A505C'
        c.fill()
        // 最右一级的侧面
        if (i === n - 1) {
          c.beginPath()
          c.moveTo(x + stepW, y)
          c.lineTo(x + stepW + ddx, y + ddy)
          c.lineTo(x + stepW + ddx, baseY + ddy)
          c.lineTo(x + stepW, baseY)
          c.closePath()
          c.fillStyle = lit ? shade(acc, -0.5) : '#111317'
          c.fill()
        }
        line(c, x, y, x + stepW, y, 'rgba(255,255,255,0.25)', 1)
        line(c, x, y, x, baseY, 'rgba(0,0,0,0.35)', 1)
        // 文字
        const fs = Math.min(stepW * 0.2, stepH * 0.34)
        if (kr > 0.8) {
          text(c, s.k, x + stepW / 2, y + Math.min(stepH * 0.5, bh * 0.4), { size: fs, weight: 900, fam: 'sans', color: lit ? onColor(acc) : 'rgba(255,255,255,0.85)', maxW: stepW * 0.88 })
          if (s.y && lit) text(c, s.y, x + stepW / 2, y + Math.min(stepH * 0.5, bh * 0.4) + fs * 1.2, { size: fs * 0.7, weight: 800, fam: 'num', color: lit ? rgba(onColor(acc), 0.75) : '#FFFFFF', a: kl })
        }
      })
      // 小人：在第 i 级顶面中心
      const topAt = (i: number): [number, number] => [sx + i * stepW + stepW / 2 + ddx / 2, baseY - (i + 1) * stepH + ddy / 2]
      let idx = 0
      for (let i = 0; i < n; i++) if (m.T >= land(i) - hopD * 0.7) idx = i
      const kDrop = clamp((m.T - (hop0 - 0.45)) / 0.45)
      if (kDrop > 0) {
        const r = Math.min(stepW * 0.24, stepH * 0.6)
        const tEnd = land(idx)
        const q = idx === 0 ? E.in2(kDrop) : clamp((m.T - (tEnd - hopD * 0.7)) / (hopD * 0.7))
        const [ax, ay] = idx === 0 ? [topAt(0)[0], topAt(0)[1] - h * 0.25] : topAt(idx - 1)
        const [bx, by] = topAt(idx)
        const arc = idx === 0 ? 0 : Math.sin(q * Math.PI) * stepH * 1.6
        const px = lerp(ax, bx, idx === 0 ? 1 : E.io2(q))
        const py = lerp(ay, by, idx === 0 ? q : E.io2(q)) - arc
        const since = m.T - tEnd
        const squash = since > 0 && since < 0.3 ? Math.sin((since / 0.3) * Math.PI) * 0.22 : 0
        // 落地光芒
        if (since > 0 && since < 0.45) {
          rays(c, bx, by, r * 1.2, r * (1.4 + since * 3), 10, 0.3, rgba(acc, 1 - since / 0.45), 0.35)
        }
        c.beginPath()
        c.ellipse(bx, by, r * 0.9 * (1 - arc / (stepH * 3)), r * 0.25, 0, 0, TAU)
        c.fillStyle = 'rgba(0,0,0,0.3)'
        c.fill()
        c.save()
        c.translate(px, py)
        c.scale(1 + squash, 1 - squash)
        dot(c, 0, -r, r, '#FFFFFF')
        dot(c, 0, -r, r * 0.84, lin(c, 0, -r * 2, 0, 0, [shade(acc, 0.15), shade(acc, -0.2)]))
        icon(c, 'briefcase', 0, -r, r * 1.05, '#FFFFFF', { lw: 2.4 })
        c.restore()
        // 登顶：皇冠 + 小旗 + 星光
        const kTop = clamp((m.T - land(n - 1)) / 0.5)
        if (kTop > 0) {
          const [tx, ty] = topAt(n - 1)
          const cy2 = ty - r * 2 - r * 0.9 * E.outBack(kTop)
          icon(c, 'crown', tx, cy2, r * 1.4 * E.outBack(kTop), acc, { fill: true })
          const fx = tx + stepW * 0.36
          line(c, fx, ty, fx, ty - stepH * 1.1 * kTop, 'rgba(255,255,255,0.85)', Math.max(1.5, r * 0.08))
          c.beginPath()
          const wv = Math.sin(m.t * 6) * r * 0.1
          c.moveTo(fx, ty - stepH * 1.1 * kTop)
          c.quadraticCurveTo(fx + r * 0.6, ty - stepH * 1.1 * kTop + wv, fx + r * 1.1, ty - stepH * 1.1 * kTop + r * 0.3)
          c.lineTo(fx, ty - stepH * 1.1 * kTop + r * 0.65)
          c.closePath()
          c.fillStyle = '#EF4444'
          c.fill()
          twinkles(c, 121, 14, tx - stepW, ty - stepH * 2.2, stepW * 2, stepH * 2.2, m.t, rgba(acc, kTop), r * 0.35)
        }
      }
      c.restore()
    }
  }),

  motion({
    id: 'wk-leave-planner',
    name: '拼假攻略',
    cat: 'work',
    sec: 8,
    build: 4,
    note: '拼假攻略日历：一张月历（周末浅色、法定假日红色「休」、调休日灰色「班」），要请假的日子一天一天盖上强调色「假」字圆章，然后一条半透明强调色色带从连休第一天一路刷到最后一天（跨行自动分段），底部弹出「请 N 天 · 连休 M 天」的结果胶囊。节假日拼假、年假攻略、出游规划、打工人福利口播用',
    params: [
      P.text('text', '标题', '国庆拼假攻略'),
      P.text('month', '年月', '2026-10'),
      P.text('hol', '法定假日（如 1-7）', '1-7'),
      P.text('leave', '请假日（如 8;9）', '8;9'),
      P.text('work', '调休上班日', ''),
      P.accent('#0EA5E9')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#0EA5E9')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const ym = m.s('month').match(/(\d{4})\D+(\d{1,2})/)
      const Y = ym ? Number(ym[1]) : 2026
      const M = ym ? clamp(Number(ym[2]), 1, 12) : 10
      const days = new Date(Y, M, 0).getDate()
      const first = (new Date(Y, M - 1, 1).getDay() + 6) % 7
      const hol = parseDays(m.s('hol'), days)
      const lv = [...parseDays(m.s('leave'), days)].sort((a, b) => a - b)
      const wk = parseDays(m.s('work'), days)
      const isWeekend = (d: number): boolean => (first + d - 1) % 7 >= 5
      const off = (d: number): boolean => !wk.has(d) && (hol.has(d) || isWeekend(d) || lv.includes(d))
      // 连休区间：包含所有请假日的那段连续休息日
      let ra = lv.length ? lv[0] : hol.size ? Math.min(...hol) : 1
      let rb = lv.length ? lv[lv.length - 1] : ra
      while (ra > 1 && off(ra - 1)) ra--
      while (rb < days && off(rb + 1)) rb++
      const runN = rb - ra + 1
      const rows = Math.ceil((first + days) / 7)
      const PW = m.P ? z.W : Math.min(z.W, h * 1.05)
      const pad = PW * 0.04
      const cw = (PW - pad * 2) / 7
      const ch = cw * (m.P ? 0.88 : 0.62)
      const head = cw * (m.P ? 0.95 : 0.7)
      const wkH = cw * 0.42
      const PH = head + wkH + rows * ch + pad
      const px = w / 2 - PW / 2
      const py = (m.P ? h * 0.45 : h * 0.46) - PH / 2 + (1 - kIn) * u * 6
      const gx = px + pad
      const gy = py + head + wkH
      const cell = (d: number): [number, number] => {
        const k = first + d - 1
        return [gx + (k % 7) * cw, gy + Math.floor(k / 7) * ch]
      }
      const tL = 0.9
      const tR = tL + lv.length * 0.38 + 0.25
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, px, py, PW, PH, cw * 0.18, { a: 0.92 })
      const fs = cw * 0.3
      text(c, `${Y} 年 ${M} 月`, px + pad, py + head * 0.52, { size: fs * 1.15, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left' })
      text(c, m.s('text'), px + PW - pad, py + head * 0.52, { size: fs * 0.85, weight: 800, fam: 'sans', color: acc, align: 'right', maxW: PW * 0.5 })
      const WEEK = ['一', '二', '三', '四', '五', '六', '日']
      WEEK.forEach((s, i) => text(c, s, gx + cw * (i + 0.5), py + head + wkH * 0.45, { size: fs * 0.7, weight: 700, fam: 'sans', color: i >= 5 ? 'rgba(248,113,113,0.85)' : 'rgba(255,255,255,0.5)' }))
      // 连休色带（逐天刷过去，跨行分段）
      const kr = clamp((m.T - tR) / (0.08 * runN + 0.2))
      if (kr > 0) {
        const upto = ra + (runN - 1) * kr
        let d = ra
        while (d <= Math.min(rb, Math.floor(upto))) {
          const [x, y] = cell(d)
          let e = d
          while (e + 1 <= Math.min(rb, Math.floor(upto)) && cell(e + 1)[1] === y) e++
          const [x1] = cell(e)
          const frac = e === Math.floor(upto) && e < rb ? upto - e : 1
          fillRR(c, x + cw * 0.04, y + ch * 0.08, x1 - x + cw * (0.92 * Math.max(0.15, frac)), ch * 0.84, ch * 0.3, rgba(acc, 0.24))
          strokeRR(c, x + cw * 0.04, y + ch * 0.08, x1 - x + cw * (0.92 * Math.max(0.15, frac)), ch * 0.84, ch * 0.3, rgba(acc, 0.7), Math.max(1.5, cw * 0.02))
          d = e + 1
        }
      }
      // 日期
      for (let d = 1; d <= days; d++) {
        const [x, y] = cell(d)
        const kd = clamp((m.T - 0.2 - d * 0.012) / 0.3)
        if (kd <= 0) continue
        const isH = hol.has(d)
        const isW = wk.has(d)
        const we = isWeekend(d) && !isW
        const col = isH ? '#F87171' : we ? 'rgba(248,113,113,0.75)' : 'rgba(255,255,255,0.88)'
        text(c, String(d), x + cw / 2, y + ch * 0.42, { size: fs, weight: 800, fam: 'num', color: col, a: kd })
        if (isH) text(c, '休', x + cw / 2, y + ch * 0.78, { size: fs * 0.48, weight: 800, fam: 'sans', color: '#F87171', a: kd })
        if (isW) text(c, '班', x + cw / 2, y + ch * 0.78, { size: fs * 0.48, weight: 800, fam: 'sans', color: 'rgba(255,255,255,0.45)', a: kd })
      }
      // 请假章
      lv.forEach((d, i) => {
        const ks = clamp((m.T - tL - i * 0.38) / 0.22)
        if (ks <= 0) return
        const [x, y] = cell(d)
        const r = Math.min(cw, ch) * 0.36
        const sc = lerp(1.8, 1, E.in2(ks))
        c.save()
        c.translate(x + cw / 2, y + ch / 2)
        c.rotate(-0.2)
        c.scale(sc, sc)
        c.globalAlpha *= 0.4 + 0.6 * ks
        dot(c, 0, 0, r, acc)
        c.beginPath()
        c.arc(0, 0, r * 0.82, 0, TAU)
        c.strokeStyle = rgba(onColor(acc), 0.6)
        c.lineWidth = Math.max(1, r * 0.06)
        c.stroke()
        text(c, '假', 0, r * 0.05, { size: r * 1.05, weight: 900, fam: 'sans', color: onColor(acc) })
        c.restore()
      })
      // 结果胶囊
      const kb = m.k(tR + 0.08 * runN + 0.35, 0.45, E.outBack)
      if (kb > 0) {
        const s = `请 ${lv.length} 天 · 连休 ${runN} 天`
        const bs = m.P ? u * 4.6 : u * 4
        const bw = measure(c, s, { size: bs, weight: 900, fam: 'sans' }) + bs * 2.4
        c.save()
        c.translate(w / 2, py + PH + bs * 1.6)
        c.scale(kb, kb)
        shadow(c, 'rgba(0,0,0,0.35)', bs * 0.6, bs * 0.2)
        fillRR(c, -bw / 2, -bs, bw, bs * 2, bs, acc)
        noShadow(c)
        text(c, s, 0, bs * 0.04, { size: bs, weight: 900, fam: 'sans', color: onColor(acc) })
        c.restore()
      }
      c.restore()
    }
  }),

  motion({
    id: 'wk-metro-commute',
    name: '地铁通勤',
    cat: 'work',
    sec: 8,
    build: 1.2,
    note: '地铁通勤线路屏：仿车厢 PIDS 线路图——左上是线路色圆标和「开往 XX」，右上是一直在走的通勤计时；中间一条粗线路色带串起各站（站名上下交错），已经过的站和线段变灰，一个列车胶囊在站间加速减速行驶、到站停靠，当前站外圈扩散脉冲；上方文字在「下一站 / 本站」之间切换，到达终点（公司站）时变成「到站 · 开始搬砖」。打工人通勤、早高峰吐槽、上班路上 vlog 用',
    params: [
      P.text('text', '线路名', '2 号线'),
      P.text('dir', '方向', '开往 张江高科'),
      P.text('stations', '站点（分号分隔，最后一站是目的地）', '人民广场；南京东路；陆家嘴；东昌路；世纪大道；张江高科'),
      P.text('done', '到站文案', '到站 · 开始搬砖'),
      P.accent('#84CC16')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#84CC16')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const st = items(m.s('stations'), 8)
      while (st.length < 2) st.push(`第 ${st.length + 1} 站`)
      const n = st.length
      const PW = m.P ? z.W : Math.min(z.W, h * 1.5)
      const fs = m.P ? u * 3.7 : u * 3
      const PH = fs * 15
      const px = w / 2 - PW / 2
      const py = (m.P ? h * 0.42 : h * 0.5) - PH / 2 + (1 - kIn) * u * 6
      const lx0 = px + PW * 0.11
      const lx1 = px + PW * 0.89
      const ly = py + PH * 0.6
      const sxAt = (i: number): number => lerp(lx0, lx1, i / (n - 1))
      // 行车时刻：每站停 0.45s，站间 0.7s
      const dwell = 0.45
      const run = 0.7
      const t0 = 0.7
      let pos = 0
      let atStation = true
      {
        let t = m.T - t0
        if (t > 0) {
          for (let i = 0; i < n - 1; i++) {
            if (t < dwell) {
              pos = i
              atStation = true
              break
            }
            t -= dwell
            if (t < run) {
              pos = i + E.io2(t / run)
              atStation = false
              break
            }
            t -= run
            pos = i + 1
            atStation = true
          }
        }
      }
      const cur = Math.round(pos)
      const arrived = atStation && cur === n - 1
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, px, py, PW, PH, fs * 1.1, { a: 0.92, tint: '#0F1115' })
      // 顶部：线路标 + 方向 + 通勤计时
      const br = fs * 1.35
      dot(c, px + fs * 1.2 + br, py + fs * 2.2, br, acc)
      const ln = m.s('text')
      text(c, (ln.match(/\d+/) ?? [ln.slice(0, 1)])[0], px + fs * 1.2 + br, py + fs * 2.24, { size: br * 1.1, weight: 900, fam: 'num', color: onColor(acc) })
      text(c, ln, px + fs * 1.6 + br * 2, py + fs * 1.65, { size: fs * 0.95, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left' })
      text(c, m.s('dir'), px + fs * 1.6 + br * 2, py + fs * 2.85, { size: fs * 0.8, weight: 600, fam: 'sans', color: 'rgba(255,255,255,0.6)', align: 'left', maxW: PW * 0.4 })
      const secs = Math.floor(2290 + m.t)
      const tm = `${String(Math.floor(secs / 3600)).padStart(2, '0')}:${String(Math.floor(secs / 60) % 60).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`
      text(c, '通勤已用', px + PW - fs * 1.2, py + fs * 1.65, { size: fs * 0.72, weight: 700, fam: 'sans', color: 'rgba(255,255,255,0.55)', align: 'right' })
      text(c, tm, px + PW - fs * 1.2, py + fs * 2.85, { size: fs * 1.05, weight: 800, fam: 'num', color: '#FFFFFF', align: 'right' })
      // 中部提示：下一站 / 本站 / 到站
      const head = arrived ? m.s('done') : atStation ? `本站：${st[cur]}` : `下一站：${st[Math.min(n - 1, Math.ceil(pos))]}`
      const hk = fract(Math.max(0, m.T - t0) / (dwell + run))
      text(c, head, w / 2, py + PH * 0.36, { size: fs * 1.25, weight: 900, fam: 'sans', color: arrived ? acc : '#FFFFFF', maxW: PW * 0.9, a: arrived ? 1 : 0.75 + 0.25 * Math.cos(hk * TAU) })
      // 线路：已过灰色，未过线路色
      const xNow = lerp(lx0, lx1, pos / (n - 1))
      const lw = fs * 0.55
      c.lineCap = 'round'
      line(c, lx0, ly, lx1, ly, acc, lw)
      if (pos > 0) line(c, lx0, ly, xNow, ly, '#5B606B', lw)
      c.lineCap = 'butt'
      // 站点
      st.forEach((name, i) => {
        const x = sxAt(i)
        const passed = i < pos - 0.001 && !(atStation && i === cur)
        const isCur = atStation && i === cur
        dot(c, x, ly, lw * 0.95, '#FFFFFF')
        dot(c, x, ly, lw * 0.55, passed ? '#5B606B' : isCur ? acc : '#FFFFFF')
        c.beginPath()
        c.arc(x, ly, lw * 0.95, 0, TAU)
        c.strokeStyle = passed ? '#5B606B' : acc
        c.lineWidth = Math.max(1.5, lw * 0.25)
        c.stroke()
        if (isCur) {
          const q = fract(m.t * 1.4)
          c.beginPath()
          c.arc(x, ly, lw * (1.1 + q * 1.6), 0, TAU)
          c.strokeStyle = rgba(acc, 1 - q)
          c.lineWidth = Math.max(1.5, lw * 0.18)
          c.stroke()
        }
        const up = i % 2 === 0
        const ty = up ? ly - lw * 2.4 : ly + lw * 2.4
        text(c, name, x, ty, { size: fs * (isCur ? 0.95 : 0.8), weight: isCur ? 900 : 700, fam: 'sans', color: passed ? 'rgba(255,255,255,0.35)' : isCur ? acc : '#FFFFFF', maxW: ((lx1 - lx0) / (n - 1)) * 1.8 })
        if (i === n - 1) icon(c, 'briefcase', x, up ? ty - fs * 1.2 : ty + fs * 1.2, fs * 0.9, acc, { lw: 2.2 })
      })
      // 列车胶囊
      const tw = fs * 3
      const th = fs * 1.5
      const ty2 = ly + (cur % 2 === 0 ? lw * 4.6 : -lw * 4.6)
      const bob = atStation ? 0 : Math.sin(m.t * 22) * fs * 0.03
      c.save()
      c.translate(xNow, ty2 + bob)
      fillRR(c, -tw / 2, -th / 2, tw, th, th / 2, '#FFFFFF')
      icon(c, 'train', -tw * 0.18, 0, th * 0.75, shade(acc, -0.35), { lw: 2.2 })
      if (!atStation) {
        c.beginPath()
        for (let k = 0; k < 3; k++) {
          c.moveTo(-tw / 2 - fs * (0.4 + k * 0.1), -th * 0.25 + k * th * 0.25)
          c.lineTo(-tw / 2 - fs * (1.2 + k * 0.3), -th * 0.25 + k * th * 0.25)
        }
        c.strokeStyle = 'rgba(255,255,255,0.5)'
        c.lineWidth = Math.max(1, fs * 0.1)
        c.stroke()
      }
      text(c, atStation ? '停靠' : '运行', tw * 0.14, th * 0.04, { size: th * 0.42, weight: 800, fam: 'sans', color: INK })
      c.restore()
      c.restore()
    }
  }),

  motion({
    id: 'wk-slack-off',
    name: '摸鱼模式',
    cat: 'work',
    sec: 8,
    build: 1.2,
    note: '摸鱼被抓现场：一个桌面小窗口「摸鱼.exe」，里面是带水波的「今日摸鱼进度」条，一条小鱼在进度条前端游、气泡往上冒、百分比一路涨；突然顶部红色警报「老板正在靠近」闪烁、窗口一抖，画面一刷切成「Q4 预算表.xlsx」——绿色表头、满屏数字、选中格在单元格间跳、状态栏写「认真工作中」；老板走后又一刷切回摸鱼，进度继续涨、右上角冒出绿色「安全」。打工人摸鱼梗、职场搞笑、反差口播用',
    params: [P.text('text', '进度标题', '今日摸鱼进度'), P.text('alert', '警报', '老板正在靠近'), P.text('file', '伪装文件名', 'Q4 预算表.xlsx'), P.accent('#38BDF8')],
    draw(m) {
      const { c, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#38BDF8')
      const kIn = m.k(0, 0.5, E.outBack)
      if (kIn <= 0) return
      const WW = m.P ? z.W : Math.min(z.W * 0.6, h * 1.1)
      const WH = WW * (m.P ? 0.78 : 0.62)
      const fs = WW * 0.04
      const wx = w / 2 - WW / 2
      const wy = (m.P ? h * 0.46 : h * 0.5) - WH / 2
      const tA = 2.5
      const tSw = 3.05
      const tBack = 5.3
      const sw1 = clamp((m.T - tSw) / 0.16)
      const sw2 = clamp((m.T - tBack) / 0.16)
      const work = sw1 > 0 && sw2 < 1
      const [jx, jy] = shakeAt(m.T, tSw - 0.05, fs * 0.5, 0.3)
      // 摸鱼进度：报警前涨到 64%，回来后继续涨
      const prog = m.T < tSw ? 0.12 + 0.52 * E.out2(clamp((m.T - 0.5) / 2)) : 0.64 + 0.3 * E.out2(clamp((m.T - tBack - 0.2) / 2.2))
      c.save()
      c.globalAlpha = m.A * clamp(kIn)
      c.translate(w / 2 + jx, wy + WH / 2 + jy)
      c.scale(kIn, kIn)
      c.translate(-w / 2, -(wy + WH / 2))
      glass(c, wx, wy, WW, WH, fs * 0.8, { a: 0.95, tint: '#12151B' })
      const barH = fs * 2.2
      fillRR(c, wx, wy, WW, barH, [fs * 0.8, fs * 0.8, 0, 0], 'rgba(255,255,255,0.06)')
        ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => dot(c, wx + fs * (1.2 + i * 1.1), wy + barH / 2, fs * 0.38, col))
      const cx0 = wx
      const cy0 = wy + barH
      const cw = WW
      const chh = WH - barH
      // 摸鱼画面
      const drawFish = (): void => {
        text(c, '摸鱼.exe', wx + WW / 2, wy + barH / 2, { size: fs * 0.8, weight: 700, fam: 'sans', color: 'rgba(255,255,255,0.6)' })
        text(c, m.s('text'), cx0 + cw / 2, cy0 + chh * 0.2, { size: fs * 1.3, weight: 900, fam: 'sans', color: '#FFFFFF', maxW: cw * 0.85 })
        const tx = cx0 + cw * 0.08
        const tW = cw * 0.84
        const tH = chh * 0.2
        const ty = cy0 + chh * 0.42
        fillRR(c, tx, ty, tW, tH, tH / 2, 'rgba(255,255,255,0.08)')
        c.save()
        rr(c, tx, ty, tW, tH, tH / 2)
        c.clip()
        const fx = tx + tW * prog
        c.beginPath()
        c.moveTo(tx, ty + tH)
        for (let i = 0; i <= 24; i++) {
          const x = tx + ((fx - tx) * i) / 24
          c.lineTo(x, ty + tH * 0.22 + Math.sin(i * 0.9 + m.t * 4) * tH * 0.06)
        }
        c.lineTo(fx, ty + tH)
        c.closePath()
        c.fillStyle = lin(c, 0, ty, 0, ty + tH, [shade(acc, 0.2), shade(acc, -0.35)])
        c.fill()
        c.beginPath()
        for (let i = 0; i < 10; i++) {
          const q = fract(m.t * 0.6 + hash(i, 131))
          const bx = tx + (fx - tx) * hash(i, 132)
          const by = ty + tH * (0.95 - q * 0.7)
          const r = tH * (0.03 + hash(i, 133) * 0.04)
          c.moveTo(bx + r, by)
          c.arc(bx, by, r, 0, TAU)
        }
        c.fillStyle = 'rgba(255,255,255,0.4)'
        c.fill()
        c.restore()
        // 鱼
        c.save()
        c.translate(fx, ty + tH * 0.5 + Math.sin(m.t * 5) * tH * 0.06)
        c.rotate(Math.sin(m.t * 5 + 1) * 0.08)
        const fsz = tH * 1.15
        icon(c, 'fish', 0, 0, fsz, '#FFFFFF', { lw: 2.4 })
        c.restore()
        text(c, `${Math.round(prog * 100)}%`, cx0 + cw / 2, cy0 + chh * 0.78, { size: fs * 2.4, weight: 900, fam: 'num', color: acc })
        // 安全
        const ks = clamp((m.T - tBack - 0.3) / 0.3) * (1 - clamp((m.T - tBack - 2) / 0.3))
        if (ks > 0) pill(c, '安全', wx + WW - fs * 1, wy + barH + fs * 1.4, { size: fs * 0.8, bg: '#16A34A', color: '#FFFFFF', weight: 800, align: 'right', a: ks })
      }
      // 伪装：表格
      const drawSheet = (): void => {
        text(c, m.s('file'), wx + WW / 2, wy + barH / 2, { size: fs * 0.8, weight: 700, fam: 'sans', color: 'rgba(255,255,255,0.6)' })
        const cols = 6
        const rows = 9
        const gx = cx0 + fs * 2
        const gw = (cw - fs * 2.6) / cols
        const ghh = (chh - fs * 2.6) / (rows + 0.2)
        fillRR(c, cx0 + fs * 0.4, cy0 + fs * 0.4, cw - fs * 0.8, ghh, fs * 0.2, '#15803D')
        for (let cc = 0; cc < cols; cc++) text(c, String.fromCharCode(65 + cc), gx + gw * (cc + 0.5), cy0 + fs * 0.4 + ghh / 2, { size: fs * 0.7, weight: 800, fam: 'num', color: '#FFFFFF' })
        c.fillStyle = 'rgba(255,255,255,0.025)'
        for (let r = 1; r < rows; r++) if (r % 2) c.fillRect(cx0 + fs * 0.4, cy0 + fs * 0.4 + ghh * r, cw - fs * 0.8, ghh)
        for (let r = 1; r < rows; r++) {
          const yy = cy0 + fs * 0.4 + ghh * (r + 0.5)
          text(c, String(r), cx0 + fs * 1.2, yy, { size: fs * 0.6, weight: 700, fam: 'num', color: 'rgba(255,255,255,0.4)' })
          for (let cc = 0; cc < cols; cc++) {
            const v = cc === 0 ? ['营收', '成本', '人力', '营销', '研发', '差旅', '其他', '合计'][r - 1] : (hash(r * 7 + cc, 134) * 9000 + 500).toFixed(0)
            text(c, v, gx + gw * (cc + 0.92), yy, { size: fs * 0.62, weight: 600, fam: cc === 0 ? 'sans' : 'num', color: r === rows - 1 ? '#86EFAC' : 'rgba(255,255,255,0.8)', align: 'right' })
          }
        }
        const sel = Math.floor(Math.max(0, m.T - tSw) * 3)
        const sr = 1 + (sel % (rows - 1))
        const sc = 1 + ((sel * 2) % (cols - 1))
        strokeRR(c, gx + gw * sc, cy0 + fs * 0.4 + ghh * sr, gw, ghh, 2, '#22C55E', Math.max(2, fs * 0.12))
        text(c, '● 认真工作中…', cx0 + fs * 0.8, cy0 + chh - fs * 0.9, { size: fs * 0.65, weight: 700, fam: 'sans', color: '#86EFAC', align: 'left' })
      }
      // 擦除式切换
      const clipX = (k: number): number => cx0 + cw * k
      if (!work) drawFish()
      else {
        if (sw1 < 1) {
          c.save()
          c.beginPath()
          c.rect(clipX(sw1), wy, cw, WH)
          c.clip()
          drawFish()
          c.restore()
        }
        c.save()
        c.beginPath()
        if (sw2 > 0) c.rect(clipX(sw2), wy, cw * (1 - sw2), WH)
        else c.rect(cx0, wy, cw * sw1, WH)
        c.clip()
        drawSheet()
        c.restore()
        if (sw2 > 0) {
          c.save()
          c.beginPath()
          c.rect(cx0, wy, cw * sw2, WH)
          c.clip()
          drawFish()
          c.restore()
        }
      }
      // 警报条
      const ka = clamp((m.T - tA) / 0.15) * (1 - clamp((m.T - tSw - 0.1) / 0.2))
      if (ka > 0) {
        const on = fract(m.T * 5) < 0.6
        const ah = fs * 2.4
        c.save()
        c.globalAlpha *= ka
        fillRR(c, wx + fs * 0.6, wy + barH + fs * 0.5, WW - fs * 1.2, ah, ah / 2, on ? '#DC2626' : '#7F1D1D')
        icon(c, 'alert-triangle', wx + fs * 2, wy + barH + fs * 0.5 + ah / 2, ah * 0.55, '#FFFFFF', { lw: 2.4 })
        text(c, m.s('alert'), wx + WW / 2, wy + barH + fs * 0.5 + ah / 2 + fs * 0.04, { size: fs * 1.05, weight: 900, fam: 'sans', color: '#FFFFFF', maxW: WW * 0.7 })
        c.restore()
      }
      c.restore()
    }
  }),

  motion({
    id: 'wk-todo-list',
    name: '今日待办',
    cat: 'work',
    sec: 8,
    build: 4.6,
    note: '今日待办清单：深色卡片顶部是标题、日期和一个「已完成 / 总数」进度圆环，下面一行行任务；任务按顺序被勾掉——圆角复选框弹一下填满强调色并画出对勾，整行闪一下浅色底，一条删除线从左往右划过文字、文字变灰，圆环同步涨一格；全部勾完后底部弹出「今日任务全部完成」并撒下三色小纸屑。效率日常、打工人 vlog、自律打卡、时间管理口播用',
    params: [
      P.text('text', '标题', '今日待办'),
      P.text('date', '日期', '10 月 9 日 · 周五'),
      P.text('list', '任务（分号分隔）', '回复客户邮件；评审新版设计稿；写周报；和主管 1:1 沟通；健身 30 分钟'),
      P.text('done', '完成提示', '今日任务全部完成'),
      P.accent('#10B981')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#10B981')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const list = items(m.s('list'), 7)
      if (!list.length) return
      const n = list.length
      const PW = m.P ? z.W * 0.92 : Math.min(h * 0.86, z.W * 0.55)
      const fs = m.P ? u * 3.6 : u * 3
      const head = fs * 5
      const rowH = fs * 3.2
      const PH = head + n * rowH + fs * 1.4
      const px = w / 2 - PW / 2
      const py = (m.P ? h * 0.45 : h * 0.48) - PH / 2 + (1 - kIn) * u * 6
      const tc = (i: number): number => 1.0 + i * 0.62
      let doneN = 0
      for (let i = 0; i < n; i++) if (m.T >= tc(i)) doneN++
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, px, py, PW, PH, fs, { a: 0.93 })
      text(c, m.s('text'), px + fs * 1.3, py + fs * 2, { size: fs * 1.45, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: PW * 0.6 })
      text(c, m.s('date'), px + fs * 1.3, py + fs * 3.6, { size: fs * 0.8, weight: 600, fam: 'sans', color: 'rgba(255,255,255,0.5)', align: 'left' })
      // 进度圆环
      const rr2 = fs * 1.6
      const rcx = px + PW - fs * 1.3 - rr2
      const rcy = py + head * 0.52
      const kRing = doneN === 0 ? 0 : (doneN - 1 + E.out3(clamp((m.T - tc(doneN - 1)) / 0.4))) / n
      ring(c, rcx, rcy, rr2, kRing, fs * 0.35, acc, 'rgba(255,255,255,0.1)')
      text(c, `${doneN}/${n}`, rcx, rcy + fs * 0.04, { size: fs * 0.85, weight: 900, fam: 'num', color: '#FFFFFF' })
      line(c, px + fs, py + head, px + PW - fs, py + head, 'rgba(255,255,255,0.08)', 1)
      // 任务行
      list.forEach((s, i) => {
        const y = py + head + i * rowH + rowH / 2
        const ka = E.out3(clamp((m.T - 0.25 - i * 0.08) / 0.4))
        if (ka <= 0) return
        const q = m.T - tc(i)
        const kc = clamp(q / 0.22)
        c.save()
        c.globalAlpha *= ka
        c.translate((1 - ka) * fs * 2, 0)
        if (q > 0 && q < 0.6) fillRR(c, px + fs * 0.5, y - rowH * 0.42, PW - fs, rowH * 0.84, fs * 0.6, rgba(acc, 0.16 * (1 - q / 0.6)))
        const bs = fs * 1.3
        const bx = px + fs * 1.3
        const pop = q > 0 && q < 0.3 ? 1 + Math.sin((q / 0.3) * Math.PI) * 0.18 : 1
        c.save()
        c.translate(bx + bs / 2, y)
        c.scale(pop, pop)
        if (kc > 0) fillRR(c, -bs / 2, -bs / 2, bs, bs, bs * 0.3, rgba(acc, kc))
        strokeRR(c, -bs / 2, -bs / 2, bs, bs, bs * 0.3, kc > 0 ? acc : 'rgba(255,255,255,0.4)', Math.max(1.5, fs * 0.12))
        if (q > 0.05) icon(c, 'check', 0, 0, bs * 0.8, onColor(acc), { lw: 3.2, k: clamp((q - 0.05) / 0.25) })
        c.restore()
        const tx = bx + bs + fs * 0.9
        const tw = Math.min(measure(c, s, { size: fs, weight: 700, fam: 'sans' }), px + PW - fs * 1.3 - tx)
        const dim = clamp((q - 0.2) / 0.3)
        text(c, s, tx, y + fs * 0.04, { size: fs, weight: 700, fam: 'sans', color: mixColor('#FFFFFF', '#6B7280', dim), align: 'left', maxW: px + PW - fs * 1.3 - tx })
        const ks = E.io2(clamp((q - 0.12) / 0.32))
        if (ks > 0) line(c, tx - fs * 0.15, y + fs * 0.05, tx - fs * 0.15 + (tw + fs * 0.3) * ks, y + fs * 0.05, '#9CA3AF', Math.max(1.5, fs * 0.1))
        c.restore()
      })
      // 全部完成
      const tEnd = tc(n - 1) + 0.6
      const kd = m.k(tEnd, 0.45, E.outBack)
      const ds = m.s('done')
      if (kd > 0 && ds) {
        const bs = fs * 1.1
        const bw = measure(c, ds, { size: bs, weight: 900, fam: 'sans' }) + bs * 3.2
        c.save()
        c.translate(w / 2, py + PH + bs * 1.7)
        c.scale(kd, kd)
        shadow(c, 'rgba(0,0,0,0.35)', bs * 0.6, bs * 0.2)
        fillRR(c, -bw / 2, -bs, bw, bs * 2, bs, acc)
        noShadow(c)
        icon(c, 'confetti', -bw / 2 + bs * 1.2, 0, bs * 1.1, onColor(acc), { lw: 2.4 })
        text(c, ds, bs * 0.5, bs * 0.04, { size: bs, weight: 900, fam: 'sans', color: onColor(acc) })
        c.restore()
        const tt = m.T - tEnd
        const CF = [acc, '#FBBF24', '#F472B6']
        CF.forEach((col, ci) => {
          c.beginPath()
          for (let i = ci; i < 42; i += 3) {
            const x = px + PW * hash(i, 141) + Math.sin(m.t * 2 + i) * fs * 0.6
            const y = py - fs * 2 + ((tt * (0.18 + hash(i, 142) * 0.2) * h + hash(i, 143) * PH * 0.3) % (PH + fs * 6))
            const s = fs * (0.22 + hash(i, 144) * 0.2)
            const sq = Math.abs(Math.sin(m.t * 5 + i))
            c.rect(x - s, y - s * sq, s * 2, s * 2 * sq + 0.5)
          }
          // 纸屑只撒一阵，免得一直盖在清单文字上
          c.fillStyle = rgba(col, clamp(tt * 3) * (1 - clamp((tt - 1.3) / 0.6)) * 0.9)
          c.fill()
        })
      }
      c.restore()
    }
  }),

  motion({
    id: 'wk-kpi-gauge',
    name: 'KPI 仪表盘',
    cat: 'work',
    sec: 8,
    build: 3,
    note: '业绩达成仪表盘：一只 240° 的汽车式仪表，底圈按目标分成红 / 黄 / 绿三段，刻度和数字一圈排开，目标值处有一根白色长刻度和「目标」标签；指针带弹簧过冲甩到实际值，进度弧跟着亮起渐变色，中间大号百分比同步滚动；超过目标时数字变绿并冒出「超额完成」角标。下方三张小卡片依次弹出（销售额 / 新客户 / 回款率，各带涨幅箭头）。季度复盘、业绩汇报、销冠分享、团队激励口播用',
    params: [
      P.text('text', '标题', 'Q3 业绩达成率'),
      P.text('value', '达成值（%）', '108'),
      P.text('target', '目标（%）', '100'),
      P.text('stats', '小卡片（名称:数值:涨幅，分号分隔）', '销售额:1280万:+18%；新客户:326:+12%；回款率:96%:+3%'),
      P.accent('#22C55E')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#22C55E')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const val = Math.max(0, Number(m.s('value')) || 0)
      const tgt = Math.max(1, Number(m.s('target')) || 100)
      const max = Math.ceil(Math.max(tgt * 1.2, val * 1.08) / 20) * 20
      const R = m.P ? w * 0.33 : h * 0.27
      const cx = w / 2
      const cy = (m.P ? h * 0.4 : h * 0.43) + (1 - kIn) * u * 6
      const a0 = (Math.PI * 5) / 6
      const sweep = (Math.PI * 4) / 3
      const angOf = (v: number): number => a0 + sweep * clamp(v / max)
      const v = val * spring(Math.max(0, m.T - 0.7), 5.5, 0.32)
      const lw = R * 0.1
      c.save()
      c.globalAlpha = m.A * kIn
      // 底盘
      dot(c, cx, cy, R * 1.22, 'rgba(14,16,22,0.82)')
      c.beginPath()
      c.arc(cx, cy, R * 1.22, 0, TAU)
      c.strokeStyle = 'rgba(255,255,255,0.1)'
      c.lineWidth = 1.5
      c.stroke()
      // 分段底圈
      const zones: Array<[number, number, string]> = [
        [0, tgt * 0.6, '#EF4444'],
        [tgt * 0.6, tgt, '#F59E0B'],
        [tgt, max, acc]
      ]
      zones.forEach(([s, e, col]) => {
        c.beginPath()
        c.arc(cx, cy, R, angOf(s) + 0.012, angOf(e) - 0.012)
        c.strokeStyle = rgba(col, 0.28)
        c.lineWidth = lw
        c.stroke()
      })
      // 进度弧
      if (v > 0.2) {
        const pa = angOf(v)
        c.beginPath()
        c.arc(cx, cy, R, a0, pa)
        const g = c.createConicGradient ? c.createConicGradient(a0, cx, cy) : null
        if (g) {
          const f = sweep / TAU
          g.addColorStop(0, '#EF4444')
          g.addColorStop(f * ((tgt * 0.6) / max), '#F59E0B')
          g.addColorStop(f * (tgt / max), acc)
          g.addColorStop(f, shade(acc, 0.2))
          g.addColorStop(1, shade(acc, 0.2))
          c.strokeStyle = g
        } else c.strokeStyle = acc
        c.lineWidth = lw
        c.lineCap = 'round'
        c.stroke()
        c.lineCap = 'butt'
      }
      // 刻度
      c.beginPath()
      const stepV = max / 24
      for (let i = 0; i <= 24; i++) {
        const a = angOf(i * stepV)
        const big = i % 4 === 0
        const r0 = R - lw * 0.9
        const r1 = r0 - (big ? lw * 0.7 : lw * 0.35)
        c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0)
        c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1)
        if (big) text(c, String(Math.round(i * stepV)), cx + Math.cos(a) * (r1 - lw * 0.75), cy + Math.sin(a) * (r1 - lw * 0.75), { size: lw * 0.55, weight: 700, fam: 'num', color: 'rgba(255,255,255,0.55)' })
      }
      c.strokeStyle = 'rgba(255,255,255,0.55)'
      c.lineWidth = Math.max(1, lw * 0.1)
      c.stroke()
      // 目标刻度
      const ta = angOf(tgt)
      line(c, cx + Math.cos(ta) * (R - lw * 0.7), cy + Math.sin(ta) * (R - lw * 0.7), cx + Math.cos(ta) * (R + lw * 1.1), cy + Math.sin(ta) * (R + lw * 1.1), '#FFFFFF', Math.max(2, lw * 0.18))
      text(c, `目标 ${tgt}`, cx + Math.cos(ta) * (R + lw * 2), cy + Math.sin(ta) * (R + lw * 1.9), { size: lw * 0.55, weight: 800, fam: 'sans', color: '#FFFFFF' })
      // 指针
      const na = angOf(v)
      c.save()
      c.translate(cx, cy)
      c.rotate(na)
      shadow(c, 'rgba(0,0,0,0.45)', lw * 0.5, lw * 0.15)
      c.beginPath()
      c.moveTo(R * 0.82, 0)
      c.lineTo(-R * 0.12, -lw * 0.28)
      c.lineTo(-R * 0.12, lw * 0.28)
      c.closePath()
      c.fillStyle = lin(c, -R * 0.12, 0, R * 0.82, 0, ['#E5E7EB', '#FFFFFF'])
      c.fill()
      noShadow(c)
      c.restore()
      dot(c, cx, cy, lw * 0.75, '#2A2E37')
      dot(c, cx, cy, lw * 0.4, '#FFFFFF')
      // 读数
      const over = val >= tgt && m.T > 1.6
      text(c, `${Math.round(v)}%`, cx, cy + R * 0.42, { size: R * 0.3, weight: 900, fam: 'num', color: over ? acc : '#FFFFFF' })
      text(c, m.s('text'), cx, cy + R * 0.66, { size: R * 0.1, weight: 800, fam: 'sans', color: 'rgba(255,255,255,0.7)', maxW: R * 1.4 })
      const kb = m.k(1.9, 0.45, E.outBack)
      if (over && kb > 0) {
        c.save()
        c.translate(cx + R * 0.5, cy + R * 0.22)
        c.rotate(-0.12)
        c.scale(kb, kb)
        pill(c, '超额完成', 0, 0, { size: R * 0.075, bg: acc, color: onColor(acc), weight: 900, align: 'center' })
        c.restore()
      }
      // 小卡片
      const stats = items(m.s('stats'), 3).map((s) => {
        const p = s.split(/[:：]/)
        return { k: (p[0] ?? '').trim(), v: (p[1] ?? '').trim(), d: (p[2] ?? '').trim() }
      })
      const sn = stats.length
      if (sn) {
        const gap = u * 1.6
        const cwid = Math.min((z.W - gap * (sn - 1)) / sn, R * 0.95)
        const chh = cwid * 0.62
        const totalW = sn * cwid + (sn - 1) * gap
        const cy2 = cy + R * 1.3
        stats.forEach((s, i) => {
          const kk = E.outBack(clamp((m.T - 1.3 - i * 0.18) / 0.45))
          if (kk <= 0) return
          const x = w / 2 - totalW / 2 + i * (cwid + gap)
          c.save()
          c.translate(x + cwid / 2, cy2 + chh / 2)
          c.scale(kk, kk)
          glass(c, -cwid / 2, -chh / 2, cwid, chh, cwid * 0.1, { a: 0.88 })
          const fs = cwid * 0.12
          text(c, s.k, -cwid / 2 + fs, -chh * 0.24, { size: fs, weight: 700, fam: 'sans', color: 'rgba(255,255,255,0.6)', align: 'left', maxW: cwid - fs * 2 })
          text(c, countUp(s.v, clamp((m.T - 1.4 - i * 0.18) / 1)), -cwid / 2 + fs, chh * 0.08, { size: fs * 1.6, weight: 900, fam: 'num', color: '#FFFFFF', align: 'left', maxW: cwid - fs * 2 })
          if (s.d) {
            const up = !s.d.startsWith('-')
            const dc = up ? '#4ADE80' : '#F87171'
            icon(c, up ? 'trending-up' : 'trending-down', -cwid / 2 + fs * 1.5, chh * 0.32, fs * 1.1, dc, { lw: 2.4 })
            text(c, s.d, -cwid / 2 + fs * 2.4, chh * 0.32, { size: fs * 0.9, weight: 800, fam: 'num', color: dc, align: 'left' })
          }
          c.restore()
        })
      }
      c.restore()
    }
  })
  // B-NEXT
]

function mixLed(col: string, on: number): string {
  return on > 0.5 ? col : rgba(shade(col, -0.4), 0.8)
}

export const WORK: MotionAssetDef[] = [...WORK_A, ...WORK_B]
