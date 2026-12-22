/**
 * 参考片包装（rv-）：从 18 条参考片（vlog / 访谈播客 / MKBHD 评测 / 教程 / 历史访谈）逐帧拆出来的包装元件。
 * 每个元件什么时候上、挂多久写在 note 里，和 apps/desktop 的 cutLanguageSkill.ts（refvid-motions）是同一份口径；
 * 数据见 参考/视频风格/视频参考分析/切镜分析报告.md。画法与代码自写。
 * 尺寸按 m.u（短边 1%）算，横竖屏都能用；参数名避开外层通用控制（x / y / scale / color …）；随机一律用 hash（逐帧确定）。
 */
import type { MotionAssetDef } from '../motion'
import { E, HALO, P, TAU, clamp, fillRR, hash, lerp, measure, motion, polyline, rgba, scribbleRing, spring, text, zone, type C, type M, type Pt } from './kit'

const WHITE = '#FFFFFF'
const INK = '#14161C'

const SZ = (def = 100): ReturnType<typeof P.num> => P.num('sz', '字号', def, 40, 240, 5, '%')
const PX = (def: number): ReturnType<typeof P.num> => P.num('px', '横向位置', def, 0.04, 0.96, 0.01)
const PY = (def: number): ReturnType<typeof P.num> => P.num('py', '纵向位置', def, 0.04, 0.96, 0.01)
const kSz = (m: M): number => clamp(m.n('sz', 100) / 100, 0.3, 3)
const posX = (m: M, def: number): number => m.w * clamp(m.n('px', def), 0.02, 0.98)
const posY = (m: M, def: number): number => m.h * clamp(m.n('py', def), 0.02, 0.98)
/** 竖屏把压底的东西挪到字幕区上方（> 0.8 是平台文案区） */
const lowY = (m: M, py: number): number => (m.P && py > 0.78 ? 0.74 : py)

// ── 小形状 ───────────────────────────────────────────────────────────

function rrPath(c: C, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  c.moveTo(x + rr, y)
  c.arcTo(x + w, y, x + w, y + h, rr)
  c.arcTo(x + w, y + h, x, y + h, rr)
  c.arcTo(x, y + h, x, y, rr)
  c.arcTo(x, y, x + w, y, rr)
  c.closePath()
}

/** 心形路径（中心 cx, cy，宽 s，尖朝下）：只加路径，不填 */
function heartPath(c: C, cx: number, cy: number, s: number): void {
  const w = s
  const h = s * 0.92
  const x = cx
  const y = cy - h / 2
  c.moveTo(x, y + h * 0.3)
  c.bezierCurveTo(x, y, x - w / 2, y, x - w / 2, y + h * 0.3)
  c.bezierCurveTo(x - w / 2, y + h * 0.6, x, y + h * 0.78, x, y + h)
  c.bezierCurveTo(x, y + h * 0.78, x + w / 2, y + h * 0.6, x + w / 2, y + h * 0.3)
  c.bezierCurveTo(x + w / 2, y, x, y, x, y + h * 0.3)
  c.closePath()
}

/** 四角闪光（内凹的四角星） */
function star4(c: C, x: number, y: number, r: number, color: string, a = 1): void {
  if (r <= 0 || a <= 0.01) return
  c.save()
  c.globalAlpha *= clamp(a)
  c.fillStyle = color
  c.beginPath()
  c.moveTo(x, y - r)
  c.quadraticCurveTo(x, y, x + r, y)
  c.quadraticCurveTo(x, y, x, y + r)
  c.quadraticCurveTo(x, y, x - r, y)
  c.quadraticCurveTo(x, y, x, y - r)
  c.fill()
  c.restore()
}

/** 手绘方框的点列（四边轻微起伏，收笔略过起点） */
function wobbleRect(x: number, y: number, w: number, h: number, amp: number, seed: number): Pt[] {
  const corners: Pt[] = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
    [x + w * 0.06, y - amp * 0.6]
  ]
  const pts: Pt[] = []
  for (let i = 0; i < corners.length - 1; i++) {
    const a = corners[i] as Pt
    const b = corners[i + 1] as Pt
    const n = 12
    for (let k = 0; k < n; k++) {
      const t = k / n
      const j = (hash(i * 31 + k, seed) - 0.5) * amp
      const horizontal = i % 2 === 0
      pts.push([lerp(a[0], b[0], t) + (horizontal ? 0 : j), lerp(a[1], b[1], t) + (horizontal ? j : 0)])
    }
  }
  pts.push(corners[corners.length - 1] as Pt)
  return pts
}

/** 二次曲线的点列（bend > 0 往左手边弯） */
function curvePts(a: Pt, b: Pt, bend: number, n = 28): Pt[] {
  const mx = (a[0] + b[0]) / 2
  const my = (a[1] + b[1]) / 2
  const cx = mx - (b[1] - a[1]) * bend
  const cy = my + (b[0] - a[0]) * bend
  const out: Pt[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const u = 1 - t
    out.push([u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1]])
  }
  return out
}

function arrowHead(c: C, tip: Pt, from: Pt, size: number, color: string, lw: number): void {
  const ang = Math.atan2(tip[1] - from[1], tip[0] - from[0])
  c.save()
  c.strokeStyle = color
  c.lineWidth = lw
  c.lineCap = 'round'
  c.beginPath()
  for (const s of [-1, 1]) {
    c.moveTo(tip[0], tip[1])
    c.lineTo(tip[0] - Math.cos(ang + s * 0.5) * size, tip[1] - Math.sin(ang + s * 0.5) * size)
  }
  c.stroke()
  c.restore()
}

