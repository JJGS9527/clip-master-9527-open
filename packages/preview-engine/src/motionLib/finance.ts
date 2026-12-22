/**
 * 财经 / 时政深度解说动效（以 16:9 长横屏为主战场）。
 *
 * 这一组补的是 charts*.ts 里没有的那类东西：不是「一份数据画成一张图」，而是
 * 「把一段论证摆成一张画面」——产业链怎么分层、钱从哪流到哪、一个术语是什么、
 * 原文里哪句话是关键、二十分钟的片子现在走到第几章。
 *
 * 共同规矩：
 * - 中英双语。中文承载信息、英文承载质感（小号、大字距、强调色），这是这类片子的识别点；
 * - 逐步长出来。讲到哪一层亮哪一层，没讲到的压成灰色，不要一上来就全亮；
 * - 尺寸全部按 m.u（短边 1%）算，1080p / 4K / 横竖屏自动一致；
 * - 随机只用 hash() / rng()，保证导出逐帧确定；
 * - 只用 source-over / lighter 合成，不能用 destination-* （会把底下的视频一起抠掉）。
 */
import type { MotionParamDef } from '../motionParams'
import {
  E,
  P,
  TAU,
  arrowHead,
  circle,
  clamp,
  dot,
  drawRR,
  fillRR,
  fmtNum,
  glass,
  glow,
  hash,
  lerp,
  lin,
  line,
  measure,
  mixColor,
  motion,
  numSuffix,
  onColor,
  parseRows,
  pill,
  photo,
  poly,
  polyline,
  quadPts,
  radial,
  rgba,
  rr,
  shade,
  shadow,
  noShadow,
  sheen,
  setFont,
  shineFill,
  splitItems,
  strokeRR,
  text,
  toNum,
  wrap,
  zone,
  type C,
  type Fam,
  type M,
  type Pt
} from './kit'

// ── 共用：配色 / 版式 / 双语 ──────────────────────────────────────────

type Pal = {
  id: 'dark' | 'light'
  bg: [string, string]
  ink: string
  sub: string
  faint: string
  hair: string
  plate: string
  dim: string
  chip: string
}

/**
 * 两套底色，取自参考片实测：深色底（示意图 / 地图 / 生态图，近黑带一点冷灰 #16171A）
 * 与白底（折线图 / 表格 / 概念卡，暖白 #FDF8F2）并存，不要混在同一张图里。
 */
const PALS: Record<'dark' | 'light', Pal> = {
  dark: {
    id: 'dark',
    bg: ['#171C25', '#0A0D13'],
    ink: '#F2F5FA',
    sub: 'rgba(226,231,240,0.64)',
    faint: 'rgba(226,231,240,0.38)',
    hair: 'rgba(255,255,255,0.10)',
    plate: '#1E2432',
    dim: 'rgba(146,158,182,0.26)',
    chip: 'rgba(10,13,19,0.88)'
  },
  light: {
    id: 'light',
    bg: ['#FFFFFF', '#FBF5EC'],
    ink: '#1A1D24',
    sub: 'rgba(26,29,36,0.62)',
    faint: 'rgba(26,29,36,0.40)',
    hair: 'rgba(26,29,36,0.10)',
    plate: '#F3E6D1',
    dim: 'rgba(26,29,36,0.14)',
    chip: '#FFFFFF'
  }
}

const palOf = (m: M): Pal => PALS[m.s('plate', 'dark') === 'light' ? 'light' : 'dark']

/** 底板 / 强调色 / 是否铺满画面 —— 这一组每个动效都有 */
function look(o: { accent: string; theme?: 'dark' | 'light'; cover?: boolean }): MotionParamDef[] {
  return [
    P.accent(o.accent),
    P.pick('plate', '底板', o.theme ?? 'dark', [
      ['dark', '深色'],
      ['light', '浅色报刊']
    ]),
    P.flag('cover', '铺满画面（当空镜用）', o.cover ?? true)
  ]
}

/** 铺满画面的背景：主色往一角压一点光，避免大面积死黑 */
function cover(m: M, pal: Pal, k: number): void {
  if (!m.b('cover', true)) return
  const { c, w, h } = m
  const acc = m.col('accent')
  m.alpha(k)
  c.fillStyle = lin(c, w * 0.1, 0, w * 0.9, h, pal.bg)
  c.fillRect(0, 0, w, h)
  c.fillStyle = radial(c, w * 0.17, h * 0.06, 0, Math.max(w, h) * 0.9, [rgba(acc, pal.id === 'light' ? 0.05 : 0.13), rgba(acc, 0)])
  c.fillRect(0, 0, w, h)
  m.alpha(1)
}

/** 把「中文/English」拆开 */
function pair(s: string): [string, string] {
  const i = s.indexOf('/')
  return i < 0 ? [s.trim(), ''] : [s.slice(0, i).trim(), s.slice(i + 1).trim()]
}

/** 英文副标：大写 + 大字距 + 低对比，专门用来垫在中文下面 */
function en(c: C, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', a = 1, maxW?: number): void {
  if (!s) return
  text(c, s.toUpperCase(), x, y, { size, weight: 600, fam: 'en', color, align, ls: size * 0.12, a, ...(maxW ? { maxW } : {}) })
}

/** 中文 + 英文两行一组，返回这一组占的高度 */
function bi(
  m: M,
  cn: string,
  enStr: string,
  x: number,
  y: number,
  size: number,
  o: { cn: string; en: string; align?: CanvasTextAlign; a?: number; maxW?: number; weight?: number; ls?: number }
): number {
  const { c } = m
  const a = o.a ?? 1
  const align = o.align ?? 'left'
  text(c, cn, x, y, { size, weight: o.weight ?? 800, color: o.cn, align, a, ls: o.ls ?? 0, ...(o.maxW ? { maxW: o.maxW } : {}) })
  if (!enStr) return size
  en(c, enStr, x, y + size * 0.82, size * 0.36, o.en, align, a, o.maxW)
  return size * 1.3
}

/** 标题区（左对齐：强调色竖条 + 中文大字 + 英文小字），返回正文可用的上沿 y */
function head(m: M, pal: Pal): number {
  const z = zone(m)
  const { c, u } = m
  const title = m.s('title')
  const titleEn = m.s('titleEn')
  let y = m.P ? m.h * 0.115 : m.h * 0.095
  if (!title && !titleEn) return m.P ? m.h * 0.1 : m.h * 0.08
  const ts = m.P ? u * 4.1 : u * 3.5
  const k = m.k(0.1, 0.5)
  if (title) {
    fillRR(c, z.L, y - ts * 0.44, u * 0.58, ts * 0.92 * k, u * 0.29, m.col('accent'))
    text(c, title, z.L + u * 1.7 + (1 - k) * u * 1.4, y, { size: ts, weight: 800, color: pal.ink, align: 'left', maxW: z.W - u * 2.4, a: k })
    y += ts * 0.82
  }
  if (titleEn) {
    en(c, titleEn, z.L + u * 1.7, y, ts * 0.36, rgba(m.col('accent'), 0.82), 'left', m.k(0.26, 0.45), z.W - u * 2.4)
    y += ts * 0.5
  }
  return y + u * 1.6
}

/** 底部压一道暗角，让压在实拍上的轴 / 卡片读得清 */
function scrim(m: M, from: number, a = 0.6): void {
  const { c, w, h } = m
  c.fillStyle = lin(c, 0, h * from, 0, h, ['rgba(0,0,0,0)', `rgba(0,0,0,${a})`])
  c.fillRect(0, h * from, w, h * (1 - from))
}

/** 滚动数字：保留原文的前后缀和小数位（`$750亿` → `$312亿` → `$750亿`） */
function roll(s: string, k: number): string {
  const ns = numSuffix(s)
  // 只滚前后缀之间的那段数字。不能用 toNum(s)：它会把「亿 / 万」乘进去，
  // `$750亿` 就成了 75,000,000,000 再拼回「亿」—— 屏幕上是一串被截断的天文数字
  const core = s.slice(ns.prefix.length, s.length - ns.suffix.length)
  const v = Number(core.replace(/[,，]/g, ''))
  if (!core || !Number.isFinite(v)) return s
  return `${ns.prefix}${fmtNum(v * clamp(k), { dec: ns.dec, sep: /[,，]/.test(core) })}${ns.suffix}`
}

/** 带状缎带（桑基流）：上沿一条曲线、下沿一条曲线，中间填渐变 */
function ribbon(c: C, x0a: number, x0b: number, y0: number, x1a: number, x1b: number, y1: number, fill: string | CanvasGradient): void {
  const my = (y0 + y1) / 2
  c.beginPath()
  c.moveTo(x0a, y0)
  c.bezierCurveTo(x0a, my, x1a, my, x1a, y1)
  c.lineTo(x1b, y1)
  c.bezierCurveTo(x1b, my, x0b, my, x0b, y0)
  c.closePath()
  c.fillStyle = fill
  c.fill()
}

/** 小罗盘（章节卡的那枚图标）：外圈 + 刻度 + 指针 + 红点 */
function compass(c: C, cx: number, cy: number, r: number, acc: string, ink: string, t: number): void {
  c.strokeStyle = rgba(ink, 0.3)
  c.lineWidth = Math.max(1, r * 0.09)
  circle(c, cx, cy, r)
  c.stroke()
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU
    line(c, cx + Math.cos(a) * r * 0.74, cy + Math.sin(a) * r * 0.74, cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94, rgba(ink, 0.22), Math.max(1, r * 0.07))
  }
  const ang = -Math.PI / 2 + Math.sin(t * 0.8) * 0.5
  line(c, cx - Math.cos(ang) * r * 0.42, cy - Math.sin(ang) * r * 0.42, cx + Math.cos(ang) * r * 0.62, cy + Math.sin(ang) * r * 0.62, rgba(acc, 0.9), Math.max(1, r * 0.1))
  dot(c, cx, cy, r * 0.16, '#E0483B')
}