/** 千分位（dec 位小数） */
function fmt(v: number, dec: number): string {
  const s = Math.abs(v).toFixed(dec)
  const [i, f] = s.split('.')
  const int = (i ?? '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${v < 0 ? '-' : ''}${f ? `${int}.${f}` : int}`
}

/** 「a|b;c|d」→ [[a, b], [c, d]]（不用 kit 的 parseList：它把 | 也当条目分隔符） */
function groups(s: string): string[][] {
  return s
    .split(/[;；\n]+/)
    .map((g) => g.split('|').map((x) => x.trim()).filter(Boolean))
    .filter((g) => g.length)
}

/** 多组按停留时间轮换：当前组、上一组、过渡进度 0..1 */
function cycle(T: number, n: number, gap: number, start: number, fade: number): { idx: number; prev: number; f: number } {
  if (n <= 1) return { idx: 0, prev: 0, f: 1 }
  const idx = clamp(Math.floor((T - start) / gap), 0, n - 1)
  const f = idx === 0 ? 1 : E.io2(clamp((T - start - idx * gap) / fade))
  return { idx, prev: Math.max(0, idx - 1), f }
}

export const REFVID: MotionAssetDef[] = [
  // ── 字幕 / 标题 ──
  motion({
    id: 'rv-vlog-caption',
    name: 'vlog 小写旁白字幕',
    cat: 'refvid',
    sec: 4,
    build: 0.2,
    exit: 0.15,
    note:
      '无台词 B-roll 段的第一人称旁白小字：白色细体、无底板、轻投影，底部居中，一句一条（可带 emoji / 括号吐槽）。和切点同帧出现或晚 0.4–0.7 s，一条挂 3–6 s、可以跨几个镜头；' +
      '对镜头说话的段落别用它（参考：日本 / 巴厘岛 / 医学生 / 韩国料理 vlog）',
    params: [
      P.text('line', '旁白（/ 分两行）', 'grabbing some food before the flight'),
      P.pick('face', '字体', 'sans', [
        ['sans', '细体无衬线'],
        ['round', '圆体'],
        ['serif', '衬线'],
        ['hand', '手写']
      ]),
      SZ(),
      PY(0.9),
      P.color('ink', '字色', WHITE)
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const face = m.s('face', 'sans')
      const fam = face === 'round' ? 'round' : face === 'serif' ? 'en' : face === 'hand' ? 'hand' : 'sans'
      const fs = u * (m.P ? 3.3 : 2.9) * kSz(m)
      const lines = m
        .s('line')
        .split(/\s+\/\s+|\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 2)
      if (!lines.length) return
      const k = m.k(0, 0.16, E.out2)
      const y0 = m.h * lowY(m, clamp(m.n('py', 0.9), 0.05, 0.96))
      const lh = fs * 1.38
      lines.forEach((s, i) => {
        text(c, s, z.cx, y0 - (lines.length - 1 - i) * lh, {
          size: fs,
          weight: face === 'sans' ? 400 : 500,
          fam,
          color: m.col('ink', WHITE),
          shadow: 'rgba(0,0,0,0.62)',
          blur: fs * 0.35,
          a: k,
          maxW: z.W
        })
      })
    }
  }),
  motion({
    id: 'rv-day-card',
    name: 'day N 章节字卡',
    cat: 'refvid',
    sec: 3.3,
    build: 0.75,
    note:
      '新的一天 / 新章节的居中字卡：白色粗体「day 1」+ 一行小字副标题，淡入微放大。接在淡入（黑场）后面，空放 2–3 s 再让人开口；一天一次、全片只用这一种' +
      '（参考：日本 vlog「day 1 / in tokyo」、巴厘岛「Day One / 当天行程」）',
    params: [
      P.text('title', '标题', 'day 1'),
      P.text('sub', '副标题', 'in tokyo'),
      P.pick('look', '样式', 'round', [
        ['round', '圆润粗体 + 等宽副标'],
        ['heavy', '超粗无衬线 + 手写副标'],
        ['serif', '斜体衬线']
      ]),
      SZ(),
      PY(0.5),
      P.color('ink', '字色', WHITE)
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const look = m.s('look', 'round')
      const ink = m.col('ink', WHITE)
      const k = m.k(0, 0.55, E.out3)
      if (k <= 0) return
      const y = posY(m, 0.5)
      const s = lerp(0.94, 1, k)
      const big = u * (look === 'heavy' ? 11 : look === 'serif' ? 8.5 : 8) * kSz(m)
      c.save()
      c.translate(z.cx, y)
      c.scale(s, s)
      if (look === 'serif') text(c, m.s('title'), 0, 0, { size: big, weight: 400, fam: 'en', italic: true, color: ink, shadow: HALO, blur: big * 0.25, a: k, maxW: z.W })
      else text(c, m.s('title'), 0, 0, { size: big, weight: look === 'heavy' ? 900 : 800, fam: look === 'heavy' ? 'sans' : 'round', color: ink, shadow: HALO, blur: big * 0.22, a: k, maxW: z.W })
      const sub = m.s('sub').trim()
      if (sub) {
        const ks = m.k(0.22, 0.5, E.out3)
        const fs = big * (look === 'heavy' ? 0.3 : 0.26)
        text(c, sub, 0, big * 0.8, {
          size: fs,
          weight: 500,
          fam: look === 'heavy' ? 'hand' : look === 'serif' ? 'en' : 'mono',
          italic: look === 'serif',
          color: ink,
          shadow: HALO,
          blur: fs * 0.4,
          a: ks,
          maxW: z.W,
          ls: look === 'round' ? fs * 0.08 : 0
        })
      }
      c.restore()
    }
  }),
  motion({
    id: 'rv-chapter-italic',
    name: '章节斜体衬线标题',
    cat: 'refvid',
    sec: 4,
    build: 1.6,
    note:
      '换地点 / 换时段的第一个空镜上，居中一行白色斜体衬线（「back home」「Lunch with Aēsop」），无底板，慢慢淡入、字距收拢；可加一行「/ 副标 /」小字。' +
      '亮场景晚约 2 s 出现（delay），暗场景随切点出现，停 3–7 s（参考：在家剪片的舒适一天）',
    params: [P.text('title', '标题', 'back home'), P.text('sub', '副标（可空）', ''), P.num('delay', '出现延迟', 0.3, 0, 4, 0.1, '秒', 'anim'), SZ(), PY(0.5), P.color('ink', '字色', WHITE)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const d = clamp(m.n('delay', 0.3), 0, 5)
      const k = m.k(d, 0.8, E.io2)
      if (k <= 0) return
      const fs = u * (m.P ? 7 : 6.2) * kSz(m)
      const y = posY(m, 0.5)
      const ink = m.col('ink', WHITE)
      text(c, m.s('title'), z.cx, y, { size: fs, weight: 400, fam: 'en', italic: true, color: ink, shadow: 'rgba(0,0,0,0.45)', blur: fs * 0.3, a: k, ls: lerp(fs * 0.12, fs * 0.02, k), maxW: z.W })
      const sub = m.s('sub').trim()
      if (sub) text(c, sub, z.cx, y + fs * 0.92, { size: fs * 0.34, weight: 400, fam: 'en', italic: true, color: ink, shadow: 'rgba(0,0,0,0.45)', blur: fs * 0.2, a: m.k(d + 0.35, 0.6, E.io2), ls: fs * 0.04, maxW: z.W })
    }
  }),
  motion({
    id: 'rv-typewriter-title',
    name: '打字机标题',
    cat: 'refvid',
    sec: 7,
    build: 2.6,
    note:
      '片头标题逐字打出，白色小写衬线（日记感）或等宽字（「japan diaries loading...」那种加载感），带闪烁光标，无底板。压在冷开场的高光碎片上，跨好几个镜头不重置' +
      '（参考：忙碌一天 vlog「a day in my life vlog」、日本 vlog 片头）',
    params: [
      P.text('line', '标题', 'a day in my life vlog'),
      P.pick('face', '字体', 'serif', [
        ['serif', '衬线（日记感）'],
        ['mono', '等宽（加载感）']
      ]),
      P.num('cps', '打字速度', 10, 2, 30, 1, '字/秒', 'anim'),
      P.flag('caret', '光标闪烁', true),
      SZ(),
      PY(0.5),
      P.color('ink', '字色', WHITE)
    ],
    draw(m) {
      const { c, u, T } = m
      const z = zone(m)
      const s = m.s('line')
      const chars = Array.from(s)
      if (!chars.length) return
      const mono = m.s('face', 'serif') === 'mono'
      const fs = u * (m.P ? 5.2 : 4.6) * kSz(m)
      const cps = clamp(m.n('cps', 10), 2, 40)
      const n = Math.min(chars.length, Math.max(0, Math.floor((T - 0.15) * cps)))
      const ink = m.col('ink', WHITE)
      const o = { size: fs, weight: mono ? 500 : 400, fam: mono ? ('mono' as const) : ('en' as const), color: ink, shadow: 'rgba(0,0,0,0.45)', blur: fs * 0.3 }
      const full = measure(c, s, o)
      const sc = full > z.W ? z.W / full : 1
      c.save()
      c.translate(z.cx, posY(m, 0.5))
      c.scale(sc, sc)
      const x0 = -full / 2
      const shown = chars.slice(0, n).join('')
      const ws = shown ? text(c, shown, x0, 0, { ...o, align: 'left' }) : 0
      if (m.b('caret', true) && (n < chars.length || m.loop(0.9) < 0.55)) {
        c.fillStyle = ink
        c.fillRect(x0 + ws + fs * 0.06, -fs * 0.5, Math.max(1, fs * 0.07), fs)
      }
      c.restore()
    }
  }),
  motion({
    id: 'rv-step-title',
    name: 'STEP 手写步骤标题',
    cat: 'refvid',
    sec: 5,
    build: 0.7,
    note:
      '教程 / 清单的步骤标题：黄色马克笔手写体，小字「STEP #3:」+ 一两行大写大字，带四角闪光，下方居中弹出。说出这一步的关键词时上，最好和句首跳切同一帧；没有过渡段的口播用它当翻页，2–7 s' +
      '（参考：创作者讲剪辑思路的教程）',
    params: [P.text('step', '小字', 'STEP #3:'), P.text('title', '标题（| 分行）', 'LAYER IN|MUSIC'), P.flag('spark', '闪光点', true), SZ(), PY(0.8), P.accent('#FFD23F', '字色')],
    draw(m) {
      const { c, u, T } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFD23F')
      const lines = m
        .s('title')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3)
      const step = m.s('step').trim()
      if (!lines.length && !step) return
      const fs = u * (m.P ? 6 : 5.4) * kSz(m)
      const ss = fs * 0.42
      const pop = Math.max(0, spring(T, 13, 0.42))
      if (pop <= 0.01) return
      const totalH = (step ? ss * 1.4 : 0) + lines.length * fs * 1.02
      const yMid = m.h * lowY(m, clamp(m.n('py', 0.8), 0.05, 0.95))
      const sc = lerp(0.6, 1, Math.min(pop, 1.25))
      c.save()
      c.translate(z.cx, yMid)
      c.rotate(-0.03)
      c.scale(sc, sc)
      let y = -totalH / 2
      const o = { fam: 'hand' as const, weight: 700, color: acc, shadow: 'rgba(0,0,0,0.55)', blur: fs * 0.18, maxW: z.W }
      if (step) {
        text(c, step, 0, y + ss * 0.5, { ...o, size: ss })
        y += ss * 1.4
      }
      let widest = 0
      lines.forEach((s, i) => {
        const w = text(c, s, 0, y + fs * 0.5 + i * fs * 1.02, { ...o, size: fs })
        widest = Math.max(widest, w)
      })
      if (m.b('spark', true)) {
        const tw = (i: number): number => 0.75 + 0.25 * Math.sin(m.loop(1.1) * TAU + i * 2)
        star4(c, widest / 2 + fs * 0.35, -totalH / 2 + fs * 0.25, fs * 0.3 * tw(0), acc)
        star4(c, widest / 2 + fs * 0.75, -totalH / 2 + fs * 0.7, fs * 0.16 * tw(1), acc)
        star4(c, -widest / 2 - fs * 0.4, totalH / 2 - fs * 0.2, fs * 0.2 * tw(2), acc)
      }
      c.restore()
    }
  }),

  // ── 人名 / 地名 / 日期 ──
  motion({
    id: 'rv-name-tag',
    name: '@账号人名条（逐字打出）',
    cat: 'refvid',
    sec: 5,
    build: 0.8,
    note:
      '人第一次露脸 / 被点名时的白色粗斜体「@账号」，左下角逐字打出约 0.5 s，停留时慢慢往左漂；无底板、轻投影，3.5–7 s，第二次出场不再挂' +
      '（参考：纽约 vlog 里介绍朋友那句话说完后 0.4 s 出）',
    params: [
      P.text('handle', '账号 / 名字', '@my_friend'),
      P.text('sub', '第二行（可空）', ''),
      P.pick('side', '位置', 'left', [
        ['left', '左下'],
        ['right', '右下']
      ]),
      SZ(),
      P.color('ink', '字色', WHITE)
    ],
    draw(m) {
      const { c, u, T, t, D } = m
      const z = zone(m)
      const s = m.s('handle').trim()
      if (!s) return
      const chars = Array.from(s)
      const fs = u * (m.P ? 4.2 : 3.8) * kSz(m)
      const right = m.s('side', 'left') === 'right'
      const ink = m.col('ink', WHITE)
      const o = { size: fs, weight: 800, fam: 'sans' as const, italic: true, color: ink, shadow: 'rgba(0,0,0,0.5)', blur: fs * 0.3, oy: fs * 0.05 }
      const full = measure(c, s, o)
      const drift = -m.w * 0.035 * clamp(t / Math.max(0.5, D))
      const x0 = (right ? z.R - full : z.L + u * 0.5) + drift
      const y = m.P ? z.low : m.h * 0.86
      const n = Math.ceil(clamp(T / 0.5) * chars.length)
      const shown = chars.slice(0, n).join('')
      if (shown) text(c, shown, x0, y, { ...o, align: 'left' })
      const sub = m.s('sub').trim()
      if (sub) text(c, sub, x0 + fs * 0.08, y + fs * 1.1, { size: fs * 0.55, weight: 500, fam: 'sans', color: ink, shadow: 'rgba(0,0,0,0.5)', blur: fs * 0.25, align: 'left', a: m.k(0.55, 0.3, E.out2) })
    }
  }),
  motion({
    id: 'rv-guest-lower',
    name: '访谈名条（无底板三行）',
    cat: 'refvid',
    sec: 8,
    build: 1,
    note:
      '访谈 / 证言人第一次出镜的名条：白色粗体姓名 + 细体职位 + 细体「@ 机构」，左下角左对齐、无底板，随镜头淡入，挂满这一镜（约 8 s），之后再出镜不挂。' +
      '正片嘉宾已经由主持人口播介绍、念到谁切到谁时可以不加（参考：AI 研究员圆桌、科技公司 CEO 访谈）',
    params: [P.text('name', '姓名', 'Alex Morgan'), P.text('role', '职位', 'Co-Head Technology'), P.text('org', '机构', '@ Demo Labs'), P.flag('rule', '姓名下加细线', false), SZ(), P.accent('#FFFFFF', '细线色')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const ks = kSz(m)
      const nf = u * (m.P ? 4.2 : 3.6) * ks
      const sf = u * (m.P ? 2.8 : 2.4) * ks
      const x = z.L
      let y = m.P ? z.low : m.h * 0.78
      const rows: Array<{ s: string; size: number; weight: number; delay: number }> = [
        { s: m.s('name').trim(), size: nf, weight: 800, delay: 0 },
        { s: m.s('role').trim(), size: sf, weight: 400, delay: 0.15 },
        { s: m.s('org').trim(), size: sf, weight: 400, delay: 0.27 }
      ]
      rows.forEach((row, i) => {
        if (!row.s) return
        const k = m.k(row.delay, 0.45, E.out3)
        const dx = (1 - k) * -u * 3
        const w = text(c, row.s, x + dx, y, { size: row.size, weight: row.weight, fam: 'sans', align: 'left', color: i ? 'rgba(255,255,255,0.9)' : WHITE, shadow: 'rgba(0,0,0,0.55)', blur: row.size * 0.3, a: k, maxW: z.W * 0.7 })
        if (i === 0 && m.b('rule', false)) fillRR(c, x + dx, y + nf * 0.62, w * m.k(0.2, 0.5, E.out3), Math.max(1, u * 0.22), 0, rgba(m.col('accent', WHITE), 0.85 * k))
        y += i === 0 ? nf * 0.95 + (m.b('rule', false) ? u * 0.6 : 0) : sf * 1.3
      })
    }
  }),
  motion({
    id: 'rv-place-card',
    name: '地名卡（城市 + 店名 + 地址）',
    cat: 'refvid',
    sec: 4.5,
    build: 0.9,
    note:
      '到一个新地方的第一个外景 / 门头镜头：顶部居中三层白字，小字城市「Jongno, Seoul」、大号粗体店名、一行极小地址，无底板，依次淡入，3.3–4.8 s。' +
      '店门口有醒目真招牌时不用加；之后切内景再出「一家……」的描述句（参考：韩国料理 vlog、巴厘岛 vlog）',
    params: [P.text('city', '城市 / 区域', 'Jongno, Seoul'), P.text('name', '店名', 'H Lounge'), P.text('addr', '地址（可空）', '12, Jahamun-ro 7-gil, Jongno-gu'), SZ(), PY(0.16), P.color('ink', '字色', WHITE)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const ks = kSz(m)
      const ink = m.col('ink', WHITE)
      const cf = u * 2.3 * ks
      const nf = u * (m.P ? 6.4 : 5.8) * ks
      const af = u * 1.8 * ks
      let y = posY(m, 0.16)
      const city = m.s('city').trim()
      if (city) {
        text(c, city, z.cx, y, { size: cf, weight: 500, fam: 'sans', color: ink, shadow: HALO, blur: cf * 0.4, a: m.k(0, 0.35, E.out2), ls: cf * 0.12, maxW: z.W })
        y += cf * 0.7 + nf * 0.6
      }
      const k = m.k(0.15, 0.4, E.out3)
      text(c, m.s('name'), z.cx, y + (1 - k) * u * 1.2, { size: nf, weight: 800, fam: 'sans', color: ink, shadow: HALO, blur: nf * 0.25, a: k, maxW: z.W })
      const addr = m.s('addr').trim()
      if (addr) text(c, addr, z.cx, y + nf * 0.62 + af * 0.8, { size: af, weight: 400, fam: 'sans', color: ink, shadow: HALO, blur: af * 0.5, a: 0.88 * m.k(0.35, 0.35, E.out2), maxW: z.W })
    }
  }),
  motion({
    id: 'rv-date-pill',
    name: '日期标签（圆角条 + 心形贴纸）',
    cat: 'refvid',
    sec: 6,
    build: 1.3,
    note:
      '新一天第一个镜头的日期标签：青色圆角条里白色等宽字「November 13」逐字打出，右下角弹出白底粉心的对话框贴纸。挂 5–7 s、跨 2–4 个切点不消失，先于当天第一句字幕；' +
      '夜班 / 清晨这类「几点」比「哪天」重要的段落改写时间「06:15」（参考：医学生 vlog）',
    params: [P.text('label', '日期 / 时间', 'November 13'), P.flag('heart', '心形贴纸', true), SZ(), PX(0.5), PY(0.5), P.accent('#4A8C9C', '底色'), P.color('ink', '字色', WHITE)],
    draw(m) {
      const { c, u, T } = m
      const label = m.s('label').trim()
      if (!label) return
      const chars = Array.from(label)
      const fs = u * (m.P ? 3.6 : 3.2) * kSz(m)
      const tw = measure(c, label, { size: fs, weight: 600, fam: 'mono' })
      const padX = fs * 0.75
      const bw = tw + padX * 2
      const bh = fs * 1.75
      const cx = posX(m, 0.5)
      const cy = posY(m, 0.5)
      const kb = m.k(0.12, 0.38, E.out3)
      if (kb <= 0) return
      const curW = lerp(bh, bw, kb)
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.25)'
      c.shadowBlur = u * 1.2
      fillRR(c, cx - curW / 2, cy - bh / 2, curW, bh, bh * 0.32, rgba(m.col('accent', '#4A8C9C'), 0.92))
      c.restore()
      const n = Math.floor(clamp((T - 0.22) / 0.55) * chars.length + 1e-4)
      const shown = chars.slice(0, n).join('')
      if (shown) text(c, shown, cx - bw / 2 + padX, cy + fs * 0.04, { size: fs, weight: 600, fam: 'mono', align: 'left', color: m.col('ink', WHITE) })
      if (!m.b('heart', true)) return
      const kh = Math.max(0, spring(T - 0.85, 14, 0.45))
      if (kh <= 0.01) return
      const hs = bh * 1.05 * kh
      c.save()
      c.translate(cx + bw / 2 - bh * 0.12, cy + bh * 0.45)
      c.rotate(0.12)
      c.shadowColor = 'rgba(0,0,0,0.22)'
      c.shadowBlur = u
      fillRR(c, -hs * 0.5, -hs * 0.42, hs, hs * 0.84, hs * 0.22, WHITE)
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.beginPath()
      c.moveTo(-hs * 0.2, hs * 0.38)
      c.lineTo(-hs * 0.36, hs * 0.62)
      c.lineTo(-hs * 0.02, hs * 0.4)
      c.closePath()
      c.fillStyle = WHITE
      c.fill()
      c.beginPath()
      heartPath(c, 0, 0, hs * 0.52)
      c.fillStyle = '#FF6FA5'
      c.fill()
      c.restore()
    }
  }),

  // ── 评测 / 数字 ──
  motion({
    id: 'rv-spec-callout',
    name: '规格对比卡（旧值 → 新值）',
    cat: 'refvid',
    sec: 9,
    build: 0.8,
    note:
      '评测念规格时贴在产品旁的白色小圆角卡（像系统通知）：粗体标题 + 两行「型号: 数值」；多组用 ; 隔开会按停留时间叠化换组（先旧值，念到新值时换）。' +
      '第一个数字念出前约 0.5 s 淡入，可以跨一刀，回到真人前约 1 s 退场；构图时把产品放一边、卡片放另一边（参考：小米 18 评测里电池 7500 → 8500 mAh 那段）',
    params: [
      P.text('title', '标题', 'Battery'),
      P.text('items', '各组（; 分组，| 分行）', '17 Pro: 6300 mAh|17 Pro Max: 7500 mAh;18 Pro: 7000 mAh|18 Pro Max: 8500 mAh'),
      P.num('gap', '每组停留', 3.5, 0.8, 10, 0.1, '秒', 'anim'),
      P.pick('theme', '卡片', 'light', [
        ['light', '白卡黑字'],
        ['dark', '深卡白字']
      ]),
      SZ(),
      PX(0.22),
      PY(0.52)
    ],
    draw(m) {
      const { c, u, T } = m
      const list = groups(m.s('items'))
      const title = m.s('title').trim()
      if (!list.length && !title) return
      const dark = m.s('theme', 'light') === 'dark'
      const fg = dark ? WHITE : INK
      const tf = u * (m.P ? 3 : 2.6) * kSz(m)
      const lf = tf * 0.88
      const pad = tf * 0.75
      const lineW = (s: string): number => measure(c, s, { size: lf, weight: 500, fam: 'sans' })
      let inner = title ? measure(c, title, { size: tf, weight: 800, fam: 'sans' }) : 0
      let rows = 0
      for (const g of list) {
        rows = Math.max(rows, g.length)
        for (const s of g) inner = Math.max(inner, lineW(s))
      }
      const bw = inner + pad * 2
      const bh = pad * 2 + (title ? tf * 1.25 : 0) + rows * lf * 1.32
      const cx = posX(m, 0.22)
      const cy = posY(m, 0.52)
      const x0 = clamp(cx - bw / 2, m.w * 0.03, m.w * 0.97 - bw)
      const y0 = cy - bh / 2
      const k = m.k(0, 0.45, E.out3)
      if (k <= 0) return
      c.save()
      c.globalAlpha *= k
      c.translate(0, (1 - k) * u * 1.5)
      c.shadowColor = 'rgba(0,0,0,0.28)'
      c.shadowBlur = u * 1.6
      c.shadowOffsetY = u * 0.3
      fillRR(c, x0, y0, bw, bh, tf * 0.55, dark ? 'rgba(20,22,28,0.9)' : 'rgba(255,255,255,0.96)')
      c.restore()
      let y = y0 + pad
      if (title) {
        text(c, title, x0 + pad, y + tf * 0.5, { size: tf, weight: 800, fam: 'sans', align: 'left', color: fg, a: k })
        y += tf * 1.25
      }
      const { idx, prev, f } = cycle(T, list.length, clamp(m.n('gap', 3.5), 0.5, 20), 0.5, 0.3)
      const drawGroup = (g: string[] | undefined, a: number): void => {
        if (!g || a <= 0.01) return
        g.forEach((s, i) => text(c, s, x0 + pad, y + lf * 0.55 + i * lf * 1.32, { size: lf, weight: 500, fam: 'sans', align: 'left', color: fg, a: a * k }))
      }
      if (f < 1) drawGroup(list[prev], 1 - f)
      drawGroup(list[idx], f)
    }
  }),
  motion({
    id: 'rv-price-compare',
    name: '新旧价格对比（红字机型 + 黑字价格）',
    cat: 'refvid',
    sec: 9,
    build: 0.5,
    note:
      '评测讲涨价 / 对比时的价签：两行粗斜体压缩字，机型名红色、数值黑色（「S25: $799 128GB / S26: $899 256GB」），默认垫半透明白底（背景是浅色墙时可以去掉底），右上角。' +
      '说出机型名后约 0.3 s、价格前约 0.5 s 擦入；多组用 ; 隔开，换机型时换组，每组 5–9 s（参考：三星 S26 Ultra 评测）',
    params: [
      P.text('items', '各组（; 分组，| 分行，「机型: 数值」）', 'S25: $799 128GB|S26: $899 256GB;S25+: $999 256GB|S26+: $1099 256GB'),
      P.num('gap', '每组停留', 4, 1, 12, 0.1, '秒', 'anim'),
      P.pick('plate', '底', 'light', [
        ['light', '半透明白底'],
        ['none', '无底（只适合压在浅色墙上）'],
        ['dark', '半透明黑底']
      ]),
      SZ(),
      PX(0.94),
      PY(0.16),
      P.accent('#E5322D', '机型色'),
      P.color('ink', '数值色', INK)
    ],
    draw(m) {
      const { c, u, T } = m
      const list = groups(m.s('items'))
      if (!list.length) return
      const plate = m.s('plate', 'none')
      const ink = plate === 'dark' ? WHITE : m.col('ink', INK)
      const acc = m.col('accent', '#E5322D')
      const fs = u * (m.P ? 4.4 : 4) * kSz(m)
      const o = { size: fs, weight: 900, fam: 'cond' as const, italic: true }
      const xr = posX(m, 0.94)
      const ytop = posY(m, 0.16)
      const { idx, prev, f } = cycle(T, list.length, clamp(m.n('gap', 4), 0.8, 20), 0.2, 0.35)
      const drawGroup = (g: string[] | undefined, reveal: number, alpha: number): void => {
        if (!g || reveal <= 0.01 || alpha <= 0.01) return
        const parsed = g.map((line) => {
          const i = line.search(/[:：]/)
          return i > 0 ? { a: `${line.slice(0, i).trim()}:`, b: line.slice(i + 1).trim() } : { a: '', b: line.trim() }
        })
        const widths = parsed.map((p) => measure(c, p.b, o) + (p.a ? measure(c, p.a, o) + fs * 0.3 : 0))
        const bw = Math.max(...widths) + fs * 0.6
        const bh = parsed.length * fs * 1.12 + fs * 0.4
        c.save()
        c.globalAlpha *= alpha
        c.beginPath()
        c.rect(xr - bw * reveal - fs * 0.2, ytop - fs * 0.4, bw * reveal + fs * 0.4, bh + fs * 0.4)
        c.clip()
        if (plate !== 'none') fillRR(c, xr - bw, ytop - fs * 0.2, bw + fs * 0.2, bh, fs * 0.2, plate === 'dark' ? 'rgba(10,12,16,0.62)' : 'rgba(255,255,255,0.82)')
        parsed.forEach((p, i) => {
          const y = ytop + fs * 0.45 + i * fs * 1.12
          const wb = text(c, p.b, xr, y, { ...o, align: 'right', color: ink })
          if (p.a) text(c, p.a, xr - wb - fs * 0.3, y, { ...o, align: 'right', color: acc })
        })
        c.restore()
      }
      const kIn = m.k(0.2, 0.3, E.out3)
      if (f < 1) drawGroup(list[prev], 1, 1 - f)
      drawGroup(list[idx], idx === 0 ? kIn : E.out3(f), idx === 0 ? 1 : f)
    }
  }),
  motion({
    id: 'rv-counter-tag',
    name: '数字滚动标签（白卡 + 红下划线）',
    cat: 'refvid',
    sec: 3.5,
    build: 1.2,
    exit: 0.25,
    exitMode: 'self',
    note:
      '说出金额 / 数量时左上角弹出白色圆角卡，黑色等宽数字从起始值滚到目标值（约 0.8 s），数字下一道细红线，最后向左擦除出画；3–4 s，紧接切镜' +
      '（参考：访谈播客里的口播植入「$50,000」）',
    params: [
      P.text('label', '上方小字（可空）', ''),
      P.num('from', '起始值', 38198, -1e9, 1e9, 1),
      P.num('to', '目标值', 50000, -1e9, 1e9, 1),
      P.text('prefix', '前缀', '$'),
      P.text('suffix', '后缀', ''),
      P.num('dec', '小数位', 0, 0, 3, 1),
      SZ(),
      PX(0.08),
      PY(0.24),
      P.accent('#E5322D', '下划线')
    ],
    draw(m) {
      const { c, u, X } = m
      const fs = u * (m.P ? 5.4 : 4.8) * kSz(m)
      const from = m.n('from', 38198)
      const to = m.n('to', 50000)
      const dec = Math.round(clamp(m.n('dec', 0), 0, 3))
      const pre = m.s('prefix', '$')
      const suf = m.s('suffix', '')
      const val = lerp(from, to, m.k(0.1, 0.8, E.out3))
      const s = `${pre}${fmt(val, dec)}${suf}`
      const widest = `${pre}${fmt(Math.max(Math.abs(from), Math.abs(to)), dec)}${suf}`
      const o = { size: fs, weight: 700, fam: 'mono' as const }
      const tw = measure(c, widest, o)
      const label = m.s('label').trim()
      const lf = fs * 0.36
      const padX = fs * 0.55
      const padY = fs * 0.42
      const bw = tw + padX * 2
      const bh = fs + padY * 2 + fs * 0.2 + (label ? lf * 1.5 : 0)
      const x0 = clamp(posX(m, 0.08), m.w * 0.02, m.w * 0.98 - bw)
      const y0 = posY(m, 0.24) - bh / 2
      const kIn = m.k(0, 0.25, E.out3)
      const wipe = 1 - E.io2(clamp(X))
      if (kIn <= 0 || wipe <= 0.01) return
      c.save()
      c.globalAlpha *= kIn
      c.beginPath()
      c.rect(x0 - u, y0 - u * 2, (bw + u * 2) * wipe, bh + u * 4)
      c.clip()
      c.shadowColor = 'rgba(0,0,0,0.3)'
      c.shadowBlur = u * 1.4
      fillRR(c, x0, y0, bw, bh, fs * 0.22, '#FFFFFF')
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      let y = y0 + padY
      if (label) {
        text(c, label, x0 + padX, y + lf * 0.5, { size: lf, weight: 600, fam: 'sans', align: 'left', color: '#5A5F6A' })
        y += lf * 1.5
      }
      const w = text(c, s, x0 + padX, y + fs * 0.5, { ...o, align: 'left', color: '#111111' })
      fillRR(c, x0 + padX, y + fs * 1.02, w, Math.max(1.5, fs * 0.07), 0, m.col('accent', '#E5322D'))
      c.restore()
    }
  }),
  motion({
    id: 'rv-brand-tag',
    name: '品牌标签角标（白底黑粗斜体）',
    cat: 'refvid',
    sec: 6,
    build: 0.5,
    note:
      '同构图 A/B 对比（屏幕像素微距、同一台秤）分不出是谁时，角落一块白色直角底板 + 黑色粗斜体压缩大写「XIAOMI PRIVACY DISPLAY」。品牌第一镜切入后 ≤0.5 s 擦入，' +
      '段内跨 3–4 刀常驻，段尾前约 0.5 s 退场；两个品牌之间空约 1 s，不同框交接。外观一眼能分就别加（参考：小米 18 vs 三星防窥屏评测）',
    params: [
      P.text('label', '标签', 'XIAOMI PRIVACY DISPLAY'),
      P.pick('corner', '位置', 'br', [
        ['br', '右下'],
        ['bl', '左下'],
        ['tr', '右上'],
        ['tl', '左上']
      ]),
      SZ(),
      P.accent('#FFFFFF', '底板色'),
      P.color('ink', '字色', '#111111')
    ],
    draw(m) {
      const { c, u } = m
      const label = m.s('label').trim().toUpperCase()
      if (!label) return
      const corner = m.s('corner', 'br')
      const fs = u * (m.P ? 3 : 2.7) * kSz(m)
      const o = { size: fs, weight: 900, fam: 'cond' as const, italic: true }
      const tw = Math.min(measure(c, label, o), m.w * 0.8)
      const padX = fs * 0.6
      const bw = tw + padX * 2
      const bh = fs * 1.55
      const right = corner === 'br' || corner === 'tr'
      const top = corner === 'tr' || corner === 'tl'
      const mx = m.w * 0.035
      const x0 = right ? m.w - mx - bw : mx
      const y0 = top ? m.h * (m.P ? 0.13 : 0.06) : m.h * (m.P ? 0.74 : 0.9) - bh
      const k = m.k(0, 0.3, E.out3)
      if (k <= 0) return
      c.save()
      c.beginPath()
      if (right) c.rect(x0 + bw * (1 - k), y0 - u, bw * k + u, bh + u * 2)
      else c.rect(x0 - u, y0 - u, bw * k + u, bh + u * 2)
      c.clip()
      fillRR(c, x0, y0, bw, bh, 0, m.col('accent', WHITE))
      text(c, label, x0 + bw / 2, y0 + bh / 2 + fs * 0.03, { ...o, color: m.col('ink', '#111111'), a: m.k(0.1, 0.2, E.out2), maxW: m.w * 0.8 })
      c.restore()
    }
  }),
  motion({
    id: 'rv-ad-badge',
    name: '赞助 AD 角标 + 广告进度条',
    cat: 'refvid',
    sec: 60,
    build: 0.4,
    note:
      '口播植入 / 赞助段的明示：角落白色粗体半透明「AD」（无底板）+ 画面最底边一条亮绿细线从左往右长，告诉观众广告还剩多少。从赞助产品第一次出现起，到购买信息说完止，' +
      '片段拉多长、进度条就走多长；在「感谢观看」之前收干净（参考：Fold 8 / S26 Ultra 评测的赞助段）',
    params: [
      P.text('label', '角标', 'AD'),
      P.flag('bar', '底部进度条', true),
      P.num('op', '角标不透明度', 0.85, 0.2, 1, 0.05),
      P.pick('corner', '角标位置', 'bl', [
        ['bl', '左下'],
        ['tl', '左上'],
        ['tr', '右上']
      ]),
      SZ(),
      P.accent('#2BD96B', '进度条色')
    ],
    draw(m) {
      const { c, w, h, u, t, D } = m
      const k = m.k(0, 0.4, E.out2)
      if (k <= 0) return
      const label = m.s('label', 'AD').trim()
      const corner = m.s('corner', 'bl')
      const fs = u * (m.P ? 5.6 : 5.2) * kSz(m)
      if (label) {
        const right = corner === 'tr'
        const x = right ? w * 0.965 : w * 0.035
        const y = corner === 'bl' ? h * (m.P ? 0.74 : 0.9) : h * (m.P ? 0.14 : 0.1)
        text(c, label, x, y, { size: fs, weight: 900, fam: 'sans', align: right ? 'right' : 'left', color: WHITE, a: k * clamp(m.n('op', 0.85), 0.1, 1), shadow: 'rgba(0,0,0,0.3)', blur: fs * 0.25 })
      }
      if (m.b('bar', true)) {
        const prog = clamp(t / Math.max(0.5, D - 0.3))
        const bh = Math.max(3, u * 0.46)
        c.save()
        c.globalAlpha *= k
        c.fillStyle = m.col('accent', '#2BD96B')
        c.fillRect(0, h - bh, w * prog, bh)
        c.restore()
      }
    }
  }),
  motion({
    id: 'rv-cta-url',
    name: '网址 CTA（两段滑合成一行）',
    cat: 'refvid',
    sec: 4,
    build: 0.9,
    note:
      '口播念网址那一刻，画面下方居中：「域名」「/路径」两段白色粗体从左上、右下错开的位置滑进来拼成一行，停到镜头结束 / 进黑场（3–8 s）。一段植入只在最后一句号召时用一次' +
      '（参考：访谈播客结尾的口播植入「域名/路径」）',
    params: [P.text('a', '域名', 'example.com'), P.text('b', '路径', '/podcast'), SZ(), PY(0.82), P.color('ink', '字色', WHITE)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const a = m.s('a').trim()
      const b = m.s('b').trim()
      if (!a && !b) return
      const fs = u * (m.P ? 4.6 : 4) * kSz(m)
      const o = { size: fs, weight: 700, fam: 'round' as const, align: 'left' as CanvasTextAlign, color: m.col('ink', WHITE), shadow: 'rgba(0,0,0,0.5)', blur: fs * 0.3 }
      const wa = a ? measure(c, a, o) : 0
      const wb = b ? measure(c, b, o) : 0
      const total = wa + wb
      const sc = total > z.W ? z.W / total : 1
      const ka = m.k(0.05, 0.55, E.out3)
      const kb = m.k(0.15, 0.55, E.out3)
      c.save()
      c.translate(z.cx, m.h * lowY(m, clamp(m.n('py', 0.82), 0.05, 0.95)))
      c.scale(sc, sc)
      const x0 = -total / 2
      if (a) text(c, a, x0 - (1 - ka) * fs * 2.2, -(1 - ka) * fs * 0.9, { ...o, a: ka })
      if (b) text(c, b, x0 + wa + (1 - kb) * fs * 2.2, (1 - kb) * fs * 0.9, { ...o, a: kb })
      c.restore()
    }
  }),

  // ── 史料 / 批注 ──
  motion({
    id: 'rv-source-card',
    name: '史料卡 / 资料出处小字',
    cat: 'refvid',
    sec: 10,
    build: 0.6,
    note:
      '讲历史、引资料时的标注，两种：side = 人物旁的侧边史料卡（细衬线说明 2–4 行 + 右下角极小出处），说出人名 / 事件名时 0.5 s 淡入、停 9–11 s，人不出画；' +
      'credit = 全屏史料图左下角的「名称 – 年代. 一句说明.」小字。统一用这一套字，别加底板花边（参考：西班牙征服帝国的历史访谈）',
    params: [
      P.pick('mode', '样式', 'side', [
        ['side', '侧边史料卡（人物旁）'],
        ['credit', '全屏图出处小字（左下）']
      ]),
      P.text('head', '标题行', 'Moctezuma II (1466–1520)'),
      P.text('lines', '说明（| 分行）', '在位 1502–1520|阿兹特克最高统治者|与科尔特斯初次会面'),
      P.text('source', '出处', 'Florentine Codex, Book XII'),
      P.flag('shade', '垫一层淡暗底', true),
      SZ(),
      PX(0.8),
      P.color('ink', '字色', '#F2EEE6')
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const ink = m.col('ink', '#F2EEE6')
      const head = m.s('head').trim()
      const lines = m
        .s('lines')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4)
      const source = m.s('source').trim()
      const k = m.k(0, 0.5, E.io2)
      if (k <= 0) return
      const ks = kSz(m)
      if (m.s('mode', 'side') === 'credit') {
        const fs = u * (m.P ? 2.3 : 1.9) * ks
        const parts = [head, lines.join('. ')].filter(Boolean)
        const y = m.h * (m.P ? 0.74 : 0.9)
        parts.forEach((s, i) => text(c, s, z.L, y - (parts.length - 1 - i) * fs * 1.35, { size: fs, weight: i ? 400 : 600, fam: 'serif', align: 'left', color: ink, shadow: 'rgba(0,0,0,0.6)', blur: fs * 0.4, a: k, maxW: z.W * 0.7 }))
        if (source) text(c, source, z.R, y, { size: fs * 0.8, weight: 400, fam: 'serif', italic: true, align: 'right', color: ink, shadow: 'rgba(0,0,0,0.6)', blur: fs * 0.4, a: k * 0.8, maxW: z.W * 0.4 })
        return
      }
      const hf = u * (m.P ? 3 : 2.5) * ks
      const lf = hf * 0.8
      const sf = hf * 0.6
      const cw = m.P ? z.W * 0.8 : m.w * 0.27
      const cx = m.P ? z.cx : posX(m, 0.8)
      const rows = (head ? 1 : 0) + lines.length
      const ch = hf * 1.2 + lines.length * lf * 1.4 + (source ? sf * 2.4 : 0) + u * 2
      const y0 = m.P ? m.h * 0.62 - ch / 2 : m.h * 0.5 - ch / 2
      if (!rows) return
      if (m.b('shade', true)) {
        c.save()
        c.globalAlpha *= k
        fillRR(c, cx - cw / 2 - u * 1.5, y0 - u * 1.5, cw + u * 3, ch + u * 3, u, 'rgba(8,8,10,0.42)')
        c.restore()
      }
      let y = y0 + hf * 0.6
      if (head) {
        text(c, head, cx, y, { size: hf, weight: 600, fam: 'serif', color: ink, a: k, maxW: cw })
        fillRR(c, cx - cw * 0.3, y + hf * 0.72, cw * 0.6, Math.max(1, u * 0.12), 0, rgba(ink, 0.5 * k))
        y += hf * 1.2 + lf * 0.3
      }
      for (const s of lines) {
        text(c, s, cx, y + lf * 0.4, { size: lf, weight: 400, fam: 'serif', color: ink, a: k * 0.92, maxW: cw })
        y += lf * 1.4
      }
      if (source) text(c, source, cx + cw / 2, y + sf * 1.2, { size: sf, weight: 400, fam: 'serif', italic: true, align: 'right', color: ink, a: k * 0.72, maxW: cw })
    }
  }),
  motion({
    id: 'rv-hand-note',
    name: '手写批注 + 箭头 + 手绘框',
    cat: 'refvid',
    sec: 6,
    build: 1.3,
    note:
      '黄色马克笔手写批注：先手绘一个框 / 圈 / 下划线标出画面里的东西，再画一支弯箭头，最后弹出手写标签（「WARM」「COOL」、没说出口的心里话）。' +
      '框的位置和大小用 bx / by / bw / bh（画面比例）调，标签用 lx / ly；对比两样东西就放两个（参考：创作者讲剪辑思路的调色对比、旧片批注）',
    params: [
      P.text('note', '批注文字', 'WARM'),
      P.pick('shape', '圈法', 'box', [
        ['box', '手绘方框'],
        ['circle', '手绘圈'],
        ['under', '下划线'],
        ['none', '只要箭头']
      ]),
      P.flag('arrow', '画箭头', true),
      P.num('bx', '框·左', 0.6, 0, 1, 0.01),
      P.num('by', '框·上', 0.2, 0, 1, 0.01),
      P.num('bw', '框·宽', 0.3, 0.02, 1, 0.01),
      P.num('bh', '框·高', 0.32, 0.02, 1, 0.01),
      P.num('lx', '标签·横', 0.7, 0, 1, 0.01),
      P.num('ly', '标签·纵', 0.7, 0, 1, 0.01),
      SZ(),
      P.accent('#FFD23F', '笔色')
    ],
    draw(m) {
      const { c, w, h, u } = m
      const acc = m.col('accent', '#FFD23F')
      const bx = w * clamp(m.n('bx', 0.6))
      const by = h * clamp(m.n('by', 0.2))
      const bw = w * clamp(m.n('bw', 0.3), 0.01, 1)
      const bh = h * clamp(m.n('bh', 0.32), 0.01, 1)
      const lx = w * clamp(m.n('lx', 0.7))
      const ly = h * clamp(m.n('ly', 0.7))
      const lw = Math.max(2, u * 0.55)
      const shape = m.s('shape', 'box')
      const k1 = m.k(0.05, 0.5, E.io2)
      c.save()
      c.lineCap = 'round'
      c.lineJoin = 'round'
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u * 0.6
      if (shape === 'box') polyline(c, wobbleRect(bx, by, bw, bh, u * 0.7, 7), k1, acc, lw, true)
      else if (shape === 'circle') scribbleRing(c, bx + bw / 2, by + bh / 2, bw * 0.56, bh * 0.58, k1, acc, lw, 3)
      else if (shape === 'under') polyline(c, curvePts([bx, by + bh + u], [bx + bw, by + bh + u * 0.4], 0.04, 16), k1, acc, lw, true)
      const inside = lx > bx && lx < bx + bw && ly > by && ly < by + bh
      if (m.b('arrow', true) && !inside) {
        const k2 = m.k(0.45, 0.4, E.io2)
        if (k2 > 0) {
          const tx = clamp(lx, bx + u * 2, bx + bw - u * 2)
          const ty = clamp(ly, by + u * 2, by + bh - u * 2)
          const dx = tx - lx
          const dy = ty - ly
          const len = Math.hypot(dx, dy) || 1
          const fs = u * 4.6 * kSz(m)
          const start: Pt = [lx + (dx / len) * fs * 0.9, ly + (dy / len) * fs * 0.75]
          const end: Pt = [tx - (dx / len) * u * 2.2, ty - (dy / len) * u * 2.2]
          const pts = curvePts(start, end, 0.18)
          const tip = polyline(c, pts, k2, acc, lw, true)
          if (k2 > 0.92) arrowHead(c, tip, pts[Math.max(0, Math.floor((pts.length - 1) * k2) - 3)] as Pt, u * 2.2, acc, lw)
        }
      }
      c.restore()
      const note = m.s('note').trim()
      if (!note) return
      const k3 = m.k(0.7, 0.35, E.outBack)
      if (k3 <= 0) return
      const fs = u * 4.6 * kSz(m)
      c.save()
      c.translate(lx, ly)
      c.rotate(-0.04)
      c.scale(Math.max(0.01, k3), Math.max(0.01, k3))
      text(c, note, 0, 0, { size: fs, weight: 700, fam: 'hand', color: acc, shadow: 'rgba(0,0,0,0.5)', blur: fs * 0.2, maxW: w * 0.5 })
      c.restore()
    }
  }),

  // ── 片头 / 片尾 / 画面框 ──
  motion({
    id: 'rv-neon-sting',
    name: '霓虹折线片头 sting',
    cat: 'refvid',
    sec: 1.9,
    build: 1.2,
    exit: 0.4,
    note:
      '评测冷开场之后的品牌片头：黑底上一条红色霓虹折线一笔画出（开头闪两下）、白色细线平行四边形、左侧竖排小字，1.6–1.9 s，结尾整体淡出露出正片。' +
      '放在冷开场最后一句（玩笑 / 格言）说完之后，sting 结束 0.3 s 内开口（参考：Fold 8 / 小米 18 评测）',
    params: [P.text('label', '竖排小字', 'REVIEW · 2026'), P.flag('bg', '黑底', true), P.accent('#FF2A3D', '霓虹色')],
    draw(m) {
      const { c, w, h, u, T, S } = m
      const acc = m.col('accent', '#FF2A3D')
      if (m.b('bg', true)) {
        c.fillStyle = '#050507'
        c.fillRect(0, 0, w, h)
      }
      const cx = w / 2
      const cy = h / 2
      const R = S * (m.P ? 0.9 : 1.15)
      const pts: Pt[] = (
        [
          [-0.42, 0.16],
          [-0.18, -0.2],
          [0.02, 0.12],
          [0.2, -0.24],
          [0.42, 0.04]
        ] as Pt[]
      ).map(([x, y]) => [cx + x * R, cy + y * R * 0.75])
      const k = m.k(0.05, 0.55, E.io3)
      const flick = T < 0.36 ? (hash(Math.floor(T * 30), 3) > 0.35 ? 1 : 0.3) : 1
      c.save()
      c.lineCap = 'round'
      c.lineJoin = 'round'
      c.globalAlpha *= flick
      c.shadowColor = acc
      c.shadowBlur = u * 4
      polyline(c, pts, k, rgba(acc, 0.35), u * 3.2)
      c.shadowBlur = u * 2
      polyline(c, pts, k, acc, u * 1.4)
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      polyline(c, pts, k, '#FFD9DD', u * 0.45)
      c.restore()
      const kf = m.k(0.35, 0.45, E.out3)
      if (kf > 0) {
        const frame: Pt[] = (
          [
            [0.16, 0.18],
            [0.38, 0.18],
            [0.32, 0.34],
            [0.1, 0.34],
            [0.16, 0.18]
          ] as Pt[]
        ).map(([x, y]) => [cx + x * R, cy + y * R * 0.75])
        polyline(c, frame, kf, 'rgba(255,255,255,0.9)', Math.max(1, u * 0.22))
      }
      const label = m.s('label').trim()
      if (label) {
        c.save()
        c.translate(cx - R * 0.52, cy)
        c.rotate(-Math.PI / 2)
        text(c, label, 0, 0, { size: u * 1.6, weight: 500, fam: 'mono', color: '#FFFFFF', a: 0.8 * m.k(0.2, 0.4, E.out2), ls: u * 0.35 })
        c.restore()
      }
    }
  }),
  motion({
    id: 'rv-preview-mark',
    name: 'preview 预告小字',
    cat: 'refvid',
    sec: 22,
    build: 0.3,
    note:
      '预告蒙太奇（开头 20–22 个约 1.1 s 的看点）全程叠的白色细斜体「preview」+ 一颗闪烁小星，告诉观众这是先导、不是正片顺序；正片一开始就撤。' +
      '片段铺满整段预告（参考：日本 vlog 开场 0–24 s）',
    params: [
      P.text('label', '文字', 'preview'),
      P.pick('pos', '位置', 'center', [
        ['center', '正中'],
        ['tr', '右上'],
        ['bc', '底部居中']
      ]),
      SZ(),
      P.color('ink', '字色', WHITE)
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const pos = m.s('pos', 'center')
      const fs = u * (m.P ? 3.2 : 2.9) * kSz(m)
      const ink = m.col('ink', WHITE)
      const right = pos === 'tr'
      const x = right ? z.R - fs : z.cx
      const y = right ? m.h * (m.P ? 0.15 : 0.1) : pos === 'bc' ? m.h * lowY(m, 0.9) : m.h * 0.5
      const k = m.k(0, 0.2, E.out2)
      const tw = text(c, m.s('label', 'preview'), x, y, { size: fs, weight: 300, fam: 'en', italic: true, align: right ? 'right' : 'center', color: ink, shadow: 'rgba(0,0,0,0.45)', blur: fs * 0.4, a: k })
      const tw2 = 0.75 + 0.25 * Math.sin(m.loop(1.4) * TAU)
      star4(c, right ? x + fs * 0.6 : x + tw / 2 + fs * 0.6, y - fs * 0.3, fs * 0.36 * tw2, ink, k * 0.9)
    }
  }),
  motion({
    id: 'rv-heart-window',
    name: '心形窗口片头标题',
    cat: 'refvid',
    sec: 3.6,
    build: 1.2,
    exit: 0.6,
    exitMode: 'self',
    note:
      '片头：灰蓝底上开一个心形窗口露出下面的画面，窗口从小撑大，白色粗圆体标题 + 一行小字副标，右上角弹一个心形对话框贴纸；结尾心形撑满整个画面、底色退掉进正片。' +
      '盖在开头 3–4 s 的预告片段上（参考：医学生 vlog「med student log」）',
    params: [P.text('title', '标题', 'med student log'), P.text('sub', '副标题', 'new rotation, dayshifts, night shifts'), P.flag('bubble', '心形贴纸', true), SZ(), P.accent('#6E87A8', '底色'), P.color('ink', '字色', WHITE)],
    draw(m) {
      const { c, w, h, u, T, X, S } = m
      const grow = E.out3(clamp(T / 0.9))
      const open = E.in3(clamp(X))
      const size = S * (0.08 + 0.62 * grow) + Math.hypot(w, h) * 2.4 * open
      const cx = w / 2
      const cy = h * 0.5
      c.save()
      c.beginPath()
      c.rect(0, 0, w, h)
      heartPath(c, cx, cy, size)
      c.fillStyle = m.col('accent', '#6E87A8')
      c.fill('evenodd')
      c.beginPath()
      heartPath(c, cx, cy, size)
      c.strokeStyle = 'rgba(255,255,255,0.85)'
      c.lineWidth = Math.max(2, u * 0.6)
      c.stroke()
      c.restore()
      const kt = m.k(0.55, 0.45, E.out3) * (1 - open)
      if (kt <= 0.01) return
      const ink = m.col('ink', WHITE)
      const fs = u * (m.P ? 6.4 : 5.6) * kSz(m)
      const ty = cy + size * 0.04
      text(c, m.s('title'), cx, ty, { size: fs, weight: 800, fam: 'round', color: ink, shadow: 'rgba(0,0,0,0.35)', blur: fs * 0.25, a: kt, maxW: Math.min(w * 0.86, size * 0.9) })
      const sub = m.s('sub').trim()
      if (sub) text(c, sub, cx, ty + fs * 0.85, { size: fs * 0.3, weight: 500, fam: 'sans', color: ink, shadow: 'rgba(0,0,0,0.35)', blur: fs * 0.15, a: kt, maxW: Math.min(w * 0.8, size * 0.8), ls: fs * 0.02 })
      if (m.b('bubble', true)) {
        const kb = Math.max(0, spring(T - 0.8, 14, 0.45)) * (1 - open)
        if (kb > 0.01) {
          const bs = fs * 1.1 * kb
          c.save()
          c.translate(cx + size * 0.36, cy - size * 0.3)
          c.rotate(0.15)
          fillRR(c, -bs / 2, -bs * 0.42, bs, bs * 0.84, bs * 0.22, WHITE)
          c.beginPath()
          heartPath(c, 0, 0, bs * 0.5)
          c.fillStyle = '#FF6FA5'
          c.fill()
          c.restore()
        }
      }
    }
  }),
  motion({
    id: 'rv-signature-card',
    name: '签名卡（闪白进出）',
    cat: 'refvid',
    sec: 3.7,
    build: 1.1,
    exit: 0.35,
    exitMode: 'self',
    note:
      '频道签名卡：浅灰白纸色底上，酒红色手写花体名字从左往右写出来，闪白进、闪白出。冷开场之后、正片之前放 3–4 s，片尾原样再放一次首尾呼应' +
      '（参考：忙碌一天 vlog 的频道签名）',
    params: [P.text('name', '名字', 'My Channel'), P.flag('flash', '闪白进出', true), SZ(), P.color('paper', '底色', '#ECEAE8'), P.color('ink', '字色', '#7A1F2B')],
    draw(m) {
      const { c, w, h, u, T, X } = m
      c.save()
      c.globalAlpha *= 1 - clamp(X)
      c.fillStyle = m.col('paper', '#ECEAE8')
      c.fillRect(0, 0, w, h)
      const name = m.s('name').trim()
      if (name) {
        const fs = u * (m.P ? 11 : 10) * kSz(m)
        const o = { size: fs, weight: 400, fam: 'script' as const }
        const tw = Math.min(measure(c, name, o), w * 0.86)
        const kw = m.k(0.12, 0.85, E.io2)
        c.save()
        c.beginPath()
        c.rect(w / 2 - tw / 2 - fs * 0.3, 0, (tw + fs * 0.6) * kw, h)
        c.clip()
        text(c, name, w / 2, h / 2, { ...o, color: m.col('ink', '#7A1F2B'), maxW: w * 0.86 })
        c.restore()
      }
      c.restore()
      if (!m.b('flash', true)) return
      const fa = Math.max(1 - clamp(T / 0.18), Math.sin(clamp(X) * Math.PI)) * 0.95
      if (fa <= 0.01) return
      c.save()
      c.globalAlpha *= fa
      c.fillStyle = WHITE
      c.fillRect(0, 0, w, h)
      c.restore()
    }
  }),
  motion({
    id: 'rv-frame-border',
    name: '缩框黑边 / 例子画面框',
    cat: 'refvid',
    sec: 2,
    build: 0.06,
    exit: 0.06,
    note:
      '画面四周压一圈黑边（默认 7.5%，看起来像画面缩到 85%），圆角调大就是「这是例子 / 旧片」的取景框。缩框用在转述别人的话、插曲、吐槽，0.5–4 s，硬切进出，' +
      '下一句（尤其「但是」）回满屏；例子框挂满整段例子镜头（参考：日本 / 高效 72 小时 vlog 的缩框，剪辑教程的旧片黑框）',
    params: [P.num('inset', '边宽', 7.5, 1, 25, 0.5, '%'), P.num('round', '圆角', 0, 0, 12, 0.5, '%'), P.color('frame', '边框色', '#000000')],
    draw(m) {
      const { c, w, h } = m
      const ins = clamp(m.n('inset', 7.5), 0, 40) / 100
      const r = (clamp(m.n('round', 0), 0, 20) / 100) * m.S
      const ix = w * ins
      const iy = h * ins
      c.beginPath()
      c.rect(0, 0, w, h)
      rrPath(c, ix, iy, w - ix * 2, h - iy * 2, r)
      c.fillStyle = m.col('frame', '#000000')
      c.fill('evenodd')
    }
  })
]