export const FINANCE = [
  // ── 1. 分层生态图 ──────────────────────────────────────────────────
  motion({
    id: 'fin-eco-layers',
    name: '分层生态图',
    cat: 'finance',
    sec: 10,
    build: 5.2,
    note: '产业链分层地图：一层一排公司卡，层与层之间用箭头连投资 / 合作关系，逐层长出来。层名写「中文/English」用 | 分隔，每层的卡片用 ; 分隔、层间同样用 | 分隔，两个参数按顺序一一对应。重点层高亮、其余压灰',
    params: [
      P.text('title', '标题', 'AI 产业的资本结构'),
      P.text('titleEn', '英文标题', 'Capital Structure of the AI Stack'),
      P.text('layers', '层名（中文/English，| 分隔）', '应用层/Application | 模型层/Model | 算力层/Compute | 芯片层/Semiconductor'),
      P.text('data', '每层的卡片（; 分隔，层间 | 分隔）', 'ChatGPT;Claude;Gemini | OpenAI;Anthropic;Google | Azure;AWS;CoreWeave | 英伟达;博通;AMD'),
      P.text('notes', '箭头上的标注（金额/说明，; 分隔）', '$300亿/战略合作意向书;$100亿/投资意向'),
      P.text('legend', '图例（中文/English，; 分隔）', '股权投资/Equity Investment;商业合作/Commercial Deal'),
      P.num('focus', '重点层（0 = 全部一样亮）', 2, 0, 8, 1),
      ...look({ accent: '#A78BFA' })
    ],
    draw(m) {
      const { c, u, h } = m
      const pal = palOf(m)
      const acc = m.col('accent', '#A78BFA')
      cover(m, pal, m.k(0, 0.5, E.out4))
      const z = zone(m)
      const top = head(m, pal)
      const names = m
        .s('layers')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
      const cells = m
        .s('data')
        .split('|')
        .map((s) => splitItems(s).filter(Boolean))
      const rows = Math.max(names.length, cells.length)
      if (!rows) return
      const focus = Math.round(m.n('focus', 0))
      const bottom = h * (m.P ? 0.8 : 0.9)
      const bh = (bottom - top) / rows
      const labW = Math.min(z.W * 0.2, u * 17)
      const cardL = z.L + labW + u * 1.6
      const cardW = z.R - cardL
      const legend = splitItems(m.s('legend')).filter(Boolean)
      const notes = splitItems(m.s('notes')).filter(Boolean)

      // 层底色：交替深浅，重点层压一层强调色
      for (let i = 0; i < rows; i++) {
        const k = m.k(0.5 + i * 0.26, 0.6, E.out3)
        if (k <= 0) continue
        const y = top + i * bh
        const on = focus === 0 || focus === i + 1
        m.alpha(k * (on ? 1 : 0.5))
        fillRR(c, z.L, y + bh * 0.04, z.W, bh * 0.92, u * 1.1, rgba(pal.ink, pal.id === 'light' ? 0.04 : 0.05 + (i % 2) * 0.022))
        if (on && focus > 0) fillRR(c, z.L, y + bh * 0.04, z.W, bh * 0.92, u * 1.1, rgba(acc, 0.07))
        m.alpha(1)
      }

      // 箭头：相邻两层按列连起来，画在卡片下面。
      // 两层卡片数不一样时，按「少的那层每张卡 → 多的那层里离它最近的一张」连 ——
      // 按序号硬连（第 j 张连第 j 张）的话，5 张对 3 张会连出几条横着拖过去的斜线，看不出谁连谁
      const cardTop = (i: number): number => top + i * bh + bh * 0.2
      const cardH = bh * 0.6
      // 每张卡可以挂箭头的横向区间（卡宽去掉两边各 18%，箭头别贴着卡角出来）
      const spans = (n: number): Array<[number, number]> =>
        Array.from({ length: n }, (_, j) => {
          const l = cardL + (cardW / n) * j + u * 0.6
          const r = l + cardW / n - u * 1.2
          const pad = (r - l) * 0.18
          return [l + pad, r - pad]
        })
      const mid = (s: [number, number]): number => (s[0] + s[1]) / 2
      // 标注按箭头的固定顺序认领（和动画进度无关）：只数「已经画出来的箭头」的话，
      // 下一层的箭头先长出来时会把本该属于上一层的标注抢走，等上一层补齐再跳回去
      let arrowAt = 0
      for (let i = 0; i + 1 < rows; i++) {
        const su = spans((cells[i] ?? []).length)
        const sd = spans((cells[i + 1] ?? []).length)
        const upFew = su.length <= sd.length
        const few = upFew ? su : sd
        const many = upFew ? sd : su
        const lanes = Math.min(few.length, 4)
        // 金额 / 说明标注挂在两层卡片之间那条缝里（不是曲线中点 —— 那个点会被上层卡片盖住一半）
        const gapTop = cardTop(i) + cardH
        const gap = cardTop(i + 1) - gapTop
        const gapCy = gapTop + gap / 2
        const ns = Math.min(u * 2.1, gap * 0.26)
        // 缝太窄就只写金额和中文，英文让掉
        const room = gap > ns * 3.2
        const taken: Array<[number, number]> = []
        for (let j = 0; j < lanes; j++) {
          const noteIdx = arrowAt++
          // 少的那层超过 4 张时均匀挑 4 张，左右对称
          const a = few[few.length <= lanes ? j : Math.round(((j + 0.5) * few.length) / lanes - 0.5)]
          const b = many.reduce((best, s) => (Math.abs(mid(s) - mid(a)) < Math.abs(mid(best) - mid(a)) ? s : best), many[0])
          // 两张卡横向有重叠就在重叠段的正中竖着连（尾巴藏在下层卡片里，起点本来就可以在卡内任意处）；
          // 不重叠才斜着连，各取离对方最近的那一端
          const lo = Math.max(a[0], b[0])
          const hiX = Math.min(a[1], b[1])
          const xa = lo <= hiX ? (lo + hiX) / 2 : a[1] < b[0] ? a[1] : a[0]
          const xb = lo <= hiX ? xa : b[0] > a[1] ? b[0] : b[1]
          const x0 = upFew ? xb : xa
          const x1 = upFew ? xa : xb
          // 尾巴从下层卡片内部起（会被卡片盖住），箭头停在上层卡片的下沿 ——
          // 这样可见的那一段够长，读出来是「一条连接」，而不是层间缝里的一个小勾
          const y0 = cardTop(i + 1) + cardH * 0.5
          const y1 = cardTop(i) + cardH
          const side = j % 2 === 0 ? -1 : 1
          const bow = Math.min(u * 4.5, Math.abs(y0 - y1) * 0.26)

          // 标注的版面先排好，同样和动画进度无关（不然后出来的标注会把前面的挤得跳位置）：
          // 默认放在曲线鼓出去的反方向，线不压字；和这条缝里已经排下的标注撞了，就挪到曲线外侧
          const note = noteIdx < notes.length ? notes[noteIdx] : ''
          const [amount, desc] = note ? pair(note) : ['', '']
          const [dcn, den] = desc ? pair(desc) : ['', '']
          let nDir = -side
          let tx = x1 + nDir * u * 1.2
          if (note) {
            const nw = Math.max(
              measure(c, amount, { size: ns, weight: 800, fam: 'num' }),
              dcn ? measure(c, dcn, { size: ns * 0.8, weight: 700 }) : 0,
              dcn && room && den ? measure(c, den.toUpperCase(), { size: ns * 0.42, weight: 600, fam: 'en', ls: ns * 0.05 }) : 0
            )
            const span = (d: number, x: number): [number, number] => (d > 0 ? [x, x + nw] : [x - nw, x])
            const hit = (r: [number, number]): boolean => taken.some((t) => r[0] < t[1] + u && r[1] > t[0] - u)
            if (hit(span(nDir, tx))) {
              nDir = side
              // 曲线在缝中间离箭头尖大约 0.4 个 bow，挪到外侧时再让出这一截
              tx = x1 + nDir * (bow * 0.5 + u * 1.2)
            }
            taken.push(span(nDir, tx))
          }

          const k = m.k(2.6 + i * 0.5 + j * 0.22, 0.75, E.io3)
          if (k <= 0) continue
          const pts = quadPts(x0, y0, x0 + side * bow, (y0 + y1) / 2, x1, y1, 26)
          const col = j % 2 === 0 ? acc : mixColor(acc, '#5EEAD4', 0.55)
          c.globalCompositeOperation = 'lighter'
          m.alpha(k * 0.3)
          polyline(c, pts, 1, rgba(col, 0.9), u * 0.85)
          c.globalCompositeOperation = 'source-over'
          m.alpha(k)
          const tip = polyline(c, pts, k, col, u * 0.3)
          const prev = pts[Math.max(0, Math.floor(pts.length * k) - 1)] ?? pts[0]
          arrowHead(c, tip[0], tip[1], Math.atan2(tip[1] - prev[1], tip[0] - prev[0]), u * 1.5, col)
          m.alpha(1)
          if (note && k > 0.75) {
            const ka = m.k(3.1 + i * 0.5 + j * 0.22, 0.5)
            const al: CanvasTextAlign = nDir > 0 ? 'left' : 'right'
            text(c, amount, tx, gapCy - (dcn ? ns * (room ? 0.9 : 0.6) : 0), { size: ns, weight: 800, fam: 'num', color: pal.ink, align: al, a: ka })
            if (dcn) text(c, dcn, tx, gapCy + ns * (room ? 0.15 : 0.62), { size: ns * 0.8, weight: 700, color: pal.sub, align: al, a: ka })
            if (dcn && room && den) en(c, den, tx, gapCy + ns * 1.1, ns * 0.42, rgba(acc, 0.8), al, ka)
          }
        }
      }

      // 卡片字号全图统一，按最挤的那张卡定（最多缩到 62%，再长的交给 text() 自己缩 / 截）。
      // 各卡各自缩的话，同一排里「OpenAI」大、「Anthropic」小，看着像排版失误；竖屏卡窄时尤其明显
      let cardFs = Infinity
      let baseMin = Infinity
      for (let i = 0; i < rows; i++) {
        const list = cells[i] ?? []
        const cw = cardW / Math.max(1, list.length) - u * 1.2
        const base = Math.min(cardH * 0.32, cw * 0.19)
        baseMin = Math.min(baseMin, base)
        for (const label of list) {
          const lw = measure(c, label, { size: base, weight: 800 })
          cardFs = Math.min(cardFs, lw > 0 ? base * Math.min(1, (cw * 0.86) / lw) : base)
        }
      }
      if (Number.isFinite(baseMin)) cardFs = Math.max(Number.isFinite(cardFs) ? cardFs : baseMin, baseMin * 0.62)

      // 层名 + 卡片
      for (let i = 0; i < rows; i++) {
        const k = m.k(0.6 + i * 0.26, 0.6, E.out3)
        if (k <= 0) continue
        const on = focus === 0 || focus === i + 1
        const y = cardTop(i)
        const [cn, enStr] = pair(names[i] ?? '')
        m.alpha(k * (on ? 1 : 0.6))
        const ls = Math.min(bh * 0.3, u * 2.9)
        bi(m, cn, enStr ? `${enStr} Layer` : '', z.L + u * 0.6, y + cardH * 0.42, ls, {
          cn: on ? pal.ink : pal.faint,
          en: rgba(acc, on ? 0.78 : 0.4),
          maxW: labW,
          ls: ls * 0.06
        })
        const list = cells[i] ?? []
        const slot = cardW / Math.max(1, list.length)
        // 压灰的卡片也要是实心的：箭头尾巴是从卡片底下穿出来的，半透明会透出一截线压在字上。
        // 「灰」靠预先混好的底色 + 压暗的字来表现，而不是整张卡降透明度
        const dimFill = pal.id === 'light' ? mixColor(pal.bg[1], pal.ink, 0.045) : mixColor(pal.bg[0], pal.plate, 0.55)
        list.forEach((label, j) => {
          const kj = m.k(0.85 + i * 0.26 + j * 0.12, 0.5, E.outBack)
          if (kj <= 0) return
          const cw = slot - u * 1.2
          const cx = cardL + slot * j + u * 0.6
          m.alpha(k)
          c.save()
          c.translate(cx + cw / 2, y + cardH / 2)
          c.scale(0.9 + 0.1 * kj, 0.9 + 0.1 * kj)
          c.translate(-cw / 2, -cardH / 2)
          const fill = on ? lin(c, 0, 0, 0, cardH, ['#FBF7F0', '#E6DECF']) : dimFill
          shadow(c, 'rgba(0,0,0,0.34)', cardH * 0.18, cardH * 0.05)
          fillRR(c, 0, 0, cw, cardH, u * 0.9, fill)
          noShadow(c)
          m.alpha(k * (on ? 1 : 0.6))
          strokeRR(c, 0.5, 0.5, cw - 1, cardH - 1, u * 0.9, on ? 'rgba(0,0,0,0.08)' : pal.hair, 1.2)
          text(c, label, cw / 2, cardH / 2, {
            size: cardFs,
            weight: 800,
            color: on ? '#1B1E26' : pal.faint,
            maxW: cw * 0.86
          })
          c.restore()
          m.alpha(1)
        })
        m.alpha(1)
      }

      // 右上角图例
      if (legend.length) {
        const kl = m.k(1.2, 0.5)
        if (kl > 0) {
          const ls = u * 1.9
          const lw = u * 21
          // 一行要装「中文 + 英文」两层，行高按 2.4 倍给，否则英文会压在中文上
          const rowH = ls * 2.4
          const lh = rowH * legend.length + u * 2.2
          const lx = z.R - lw
          const ly = m.P ? h * 0.085 : h * 0.07
          m.alpha(kl)
          if (pal.id === 'dark') glass(c, lx, ly, lw, lh, u * 1, { a: 0.8 })
          else fillRR(c, lx, ly, lw, lh, u * 1, rgba('#FFFFFF', 0.9))
          legend.forEach((item, i) => {
            const [cn, enStr] = pair(item)
            const col = i % 2 === 0 ? acc : mixColor(acc, '#5EEAD4', 0.55)
            const ty = ly + u * 1.1 + rowH * (i + 0.5)
            const ax = lx + u * 1.5
            line(c, ax, ty, ax + u * 2.6, ty, col, u * 0.3)
            arrowHead(c, ax + u * 3, ty, 0, u * 1.1, col)
            text(c, cn, ax + u * 4.4, ty - ls * 0.45, { size: ls, weight: 700, color: pal.ink, align: 'left', maxW: lw - u * 6 })
            en(c, enStr, ax + u * 4.4, ty + ls * 0.52, ls * 0.5, pal.faint, 'left', 1, lw - u * 6)
          })
          m.alpha(1)
        }
      }
    }
  }),

  // ── 2. 章节进度轴 ──────────────────────────────────────────────────
  motion({
    id: 'fin-chapter-axis',
    name: '章节进度轴',
    cat: 'finance',
    sec: 12,
    build: 1.1,
    note: '长视频专用：底部一条年份刻度轴随片段滚动、游标钉在画面中线，左下角是当前章节卡（章号 + 中英章名 + 年份）。压在素材上用，一章挂一条，观众永远知道现在走到哪了',
    params: [
      P.text('from', '起始年', '1992'),
      P.text('to', '结束年', '1999'),
      P.num('span', '一屏显示几年', 7, 2, 60, 1),
      P.text('chapterNo', '章号', '第一章'),
      P.text('chapter', '章名（中文/English）', '资本的狂欢/Carnival of Capital'),
      P.text('mark', '章节年份', '1992'),
      P.flag('cardOn', '显示章节卡', true),
      P.pick('side', '章节卡位置', 'left', [
        ['left', '左下'],
        ['right', '右下']
      ]),
      P.accent('#E8CFA0')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#E8CFA0')
      const k0 = m.k(0, 0.7, E.out3)
      const from = toNum(m.s('from'), 1992)
      const to = toNum(m.s('to'), from + 7)
      const span = Math.max(2, m.n('span', 7))
      const now = lerp(from, to, m.p)
      const axisY = h * 0.932
      const cx = w / 2
      const per = (w * 0.94) / span
      // 章节卡几何先算出来：卡片是不透明的，落在它身后的刻度要跳过，不然会露出半截年份
      const cardOn = m.b('cardOn', true)
      const cardRight = m.s('side', 'left') === 'right'
      const cardW = Math.min(w * 0.22, u * 28)
      const cardH = u * 16
      const cardX = cardRight ? w - cardW : 0
      const cardY = axisY - cardH - u * 2.4
      const blocked = (x: number): boolean => cardOn && x > cardX - u * 1.6 && x < cardX + cardW + u * 1.6
      m.alpha(k0)
      scrim(m, 0.8, 0.74)

      // 主轴 + 两端渐隐
      c.fillStyle = lin(c, 0, 0, w, 0, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.3)', 'rgba(255,255,255,0.3)', 'rgba(255,255,255,0)'])
      c.fillRect(0, axisY, w, Math.max(1, u * 0.1))

      // 年份大刻度 + 月份小刻度。一屏年份多了就隔几年标一个字（1 / 2 / 5 / 10 / 20 / 50 年），
      // 字和字之间至少留 u*9；一年不够宽时月刻度也省掉，只留年刻度 —— 不然 30 年一屏会糊成一把梳子
      const step = [1, 2, 5, 10, 20, 50].find((s) => per * s >= u * 9) ?? 100
      const months = per >= u * 9
      const lo = Math.floor(now - span / 2) - 1
      const hi = Math.ceil(now + span / 2) + 1
      for (let yr = lo; yr <= hi; yr++) {
        const x = cx + (yr - now) * per
        if (x < -per || x > w + per) continue
        const edge = clamp(Math.min(x, w - x) / (w * 0.08))
        const labeled = ((yr % step) + step) % step === 0
        // 隔年标注时游标那一格单独读出当前年份（见循环后），离游标太近的刻度字让开
        const nearCursor = step > 1 && Math.abs(x - cx) < u * 6.5
        if (!blocked(x)) {
          if (labeled && !nearCursor) {
            // 逐年标注时，走到游标底下的那一年放大、染强调色：观众一眼知道「现在是哪年」
            const near = step > 1 ? 0 : 1 - clamp(Math.abs(x - cx) / (per * 0.5))
            text(c, String(yr), x, axisY - u * 1.5, {
              size: u * (1.95 + 0.45 * near),
              weight: 800,
              fam: 'num',
              color: near > 0 ? mixColor('#FFFFFF', acc, near) : '#FFFFFF',
              a: (0.86 + 0.14 * near) * edge
            })
          }
          c.fillStyle = rgba('#FFFFFF', (labeled ? 0.5 : 0.3) * edge)
          c.fillRect(x - u * 0.06, axisY, Math.max(1, u * 0.12), labeled ? u * 1.3 : u * 0.8)
        }
        if (!months) continue
        for (let mo = 1; mo < 12; mo++) {
          const mx = x + (mo / 12) * per
          if (mx < 0 || mx > w) continue
          const me = clamp(Math.min(mx, w - mx) / (w * 0.08))
          c.fillStyle = rgba('#FFFFFF', (mo === 6 ? 0.34 : 0.2) * me)
          c.fillRect(mx - u * 0.04, axisY, Math.max(1, u * 0.08), mo === 6 ? u * 0.8 : u * 0.5)
        }
      }
      if (step > 1) {
        text(c, String(Math.floor(now)), cx, axisY - u * 1.5, { size: u * 2.4, weight: 800, fam: 'num', color: acc })
      }

      // 游标：上端圆点 + 短柄、下端竖线 + 小尖；中间给年份那一行留空，竖线不劈开数字
      c.fillStyle = rgba('#FFFFFF', 0.9)
      c.fillRect(cx - u * 0.1, axisY - u * 3.8, Math.max(1, u * 0.2), u * 0.9)
      c.fillRect(cx - u * 0.1, axisY - u * 0.15, Math.max(1, u * 0.2), u * 1.35)
      dot(c, cx, axisY - u * 3.8, u * 0.42, '#FFFFFF')
      poly(c, [
        [cx - u * 0.9, h],
        [cx, axisY + u * 1.6],
        [cx + u * 0.9, h]
      ])
      c.fillStyle = rgba('#FFFFFF', 0.85)
      c.fill()

      // 当前章节标在轴上
      const markYear = toNum(m.s('mark'), Number.NaN)
      const [cn, enStr] = pair(m.s('chapter'))
      if (Number.isFinite(markYear)) {
        const mx = cx + (markYear - now) * per
        if (mx > -w && mx < w * 2 && !blocked(mx)) {
          // 章节点：轴上一颗强调色圆点 + 轴下一截长刻度；章名写在年份和游标圆点的上面，三者互不相压
          dot(c, mx, axisY, u * 0.36, acc)
          c.fillStyle = rgba(acc, 0.7)
          c.fillRect(mx - u * 0.07, axisY, Math.max(1, u * 0.14), u * 1.9)
          text(c, cn, mx, axisY - u * 5.4, { size: u * 1.75, weight: 700, color: rgba(acc, 0.92), maxW: w * 0.3 })
        }
      }
      m.alpha(1)

      // 章节卡
      if (cardOn) {
        const kc = m.k(0.25, 0.65, E.out4)
        if (kc > 0) {
          m.alpha(kc)
          c.save()
          c.translate((cardRight ? 1 : -1) * (1 - kc) * u * 3, 0)
          fillRR(
            c,
            cardX,
            cardY,
            cardW,
            cardH,
            cardRight ? [u * 1.2, 0, 0, u * 1.2] : [0, u * 1.2, u * 1.2, 0],
            lin(c, cardX, cardY, cardX + cardW, cardY + cardH, ['rgba(26,30,38,0.93)', 'rgba(14,17,23,0.88)'])
          )
          rr(c, cardX + 0.5, cardY + 0.5, cardW - 1, cardH - 1, u * 1.2)
          c.strokeStyle = 'rgba(255,255,255,0.12)'
          c.lineWidth = 1.2
          c.stroke()
          const px = cardX + u * 1.8
          compass(c, px + u * 1.9, cardY + u * 2.9, u * 1.9, acc, '#FFFFFF', m.t)
          pill(c, m.s('chapterNo'), px + u * 4.6, cardY + u * 2.9, {
            size: u * 1.5,
            bg: 'rgba(255,255,255,0.1)',
            color: rgba('#FFFFFF', 0.82),
            r: u * 0.4,
            align: 'left'
          })
          text(c, cn, px, cardY + u * 7.8, { size: u * 3.2, weight: 800, color: '#FFFFFF', align: 'left', maxW: cardW - u * 3.2, ls: u * 0.1 })
          en(c, enStr, px, cardY + u * 10.6, u * 1.35, 'rgba(255,255,255,0.52)', 'left', 1, cardW - u * 3.2)
          text(c, m.s('mark'), px, cardY + u * 13.6, { size: u * 2, weight: 700, fam: 'num', color: rgba(acc, 0.9), align: 'left', italic: true })
          c.restore()
          m.alpha(1)
        }
      }
    }
  }),

  // ── 3. 资金流向球 ──────────────────────────────────────────────────
  motion({
    id: 'fin-flow-globe',
    name: '资金流向球',
    cat: 'finance',
    sec: 9,
    build: 4.4,
    note: '跨境资金 / 能源 / 贸易流向示意：正交投影的经纬球 + 发光弧线箭头 + 脉冲落点。节点写「名称:经度,纬度」（东经和北纬为正），第一个默认是源头。要真实国界地图请改用 MG 场景的 map 组件，这里是示意图',
    params: [
      P.text('title', '标题', '国际资本流向'),
      P.text('titleEn', '英文标题', 'Cross-border Capital Flows'),
      P.text('nodes', '节点（名称:经度,纬度；; 分隔）', '美国:-95,38;泰国:100,15;韩国:127,37;印尼:118,-2;香港:114,22'),
      P.num('source', '源头是第几个', 1, 1, 12, 1),
      P.num('view', '视角经度（±999 = 自动）', 999, -999, 999, 5),
      P.flag('back', '显示背面网格', true),
      ...look({ accent: '#F0B429' })
    ],
    draw(m) {
      const { c, u, w, h } = m
      const pal = palOf(m)
      const acc = m.col('accent', '#F0B429')
      cover(m, pal, m.k(0, 0.5, E.out4))
      head(m, pal)
      const rows = splitItems(m.s('nodes'))
        .map((item) => {
          const i = item.lastIndexOf(':')
          if (i < 0) return null
          const nums = item
            .slice(i + 1)
            .split(/[,，]/)
            .map((s) => toNum(s, Number.NaN))
          if (!Number.isFinite(nums[0]) || !Number.isFinite(nums[1])) return null
          return { name: item.slice(0, i).trim(), lon: nums[0], lat: nums[1] }
        })
        .filter((v): v is { name: string; lon: number; lat: number } => Boolean(v))
      if (rows.length < 2) return
      const src = Math.min(rows.length, Math.max(1, Math.round(m.n('source', 1)))) - 1

      const R = Math.min(w * 0.33, h * 0.4)
      const gx = m.P ? w / 2 : w * 0.64
      const gy = m.P ? h * 0.5 : h * 0.54
      // 经度差折到 ±180：-170 和 170 的中点该是 180 而不是 0
      const wrapDeg = (d: number): number => ((((d + 180) % 360) + 360) % 360) - 180
      const tgts = rows.filter((_, i) => i !== src)
      const meanTgt = tgts.length ? rows[src].lon + wrapDeg(tgts.reduce((a, r) => a + wrapDeg(r.lon - rows[src].lon), 0) / tgts.length) : rows[src].lon
      // 自动视角 = 源头与目标群的中点；填了「视角经度」就听用户的。再加一点极慢漂移（按 m.t，导出可复现）
      const view = m.n('view', 999)
      const lon0 = (Math.abs(view) > 180 ? rows[src].lon + wrapDeg(meanTgt - rows[src].lon) / 2 : view) + Math.sin(m.t * 0.14) * 4
      const lat0 = 18 * (Math.PI / 180)
      const RAD = Math.PI / 180
      /** 正交投影。落到背面的点推到球缘上 —— 那正是它「转到背后」的位置，弧线才不会从球心里冒出来 */
      const proj = (lon: number, lat: number): { x: number; y: number; front: boolean } => {
        const l = (lon - lon0) * RAD
        const p = lat * RAD
        const cosc = Math.sin(p) * Math.sin(lat0) + Math.cos(p) * Math.cos(lat0) * Math.cos(l)
        let x = gx + R * Math.cos(p) * Math.sin(l)
        let y = gy - R * (Math.cos(lat0) * Math.sin(p) - Math.sin(lat0) * Math.cos(p) * Math.cos(l))
        if (cosc <= 0) {
          const dx = x - gx
          const dy = y - gy
          const d = Math.hypot(dx, dy) || 1
          x = gx + (dx / d) * R
          y = gy + (dy / d) * R
        }
        return { x, y, front: cosc > 0 }
      }

      const k0 = m.k(0.3, 0.8, E.out3)
      if (k0 <= 0) return
      m.alpha(k0)
      // 球体：边缘亮一圈、中心压暗。浅色底板下球体也保持深色（夜间地球）——
      // 发光弧线要靠暗底才读得出，用白底色起渐变会变成一颗白到黑的「台球」
      c.fillStyle = radial(c, gx - R * 0.25, gy - R * 0.3, 0, R * 1.25, [rgba(mixColor(PALS.dark.bg[0], acc, 0.14), 0.95), rgba('#05070B', 0.98)])
      circle(c, gx, gy, R)
      c.fill()
      c.globalCompositeOperation = 'lighter'
      c.strokeStyle = rgba(acc, 0.22)
      c.lineWidth = u * 0.3
      circle(c, gx, gy, R)
      c.stroke()
      c.globalCompositeOperation = 'source-over'

      // 经纬网
      const grid = (pts: Pt[], front: boolean[]): void => {
        let run: Pt[] = []
        const flush = (): void => {
          if (run.length > 1) polyline(c, run, 1, rgba(acc, 0.1), u * 0.11)
          run = []
        }
        pts.forEach((p, i) => {
          if (front[i]) run.push(p)
          else {
            flush()
            if (m.b('back', true) && run.length === 0) {
              // 背面只画极淡的一段
              polyline(c, [p, p], 1, rgba(acc, 0.03), u * 0.08)
            }
          }
        })
        flush()
      }
      for (let lon = -180; lon < 180; lon += 20) {
        const pts: Pt[] = []
        const fr: boolean[] = []
        for (let lat = -80; lat <= 80; lat += 5) {
          const q = proj(lon, lat)
          pts.push([q.x, q.y])
          fr.push(q.front)
        }
        grid(pts, fr)
      }
      for (let lat = -60; lat <= 60; lat += 20) {
        const pts: Pt[] = []
        const fr: boolean[] = []
        for (let lon = -180; lon <= 180; lon += 5) {
          const q = proj(lon, lat)
          pts.push([q.x, q.y])
          fr.push(q.front)
        }
        grid(pts, fr)
      }
      m.alpha(1)

      // 流向弧线。两端都在背面就不画；只有一端在背面时压暗（它是「绕到地球另一面去了」）
      const a0 = proj(rows[src].lon, rows[src].lat)
      rows.forEach((node, i) => {
        if (i === src) return
        const b = proj(node.lon, node.lat)
        if (!a0.front && !b.front) return
        const kk = m.k(1.3 + i * 0.42, 1.0, E.io3)
        if (kk <= 0) return
        const dim = a0.front && b.front ? 1 : 0.4
        const mx = (a0.x + b.x) / 2
        const my = (a0.y + b.y) / 2
        const d = Math.hypot(b.x - a0.x, b.y - a0.y)
        const nd = Math.hypot(mx - gx, my - gy) || 1
        const pts = quadPts(a0.x, a0.y, mx + ((mx - gx) / nd) * d * 0.3, my + ((my - gy) / nd) * d * 0.3, b.x, b.y, 36)
        c.globalCompositeOperation = 'lighter'
        m.alpha(kk * 0.32 * dim)
        polyline(c, pts, kk, rgba(acc, 0.9), u * 1.0)
        m.alpha(kk * dim)
        const tip = polyline(c, pts, kk, mixColor(acc, '#FFFFFF', 0.35), u * 0.26)
        c.globalCompositeOperation = 'source-over'
        const prev = pts[Math.max(0, Math.floor(pts.length * kk) - 1)] ?? pts[0]
        if (kk > 0.06) arrowHead(c, tip[0], tip[1], Math.atan2(tip[1] - prev[1], tip[0] - prev[0]), u * 1.4, mixColor(acc, '#FFFFFF', 0.3))
        m.alpha(1)
      })

      // 落点 + 名称（背面的不挂名字，位置是假的）
      const placed: Pt[] = []
      rows.forEach((node, i) => {
        const q = proj(node.lon, node.lat)
        const kk = i === src ? m.k(1.1, 0.5, E.outBack) : m.k(2.1 + i * 0.42, 0.5, E.outBack)
        if (kk <= 0) return
        const pulse = 0.5 + 0.5 * Math.sin(m.t * 2.6 + i)
        m.alpha(kk * (q.front ? 1 : 0.45))
        c.globalCompositeOperation = 'lighter'
        glow(c, q.x, q.y, u * (2.2 + pulse * 1.1), i === src ? '#E0483B' : acc, 0.5)
        c.globalCompositeOperation = 'source-over'
        dot(c, q.x, q.y, u * 0.62 * (0.85 + kk * 0.15), i === src ? '#E0483B' : mixColor(acc, '#FFFFFF', 0.2))
        if (q.front) {
          // 地理上挨着的两个点（比如泰国和香港）投影后标签会叠在一起：往上错开，叠多少错多少
          let ly = q.y - u * 3.4
          for (let guard = 0; guard < rows.length; guard++) {
            const hitIt = placed.find((p) => Math.abs(p[0] - q.x) < u * 9 && Math.abs(p[1] - ly) < u * 3)
            if (!hitIt) break
            ly = hitIt[1] - u * 3.2
          }
          placed.push([q.x, ly])
          if (ly < q.y - u * 4.4) line(c, q.x, q.y - u * 1.2, q.x, ly + u * 1.3, rgba(acc, 0.45), Math.max(1, u * 0.1))
          pill(c, node.name, q.x, ly, {
            size: u * 1.6,
            bg: pal.chip,
            color: pal.ink,
            r: u * 0.45,
            align: 'center',
            a: clamp(kk * 1.4)
          })
        }
        m.alpha(1)
      })

      // 横屏左侧留了一大片：列一张流向清单（源头 → 各目标），顺手把背面的节点也交代清楚
      if (!m.P && gx - R > w * 0.22) {
        const z = zone(m)
        const ls = u * 2.2
        const rowH = ls * 2.5
        let ly = h * 0.3
        const kl = m.k(1.0, 0.6)
        if (kl > 0) {
          m.alpha(kl)
          en(c, 'flow of funds', z.L, ly - rowH * 0.7, ls * 0.56, pal.faint, 'left')
          rows.forEach((node, i) => {
            const ki = clamp(kl * 1.2 * rows.length - i)
            if (ki <= 0) return
            const isSrc = i === src
            const q = proj(node.lon, node.lat)
            m.alpha(kl * ki)
            dot(c, z.L + u * 0.9, ly, u * 0.6, isSrc ? '#E0483B' : rgba(acc, q.front ? 0.9 : 0.35))
            text(c, node.name, z.L + u * 2.6, ly - ls * 0.1, {
              size: ls,
              weight: isSrc ? 800 : 600,
              color: isSrc ? pal.ink : q.front ? pal.sub : pal.faint,
              align: 'left',
              maxW: gx - R - z.L - u * 6
            })
            text(c, isSrc ? '源头' : q.front ? '流入' : '在球背面', z.L + u * 2.6, ly + ls * 0.85, {
              size: ls * 0.52,
              weight: 500,
              color: pal.faint,
              align: 'left',
              maxW: gx - R - z.L - u * 6
            })
            ly += rowH
            m.alpha(kl)
          })
          m.alpha(1)
        }
      }
    }
  }),

  // ── 4. 术语解释卡 ──────────────────────────────────────────────────
  motion({
    id: 'fin-term-card',
    name: '术语解释卡',
    cat: 'finance',
    sec: 4.5,
    build: 2.1,
    note: '讲到专业名词就插一张：黑底 + 上下金箔带 + 中文大字（宽字距、扫光）+ 英文小字。一句话解释可留空。财经时政片里这张卡用得最勤，相当于口头的「先定义再展开」',
    params: [
      P.text('term', '术语', '利差'),
      P.text('termEn', '英文', 'Yield Spread'),
      P.text('mark', '两侧符号', '¥'),
      P.text('note', '一句话解释（可空）', '两种资产之间的收益率差额'),
      ...look({ accent: '#E3C27E' })
    ],
    draw(m) {
      const { c, u, w, h } = m
      const pal = palOf(m)
      const acc = m.col('accent', '#E3C27E')
      cover(m, pal, m.k(0, 0.45, E.out4))
      const cy = h * 0.5
      const term = m.s('term')
      const kBand = m.k(0.1, 0.9, E.out4)
      const kText = m.k(0.6, 0.8, E.out3)
      const kNote = m.k(1.3, 0.6)

      // 上下两条金箔带：从中间往两边铺开的确定性碎屑
      // 金箔带推到 ±0.26h：再近就会压在下面那行解释文案上
      for (const dir of [-1, 1]) {
        const by = cy + dir * h * 0.26
        for (let i = 0; i < 150; i++) {
          const hx = hash(i, dir + 2)
          const hy = hash(i, dir + 9)
          const hs = hash(i, dir + 17)
          const sx = (hx - 0.5) * 2
          if (Math.abs(sx) > kBand * 1.05) continue
          const x = w / 2 + sx * w * 0.52
          const y = by + (hy - 0.5) * h * 0.07 * (0.4 + Math.abs(sx))
          const r = u * (0.08 + hs * 0.34)
          m.alpha(kBand * (0.25 + hs * 0.6) * (1 - Math.abs(sx) * 0.55))
          c.globalCompositeOperation = 'lighter'
          dot(c, x, y, r, mixColor(acc, '#FFF6DC', hs * 0.7))
          c.globalCompositeOperation = 'source-over'
        }
        m.alpha(kBand * 0.5)
        c.fillStyle = lin(c, w * 0.08, 0, w * 0.92, 0, [rgba(acc, 0), rgba(acc, 0.5), rgba(acc, 0)])
        c.fillRect(w * 0.08, by - u * 0.05, w * 0.84 * kBand, Math.max(1, u * 0.1))
        m.alpha(1)
      }

      // 中文大字：扫光金渐变 + 背后一团暖光。
      // 字号先按画幅定（竖屏画宽窄，给大一号），术语长了再整体缩到「字 + 两侧符号」装得进 86% 画宽。
      // 不能交给 text() 的 maxW 去缩：两侧符号是按这里量出来的字宽摆的，字缩了符号会飘在外面
      const mark = m.s('mark')
      const ts0 = m.P ? w * 0.14 : Math.min(w * 0.1, h * 0.17)
      const full0 = measure(c, term, { size: ts0, weight: 800, ls: ts0 * 0.16 }) + (mark ? ts0 * 1.64 : 0)
      const ts = ts0 * clamp((w * 0.86) / Math.max(1, full0), 0.4, 1)
      const tw = measure(c, term, { size: ts, weight: 800, ls: ts * 0.16 })
      m.alpha(kText * 0.45)
      c.globalCompositeOperation = 'lighter'
      glow(c, w / 2, cy, Math.max(tw, ts) * 0.85, acc, 0.26)
      c.globalCompositeOperation = 'source-over'
      m.alpha(kText)
      text(c, term, w / 2, cy, {
        size: ts,
        weight: 800,
        ls: ts * 0.16,
        color: shineFill(c, w / 2 - tw / 2, w / 2 + tw / 2, mixColor(acc, '#8C6A2A', 0.3), '#FFF8E6', m.loop(3.4), 0.2),
        align: 'center',
        a: kText
      })
      en(c, m.s('termEn'), w / 2, cy + ts * 0.78, ts * 0.21, rgba(pal.ink, 0.6), 'center', m.k(0.95, 0.6))

      // 两侧符号
      if (mark) {
        const mx = tw / 2 + ts * 0.62
        for (const dir of [-1, 1]) {
          text(c, mark, w / 2 + dir * mx, cy - ts * 0.06, { size: ts * 0.4, weight: 700, fam: 'num', color: rgba(acc, 0.55 * kText), align: 'center' })
        }
      }
      const note = m.s('note')
      if (note && kNote > 0) {
        text(c, note, w / 2, cy + ts * 1.12, { size: u * 2.3, weight: 500, color: pal.ink, maxW: w * 0.7, a: kNote * 0.82 })
      }
      m.alpha(1)
    }
  }),

  // ── 5. 人物身份卡 ──────────────────────────────────────────────────
  motion({
    id: 'fin-person-card',
    name: '人物身份卡',
    cat: 'finance',
    sec: 5,
    build: 1.9,
    note: '时政片里第一次出现某个人就挂一张：照片位 + 中英文姓名 + 中英文职务 + 国旗色带。压在素材上用，默认不铺满画面',
    params: [
      P.text('name', '姓名', '尼古拉斯·马杜罗'),
      P.text('nameEn', '英文姓名', 'Nicolás Maduro'),
      P.text('role', '职务', '第53任委内瑞拉总统'),
      P.text('roleEn', '英文职务', '53rd President of Venezuela'),
      P.image('photo', '人物照片'),
      P.text('band', '国旗色带（逗号分隔）', '#FFCC00,#00247D,#CF142B'),
      P.pick('place', '位置', 'left', [
        ['left', '左下'],
        ['center', '居中'],
        ['right', '右下']
      ]),
      ...look({ accent: '#D9B470', cover: false })
    ],
    draw(m) {
      const { c, u, w, h } = m
      const pal = palOf(m)
      const acc = m.col('accent', '#D9B470')
      cover(m, pal, m.k(0, 0.45, E.out4))
      const k = m.k(0.1, 0.7, E.out4)
      if (k <= 0) return
      const bands = m
        .s('band')
        .split(/[,，]/)
        .map((s) => s.trim())
        .filter(Boolean)
      const chh = Math.min(u * 17, h * 0.26)
      const ph = chh - u * 2.6
      const pw = ph * 0.82
      const ns = chh * 0.24
      const name = m.s('name')
      const nameEn = m.s('nameEn')
      const role = m.s('role')
      const roleEn = m.s('roleEn')
      // 卡宽跟着字走：量出姓名 / 职务 / 两行英文里最宽的一行，再夹在 [u*40, 半屏] 之间。
      // 定死宽度的话，「尼古拉斯·马杜罗」这种长译名会被截成「尼古拉斯·马…」
      const enW = (s: string, size: number): number => (s ? measure(c, s.toUpperCase(), { size, weight: 600, fam: 'en', ls: size * 0.12 }) : 0)
      const need = Math.max(
        measure(c, name, { size: ns, weight: 800 }),
        measure(c, role, { size: ns * 0.62, weight: 600 }),
        enW(nameEn, ns * 0.4),
        enW(roleEn, ns * 0.34)
      )
      const chrome = u * 1.3 + pw + u * 1.8 + u * 1.8
      const cw = clamp(chrome + need, u * 40, Math.min(w * (m.P ? 0.9 : 0.5), u * 84))
      const place = m.s('place', 'left')
      const x = place === 'center' ? (w - cw) / 2 : place === 'right' ? w * 0.955 - cw : w * 0.045
      const y = m.P ? h * 0.6 : h * 0.72 - chh / 2
      m.alpha(k)
      c.save()
      c.translate(0, (1 - k) * u * 2.4)

      // 卡底 + 国旗色竖带（低透明度，做氛围不抢字）
      if (pal.id === 'dark') glass(c, x, y, cw, chh, u * 1.2, { a: 0.88 })
      else {
        shadow(c, 'rgba(0,0,0,0.3)', chh * 0.14, chh * 0.04)
        fillRR(c, x, y, cw, chh, u * 1.2, '#FBF7F0')
        noShadow(c)
      }
      c.save()
      rr(c, x, y, cw, chh, u * 1.2)
      c.clip()
      bands.forEach((col, i) => {
        c.fillStyle = rgba(col, 0.16)
        c.fillRect(x + (cw / bands.length) * i, y, cw / bands.length + 1, chh)
      })
      // 底部一条实色国旗带
      bands.forEach((col, i) => {
        const bw = (cw / bands.length) * clamp(k * bands.length - i)
        c.fillStyle = col
        c.fillRect(x + (cw / bands.length) * i, y + chh - u * 0.5, bw, u * 0.5)
      })
      c.restore()

      // 照片位
      const px = x + u * 1.3
      photo(c, m.s('photo'), px, y + u * 1.3, pw, ph, u * 0.8, pal.id === 'light' ? 232 : 56)
      strokeRR(c, px + 0.5, y + u * 1.3 + 0.5, pw - 1, ph - 1, u * 0.8, rgba(acc, 0.5), 1.4)

      // 姓名 / 职务（职务和它的英文之间留够缝：中文字面下沿和英文大写的上沿会贴在一起）
      const tx = px + pw + u * 1.8
      const tw = x + cw - tx - u * 1.6
      text(c, name, tx, y + chh * 0.28, { size: ns, weight: 800, color: pal.ink, align: 'left', maxW: tw, a: m.k(0.3, 0.5) })
      en(c, nameEn, tx, y + chh * 0.28 + ns * 0.8, ns * 0.4, rgba(acc, 0.85), 'left', m.k(0.44, 0.5), tw)
      line(c, tx, y + chh * 0.57, tx + tw * 0.35 * clamp(m.k(0.5, 0.5)), y + chh * 0.57, rgba(pal.ink, 0.2), Math.max(1, u * 0.1))
      text(c, role, tx, y + chh * 0.69, { size: ns * 0.62, weight: 600, color: pal.sub, align: 'left', maxW: tw, a: m.k(0.58, 0.5) })
      en(c, roleEn, tx, y + chh * 0.69 + ns * 0.66, ns * 0.34, pal.faint, 'left', m.k(0.68, 0.5), tw)
      c.restore()
      m.alpha(1)
    }
  }),

  // ── 6. 原文引用高亮 ────────────────────────────────────────────────
  motion({
    id: 'fin-quote-doc',
    name: '原文引用高亮',
    cat: 'finance',
    sec: 8,
    build: 3.6,
    note: '「我不是在编，这是原文」：文件纸面略倾斜摆放，关键那行扫出高亮 + 画红框，下面弹出中文译注卡。原文一行一条用 ; 或换行分隔，要高亮的写行号。引用必须写出处',
    params: [
      P.text('doc', '原文（一行一条，; 或换行分隔）', 'Compensation Developments;On January 21, 2026, our board approved the grant of 1 billion performance-based restricted shares;to Mr. Musk, subject to his continued employment with us through the applicable market;capitalization milestone for each tranche and the human colony milestone must be met.'),
      P.num('hit', '高亮第几行', 2, 0, 12, 1),
      P.text('note', '中文译注', '10 亿股限制性股票，按 12 档市值里程碑分批解锁'),
      P.text('noteEn', '英文小注（可空）', 'Performance-based, vesting in 12 tranches'),
      P.text('source', '出处', 'Tesla 2026 Proxy Statement'),
      P.num('tilt', '纸面倾斜（度）', -2.5, -8, 8, 0.5),
      ...look({ accent: '#D93F33', theme: 'light' })
    ],
    draw(m) {
      const { c, u, w, h } = m
      const pal = palOf(m)
      const acc = m.col('accent', '#D93F33')
      cover(m, PALS.dark, m.k(0, 0.45, E.out4))
      const lines = splitItems(m.s('doc')).filter(Boolean)
      if (!lines.length) return
      const hit = Math.round(m.n('hit', 0)) - 1
      const k0 = m.k(0.1, 0.7, E.out4)
      if (k0 <= 0) return

      const pw = Math.min(w * (m.P ? 0.9 : 0.74), u * 128)
      const ph = Math.min(h * 0.64, pw * (m.P ? 1.1 : 0.52))
      const cx = w / 2
      const cy = h * (m.P ? 0.42 : 0.46)
      m.alpha(k0)
      c.save()
      c.translate(cx, cy)
      c.rotate((m.n('tilt', -2.5) * Math.PI) / 180)
      c.scale(0.96 + 0.04 * k0, 0.96 + 0.04 * k0)
      c.translate(-pw / 2, -ph / 2)
      shadow(c, 'rgba(0,0,0,0.45)', ph * 0.1, ph * 0.03)
      fillRR(c, 0, 0, pw, ph, u * 0.6, pal.id === 'light' ? '#FDFBF7' : '#20242E')
      noShadow(c)

      const pad = pw * 0.065
      const textW = pw - pad * 2
      // 原文行太长时**折行**而不是截断加省略号：这是引用，少一个词就不是原文了。
      // 先把每条折成若干视觉行，再按统一行高排；高亮框盖住属于同一条的所有视觉行。
      const fs0 = Math.min((ph / (lines.length + 3.5)) * 0.86, pw * 0.032)
      // 纯西文的行用西文衬线（Georgia）排：中文衬线字体里的 ’ “ ” 是全角的，
      // 「Management’s」会排成「Management’ s」。带中文的行仍用中文衬线
      const famOf = (s: string): Fam => (/[\u3400-\u9fff\uf900-\ufaff]/.test(s) ? 'serif' : 'en')
      type Vis = { s: string; from: number; lead: boolean }
      let fs = fs0
      let rows: Vis[] = []
      for (let guard = 0; guard < 6; guard++) {
        rows = []
        for (let i = 0; i < lines.length; i++) {
          setFont(c, fs * (i === 0 ? 1.18 : 1), i === 0 ? 800 : 400, famOf(lines[i]))
          wrap(c, lines[i], textW).forEach((s, j) => rows.push({ s, from: i, lead: j === 0 }))
        }
        // 折出来的行太多会顶出纸面，缩字号重排
        if ((rows.length + 3.2) * fs * 1.55 <= ph - pad * 1.6 || fs <= fs0 * 0.5) break
        fs *= 0.88
      }
      const lh = fs * 1.55
      // 换一条原文时多留半行：不然标题会贴到正文第一行上
      const gapBefore = fs * 0.55
      const rowY = rows.map((_, i) => i * lh + rows.slice(0, i + 1).filter((r) => r.lead).length * gapBefore)
      const top = pad + fs
      // 高亮那条原文占哪几个视觉行（先算几何，荧光底要垫在字的下面画）
      let hitTop = -1
      let hitRows = 0
      rows.forEach((row, i) => {
        if (row.from !== hit) return
        if (hitTop < 0) hitTop = top + rowY[i]
        hitRows++
      })
      const bx = pad - fs * 0.5
      const by = hitTop - lh * 0.52
      const bw = textW + fs
      const bh = lh * Math.max(1, hitRows) + fs * 0.1

      // 荧光笔：从左往右扫出来，垫在字下面 —— 盖在字上面会把黑字染成土黄、扫光还会把字洗白
      if (hitRows > 0) {
        const kh = m.k(1.6, 0.7, E.io3)
        if (kh > 0) {
          c.save()
          rr(c, bx, by, bw * kh, bh, fs * 0.2)
          c.clip()
          c.fillStyle = rgba('#FFE066', pal.id === 'light' ? 0.55 : 0.3)
          c.fillRect(bx, by, bw, bh)
          c.restore()
          sheen(c, bx, by, bw, bh, m.loop(2.6), fs * 0.2, 'rgba(255,255,255,0.4)', 0.2)
        }
      }

      rows.forEach((row, i) => {
        const ki = m.k(0.5 + row.from * 0.1, 0.45)
        if (ki <= 0) return
        const y = top + rowY[i]
        const isHit = row.from === hit
        text(c, row.s, pad, y, {
          size: fs * (row.from === 0 ? 1.18 : 1),
          weight: row.from === 0 ? 800 : isHit ? 700 : 400,
          fam: famOf(lines[row.from]),
          color: isHit ? (pal.id === 'light' ? '#14161C' : '#F4F6FA') : pal.sub,
          align: 'left',
          maxW: textW,
          a: ki
        })
      })
      // 其余段落用灰条暗示，纸面不空
      const restTop = top + (rowY[rowY.length - 1] ?? 0) + lh + fs * 0.6
      for (let i = 0; restTop + i * fs * 1.5 < ph - pad; i++) {
        const y = restTop + i * fs * 1.5
        const ww = textW * (0.72 + hash(i, 5) * 0.26)
        m.alpha(k0 * 0.5 * m.k(1.0 + i * 0.04, 0.4))
        fillRR(c, pad, y, ww, fs * 0.4, fs * 0.2, rgba(pal.ink, 0.1))
        m.alpha(k0)
      }

      // 红框压在最上面画出来
      if (hitRows > 0) drawRR(c, bx, by, bw, bh, fs * 0.25, m.k(2.2, 0.7, E.io3), acc, Math.max(1.5, u * 0.26))
      c.restore()
      m.alpha(1)

      // 译注卡
      const note = m.s('note')
      if (note) {
        const kn = m.k(2.7, 0.6, E.outBack)
        if (kn > 0) {
          const nw = Math.min(w * (m.P ? 0.86 : 0.56), u * 64)
          const nh = u * (m.s('noteEn') ? 10 : 7.4)
          const nx = (w - nw) / 2
          const ny = h * (m.P ? 0.74 : 0.76) - nh / 2
          m.alpha(kn)
          c.save()
          c.translate(0, (1 - kn) * u * 2)
          shadow(c, 'rgba(0,0,0,0.42)', nh * 0.2, nh * 0.06)
          fillRR(c, nx, ny, nw, nh, u * 1, '#F6EAD4')
          noShadow(c)
          c.fillStyle = acc
          c.fillRect(nx, ny + u * 0.9, u * 0.5, nh - u * 1.8)
          text(c, note, nx + u * 2.2, ny + nh * (m.s('noteEn') ? 0.37 : 0.5), {
            size: Math.min(u * 2.5, nw * 0.045),
            weight: 700,
            color: '#2A2016',
            align: 'left',
            maxW: nw - u * 3.6,
            italic: true
          })
          en(c, m.s('noteEn'), nx + u * 2.2, ny + nh * 0.72, u * 1.3, 'rgba(42,32,22,0.55)', 'left', 1, nw - u * 3.6)
          c.restore()
          m.alpha(1)
        }
      }
      const source = m.s('source')
      if (source) {
        text(c, `出处：${source}`, w * 0.045, h * 0.955, { size: u * 1.7, weight: 500, color: rgba('#FFFFFF', 0.5), align: 'left', maxW: w * 0.6, a: m.k(3, 0.6) })
      }
    }
  }),

  // ── 7. 排行榜表 ────────────────────────────────────────────────────
  motion({
    id: 'fin-rank-table',
    name: '排行榜表',
    cat: 'finance',
    sec: 8,
    build: 3.8,
    note: '估值 / 市值 / 份额排行：名次圆 + 名称 + 数值条 + 数值，指定那一行高亮。可以整张表轻微倾斜（参考片里常这么摆）。数据写 `腾讯:1.87;SpaceX:1.77`，默认按数值从大到小自动排序',
    params: [
      P.text('title', '标题', '科技公司估值排名'),
      P.text('titleEn', '英文标题', 'Tech Companies by Valuation'),
      P.text('data', '数据（名称:数值，; 分隔）', '腾讯:1.87;SpaceX:1.77;特斯拉:1.49;Meta:1.48;美光:1.06;博通:1.05'),
      P.text('unit', '单位', '万亿美元'),
      P.num('hi', '高亮第几名（0 = 不高亮）', 2, 0, 20, 1),
      P.pick('sort', '排序', 'desc', [
        ['desc', '从大到小'],
        ['asc', '从小到大'],
        ['none', '按填写顺序']
      ]),
      P.num('tilt', '倾斜（度）', 0, -8, 8, 0.5),
      P.text('source', '数据来源', ''),
      ...look({ accent: '#E3C27E' })
    ],
    draw(m) {
      const { c, u, h } = m
      const pal = palOf(m)
      const acc = m.col('accent', '#E3C27E')
      cover(m, pal, m.k(0, 0.5, E.out4))
      const top = head(m, pal)
      // 名次是按排好的顺序编的：数据没排好序时自动排，免得第 8 名比第 7 名还大。「高亮第几名」也按排序后的名次算
      const sort = m.s('sort', 'desc')
      const parsed = parseRows(m.s('data'))
      const rows = (sort === 'none' ? parsed : [...parsed].sort((a, b) => (sort === 'asc' ? a.v - b.v : b.v - a.v))).slice(0, 12)
      if (!rows.length) return
      const z = zone(m)
      const hi = Math.round(m.n('hi', 0)) - 1
      const max = Math.max(...rows.map((r) => Math.abs(r.v)), 1e-6)
      const bottom = h * (m.P ? 0.82 : 0.88)
      const rh = Math.min((bottom - top) / rows.length, u * 11)
      const tableH = rh * rows.length
      const y0 = top + Math.max(0, (bottom - top - tableH) / 2)
      const tilt = (m.n('tilt', 0) * Math.PI) / 180

      c.save()
      if (tilt) {
        c.translate(z.cx, y0 + tableH / 2)
        c.transform(1, 0, Math.tan(tilt) * 0.5, 1, 0, 0)
        c.translate(-z.cx, -(y0 + tableH / 2))
      }
      const nameW = Math.min(z.W * 0.3, u * 26)
      const valW = u * 11
      // 名次圆贴着左沿放，名字从圆的右边起 —— 圆心写死偏移的话，行一高圆就会压住名字的头一个字
      const rs = rh * 0.3
      const nameX = z.L + rs * 2 + u * 1.3
      const barX = nameX + nameW + u * 1
      const barW = z.R - valW - barX - u * 1.6
      rows.forEach((row, i) => {
        const k = m.k(0.5 + i * 0.16, 0.6, E.out3)
        if (k <= 0) return
        const y = y0 + i * rh
        const on = i === hi
        m.alpha(k)
        c.save()
        c.translate((1 - k) * u * 2.4, 0)
        if (on) {
          fillRR(c, z.L - u * 0.8, y + rh * 0.06, z.W + u * 1.6, rh * 0.88, u * 0.7, rgba(acc, 0.16))
          strokeRR(c, z.L - u * 0.8, y + rh * 0.06, z.W + u * 1.6, rh * 0.88, u * 0.7, rgba(acc, 0.55), Math.max(1, u * 0.14))
        } else {
          line(c, z.L, y + rh, z.R, y + rh, pal.hair, Math.max(1, u * 0.08))
        }
        const my = y + rh / 2
        dot(c, z.L + rs, my, rs, on ? acc : rgba(pal.ink, 0.12))
        text(c, String(i + 1), z.L + rs, my, { size: rs * 1.1, weight: 800, fam: 'num', color: on ? onColor(acc) : pal.sub })
        text(c, row.label, nameX, my, { size: Math.min(rh * 0.38, u * 2.6), weight: on ? 800 : 600, color: on ? pal.ink : pal.sub, align: 'left', maxW: nameW })
        const kb = m.k(0.8 + i * 0.16, 0.8, E.out3)
        const bw = barW * (Math.abs(row.v) / max) * kb
        fillRR(c, barX, my - rh * 0.17, barW, rh * 0.34, rh * 0.17, pal.id === 'light' ? rgba(pal.ink, 0.06) : rgba('#FFFFFF', 0.06))
        fillRR(c, barX, my - rh * 0.17, bw, rh * 0.34, rh * 0.17, on ? lin(c, barX, 0, barX + barW, 0, [shade(acc, -0.1), mixColor(acc, '#FFFFFF', 0.3)]) : rgba(pal.ink, pal.id === 'light' ? 0.2 : 0.22))
        // kb 很小的时候别写数字：滚到 0.00 看着像「数据是零」，不是「还没滚上来」
        if (kb > 0.03) {
          text(c, fmtNum(row.v * kb, { dec: String(row.v).includes('.') ? 2 : 0, sep: true }), z.R, my, {
            size: Math.min(rh * 0.42, u * 2.8),
            weight: 800,
            fam: 'num',
            color: on ? pal.ink : pal.sub,
            align: 'right',
            maxW: valW
          })
        }
        if (row.note) text(c, row.note, barX + bw + u * 1, my, { size: rh * 0.26, weight: 600, color: pal.faint, align: 'left', maxW: barW - bw, a: kb })
        c.restore()
        m.alpha(1)
      })
      c.restore()

      const unit = m.s('unit')
      const source = m.s('source')
      // 口径和出处贴在表格下沿，不是甩到画面最底 —— 离数据太远观众不会把它们联系起来
      const fy = Math.min(y0 + tableH + u * 3.4, h * (m.P ? 0.87 : 0.95))
      const kf = m.k(1.2, 0.6)
      if (unit) text(c, `单位：${unit}`, z.R, fy, { size: u * 1.75, weight: 500, color: pal.faint, align: 'right', maxW: z.W * 0.4, a: kf })
      if (source) text(c, `数据来源：${source}`, z.L, fy, { size: u * 1.75, weight: 500, color: pal.faint, align: 'left', maxW: z.W * 0.55, a: kf })
    }
  }),

  // ── 8. 因果链 ──────────────────────────────────────────────────────
  motion({
    id: 'fin-causal-chain',
    name: '因果链',
    cat: 'finance',
    sec: 7,
    build: 3.4,
    note: '「战争开始 →→→ 油价涨 →→ 通胀预期 → 美元走强」：一环一张卡，逐级点亮，箭头逐级变短表示传导在衰减。环节用 | 分隔，每环可写「中文/English」；超过 4 环自动折成蛇形两行',
    params: [
      P.text('steps', '环节（| 分隔，可写 中文/English）', '战争开始/War Begins | 油价上涨/Oil Rally | 通胀预期/Inflation | 美元走强/Stronger USD'),
      P.text('note', '结论（可空）', '每一级传导都在衰减，所以最后一环的幅度最小'),
      P.flag('fade', '箭头逐级变短', true),
      ...look({ accent: '#E07A3F' })
    ],
    draw(m) {
      const { c, u, h } = m
      const pal = palOf(m)
      const acc = m.col('accent', '#E07A3F')
      cover(m, pal, m.k(0, 0.5, E.out4))
      const steps = m
        .s('steps')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
      if (!steps.length) return
      const z = zone(m)
      const perRow = m.P ? 2 : steps.length > 4 ? Math.ceil(steps.length / 2) : steps.length
      const rows = Math.ceil(steps.length / perRow)
      const cy = h * 0.48
      const rowH = Math.min(h * 0.22, u * 20)
      const gap = u * 7
      const cw = (z.W - gap * (perRow - 1)) / perRow
      const chh = Math.min(rowH * 0.62, cw * 0.46)
      const fade = m.b('fade', true)
      // 逐级点亮：传导走到哪一环，哪一环最亮；走过的环留一层余温，最后停在结果那一环上
      const arrive = (j: number): number => (j < steps.length ? m.k(0.55 + j * 0.52, 0.45) : 0)
      const heatOf = (j: number): number => arrive(j) * (1 - 0.55 * arrive(j + 1))

      steps.forEach((item, i) => {
        const r = Math.floor(i / perRow)
        const col = r % 2 === 0 ? i % perRow : perRow - 1 - (i % perRow)
        const x = z.L + col * (cw + gap)
        const y = cy + (r - (rows - 1) / 2) * rowH - chh / 2
        const k = m.k(0.4 + i * 0.52, 0.6, E.outBack)
        if (k <= 0) return
        const [cn, enStr] = pair(item)
        m.alpha(k)
        c.save()
        c.translate(x + cw / 2, y + chh / 2)
        c.scale(0.88 + 0.12 * k, 0.88 + 0.12 * k)
        c.translate(-cw / 2, -chh / 2)
        const heat = heatOf(i)
        if (pal.id === 'dark') glass(c, 0, 0, cw, chh, u * 1.1, { a: 0.9, tint: mixColor('#1A1F2B', shade(acc, -0.6), heat) })
        else {
          shadow(c, 'rgba(0,0,0,0.26)', chh * 0.16, chh * 0.04)
          fillRR(c, 0, 0, cw, chh, u * 1.1, mixColor('#FBF7F0', mixColor('#FFFFFF', acc, 0.18), heat))
          noShadow(c)
        }
        strokeRR(c, 0.5, 0.5, cw - 1, chh - 1, u * 1.1, rgba(acc, 0.26 + 0.44 * heat), Math.max(1, u * 0.14))
        const ns = Math.min(chh * 0.34, cw * 0.14)
        bi(m, cn, enStr, cw / 2, chh * (enStr ? 0.42 : 0.5), ns, {
          cn: pal.ink,
          en: rgba(acc, 0.8),
          align: 'center',
          maxW: cw * 0.86
        })
        c.restore()
        m.alpha(1)

        // 箭头：行内向前、换行时往下
        if (i === steps.length - 1) return
        const ka = m.k(0.78 + i * 0.52, 0.5)
        if (ka <= 0) return
        const nCh = fade ? Math.max(1, 3 - Math.floor((i * 3) / Math.max(1, steps.length - 1))) : 2
        const nextRow = Math.floor((i + 1) / perRow) !== r
        m.alpha(ka)
        for (let s = 0; s < nCh; s++) {
          const march = ((m.loop(1.4) + s / nCh) % 1) * 0.3
          const tt = (s + 0.5) / nCh
          const a = 0.35 + 0.65 * clamp(ka * nCh - s)
          if (nextRow) {
            const ax = x + cw / 2
            const ay = y + chh + (rowH - chh) * (tt * 0.8 + march * 0.3) + u * 0.4
            arrowHead(c, ax, ay, Math.PI / 2, u * 1.6, rgba(acc, a))
          } else {
            const dir = r % 2 === 0 ? 1 : -1
            const ax = (dir > 0 ? x + cw : x) + dir * (gap * (tt * 0.78 + march * 0.22) + u * 1)
            arrowHead(c, ax, y + chh / 2, dir > 0 ? 0 : Math.PI, u * 1.7, rgba(acc, a))
          }
        }
        m.alpha(1)
      })

      const note = m.s('note')
      if (note) {
        const kn = m.k(0.5 + steps.length * 0.52, 0.6)
        if (kn > 0) {
          const ny = cy + ((rows - 1) / 2) * rowH + chh / 2 + u * 5
          line(c, z.cx - z.W * 0.12 * kn, ny - u * 2.4, z.cx + z.W * 0.12 * kn, ny - u * 2.4, rgba(acc, 0.5), Math.max(1, u * 0.1))
          text(c, note, z.cx, ny, { size: u * 2.2, weight: 600, color: pal.sub, maxW: z.W * 0.78, a: kn })
        }
      }
    }
  }),

  // ── 9. 桑基分流条 ──────────────────────────────────────────────────
  motion({
    id: 'fin-split-bar',
    name: '桑基分流条',
    cat: 'finance',
    sec: 8,
    build: 3.8,
    note: '「这 100% 是怎么分掉的」：顶部一整条按占比切段，流带往下分叉到各类目卡，再汇到底部的总标题卡。讲到哪一类就亮哪一类、其余压灰。数据写 `央行:20;投资:23;首饰:49;科技:8`',
    params: [
      P.text('title', '标题', '过去五年黄金平均需求'),
      P.text('titleEn', '英文标题', 'Average Gold Demand, 5Y'),
      P.text('data', '数据（类目:占比，; 分隔）', '央行:20;投资:23;首饰:49;科技:8'),
      P.text('dataEn', '类目英文（; 分隔，可空）', 'Central Banks;Investment;Jewellery;Technology'),
      P.num('hi', '高亮第几类（0 = 全亮）', 1, 0, 10, 1),
      P.text('footer', '汇总卡（中文/English）', '贵金属需求/Precious Metal Demand'),
      ...look({ accent: '#E7D08A' })
    ],
    draw(m) {
      const { c, u, w, h } = m
      const pal = palOf(m)
      const acc = m.col('accent', '#E7D08A')
      cover(m, pal, m.k(0, 0.5, E.out4))
      const rows = parseRows(m.s('data')).slice(0, 8)
      if (!rows.length) return
      const ens = splitItems(m.s('dataEn'))
      const z = zone(m)
      const hi = Math.round(m.n('hi', 0)) - 1
      const sum = rows.reduce((a, r) => a + Math.abs(r.v), 0) || 1
      const kTitle = m.k(0.1, 0.5)
      const ts = Math.min(u * 3.2, w * 0.03)
      text(c, m.s('title'), z.cx, h * 0.1, { size: ts, weight: 800, color: mixColor(pal.ink, acc, 0.4), maxW: z.W * 0.8, a: kTitle })
      en(c, m.s('titleEn'), z.cx, h * 0.1 + ts * 0.85, ts * 0.38, pal.faint, 'center', m.k(0.26, 0.5), z.W * 0.8)

      const barY = h * 0.19
      const barH = Math.min(h * 0.11, u * 10)
      const cardY = h * 0.42
      const cardH = Math.min(h * 0.17, u * 15)
      const footY = h * 0.75
      const footH = Math.min(h * 0.13, u * 11)

      // 顶部整条：按占比切段
      const kBar = m.k(0.4, 0.8, E.out3)
      let px = z.L
      const segs = rows.map((row) => {
        const sw = (z.W * Math.abs(row.v)) / sum
        const s = { x: px, w: sw }
        px += sw
        return s
      })
      m.alpha(kBar)
      fillRR(c, z.L, barY, z.W, barH, u * 0.6, pal.id === 'light' ? rgba(pal.ink, 0.07) : 'rgba(255,255,255,0.055)')
      segs.forEach((s, i) => {
        const on = hi < 0 || i === hi
        const sw = s.w * clamp(kBar * 1.4)
        // 没讲到的段也画出来（压灰 + 灰字）：整条读得出「这 100% 是怎么分的」，高亮段才有参照
        const fill = on
          ? lin(c, s.x, barY, s.x + s.w, barY + barH, [mixColor(acc, '#FFFBEC', 0.45), acc])
          : pal.id === 'light'
            ? rgba(pal.ink, 0.1)
            : 'rgba(255,255,255,0.09)'
        fillRR(c, s.x, barY, sw, barH, u * 0.6, fill)
        const label = `${fmtNum((Math.abs(rows[i].v) / sum) * 100 * clamp(kBar * 1.4), { dec: 0 })}%`
        // 段窄就让 text() 缩字号塞进去，而不是直接不写：竖屏下「8%」那段只有 u*7 宽，按条高算阈值会整段没字。
        // 缩到六成还放不下才不写（再缩就成了「2…」）
        const ls = barH * (on ? 0.46 : 0.36)
        if (measure(c, label, { size: ls, weight: 800, fam: 'num' }) * 0.6 <= sw * 0.78) {
          text(c, label, s.x + sw / 2, barY + barH / 2, { size: ls, weight: 800, fam: 'num', color: on ? '#2A2114' : pal.sub, maxW: sw * 0.78 })
        }
      })
      segs.forEach((s, i) => {
        if (i === 0) return
        line(c, s.x, barY, s.x, barY + barH, rgba(pal.bg[1], 0.6), Math.max(1, u * 0.14))
      })
      m.alpha(1)

      // 流带：顶条每段 → 类目卡
      const slot = z.W / rows.length
      const cwCard = slot - u * 1.8
      rows.forEach((_, i) => {
        const k = m.k(1.1 + i * 0.2, 0.75, E.io3)
        if (k <= 0) return
        const on = hi < 0 || i === hi
        const s = segs[i]
        const cx0 = z.L + slot * i + u * 0.9
        const yTo = lerp(barY + barH, cardY, k)
        m.alpha(k * (on ? 0.75 : 0.5))
        ribbon(
          c,
          s.x,
          s.x + s.w,
          barY + barH,
          lerp(s.x, cx0, k),
          lerp(s.x + s.w, cx0 + cwCard, k),
          yTo,
          lin(c, 0, barY, 0, cardY, [rgba(on ? acc : pal.dim, 0.6), rgba(on ? acc : pal.dim, 0.14)])
        )
        m.alpha(1)
      })

      // 类目卡
      rows.forEach((row, i) => {
        const k = m.k(1.5 + i * 0.2, 0.6, E.out3)
        if (k <= 0) return
        const on = hi < 0 || i === hi
        const x = z.L + slot * i + u * 0.9
        // 压灰的类目卡要「暗但读得出」：观众得知道另外几类是什么，才明白高亮的那类占多少
        m.alpha(k * (on ? 1 : 0.6))
        const fill = on ? lin(c, x, cardY, x, cardY + cardH, [mixColor(acc, '#FFFDF4', 0.5), acc]) : pal.id === 'light' ? rgba(pal.ink, 0.07) : 'rgba(255,255,255,0.07)'
        fillRR(c, x, cardY, cwCard, cardH, u * 1, fill)
        strokeRR(c, x + 0.5, cardY + 0.5, cwCard - 1, cardH - 1, u * 1, on ? rgba('#FFFFFF', 0.4) : pal.hair, 1.2)
        const ns = Math.min(cardH * 0.3, cwCard * 0.17)
        bi(m, row.label, ens[i] ?? '', x + cwCard / 2, cardY + cardH * 0.45, ns, {
          cn: on ? '#2A2114' : pal.sub,
          en: on ? 'rgba(42,33,20,0.6)' : pal.faint,
          align: 'center',
          maxW: cwCard * 0.86,
          ls: ns * 0.14
        })
        m.alpha(1)
      })

      // 下半段流带 → 汇总卡
      const [fcn, fen] = pair(m.s('footer'))
      const fw = Math.min(z.W * 0.42, u * 42)
      const fx = z.cx - fw / 2
      rows.forEach((_, i) => {
        const k = m.k(2.3 + i * 0.12, 0.7, E.io3)
        if (k <= 0) return
        const on = hi < 0 || i === hi
        const x = z.L + slot * i + u * 0.9
        const tw = fw / rows.length
        m.alpha(k * (on ? 0.6 : 0.4))
        ribbon(
          c,
          x,
          x + cwCard,
          cardY + cardH,
          lerp(x, fx + tw * i, k),
          lerp(x + cwCard, fx + tw * (i + 1), k),
          lerp(cardY + cardH, footY, k),
          lin(c, 0, cardY, 0, footY, [rgba(on ? acc : pal.dim, 0.5), rgba(on ? acc : pal.dim, 0.1)])
        )
        m.alpha(1)
      })
      const kf = m.k(3.0, 0.7, E.out3)
      if (kf > 0 && fcn) {
        m.alpha(kf)
        fillRR(c, fx, footY, fw, footH, u * 1, lin(c, fx, footY, fx, footY + footH, ['#2A2F3B', '#13161D']))
        strokeRR(c, fx + 0.5, footY + 0.5, fw - 1, footH - 1, u * 1, rgba(acc, 0.55), Math.max(1, u * 0.16))
        const ns = Math.min(footH * 0.4, fw * 0.075)
        const tw2 = measure(c, fcn, { size: ns, weight: 800, ls: ns * 0.2 })
        text(c, fcn, z.cx, footY + footH * 0.42, {
          size: ns,
          weight: 800,
          ls: ns * 0.2,
          color: shineFill(c, z.cx - tw2 / 2, z.cx + tw2 / 2, mixColor(acc, '#8E7540', 0.35), '#FFF8E6', m.loop(3.2), 0.2),
          maxW: fw * 0.86
        })
        en(c, fen, z.cx, footY + footH * 0.74, ns * 0.36, 'rgba(255,255,255,0.45)', 'center', 1, fw * 0.86)
        m.alpha(1)
      }
    }
  }),

  // ── 10. 左右对比数字 ───────────────────────────────────────────────
  motion({
    id: 'fin-dual-stat',
    name: '左右对比数字',
    cat: 'finance',
    sec: 6,
    build: 2.8,
    note: '两个数摆在左右两侧、中间留空给人物（参考片里常这么拍）：大数字滚动 + 中英标签 + 小注，中间一条分隔线和 VS 徽标。中间留白比例可调，压在实拍上时把它调大；竖屏自动改成上下两组（此时留白参数不起作用）',
    params: [
      P.text('leftValue', '左侧数字', '$750亿'),
      P.text('leftLabel', '左侧标签（中文/English）', '融资成本/Cost of Capital'),
      P.text('leftNote', '左侧小注', '年化 4.2%'),
      P.text('rightValue', '右侧数字', '$250亿'),
      P.text('rightLabel', '右侧标签（中文/English）', '可转债/Convertible Notes'),
      P.text('rightNote', '右侧小注', '年化 1.1%'),
      P.text('mid', '中间徽标', 'VS'),
      P.num('keep', '中间留白（占画宽）', 0.26, 0, 0.6, 0.02),
      ...look({ accent: '#E3C27E' })
    ],
    draw(m) {
      const { c, u, h } = m
      const pal = palOf(m)
      const acc = m.col('accent', '#E3C27E')
      cover(m, pal, m.k(0, 0.5, E.out4))
      const z = zone(m)
      const keep = clamp(m.n('keep', 0.26), 0, 0.6)
      // 竖屏改成上下两组：左右并排的话每组只有 1/3 屏宽，大数字缩得跟正文一样大，「对比」就没了
      const stack = m.P
      const half = stack ? z.W : (z.W * (1 - keep)) / 2
      const cy = h * (stack ? 0.46 : 0.5)
      // 大数字的字号上限按「$750亿」这种带中文单位的短串定：CJK 单位字比数字高一截，
      // 字号再大，上面的英文标签和下面的小注就会贴上去
      const vs = stack ? Math.min(z.W * 0.2, h * 0.1) : Math.min(half * 0.24, h * 0.13)
      // 竖屏两组离中线的距离：一组（标签 + 数字 + 小注）高约 2 个 vs，中间再给徽标留出一圈空
      const gapY = vs * 1.65

      const sideDraw = (dir: -1 | 1, value: string, label: string, note: string, delay: number): void => {
        const k = m.k(delay, 0.7, E.out3)
        if (k <= 0) return
        const cxs = stack ? z.cx : dir < 0 ? z.L + half / 2 : z.R - half / 2
        const cys = stack ? cy + dir * gapY : cy
        const [cn, enStr] = pair(label)
        m.alpha(k)
        c.save()
        if (stack) c.translate(0, dir * (1 - k) * u * 3)
        else c.translate(dir * (1 - k) * u * 3, 0)
        // 标签离大数字留出和小注差不多的缝：数字字体的「亿」几乎顶满字身，挨太近英文那行会贴在数字头上
        bi(m, cn, enStr, cxs, cys - vs * 0.84, Math.min(vs * 0.26, half * 0.12), {
          cn: pal.sub,
          en: rgba(acc, 0.72),
          align: 'center',
          maxW: half * 0.92
        })
        const kv = m.k(delay + 0.25, 1.1, E.out4)
        text(c, roll(value, kv), cxs, cys + vs * 0.18, {
          size: vs,
          weight: 800,
          fam: 'num',
          color: mixColor(pal.ink, acc, 0.22),
          maxW: half * 0.96,
          shadow: pal.id === 'dark' ? rgba(acc, 0.3) : undefined,
          blur: u * 1.4
        })
        if (note) {
          const kn = m.k(delay + 0.5, 0.5)
          pill(c, note, cxs, cys + vs * 1.0, { size: vs * 0.2, bg: rgba(acc, 0.16), color: mixColor(pal.ink, acc, 0.3), align: 'center', r: vs * 0.12, a: kn })
        }
        c.restore()
        m.alpha(1)
      }
      sideDraw(-1, m.s('leftValue'), m.s('leftLabel'), m.s('leftNote'), 0.3)
      sideDraw(1, m.s('rightValue'), m.s('rightLabel'), m.s('rightNote'), 0.55)

      // 中间分隔线 + 徽标（竖屏是一条横线，压在上下两组之间那条缝的正中）
      const km = m.k(0.9, 0.6, E.out3)
      if (km > 0) {
        const mid = m.s('mid')
        // 竖屏：上组小注的下沿 ≈ cy - gapY + vs*1.18，下组标签的上沿 ≈ cy + gapY - vs*0.97，取两者中点
        const by = stack ? cy + vs * 0.1 : cy + vs * 0.18
        m.alpha(km * 0.7)
        if (stack) {
          const gapW = z.W * 0.56
          c.fillStyle = lin(c, z.cx - gapW / 2, 0, z.cx + gapW / 2, 0, [rgba(acc, 0), rgba(acc, 0.5), rgba(acc, 0)])
          c.fillRect(z.cx - (gapW / 2) * km, by - u * 0.07, gapW * km, Math.max(1, u * 0.14))
        } else {
          const gapH = vs * 1.9
          c.fillStyle = lin(c, 0, cy - gapH / 2, 0, cy + gapH / 2, [rgba(acc, 0), rgba(acc, 0.5), rgba(acc, 0)])
          c.fillRect(z.cx - u * 0.07, cy - (gapH / 2) * km, Math.max(1, u * 0.14), gapH * km)
        }
        m.alpha(km)
        if (mid) {
          // 横屏时徽标和两侧大数字的中线对齐（大数字画在 cy + vs*0.18），读起来是「A 对 B」一行；竖屏时落在两组之间
          const r = vs * 0.3
          dot(c, z.cx, by, r, pal.id === 'light' ? '#FFFFFF' : '#161A22')
          c.strokeStyle = rgba(acc, 0.6)
          c.lineWidth = Math.max(1, u * 0.16)
          circle(c, z.cx, by, r)
          c.stroke()
          text(c, mid, z.cx, by, { size: r * 0.72, weight: 800, fam: 'en', color: mixColor(pal.ink, acc, 0.35), ls: r * 0.06, maxW: r * 1.5 })
        }
        m.alpha(1)
      }
    }
  })
]
