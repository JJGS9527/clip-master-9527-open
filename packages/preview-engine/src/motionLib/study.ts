/**
 * 题材动效 · 学习（st-）：自学 / 知识分享 / 备考类的 30 个包装——番茄钟、单词卡、音节拆分、思维导图、遗忘曲线、
 * 公式拆解、康奈尔笔记、书架、阅读器进度、费曼循环、学习甘特图、连续打卡、专注模式、考点卡、错题本、推导过程、
 * 记忆网络、升级、侧边索引、自习室、课程进度环、着重号、田字格拼音、函数图像、勾股定理、语法成分、古诗竖排、
 * 四象限、书签流苏、网课卡片。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  TAU,
  bell,
  check,
  circle,
  clamp,
  cross,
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
  motion,
  onColor,
  paper,
  para,
  photo,
  polyline,
  rays,
  rgba,
  richChars,
  rng,
  scribbleRing,
  shade,
  sparkle,
  strokeRR,
  text,
  typed,
  zone,
  type Pt
} from './kit'

const TEAL = '#14B8A6'
const BLUE = '#3B82F6'

const STUDY_A: MotionAssetDef[] = [
  motion({
    id: 'st-pomodoro',
    name: '番茄钟专注',
    cat: 'study',
    sec: 8,
    build: 1.2,
    note: '极简番茄钟：一圈进度环随时间慢慢走空，中间剩余时间按真实秒数倒数，上方「专注中」带呼吸圆点，下方四颗番茄格显示这是第几轮。学习直播 / 专注陪伴 / 自习 Vlog 全程挂着用',
    params: [P.num('min', '时长（分钟）', 25, 1, 120, 1), P.num('round', '第几轮', 2, 1, 4, 1), P.text('text', '状态', '专注中'), P.text('task', '在做什么（可空）', '刷完第三章习题'), P.accent('#EF4444')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#EF4444')
      const R = m.P ? u * 15 : u * 13
      const cx = m.P ? z.cx : z.R - R - u * 4
      const cy = m.P ? z.title + u * 8 : z.mid
      const k = m.k(0, 0.5, E.outBack)
      const total = Math.max(1, m.n('min', 25)) * 60
      const left = Math.max(0, total - m.t)
      c.save()
      c.translate(cx, cy)
      c.scale(clamp(k, 0, 1.08), clamp(k, 0, 1.08))
      dot(c, 0, 0, R * 1.14, 'rgba(12,14,20,0.72)')
      c.lineWidth = R * 0.08
      c.strokeStyle = 'rgba(255,255,255,0.12)'
      circle(c, 0, 0, R)
      c.stroke()
      c.lineCap = 'round'
      c.strokeStyle = acc
      c.shadowColor = rgba(acc, 0.7)
      c.shadowBlur = u * 1.5
      c.beginPath()
      c.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + TAU * (left / total) * m.k(0.2, 0.8, E.out3))
      c.stroke()
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      c.lineCap = 'butt'
      const mm = Math.floor(left / 60)
      const ss = Math.floor(left % 60)
      text(c, `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`, 0, R * 0.06, { size: R * 0.42, weight: 800, fam: 'num', color: '#FFFFFF' })
      const br = 0.5 + 0.5 * Math.sin(m.t * 3)
      dot(c, -R * 0.3, -R * 0.42, R * 0.045 * (0.8 + br * 0.4), acc)
      text(c, m.s('text'), -R * 0.22, -R * 0.42, { size: R * 0.12, weight: 700, color: 'rgba(255,255,255,0.85)', align: 'left' })
      const rounds = Math.round(clamp(m.n('round', 2), 1, 4))
      for (let i = 0; i < 4; i++) {
        const px = (i - 1.5) * R * 0.2
        const done = i < rounds - 1
        const cur = i === rounds - 1
        if (done || cur) dot(c, px, R * 0.46, R * 0.055, cur ? rgba(acc, 0.55 + 0.45 * br) : acc)
        else {
          c.strokeStyle = 'rgba(255,255,255,0.4)'
          c.lineWidth = Math.max(1, u * 0.2)
          circle(c, px, R * 0.46, R * 0.055)
          c.stroke()
        }
      }
      c.restore()
      const task = m.s('task')
      if (task) text(c, task, cx, cy + R * 1.14 + u * 4.4, { size: m.P ? u * 3.4 : u * 2.9, weight: 700, color: '#FFFFFF', a: m.k(0.5, 0.5), maxW: m.P ? z.W : R * 3, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'st-flashcard',
    name: '单词闪卡翻面',
    cat: 'study',
    sec: 5,
    build: 2.4,
    note: '一张横线索引卡：正面是单词（大字 + 卡片序号），停一下后整张卡翻过来，背面是词性释义和例句（单词在例句里高亮）。背单词 / 每日一词 / 考考你用',
    params: [P.text('text', '正面单词', 'resilient'), P.text('pos', '词性释义', 'adj. 有韧性的；能迅速恢复的'), P.text('example', '例句', 'Kids are often more resilient than adults.'), P.text('no', '序号', '12 / 50'), P.accent('#EF4444')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#EF4444')
      const W = m.P ? z.W * 0.9 : m.w * 0.42
      const H = W * 0.6
      const cx = m.P ? z.cx : z.R - W / 2
      const cy = m.P ? z.title + u * 6 : m.h * 0.38
      const k = m.k(0, 0.5, E.out4)
      if (k <= 0) return
      const flip = clamp((m.T - 1.3) / 0.6)
      const sx = Math.cos(flip * Math.PI)
      const back = sx < 0
      c.save()
      c.translate(cx, cy + (1 - k) * u * 8)
      c.scale(Math.max(0.02, Math.abs(sx)), 1 + Math.sin(flip * Math.PI) * 0.04)
      m.alpha(k)
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      fillRR(c, -W / 2, -H / 2, W, H, u * 1, '#FFFFFF')
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      line(c, -W / 2, -H / 2 + H * 0.2, W / 2, -H / 2 + H * 0.2, rgba(acc, 0.7), Math.max(1, u * 0.2))
      for (let i = 1; i <= 4; i++) line(c, -W / 2, -H / 2 + H * 0.2 + i * H * 0.16, W / 2, -H / 2 + H * 0.2 + i * H * 0.16, 'rgba(59,130,246,0.18)', Math.max(1, u * 0.12))
      text(c, m.s('no'), W / 2 - u * 2.4, -H / 2 + H * 0.1, { size: H * 0.07, weight: 700, fam: 'num', color: '#9CA3AF', align: 'right' })
      if (!back) {
        text(c, 'WORD', -W / 2 + u * 2.4, -H / 2 + H * 0.1, { size: H * 0.065, weight: 800, fam: 'num', color: acc, align: 'left', ls: u * 0.2 })
        text(c, m.s('text'), 0, H * 0.08, { size: H * 0.22, weight: 800, fam: 'en', color: '#111827', maxW: W * 0.86 })
      } else {
        // 横向缩放用的是 |cos|，背面不会镜像，直接画
        text(c, 'MEANING', -W / 2 + u * 2.4, -H / 2 + H * 0.1, { size: H * 0.065, weight: 800, fam: 'num', color: BLUE, align: 'left', ls: u * 0.2 })
        text(c, m.s('pos'), -W / 2 + u * 3, -H * 0.04, { size: H * 0.085, weight: 800, color: '#111827', align: 'left', maxW: W - u * 6 })
        const ex = m.s('example')
        const word = m.s('text').toLowerCase()
        const idx = ex.toLowerCase().indexOf(word)
        const exS = H * 0.07
        const lx = -W / 2 + u * 3
        if (idx >= 0 && word) {
          const pre = ex.slice(0, idx)
          const mid = ex.slice(idx, idx + word.length)
          const post = ex.slice(idx + word.length)
          let px = lx
          px += text(c, pre, px, H * 0.2, { size: exS, weight: 500, fam: 'en', italic: true, color: '#4B5563', align: 'left' })
          px += text(c, mid, px, H * 0.2, { size: exS, weight: 800, fam: 'en', italic: true, color: acc, align: 'left' })
          text(c, post, px, H * 0.2, { size: exS, weight: 500, fam: 'en', italic: true, color: '#4B5563', align: 'left', maxW: W / 2 - px - u * 2 })
        } else text(c, ex, lx, H * 0.2, { size: exS, weight: 500, fam: 'en', italic: true, color: '#4B5563', align: 'left', maxW: W - u * 6 })
      }
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'st-word-syllable',
    name: '单词音节拆分',
    cat: 'study',
    sec: 5.5,
    build: 2.6,
    note: '一个英文单词按音节拆成几个色块（重读音节上方一个重音点、色块更大），下面音标逐字打出，左边小喇叭一圈圈发声波，最下面中文释义。英语发音 / 拼读教学用。音节之间用 · 分隔',
    params: [P.text('text', '音节（· 分隔）', 'in·ter·na·tion·al'), P.num('stress', '重读第几个音节', 3, 1, 8, 1), P.text('ipa', '音标', '/ˌɪntərˈnæʃənəl/'), P.text('meaning', '释义', 'adj. 国际的'), P.accent('#8B5CF6')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#8B5CF6')
      const syl = m.s('text').split(/[·•・.\-|/]+/).map((s) => s.trim()).filter(Boolean)
      const n = syl.length
      if (!n) return
      const stress = Math.round(clamp(m.n('stress', 3), 1, n)) - 1
      const fs = m.P ? u * 6.4 : u * 6
      const gap = u * 1.2
      const widths = syl.map((s, i) => measure(c, s, { size: i === stress ? fs * 1.15 : fs, weight: 800, fam: 'en' }) + u * 3)
      let total = widths.reduce((a, b) => a + b, 0) + gap * (n - 1)
      const sc = Math.min(1, z.W / total)
      total *= sc
      const y = m.P ? z.title + u * 4 : z.mid - u * 4
      let x = z.cx - total / 2
      const pal = [acc, '#F59E0B', TEAL, '#EC4899', BLUE, '#22C55E', '#F97316', '#A855F7']
      syl.forEach((s, i) => {
        const k = m.k(0.2 + i * 0.22, 0.4, E.outBack)
        const wd = widths[i] * sc
        const hh = (i === stress ? fs * 1.9 : fs * 1.6) * sc
        const col = pal[i % pal.length]
        if (k > 0) {
          c.save()
          c.translate(x + wd / 2, y - (1 - clamp(k)) * u * 6)
          c.scale(clamp(k, 0, 1.1), clamp(k, 0, 1.1))
          fillRR(c, -wd / 2, -hh / 2, wd, hh, u * 1.2, rgba(col, i === stress ? 0.95 : 0.78))
          text(c, s, 0, u * 0.2, { size: (i === stress ? fs * 1.15 : fs) * sc, weight: 800, fam: 'en', color: '#FFFFFF' })
          if (i === stress) dot(c, 0, -hh / 2 - u * 2, u * 1, '#FFFFFF')
          c.restore()
        }
        x += wd + gap * sc
      })
      const iy = y + fs * 1.6
      const ipa = m.s('ipa')
      const kw = m.k(0.6 + n * 0.22, 0.8, E.lin)
      const ix = z.cx + u * 3
      text(c, typed(ipa, kw), ix, iy, { size: m.P ? u * 4.4 : u * 3.8, weight: 500, fam: 'en', color: '#FFFFFF', shadow: HALO, blur: u })
      const iw = measure(c, ipa, { size: m.P ? u * 4.4 : u * 3.8, weight: 500, fam: 'en' })
      const sx = ix - iw / 2 - u * 5
      icon(c, 'volume', sx, iy, u * 4.4, '#FFFFFF', { lw: 2, a: m.k(0.6 + n * 0.22, 0.3) })
      for (let i = 0; i < 2; i++) {
        const f = fract(m.t * 1.2 + i * 0.5)
        c.strokeStyle = rgba('#FFFFFF', (1 - f) * 0.8 * m.k(0.6 + n * 0.22, 0.3))
        c.lineWidth = u * 0.3
        c.beginPath()
        c.arc(sx + u * 1, iy, u * (2.6 + f * 2.4), -0.7, 0.7)
        c.stroke()
      }
      text(c, m.s('meaning'), z.cx, iy + u * 7, { size: m.P ? u * 4 : u * 3.4, weight: 800, color: '#FFFFFF', a: m.k(1.4 + n * 0.22, 0.4), maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'st-mindmap',
    name: '思维导图',
    cat: 'study',
    sec: 6.5,
    build: 3,
    note: '中心主题弹出后，五根弯曲的分支线一根根长出去，末端的子节点依次冒出来（颜色各不相同），每个子节点旁边几颗小圆点表示下面还有内容。知识框架 / 读书笔记 / 整理思路用',
    params: [P.text('text', '中心主题', '高效学习'), P.text('items', '分支（/ 分隔，最多 6 个）', '目标拆解/主动回忆/间隔复习/费曼输出/睡眠运动'), P.accent('#6366F1')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#6366F1')
      const items = m.s('items').split(/[/／,，、|]+/).map((s) => s.trim()).filter(Boolean).slice(0, 6)
      const n = items.length
      const cx = m.P ? w / 2 : w * 0.62
      const cy = m.P ? h * 0.36 : h * 0.5
      const rx = m.P ? w * 0.3 : w * 0.24
      const ry = m.P ? h * 0.15 : h * 0.3
      const pal = ['#F59E0B', TEAL, '#EC4899', BLUE, '#22C55E', '#F97316']
      const kc = m.k(0, 0.45, E.outBack)
      items.forEach((s, i) => {
        const a = -Math.PI / 2 + ((i + 0.5) / n) * TAU
        const ex = cx + Math.cos(a) * rx
        const ey = cy + Math.sin(a) * ry
        const kl = m.k(0.4 + i * 0.3, 0.5, E.io2)
        const col = pal[i % pal.length]
        if (kl > 0) {
          const pts: Pt[] = []
          for (let j = 0; j <= 24; j++) {
            const t = j / 24
            const bx = lerp(cx, ex, t)
            const by = lerp(cy, ey, E.io2(t))
            pts.push([bx, by])
          }
          polyline(c, pts, kl, rgba(col, 0.9), u * 0.6)
        }
        const kn = m.k(0.75 + i * 0.3, 0.4, E.outBack)
        if (kn <= 0) return
        const fs = m.P ? u * 3.4 : u * 2.9
        const tw = measure(c, s, { size: fs, weight: 800 }) + u * 3.6
        const nx = clamp(ex, z.L + tw / 2, z.R - tw / 2)
        c.save()
        c.translate(nx, ey)
        c.scale(clamp(kn, 0, 1.1), clamp(kn, 0, 1.1))
        fillRR(c, -tw / 2, -fs * 0.95, tw, fs * 1.9, fs * 0.5, col)
        text(c, s, 0, u * 0.1, { size: fs, weight: 800, color: onColor(col) })
        for (let d = 0; d < 3; d++) dot(c, -tw / 2 + u * 2 + d * u * 1.4, fs * 1.6, u * 0.4, rgba('#FFFFFF', 0.75))
        c.restore()
      })
      c.save()
      c.translate(cx, cy)
      c.scale(clamp(kc, 0, 1.1), clamp(kc, 0, 1.1))
      const fs = m.P ? u * 4.6 : u * 4
      const tw = measure(c, m.s('text'), { size: fs, weight: 900 }) + u * 6
      glow(c, 0, 0, tw * 0.8, acc, 0.35)
      fillRR(c, -tw / 2, -fs * 1.2, tw, fs * 2.4, fs * 1.2, acc)
      strokeRR(c, -tw / 2 - u * 0.6, -fs * 1.2 - u * 0.6, tw + u * 1.2, fs * 2.4 + u * 1.2, fs * 1.3, rgba('#FFFFFF', 0.6), u * 0.3)
      text(c, m.s('text'), 0, u * 0.1, { size: fs, weight: 900, color: onColor(acc) })
      c.restore()
    }
  }),

  motion({
    id: 'st-forgetting-curve',
    name: '艾宾浩斯遗忘曲线',
    cat: 'study',
    sec: 7,
    build: 3.4,
    note: '记忆保持率坐标图：灰色虚线是「不复习」一路掉到底，彩色曲线在第 1 / 2 / 4 / 7 天各复习一次、每次都拉回 100% 并且掉得越来越慢（锯齿越来越缓），复习点依次标出。讲间隔复习 / 记忆方法用',
    params: [P.text('text', '标题', '艾宾浩斯遗忘曲线'), P.text('days', '复习时间点（天，逗号分隔）', '1,2,4,7'), P.num('span', '横轴天数', 10, 3, 30, 1), P.accent(TEAL)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', TEAL)
      const W = m.P ? z.W : m.w * 0.5
      const H = W * (m.P ? 0.72 : 0.6)
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 7 : m.h * 0.16
      const k0 = m.k(0, 0.5, E.out3)
      m.alpha(k0)
      glass(c, x, y, W, H, u * 2, { a: 0.88 })
      text(c, m.s('text'), x + u * 3.4, y + u * 4.6, { size: m.P ? u * 4 : u * 3.4, weight: 900, color: '#FFFFFF', align: 'left', maxW: W - u * 6 })
      const px = x + u * 9
      const py = y + u * 10
      const pw = W - u * 13
      const ph = H - u * 17
      line(c, px, py, px, py + ph, 'rgba(255,255,255,0.45)', Math.max(1, u * 0.18))
      line(c, px, py + ph, px + pw, py + ph, 'rgba(255,255,255,0.45)', Math.max(1, u * 0.18))
      for (const v of [0, 50, 100]) {
        const ly = py + ph - (v / 100) * ph
        if (v) line(c, px, ly, px + pw, ly, 'rgba(255,255,255,0.07)', Math.max(1, u * 0.1))
        text(c, `${v}%`, px - u * 1.2, ly, { size: u * 2, weight: 600, fam: 'num', color: 'rgba(255,255,255,0.6)', align: 'right' })
      }
      const span = Math.max(3, m.n('span', 10))
      text(c, '天', px + pw, py + ph + u * 2.6, { size: u * 2, weight: 600, color: 'rgba(255,255,255,0.6)', align: 'right' })
      for (let d = 0; d <= span; d += Math.ceil(span / 5)) text(c, String(d), px + (d / span) * pw, py + ph + u * 2.6, { size: u * 2, weight: 600, fam: 'num', color: 'rgba(255,255,255,0.6)' })
      const X = (d: number): number => px + (d / span) * pw
      const Y = (r: number): number => py + ph - r * ph
      const kn = m.k(0.4, 1.0, E.io2)
      const gray: Pt[] = []
      for (let i = 0; i <= 60; i++) {
        const d = (i / 60) * span
        gray.push([X(d), Y(0.2 + 0.8 * Math.exp(-d / 0.9))])
      }
      c.save()
      c.setLineDash([u * 0.8, u * 0.8])
      polyline(c, gray, kn, 'rgba(255,255,255,0.45)', u * 0.35)
      c.restore()
      if (kn >= 1) text(c, '不复习', X(span) - u, Y(0.2) - u * 2.4, { size: u * 2.1, weight: 700, color: 'rgba(255,255,255,0.65)', align: 'right' })
      const reviews = m.s('days').split(/[,，\s]+/).map(Number).filter((v) => v > 0 && v < span).sort((a, b) => a - b)
      const pts: Pt[] = []
      let s = 0.9
      let last = 0
      const marks: Pt[] = []
      for (let i = 0; i <= 200; i++) {
        const d = (i / 200) * span
        while (reviews.length && reviews[0] <= d && reviews[0] > last) {
          const rd = reviews.shift() as number
          pts.push([X(rd), Y(0.2 + 0.8 * Math.exp(-(rd - last) / s))])
          pts.push([X(rd), Y(1)])
          marks.push([X(rd), Y(1)])
          last = rd
          s *= 2.4
        }
        pts.push([X(d), Y(0.2 + 0.8 * Math.exp(-(d - last) / s))])
      }
      const kc = m.k(0.9, 2.0, E.io2)
      c.shadowColor = rgba(acc, 0.7)
      c.shadowBlur = u
      polyline(c, pts, kc, acc, u * 0.5)
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      const head = polyline(c, pts, kc, 'rgba(0,0,0,0)', 0.01)
      marks.forEach(([mx, my], i) => {
        if (head[0] < mx - 0.5) return
        const kk = clamp((head[0] - mx) / (u * 4))
        dot(c, mx, my, u * 0.9 * kk, '#FFFFFF')
        // 前两次复习离得近：标签一高一低错开
        text(c, `第${i + 1}次`, mx, my - (i % 2 ? u * 4.6 : u * 2.2), { size: u * 1.9, weight: 700, color: acc, a: kk })
      })
      m.alpha(1)
    }
  }),

  motion({
    id: 'st-formula-annotate',
    name: '公式拆解注释',
    cat: 'study',
    sec: 6,
    build: 2.8,
    note: '一个公式用衬线斜体大字写出来，然后每一项下面依次画出一个方括号并标上这一项是什么（颜色各不相同），读懂公式的每个字母。理科讲解 / 公式含义用。每项写 `符号|含义`，用分号分隔',
    params: [P.text('parts', '公式各项（符号|含义；分号分隔）', 'F|力; =|; m|质量; a|加速度'), P.text('text', '标题', '牛顿第二定律'), P.accent('#F59E0B')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F59E0B')
      const parts = m.s('parts').split(/[;；]+/).map((s) => s.trim()).filter(Boolean).map((s) => {
        const [sym, mean] = s.split(/[|｜]/)
        return { sym: (sym ?? '').trim(), mean: (mean ?? '').trim() }
      })
      if (!parts.length) return
      const fs = m.P ? u * 13 : u * 11
      const gap = u * 2.4
      const widths = parts.map((p) => measure(c, p.sym, { size: fs, weight: 500, fam: 'en', italic: true }))
      let total = widths.reduce((a, b) => a + b, 0) + gap * (parts.length - 1)
      const sc = Math.min(1, z.W / total)
      total *= sc
      const y = m.P ? z.title + u * 4 : z.mid - u * 6
      text(c, m.s('text'), z.cx, y - fs * 0.95, { size: m.P ? u * 4 : u * 3.4, weight: 800, color: acc, a: m.k(0, 0.4), shadow: HALO, blur: u })
      const pal = ['#60A5FA', '#F472B6', '#34D399', '#FBBF24', '#A78BFA', '#FB923C']
      let x = z.cx - total / 2
      let ci = 0
      parts.forEach((p, i) => {
        const wd = widths[i] * sc
        const k = m.k(0.2 + i * 0.15, 0.45, E.out3)
        text(c, p.sym, x + wd / 2, y - (1 - k) * u * 3, { size: fs * sc, weight: 500, fam: 'en', italic: true, color: '#FFFFFF', a: k, shadow: HALO, blur: u * 1.5 })
        if (p.mean) {
          const col = pal[ci++ % pal.length]
          const kb = m.k(0.9 + i * 0.35, 0.4, E.io2)
          const by = y + fs * sc * 0.62
          const bw = wd + u * 0.8
          if (kb > 0) {
            const bx = x + wd / 2
            polyline(c, [[bx - (bw / 2) * kb, by], [bx - (bw / 2) * kb, by + u * 1.6], [bx + (bw / 2) * kb, by + u * 1.6], [bx + (bw / 2) * kb, by]], 1, col, u * 0.45)
            line(c, bx, by + u * 1.6, bx, by + u * 1.6 + u * 3 * kb, col, u * 0.45)
            text(c, p.mean, bx, by + u * 7, { size: m.P ? u * 3.4 : u * 3, weight: 800, color: col, a: kb, maxW: Math.max(wd * 2.2, u * 16), shadow: HALO, blur: u })
          }
        }
        x += wd + gap * sc
      })
    }
  }),

  motion({
    id: 'st-cornell-notes',
    name: '康奈尔笔记',
    cat: 'study',
    sec: 7,
    build: 3.6,
    note: '标准康奈尔笔记版式：左窄栏写线索 / 问题，右宽栏写笔记要点，底部一栏写总结；分栏线先画出来，再依次填字（线索 → 笔记 → 总结）。读书笔记 / 课堂笔记方法分享用',
    params: [P.text('text', '标题', '第 5 章 · 供需关系'), P.text('cues', '线索（/ 分隔）', '什么是需求？/价格怎么定？/均衡点'), P.text('notes', '笔记（/ 分隔）', '需求随价格上升而减少/供给与需求的交点决定价格/外部冲击会让曲线平移'), P.text('summary', '总结', '价格是供需双方共同「投票」的结果'), P.accent(BLUE)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', BLUE)
      const W = m.P ? z.W : m.w * 0.48
      const H = W * (m.P ? 0.95 : 0.78)
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 9 : m.h * 0.12
      const k = m.k(0, 0.5, E.out4)
      if (k <= 0) return
      c.save()
      c.translate(0, (1 - k) * u * 5)
      m.alpha(k)
      paper(c, x, y, W, H, u * 1, { tone: ['#FFFFFF', '#F6F7FA'], seed: 401 })
      const head = H * 0.14
      const sumH = H * 0.2
      const cueW = W * 0.3
      const kl = m.k(0.3, 0.6, E.io2)
      text(c, m.s('text'), x + u * 3, y + head * 0.55, { size: m.P ? u * 3.6 : u * 3, weight: 900, color: '#111827', align: 'left', maxW: W - u * 6 })
      line(c, x + u * 2, y + head, x + u * 2 + (W - u * 4) * kl, y + head, acc, u * 0.35)
      line(c, x + cueW, y + head, x + cueW, y + head + (H - head - sumH) * kl, rgba(acc, 0.5), u * 0.25)
      line(c, x + u * 2, y + H - sumH, x + u * 2 + (W - u * 4) * kl, y + H - sumH, rgba(acc, 0.5), u * 0.25)
      const fs = m.P ? u * 2.8 : u * 2.4
      const cues = m.s('cues').split(/[/／|]+/).map((s) => s.trim()).filter(Boolean).slice(0, 4)
      const notes = m.s('notes').split(/[/／|]+/).map((s) => s.trim()).filter(Boolean).slice(0, 4)
      const rowH = (H - head - sumH) / Math.max(cues.length, notes.length, 1)
      text(c, '线索', x + u * 2.4, y + head + u * 2.6, { size: fs * 0.72, weight: 800, color: acc, align: 'left', a: kl })
      text(c, '笔记', x + cueW + u * 2.4, y + head + u * 2.6, { size: fs * 0.72, weight: 800, color: acc, align: 'left', a: kl })
      cues.forEach((s, i) => {
        const kc = m.k(0.8 + i * 0.3, 0.4)
        para(c, s, x + u * 2.4, y + head + u * 6 + rowH * i, { size: fs, weight: 800, fam: 'hand', color: '#B91C1C', align: 'left', maxW: cueW - u * 4, lines: 2, lh: 1.3, a: kc })
      })
      notes.forEach((s, i) => {
        const kw = m.k(1.4 + i * 0.4, 0.6, E.lin)
        dot(c, x + cueW + u * 2.8, y + head + u * 6 + rowH * i, u * 0.5, kw > 0 ? '#1F2937' : 'rgba(0,0,0,0)')
        para(c, typed(s, kw), x + cueW + u * 4.2, y + head + u * 6 + rowH * i, { size: fs, weight: 600, fam: 'hand', color: '#1F2937', align: 'left', maxW: W - cueW - u * 6, lines: 2, lh: 1.3 })
      })
      text(c, '总结', x + u * 2.4, y + H - sumH + u * 2.6, { size: fs * 0.72, weight: 800, color: acc, align: 'left', a: kl })
      const ks = m.k(1.6 + notes.length * 0.4, 0.8, E.lin)
      para(c, typed(m.s('summary'), ks), x + u * 2.4, y + H - sumH + u * 6.4, { size: fs * 1.05, weight: 800, fam: 'hand', color: '#1E3A8A', align: 'left', maxW: W - u * 5, lines: 2, lh: 1.3 })
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'st-bookshelf',
    name: '读书书架',
    cat: 'study',
    sec: 6,
    build: 3,
    note: '一层木书架：一本本彩色的书从右边滑进来立好（高矮胖瘦不一，书脊上竖排书名），最后一本斜靠着，右上角弹出「今年已读 N 本」。读书分享 / 年度书单 / 好书推荐用',
    params: [P.text('books', '书名（/ 分隔）', '人类简史/活着/穷查理宝典/三体/被讨厌的勇气/置身事内'), P.text('text', '统计', '今年已读 23 本'), P.accent('#B45309')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#B45309')
      const books = m.s('books').split(/[/／,，、|]+/).map((s) => s.trim()).filter(Boolean).slice(0, 9)
      const W = m.P ? z.W : m.w * 0.5
      const x = m.P ? z.L : z.R - W
      const base = m.P ? z.title + u * 22 : m.h * 0.62
      const Hmax = m.P ? u * 26 : u * 22
      const k = m.k(0, 0.4, E.out3)
      m.alpha(k)
      fillRR(c, x - u * 1, base, W + u * 2, u * 2.6, u * 0.6, lin(c, 0, base, 0, base + u * 2.6, ['#A16207', '#713F12']))
      fillRR(c, x, base + u * 2.6, u * 1.6, u * 3, 0, '#713F12')
      fillRR(c, x + W - u * 1.6, base + u * 2.6, u * 1.6, u * 3, 0, '#713F12')
      m.alpha(1)
      const R = rng(503)
      const cols = ['#1E3A8A', '#9F1239', '#065F46', '#B45309', '#4C1D95', '#0F766E', '#BE123C', '#1F2937', '#854D0E']
      let bx = x + u * 2
      books.forEach((s, i) => {
        const bw = u * (m.P ? 7.4 + R() * 3.4 : 5.6 + R() * 2.8)
        const bh = Hmax * (0.72 + R() * 0.28)
        const kb = m.k(0.3 + i * 0.25, 0.45, E.out3)
        // 最后一本以左下角为支点往右斜靠（不会压到左边那本）
        const lastTilt = i === books.length - 1 ? 0.16 * clamp(kb) : 0
        if (bx + bw > x + W - u * 2) return
        if (kb > 0) {
          const sx = bx + (1 - kb) * (W * 0.8)
          c.save()
          c.translate(sx, base)
          c.rotate(lastTilt)
          c.globalAlpha = m.A * clamp(kb * 1.5)
          const col = cols[i % cols.length]
          fillRR(c, 0, -bh, bw, bh, u * 0.4, lin(c, 0, 0, bw, 0, [shade(col, -0.2), col, shade(col, -0.25)]))
          fillRR(c, 0, -bh + u * 1.6, bw, u * 0.5, 0, rgba('#FDE68A', 0.8))
          fillRR(c, 0, -u * 2.2, bw, u * 0.5, 0, rgba('#FDE68A', 0.8))
          const chars = Array.from(s).slice(0, 9)
          const cs = Math.min(bw * 0.58, (bh - u * 6) / Math.max(1, chars.length))
          chars.forEach((ch, j) => text(c, ch, bw / 2, -bh + u * 3.4 + cs * (j + 0.5), { size: cs, weight: 800, fam: 'serif', color: '#FEF3C7' }))
          c.restore()
        }
        bx += bw + u * 0.3
      })
      const kt = m.k(0.6 + books.length * 0.25, 0.45, E.outBack)
      if (kt > 0) {
        const fs = m.P ? u * 3.6 : u * 3.1
        const tw = measure(c, m.s('text'), { size: fs, weight: 900 }) + u * 7
        c.save()
        c.translate(x + W - tw / 2, base - Hmax - u * 6)
        c.rotate(0.04)
        c.scale(clamp(kt, 0, 1.1), clamp(kt, 0, 1.1))
        fillRR(c, -tw / 2, -fs, tw, fs * 2, fs, acc)
        icon(c, 'book', -tw / 2 + u * 3, 0, fs * 1.1, '#FFFFFF', { lw: 2 })
        text(c, m.s('text'), u * 1.4, u * 0.1, { size: fs, weight: 900, color: onColor(acc) })
        c.restore()
      }
    }
  }),

  motion({
    id: 'st-ereader',
    name: '电子书阅读进度',
    cat: 'study',
    sec: 7,
    build: 1.6,
    note: '一台墨水屏阅读器：屏幕上是书名、章节标题和一行行文字，每隔两秒左右翻一页（新的一页从右边滑进来），底部进度条和「68% · 第 214 / 316 页」跟着往前走。读书打卡 / 读书分享用',
    params: [P.text('book', '书名', '《置身事内》'), P.text('chapter', '章节', '第三章 · 政府投融资与债务'), P.num('page', '当前页', 214, 1, 9999, 1), P.num('total', '总页数', 316, 1, 9999, 1), P.accent('#1C1C1A')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const W = m.P ? z.W * 0.68 : m.w * 0.26
      const H = W * 1.36
      const cx = m.P ? z.cx : z.R - W / 2
      const y = m.P ? z.title - u * 9 : m.h * 0.12
      const k = m.k(0, 0.5, E.out4)
      if (k <= 0) return
      c.save()
      c.translate(0, (1 - k) * u * 8)
      m.alpha(k)
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 3
      fillRR(c, cx - W / 2, y, W, H, u * 2.4, '#2A2D33')
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      const sx = cx - W / 2 + W * 0.07
      const sy = y + W * 0.07
      const sw = W * 0.86
      const sh = H - W * 0.24
      fillRR(c, sx, sy, sw, sh, u * 0.6, '#E9E7E0')
      const turnEvery = 2.2
      const pageIdx = Math.floor(m.t / turnEvery)
      const tf = clamp((m.t - pageIdx * turnEvery) / 0.35)
      const page = Math.min(m.n('total', 316), m.n('page', 214) + pageIdx)
      const total = Math.max(1, m.n('total', 316))
      const drawPage = (pg: number): void => {
        text(c, m.s('book'), sx + sw / 2, sy + sh * 0.06, { size: sh * 0.03, weight: 600, fam: 'serif', color: '#6B6B66' })
        if (pg === m.n('page', 214)) text(c, m.s('chapter'), sx + sw * 0.08, sy + sh * 0.15, { size: sh * 0.042, weight: 800, fam: 'serif', color: m.col('accent', '#1C1C1A'), align: 'left', maxW: sw * 0.84 })
        const R = rng(pg * 7 + 3)
        const start = pg === m.n('page', 214) ? 0.24 : 0.12
        for (let i = 0; i < 12; i++) {
          const ly = sy + sh * (start + i * 0.062)
          if (ly > sy + sh * 0.86) break
          const lw = (i % 5 === 4 ? 0.5 + R() * 0.2 : 0.8 + R() * 0.04) * sw
          fillRR(c, sx + sw * 0.08 + (i % 5 === 0 ? sw * 0.06 : 0), ly, lw - (i % 5 === 0 ? sw * 0.06 : 0), sh * 0.012, sh * 0.006, 'rgba(30,30,28,0.55)')
        }
        text(c, String(pg), sx + sw / 2, sy + sh * 0.93, { size: sh * 0.028, weight: 600, fam: 'num', color: '#6B6B66' })
      }
      c.save()
      c.beginPath()
      c.rect(sx, sy, sw, sh)
      c.clip()
      if (tf < 1 && pageIdx > 0) {
        drawPage(page - 1)
        c.fillStyle = '#E9E7E0'
        const ox = sx + sw * (1 - E.out3(tf))
        c.fillRect(ox, sy, sw, sh)
        c.save()
        c.translate(ox - sx, 0)
        drawPage(page)
        c.restore()
        line(c, ox, sy, ox, sy + sh, 'rgba(0,0,0,0.15)', u * 0.4)
      } else drawPage(page)
      c.restore()
      const by = y + H - W * 0.09
      const pct = page / total
      fillRR(c, sx, by - u * 0.3, sw, u * 0.6, u * 0.3, 'rgba(255,255,255,0.2)')
      fillRR(c, sx, by - u * 0.3, sw * pct, u * 0.6, u * 0.3, '#FFFFFF')
      m.alpha(1)
      c.restore()
      text(c, `${Math.round(pct * 100)}% · 第 ${page} / ${total} 页`, cx, y + H + u * 4.4, { size: m.P ? u * 3.4 : u * 2.9, weight: 800, fam: 'num', color: '#FFFFFF', a: m.k(0.5, 0.4), shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'st-feynman-cycle',
    name: '费曼学习循环',
    cat: 'study',
    sec: 6.5,
    build: 3,
    note: '四个圆形节点排成一圈（上 / 右 / 下 / 左），弧形箭头一段段顺时针连起来形成闭环，每个节点一个图标和步骤名，中心写方法名。费曼学习法 / PDCA / 任何「循环迭代」的方法论用',
    params: [P.text('text', '中心', '费曼学习法'), P.text('s1', '步骤 1', '选一个概念'), P.text('s2', '步骤 2', '讲给小白听'), P.text('s3', '步骤 3', '找出卡壳处'), P.text('s4', '步骤 4', '简化再讲'), P.text('icons', '图标（/ 分隔）', 'target/messages/search/bulb'), P.accent('#F59E0B')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F59E0B')
      const R = m.P ? z.W * 0.32 : u * 24
      const cx = m.P ? z.cx : z.R - R - u * 12
      const cy = m.P ? z.title + R * 0.8 : z.mid
      const icons = m.s('icons').split(/[/／,，]+/).map((s) => s.trim())
      const nr = m.P ? u * 6.6 : u * 5.6
      const kc = m.k(0, 0.5, E.outBack)
      c.save()
      c.translate(cx, cy)
      c.scale(clamp(kc, 0, 1.1), clamp(kc, 0, 1.1))
      text(c, m.s('text'), 0, 0, { size: m.P ? u * 5 : u * 4.2, weight: 900, color: '#FFFFFF', maxW: R * 1.2, shadow: HALO, blur: u })
      c.restore()
      const pal = [acc, TEAL, BLUE, '#EC4899']
      for (let i = 0; i < 4; i++) {
        const a0 = -Math.PI / 2 + (i / 4) * TAU + 0.42
        const a1 = -Math.PI / 2 + ((i + 1) / 4) * TAU - 0.42
        const ka = m.k(0.6 + i * 0.45, 0.45, E.io2)
        if (ka > 0) {
          const pts: Pt[] = []
          for (let j = 0; j <= 20; j++) {
            const a = lerp(a0, a1, (j / 20) * ka)
            pts.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R])
          }
          polyline(c, pts, 1, rgba(pal[i], 0.9), u * 0.6)
          if (ka >= 1) {
            const a = a1
            const tx = cx + Math.cos(a) * R
            const ty = cy + Math.sin(a) * R
            c.save()
            c.translate(tx, ty)
            c.rotate(a + Math.PI / 2)
            c.beginPath()
            c.moveTo(u * 1.6, 0)
            c.lineTo(-u * 1, -u * 1.3)
            c.lineTo(-u * 1, u * 1.3)
            c.closePath()
            c.fillStyle = pal[i]
            c.fill()
            c.restore()
          }
        }
      }
      for (let i = 0; i < 4; i++) {
        const a = -Math.PI / 2 + (i / 4) * TAU
        const nx = cx + Math.cos(a) * R
        const ny = cy + Math.sin(a) * R
        const kn = m.k(0.3 + i * 0.45, 0.4, E.outBack)
        if (kn <= 0) continue
        c.save()
        c.translate(nx, ny)
        c.scale(clamp(kn, 0, 1.1), clamp(kn, 0, 1.1))
        dot(c, 0, 0, nr, pal[i])
        icon(c, icons[i] || 'circle', 0, -nr * 0.05, nr * 1.0, onColor(pal[i]), { lw: 2 })
        dot(c, nr * 0.72, -nr * 0.72, nr * 0.32, '#FFFFFF')
        text(c, String(i + 1), nr * 0.72, -nr * 0.7, { size: nr * 0.38, weight: 900, fam: 'num', color: pal[i] })
        c.restore()
        // 竖屏左右两个节点贴近画面边缘：标签放到节点正下方，不往外伸
        const side = !m.P && (i === 1 || i === 3)
        const lx = nx + (side ? (i === 1 ? nr + u * 1.6 : -nr - u * 1.6) : 0)
        const ly = ny + (i === 0 ? -nr - u * 3 : side ? 0 : nr + u * 3)
        text(c, m.s(`s${i + 1}`), lx, ly, { size: m.P ? u * 3.2 : u * 2.8, weight: 800, color: '#FFFFFF', align: side ? (i === 1 ? 'left' : 'right') : 'center', a: clamp(kn), maxW: m.P ? z.W * 0.36 : u * 22, shadow: HALO, blur: u })
      }
    }
  }),

  motion({
    id: 'st-gantt-plan',
    name: '学习计划甘特图',
    cat: 'study',
    sec: 7,
    build: 3,
    note: '按周排的学习计划：表头 W1–W8，每个科目一条横条从开始周长到结束周（颜色不同），一根「本周」红色竖线标出现在走到哪，终点一颗菱形里程碑。备考规划 / 学习路线图用。每行写 `任务|开始周|结束周`',
    params: [P.text('text', '标题', '考研 8 周冲刺计划'), P.text('r1', '第 1 行', '数学一轮|1|4'), P.text('r2', '第 2 行', '英语阅读|1|8'), P.text('r3', '第 3 行', '专业课笔记|3|6'), P.text('r4', '第 4 行', '真题模拟|5|8'), P.num('weeks', '总周数', 8, 2, 16, 1), P.num('now', '本周是第几周', 3, 1, 16, 1), P.accent(BLUE)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', BLUE)
      const rows = [m.s('r1'), m.s('r2'), m.s('r3'), m.s('r4')].filter((s) => s.trim()).map((s) => {
        const [name, a, b] = s.split(/[|｜]/).map((t) => t.trim())
        return { name: name ?? '', a: Number(a) || 1, b: Number(b) || 1 }
      })
      const weeks = Math.round(clamp(m.n('weeks', 8), 2, 16))
      const W = m.P ? z.W : m.w * 0.52
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 7 : m.h * 0.16
      const rh = m.P ? u * 7.4 : u * 6.4
      const H = u * 15 + rh * rows.length
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      glass(c, x, y, W, H, u * 2, { a: 0.88 })
      text(c, m.s('text'), x + u * 3, y + u * 4.6, { size: m.P ? u * 3.8 : u * 3.2, weight: 900, color: '#FFFFFF', align: 'left', maxW: W - u * 6 })
      const labW = Math.min(W * 0.3, Math.max(...rows.map((r) => measure(c, r.name, { size: u * 2.6, weight: 700 }))) + u * 3)
      const gx = x + u * 2.4 + labW
      const gw = W - u * 4.8 - labW
      const cw = gw / weeks
      const gy = y + u * 10
      for (let i = 0; i < weeks; i++) {
        text(c, `W${i + 1}`, gx + cw * (i + 0.5), gy, { size: u * 2, weight: 700, fam: 'num', color: 'rgba(255,255,255,0.6)' })
        if (i) line(c, gx + cw * i, gy + u * 2, gx + cw * i, y + H - u * 2, 'rgba(255,255,255,0.06)', Math.max(1, u * 0.1))
      }
      const pal = [acc, TEAL, '#F59E0B', '#EC4899', '#A78BFA']
      rows.forEach((r, i) => {
        const ry = gy + u * 3.4 + rh * (i + 0.5)
        text(c, r.name, x + u * 2.4, ry, { size: m.P ? u * 2.8 : u * 2.4, weight: 700, color: '#FFFFFF', align: 'left', maxW: labW - u })
        const kb = m.k(0.5 + i * 0.3, 0.8, E.out4)
        const a = clamp(r.a, 1, weeks) - 1
        const b = clamp(r.b, r.a, weeks)
        const bx = gx + cw * a + u * 0.3
        const bwFull = cw * (b - a) - u * 0.6
        fillRR(c, bx, ry - rh * 0.26, bwFull * kb, rh * 0.52, rh * 0.26, pal[i % pal.length])
        if (kb >= 1 && i === rows.length - 1) {
          const dx = bx + bwFull + u * 2
          c.save()
          c.translate(dx, ry)
          c.rotate(Math.PI / 4)
          const ks = m.k(1.6, 0.35, E.outBack)
          c.scale(ks, ks)
          c.fillStyle = '#FDE047'
          c.fillRect(-u * 1.1, -u * 1.1, u * 2.2, u * 2.2)
          c.restore()
        }
      })
      const now = clamp(m.n('now', 3), 1, weeks)
      const kn = m.k(1.6, 0.5, E.out3)
      const nx = gx + cw * (now - 0.5)
      line(c, nx, gy + u * 2.2, nx, gy + u * 2.2 + (y + H - u * 2 - gy - u * 2.2) * kn, '#EF4444', u * 0.35)
      if (kn > 0) {
        fillRR(c, nx - u * 3, gy - u * 1.5, u * 6, u * 3, u * 1.5, '#EF4444')
        text(c, '本周', nx, gy + u * 0.05, { size: u * 1.8, weight: 800, color: '#FFFFFF', a: kn })
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'st-streak-flame',
    name: '连续学习火苗',
    cat: 'study',
    sec: 5,
    build: 2.2,
    note: '一团火苗从小烧到大并一直跳动（外焰 / 内焰两层），天数从 0 滚到连续天数，下面一周七个圆圈依次打勾（今天这个发光）。连续打卡 / 坚持学习 / 习惯养成用',
    params: [P.num('days', '连续天数', 47, 0, 9999, 1), P.text('text', '说明', '连续学习'), P.num('week', '本周已打卡（天）', 5, 0, 7, 1), P.accent('#F97316')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F97316')
      const cx = z.cx
      const cy = m.P ? z.title + u * 4 : z.mid - u * 6
      const S = m.P ? u * 12 : u * 10.5
      const kf = m.k(0, 0.8, E.outBack)
      const flame = (s: number, col: string | CanvasGradient, ph: number): void => {
        const wob = Math.sin(m.t * 9 + ph) * 0.06
        c.beginPath()
        c.moveTo(0, s * 0.55)
        c.bezierCurveTo(-s * 0.7, s * 0.5, -s * 0.72, -s * 0.15, -s * 0.3, -s * 0.55)
        c.bezierCurveTo(-s * 0.22, -s * 0.2, -s * 0.05, -s * 0.25, -s * 0.05, -s * 0.5)
        c.bezierCurveTo(s * (0.05 + wob), -s * 0.85, s * (0.15 + wob), -s * 1.05, s * (0.08 + wob), -s * 1.2)
        c.bezierCurveTo(s * 0.55, -s * 0.85, s * 0.78, -s * 0.2, s * 0.62, s * 0.18)
        c.bezierCurveTo(s * 0.55, s * 0.45, s * 0.3, s * 0.56, 0, s * 0.55)
        c.closePath()
        c.fillStyle = col
        c.fill()
      }
      c.save()
      c.translate(cx, cy)
      c.scale(clamp(kf, 0, 1.12) * (1 + Math.sin(m.t * 7) * 0.02), clamp(kf, 0, 1.12) * (1 + Math.cos(m.t * 6) * 0.03))
      glow(c, 0, -S * 0.2, S * 1.6, acc, 0.45)
      flame(S, lin(c, 0, -S * 1.2, 0, S * 0.6, ['#FDE047', acc, '#DC2626']), 0)
      c.save()
      c.translate(0, S * 0.18)
      flame(S * 0.55, lin(c, 0, -S * 0.7, 0, S * 0.3, ['#FFFBEB', '#FDE047']), 1.7)
      c.restore()
      c.restore()
      const kn = m.k(0.5, 1.2, E.out3)
      text(c, `${Math.round(m.n('days', 47) * kn)}`, cx, cy + S * 1.15, { size: S * 0.9, weight: 900, fam: 'num', color: '#FFFFFF', shadow: rgba(acc, 0.8), blur: u * 2 })
      text(c, `${m.s('text')} · 天`, cx, cy + S * 1.82, { size: m.P ? u * 3.6 : u * 3.1, weight: 800, color: '#FFFFFF', a: m.k(0.7, 0.4), shadow: HALO, blur: u })
      const days = ['一', '二', '三', '四', '五', '六', '日']
      const done = Math.round(clamp(m.n('week', 5), 0, 7))
      const gap = m.P ? z.W / 7.6 : u * 8
      days.forEach((d, i) => {
        const dx = cx + (i - 3) * gap
        const dy = cy + S * 2.6
        const kd = m.k(1.0 + i * 0.1, 0.35, E.outBack)
        if (kd <= 0) return
        const on = i < done
        const today = i === done - 1
        if (today) glow(c, dx, dy, u * 5, acc, 0.6 * (0.6 + 0.4 * Math.sin(m.t * 4)))
        dot(c, dx, dy, u * 2.4 * clamp(kd, 0, 1.1), on ? acc : 'rgba(255,255,255,0.15)')
        if (on) check(c, dx, dy, u * 2.6, 1, '#FFFFFF', u * 0.5)
        text(c, d, dx, dy + u * 4.2, { size: u * 2.2, weight: 700, color: 'rgba(255,255,255,0.8)', a: clamp(kd), shadow: HALO, blur: u })
      })
    }
  }),

  motion({
    id: 'st-focus-toggle',
    name: '专注模式开关',
    cat: 'study',
    sec: 5,
    build: 2.4,
    note: '一个大号开关从「关」拨到「开」（圆钮滑过去、底色变成强调色），亮起「专注模式已开启」，下面三个小图标依次变成关闭状态：通知、消息、提示音被划掉。开始学习 / 远离手机 / 沉浸工作用',
    params: [P.text('text', '名称', '专注模式'), P.text('on', '开启后', '已开启 · 120 分钟'), P.text('i1', '关闭项 1', '通知'), P.text('i2', '关闭项 2', '消息'), P.text('i3', '关闭项 3', '提示音'), P.accent('#8B5CF6')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#8B5CF6')
      const W = m.P ? z.W * 0.86 : m.w * 0.38
      const H = W * 0.62
      const x = m.P ? z.cx - W / 2 : z.R - W
      const y = m.P ? z.title - u * 6 : m.h * 0.22
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      glass(c, x, y, W, H, u * 2.6, { a: 0.9 })
      icon(c, 'moon', x + u * 6, y + H * 0.24, u * 5, acc, { fill: true })
      text(c, m.s('text'), x + u * 11, y + H * 0.24, { size: m.P ? u * 4.6 : u * 3.8, weight: 900, color: '#FFFFFF', align: 'left' })
      const ks = m.k(0.6, 0.5, E.outBack)
      const tw = W * 0.24
      const th = tw * 0.56
      const tx = x + W - u * 4 - tw
      const ty = y + H * 0.24 - th / 2
      fillRR(c, tx, ty, tw, th, th / 2, ks > 0.5 ? acc : 'rgba(255,255,255,0.2)')
      const kx = lerp(tx + th / 2, tx + tw - th / 2, clamp(ks))
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u
      dot(c, kx, ty + th / 2, th * 0.42, '#FFFFFF')
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      text(c, m.s('on'), x + u * 11, y + H * 0.42, { size: m.P ? u * 3 : u * 2.6, weight: 700, color: acc, align: 'left', a: m.k(1.0, 0.4) })
      const icons = ['bell', 'message-circle', 'volume']
      for (let i = 0; i < 3; i++) {
        const ix = x + W * (0.2 + i * 0.3)
        const iy = y + H * 0.7
        const ko = m.k(1.2 + i * 0.25, 0.35, E.io2)
        dot(c, ix, iy, u * 4.2, 'rgba(255,255,255,0.08)')
        icon(c, icons[i], ix, iy, u * 4, ko > 0.5 ? 'rgba(255,255,255,0.45)' : '#FFFFFF', { lw: 2 })
        if (ko > 0) line(c, ix - u * 2.8, iy - u * 2.8, ix - u * 2.8 + u * 5.6 * ko, iy - u * 2.8 + u * 5.6 * ko, '#F87171', u * 0.55)
        text(c, m.s(`i${i + 1}`), ix, iy + u * 6.4, { size: u * 2.4, weight: 700, color: 'rgba(225,232,242,0.8)' })
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'st-key-point',
    name: '高频考点卡',
    cat: 'study',
    sec: 6,
    build: 2.6,
    note: '考点卡片：左上「考点 03」编号牌，右上角斜着一条「高频」飘带，标题下面三条要点逐条出现，底部一排星星表示考查频率。备考干货 / 知识点总结用',
    params: [P.text('no', '编号', '考点 03'), P.text('ribbon', '飘带字', '高频'), P.text('text', '标题', '一元二次方程根的判别式'), P.text('p1', '要点 1', 'Δ > 0：两个不等实根'), P.text('p2', '要点 2', 'Δ = 0：两个相等实根'), P.text('p3', '要点 3', 'Δ < 0：没有实根'), P.num('stars', '频率（几颗星）', 5, 1, 5, 1), P.accent('#F43F5E')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F43F5E')
      const W = m.P ? z.W : m.w * 0.44
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 8 : m.h * 0.16
      const H = m.P ? u * 44 : u * 38
      const k = m.k(0, 0.5, E.out3)
      if (k <= 0) return
      m.alpha(k)
      glass(c, x, y + (1 - k) * u * 3, W, H, u * 2.2, { a: 0.9 })
      const no = m.s('no')
      const nw = measure(c, no, { size: u * 2.8, weight: 900 }) + u * 4
      fillRR(c, x + u * 3, y + u * 3, nw, u * 4.6, u * 1, acc)
      text(c, no, x + u * 3 + nw / 2, y + u * 5.3, { size: u * 2.8, weight: 900, color: onColor(acc) })
      const kr = m.k(0.5, 0.4, E.out4)
      c.save()
      c.beginPath()
      c.roundRect(x, y, W, H, u * 2.2)
      c.clip()
      c.translate(x + W - u * 8, y + u * 8)
      c.rotate(Math.PI / 4)
      fillRR(c, -u * 16 * kr, -u * 2.4, u * 32 * kr, u * 4.8, 0, '#FDE047')
      text(c, m.s('ribbon'), 0, u * 0.1, { size: u * 2.6, weight: 900, color: '#7C2D12', a: kr })
      c.restore()
      text(c, m.s('text'), x + u * 3, y + u * 13, { size: m.P ? u * 4.4 : u * 3.7, weight: 900, color: '#FFFFFF', align: 'left', maxW: W - u * 6 })
      for (let i = 0; i < 3; i++) {
        const kp = m.k(0.8 + i * 0.35, 0.4, E.out3)
        if (kp <= 0) continue
        const py = y + u * 20 + i * (m.P ? u * 6.6 : u * 5.6)
        m.alpha(k * kp)
        dot(c, x + u * 4.4 + (1 - kp) * u * 3, py, u * 1.2, rgba(acc, 0.25))
        dot(c, x + u * 4.4 + (1 - kp) * u * 3, py, u * 0.55, acc)
        text(c, m.s(`p${i + 1}`), x + u * 7 + (1 - kp) * u * 3, py, { size: m.P ? u * 3.3 : u * 2.8, weight: 700, color: 'rgba(240,244,250,0.95)', align: 'left', maxW: W - u * 10 })
        m.alpha(k)
      }
      text(c, '考查频率', x + u * 3, y + H - u * 4.4, { size: u * 2.3, weight: 700, color: 'rgba(225,232,242,0.7)', align: 'left' })
      const ns = Math.round(clamp(m.n('stars', 5), 1, 5))
      for (let i = 0; i < 5; i++) {
        const ks = m.k(2.0 + i * 0.08, 0.3, E.outBack)
        icon(c, 'star', x + u * 15 + i * u * 3.6, y + H - u * 4.4, u * 3 * clamp(ks, 0, 1.2), i < ns ? '#FDE047' : 'rgba(255,255,255,0.2)', { fill: true })
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'st-mistake-note',
    name: '错题本',
    cat: 'study',
    sec: 7,
    build: 3.6,
    note: '一页错题本：题目抄在上面，「我的答案」被红笔打叉划掉，下面用红笔写上正确答案并圈出关键条件，最后贴上「错因」标签（审题 / 计算 / 概念）。复盘错题 / 讲易错点用',
    params: [P.text('text', '题目', '已知 x² - 5x + 6 = 0，求 x 的值。'), P.text('wrong', '我的答案', 'x = 2'), P.text('right', '正确答案', 'x₁ = 2，x₂ = 3'), P.text('key', '被圈出的关键条件', 'x 的值'), P.text('reason', '错因（/ 分隔）', '漏解/审题不清'), P.accent('#DC2626')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#DC2626')
      const W = m.P ? z.W : m.w * 0.44
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 9 : m.h * 0.14
      const H = m.P ? u * 46 : u * 40
      const k = m.k(0, 0.5, E.out4)
      if (k <= 0) return
      c.save()
      c.translate(0, (1 - k) * u * 5)
      m.alpha(k)
      paper(c, x, y, W, H, u * 1, { tone: ['#FFFDF6', '#F5F0E2'], seed: 607 })
      fillRR(c, x, y, W, u * 6, [u * 1, u * 1, 0, 0], rgba(acc, 0.12))
      text(c, '错题本', x + u * 3, y + u * 3.1, { size: u * 2.8, weight: 900, color: acc, align: 'left' })
      const fs = m.P ? u * 3.3 : u * 2.8
      const q = m.s('text')
      text(c, q, x + u * 3, y + u * 11, { size: fs, weight: 700, color: '#1F2937', align: 'left', maxW: W - u * 6 })
      const key = m.s('key')
      const qi = key ? q.indexOf(key) : -1
      if (qi >= 0) {
        const pre = measure(c, q.slice(0, qi), { size: fs, weight: 700 })
        const kw = measure(c, key, { size: fs, weight: 700 })
        const total = measure(c, q, { size: fs, weight: 700 })
        const sc = Math.min(1, (W - u * 6) / total)
        scribbleRing(c, x + u * 3 + (pre + kw / 2) * sc, y + u * 11, (kw * sc) / 2 + u * 1.6, fs * 0.85, m.k(2.6, 0.45, E.io2), acc, u * 0.4, 3)
      }
      const wy = y + u * 19
      text(c, '我的答案：', x + u * 3, wy, { size: fs * 0.82, weight: 700, color: '#6B7280', align: 'left' })
      const ww = text(c, m.s('wrong'), x + u * 3 + measure(c, '我的答案：', { size: fs * 0.82, weight: 700 }) + u, wy, { size: fs, weight: 700, fam: 'hand', color: '#374151', align: 'left' })
      const wx0 = x + u * 4 + measure(c, '我的答案：', { size: fs * 0.82, weight: 700 })
      const kx = m.k(0.8, 0.35, E.io2)
      line(c, wx0 - u * 0.5, wy, wx0 - u * 0.5 + (ww + u) * kx, wy, acc, u * 0.45)
      cross(c, wx0 + ww + u * 4, wy, u * 3.6, m.k(1.1, 0.3, E.io2), acc, u * 0.55)
      const ry = y + u * 27
      text(c, '正确答案：', x + u * 3, ry, { size: fs * 0.82, weight: 700, color: '#6B7280', align: 'left', a: m.k(1.4, 0.3) })
      text(c, typed(m.s('right'), m.k(1.6, 0.8, E.lin)), x + u * 4 + measure(c, '正确答案：', { size: fs * 0.82, weight: 700 }), ry, { size: fs * 1.1, weight: 800, fam: 'hand', color: acc, align: 'left', maxW: W * 0.62 })
      const reasons = m.s('reason').split(/[/／,，、|]+/).map((s) => s.trim()).filter(Boolean).slice(0, 3)
      let rx = x + u * 3
      text(c, '错因', rx, y + H - u * 6, { size: fs * 0.8, weight: 800, color: '#6B7280', align: 'left', a: m.k(2.8, 0.3) })
      rx += u * 7
      reasons.forEach((s, i) => {
        const kt = m.k(2.9 + i * 0.15, 0.35, E.outBack)
        const tw = measure(c, s, { size: fs * 0.82, weight: 800 }) + u * 3
        if (kt > 0) {
          c.save()
          c.translate(rx + tw / 2, y + H - u * 6)
          c.rotate((i % 2 ? 1 : -1) * 0.05)
          c.scale(clamp(kt, 0, 1.1), clamp(kt, 0, 1.1))
          fillRR(c, -tw / 2, -fs * 0.8, tw, fs * 1.6, u * 0.6, acc)
          text(c, s, 0, u * 0.05, { size: fs * 0.82, weight: 800, color: '#FFFFFF' })
          c.restore()
        }
        rx += tw + u * 1.4
      })
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'st-derivation',
    name: '推导过程',
    cat: 'study',
    sec: 7,
    build: 3.6,
    note: '解题步骤一行一行写出来（每行前面一个 ⇒，后面灰色小字写这一步做了什么），最后一行结果被方框框住并发光。数学 / 物理解题、逻辑推理讲解用。每行写 `算式|说明`，分号分隔',
    params: [P.text('lines', '步骤（算式|说明；分号分隔）', '2x + 6 = 14|原式; 2x = 14 - 6|移项; 2x = 8|合并; x = 4|两边除以 2'), P.accent('#22D3EE')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#22D3EE')
      const rows = m.s('lines').split(/[;；\n]+/).map((s) => s.trim()).filter(Boolean).slice(0, 6).map((s) => {
        const [eq, note] = s.split(/[|｜]/)
        return { eq: (eq ?? '').trim(), note: (note ?? '').trim() }
      })
      const n = rows.length
      if (!n) return
      const fs = m.P ? u * 5.6 : u * 4.8
      const lh = fs * 1.75
      const eqW = Math.max(...rows.map((r) => measure(c, r.eq, { size: fs, weight: 500, fam: 'en', italic: true })))
      const noteW = Math.max(0, ...rows.map((r) => (r.note ? measure(c, `// ${r.note}`, { size: fs * 0.5, weight: 600 }) + u * 4 : 0)))
      // 竖屏整块居中（算式 + 注释一起算宽度），横屏放在右半边
      const x0 = m.P ? Math.max(z.L + u * 4, z.cx - (eqW + noteW) / 2) : m.w * 0.5
      const y0 = m.P ? z.title - u * 6 : m.h * 0.22
      rows.forEach((r, i) => {
        const kr = m.k(0.2 + i * 0.55, 0.45, E.out3)
        if (kr <= 0) return
        const ly = y0 + i * lh
        const last = i === n - 1
        if (i) text(c, '⇒', x0 - u * 1.6, ly, { size: fs * 0.7, weight: 700, color: acc, align: 'right', a: kr, shadow: HALO, blur: u })
        text(c, r.eq, x0 + (1 - kr) * u * 4, ly, { size: fs, weight: last ? 700 : 500, fam: 'en', italic: true, color: '#FFFFFF', align: 'left', a: kr, shadow: HALO, blur: u })
        if (r.note) text(c, `// ${r.note}`, x0 + eqW + u * 4, ly + fs * 0.08, { size: fs * 0.5, weight: 600, color: 'rgba(255,255,255,0.65)', align: 'left', a: m.k(0.45 + i * 0.55, 0.4), shadow: HALO, blur: u })
        if (last) {
          const kb = m.k(0.6 + i * 0.55, 0.5, E.out3)
          const bw = measure(c, r.eq, { size: fs, weight: 700, fam: 'en', italic: true }) + u * 4
          c.shadowColor = rgba(acc, 0.8)
          c.shadowBlur = u * 2 * kb
          c.strokeStyle = acc
          c.lineWidth = u * 0.5
          c.beginPath()
          c.roundRect(x0 - u * 2, ly - fs * 0.85, bw * kb, fs * 1.7, u * 0.8)
          c.stroke()
          c.shadowBlur = 0
          c.shadowColor = 'rgba(0,0,0,0)'
        }
      })
    }
  }),

  motion({
    id: 'st-brain-network',
    name: '记忆神经网络',
    cat: 'study',
    sec: 6,
    build: 2.4,
    note: '一个线描大脑轮廓（左右半球、中间沟回），里面二十多个神经元节点被细线连成网，一道道亮光沿着连线跑过去点亮节点，下方「记忆宫殿」+ 一句话。讲记忆原理 / 大脑 / 学习方法用',
    params: [P.text('text', '大字', '记忆宫殿'), P.text('text2', '小字', '把知识挂在熟悉的场景里'), P.accent('#A78BFA')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#A78BFA')
      const S = m.P ? z.W * 0.4 : u * 26
      const cx = z.cx
      const cy = m.P ? z.title + S * 0.42 : z.mid - u * 4
      const k = m.k(0, 0.6, E.out3)
      // 俯视的大脑：左右两个半球（前窄后宽的卵形），中间一道纵裂，每个半球里几道弯曲的沟回
      const hemi = (side: number): Pt[] => {
        const pts: Pt[] = []
        for (let i = 0; i <= 48; i++) {
          const t = (i / 48) * TAU
          const ex = Math.cos(t)
          const ey = Math.sin(t)
          const back = ey > 0 ? 1.06 : 0.94
          const bump = 1 + 0.035 * Math.sin(t * 11 + side)
          pts.push([cx + side * S * 0.03 + side * S * 0.62 * (1 + ex) * 0.5 * back * bump, cy + ey * S * 0.7 * bump])
        }
        return pts
      }
      glow(c, cx, cy, S * 1.3, acc, 0.22 * k)
      for (const side of [-1, 1]) {
        const pts = hemi(side)
        c.save()
        c.beginPath()
        pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
        c.closePath()
        c.fillStyle = rgba(acc, 0.14 * k)
        c.fill()
        c.clip()
        const kg = m.k(0.3, 0.8, E.io2)
        for (let g = 0; g < 6; g++) {
          const gy = cy - S * 0.55 + g * S * 0.22
          const gyr: Pt[] = []
          for (let j = 0; j <= 24; j++) {
            const gx = cx + side * (S * 0.04 + (j / 24) * S * 0.5)
            gyr.push([gx, gy + Math.sin(j * 0.9 + g * 1.7) * S * 0.035 + (j / 24) * S * 0.04 * (g % 2 ? 1 : -1)])
          }
          polyline(c, gyr, kg, rgba(acc, 0.42), u * 0.3, true)
        }
        c.restore()
        polyline(c, pts, k, rgba(acc, 0.9), u * 0.45, true)
      }
      const R = rng(701)
      const nodes: Pt[] = []
      for (let i = 0; i < 24; i++) {
        let px = 0
        let py = 0
        for (let t = 0; t < 30; t++) {
          px = (R() * 2 - 1) * S * 0.58
          py = (R() * 2 - 1) * S * 0.6
          // 留在两个半球里面，并且避开中间的纵裂
          if ((px * px) / (S * S * 0.34) + (py * py) / (S * S * 0.4) < 1 && Math.abs(px) > S * 0.07) break
        }
        nodes.push([cx + px, cy + py])
      }
      const edges: Array<[number, number]> = []
      nodes.forEach((p, i) => {
        const near = nodes.map((q, j) => [j, Math.hypot(q[0] - p[0], q[1] - p[1])] as [number, number]).filter(([j]) => j !== i).sort((a, b) => a[1] - b[1]).slice(0, 2)
        near.forEach(([j]) => {
          if (!edges.some(([a, b]) => (a === i && b === j) || (a === j && b === i))) edges.push([i, j])
        })
      })
      const ke = m.k(0.5, 0.8)
      edges.forEach(([a, b], ei) => {
        const [x1, y1] = nodes[a]
        const [x2, y2] = nodes[b]
        line(c, x1, y1, x2, y2, rgba('#FFFFFF', 0.18 * ke), Math.max(1, u * 0.14))
        const f = fract(m.t * 0.6 + hash(ei, 3))
        if (m.T > 1 && f < 0.5) {
          const t = f / 0.5
          glow(c, lerp(x1, x2, t), lerp(y1, y2, t), u * 2, '#FFFFFF', 0.8 * bell(t))
        }
      })
      nodes.forEach(([px, py], i) => {
        const kn = m.k(0.5 + i * 0.03, 0.3, E.outBack)
        const lit = 0.4 + 0.6 * bell(fract(m.t * 0.5 + hash(i, 9)))
        dot(c, px, py, u * (0.7 + hash(i, 11) * 0.6) * clamp(kn, 0, 1.2), rgba(i % 3 ? '#FFFFFF' : acc, lit))
      })
      text(c, m.s('text'), cx, cy + S * 0.92, { size: m.P ? u * 6 : u * 5.2, weight: 900, color: '#FFFFFF', a: m.k(1.0, 0.5), maxW: z.W, shadow: HALO, blur: u * 1.2 })
      text(c, m.s('text2'), cx, cy + S * 0.92 + (m.P ? u * 6 : u * 5.2), { size: m.P ? u * 3.2 : u * 2.8, weight: 700, color: acc, a: m.k(1.3, 0.5), maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'st-level-up',
    name: '技能升级',
    cat: 'study',
    sec: 5,
    build: 2.8,
    note: '游戏风格的经验条：技能名 + 等级，像素格经验条从当前经验一格格涨满，满了那一下爆出光芒和星星、弹出「LEVEL UP!」，等级数字从 4 跳到 5。学习成果 / 打卡里程碑 / 技能成长用',
    params: [P.text('text', '技能名', '英语听力'), P.num('from', '原等级', 4, 0, 99, 1), P.num('xp', '起始经验（%）', 55, 0, 99, 1), P.text('text2', '小字', '累计精听 120 小时'), P.accent('#22C55E')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#22C55E')
      const W = m.P ? z.W : m.w * 0.5
      const x = z.cx - W / 2
      const y = m.P ? z.title + u * 15 : z.mid
      const lv = Math.round(m.n('from', 4))
      const xp0 = clamp(m.n('xp', 55) / 100)
      const kf = m.k(0.6, 1.2, E.in2)
      const full = kf >= 1
      const ka = m.k(0, 0.4, E.out3)
      text(c, m.s('text'), x, y - u * 6, { size: m.P ? u * 4.4 : u * 3.8, weight: 900, color: '#FFFFFF', align: 'left', a: ka, shadow: HALO, blur: u })
      const lvS = `Lv.${full ? lv + 1 : lv}`
      const pop = full ? E.outBack2(clamp((m.T - 1.8) / 0.35)) : 1
      c.save()
      c.translate(x + W, y - u * 6)
      c.scale(pop, pop)
      text(c, lvS, 0, 0, { size: m.P ? u * 4.6 : u * 4, weight: 900, fam: 'impact', color: full ? '#FDE047' : '#FFFFFF', align: 'right', a: ka, shadow: HALO, blur: u })
      c.restore()
      const cells = 20
      const cw = W / cells
      const bh = u * 3.6
      fillRR(c, x - u * 0.6, y - bh / 2 - u * 0.6, W + u * 1.2, bh + u * 1.2, u * 0.6, 'rgba(10,12,18,0.85)')
      const fill = lerp(xp0, 1, kf)
      for (let i = 0; i < cells; i++) {
        const on = (i + 1) / cells <= fill + 1e-6
        fillRR(c, x + i * cw + u * 0.2, y - bh / 2, cw - u * 0.4, bh, u * 0.2, on ? (full ? '#FDE047' : acc) : 'rgba(255,255,255,0.1)')
      }
      text(c, `${Math.round(fill * 100)}%`, x + W / 2, y + bh / 2 + u * 3, { size: u * 2.4, weight: 800, fam: 'num', color: 'rgba(255,255,255,0.8)', a: ka, shadow: HALO, blur: u })
      if (full) {
        const kb = clamp((m.T - 1.8) / 0.6)
        c.save()
        c.globalAlpha = m.A * (1 - kb * 0.6)
        rays(c, z.cx, y - u * 18, u * 4, u * 26, 16, m.t * 0.5, lin(c, z.cx - u * 26, 0, z.cx + u * 26, 0, ['rgba(253,224,71,0)', 'rgba(253,224,71,0.55)', 'rgba(253,224,71,0)']), 0.4)
        c.restore()
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU
          const d = u * (8 + 14 * E.out3(kb))
          sparkle(c, z.cx + Math.cos(a) * d * 1.4, y - u * 18 + Math.sin(a) * d, u * 1.6 * (1 - kb * 0.5), '#FFFFFF', 1 - kb * 0.4)
        }
        c.save()
        c.translate(z.cx, y - u * 18)
        c.rotate(-0.06)
        const s = E.outBack2(clamp((m.T - 1.8) / 0.4))
        c.scale(s, s)
        text(c, 'LEVEL UP!', 0, 0, { size: m.P ? u * 10 : u * 8.6, weight: 900, fam: 'impact', color: '#FDE047', stroke: '#7C2D12', sw: u * 1.2, shadow: HALO, blur: u * 1.5 })
        c.restore()
        text(c, m.s('text2'), z.cx, y + bh / 2 + u * 8, { size: m.P ? u * 3.4 : u * 2.9, weight: 700, color: '#FFFFFF', a: kb, maxW: z.W, shadow: HALO, blur: u })
      }
    }
  }),

  motion({
    id: 'st-side-tabs',
    name: '侧边索引标签',
    cat: 'study',
    sec: 6,
    build: 1.8,
    note: '画面右边缘一列彩色索引标签（像书页侧面贴的分类贴）依次滑出来，当前这一章的标签伸得更长、写全章节名，其它只露出短标签。长视频分章 / 课程目录 / 「现在讲到第几部分」用',
    params: [P.text('list', '章节（/ 分隔）', '概念/原理/例题/易错/总结'), P.num('cur', '当前第几个', 3, 1, 8, 1), P.text('text', '当前章节全名', '03 · 典型例题精讲'), P.pick('side', '贴在哪边', 'right', [['right', '右边'], ['left', '左边']])],
    draw(m) {
      const { c, u, w, h } = m
      const items = m.s('list').split(/[/／,，、|]+/).map((s) => s.trim()).filter(Boolean).slice(0, 8)
      const n = items.length
      if (!n) return
      const cur = Math.round(clamp(m.n('cur', 3), 1, n)) - 1
      const left = m.s('side', 'right') === 'left'
      const top = m.P ? h * 0.2 : h * 0.16
      const th = m.P ? u * 7.4 : u * 6.4
      const gap = u * 1
      const pal = ['#F87171', '#FBBF24', '#34D399', '#60A5FA', '#A78BFA', '#F472B6', '#2DD4BF', '#FB923C']
      const fs = m.P ? u * 2.8 : u * 2.4
      items.forEach((s, i) => {
        const on = i === cur
        const k = m.k(0.1 + i * 0.1, 0.45, E.out4)
        const label = on ? m.s('text') || s : s
        const tw = (on ? measure(c, label, { size: fs * 1.1, weight: 900 }) + u * 6 : measure(c, s, { size: fs, weight: 800 }) + u * 5)
        const ext = on ? tw : tw
        const y = top + i * (th + gap)
        const x = left ? -ext + ext * k : w - ext * k
        const col = pal[i % pal.length]
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.3)'
        c.shadowBlur = u * 1.2
        fillRR(c, x, y, ext + u * 2, th, left ? [0, th * 0.3, th * 0.3, 0] : [th * 0.3, 0, 0, th * 0.3], on ? col : rgba(col, 0.82))
        c.restore()
        if (on) fillRR(c, left ? x + ext - u * 1.4 : x + u * 0.8, y + th * 0.25, u * 0.6, th * 0.5, u * 0.3, '#FFFFFF')
        text(c, label, left ? x + ext - u * 2.6 : x + u * 2.6, y + th / 2, { size: on ? fs * 1.1 : fs, weight: on ? 900 : 800, color: onColor(col), align: left ? 'right' : 'left', a: clamp(k * 1.5) })
      })
    }
  }),

  motion({
    id: 'st-study-room',
    name: '线上自习室',
    cat: 'study',
    sec: 8,
    build: 1.2,
    note: '自习室状态卡：绿点「自习中」，大号计时器从起始时长一直往上走，下面一排叠在一起的小头像 +「1,286 人正在学习」，最下面写在学什么。学习直播 / Study with me / 陪伴学习全程挂着用',
    params: [P.text('text', '房间名', '考研自习室 · 安静区'), P.text('start', '已学习（时:分:秒）', '02:35:12'), P.text('people', '在线人数', '1,286'), P.text('task', '在学什么', '正在学：线性代数 · 特征值'), P.accent('#22C55E')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#22C55E')
      const W = m.P ? z.W * 0.86 : m.w * 0.36
      const x = m.P ? z.cx - W / 2 : z.L
      const y = m.P ? z.title - u * 6 : m.h * 0.14
      const H = W * 0.62
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      glass(c, x, y, W, H, u * 2.4, { a: 0.88 })
      const br = 0.5 + 0.5 * Math.sin(m.t * 3)
      dot(c, x + u * 4, y + u * 4.4, u * 1.6 * (0.8 + br * 0.4), rgba(acc, 0.3))
      dot(c, x + u * 4, y + u * 4.4, u * 0.9, acc)
      text(c, m.s('text'), x + u * 6.6, y + u * 4.4, { size: m.P ? u * 3 : u * 2.6, weight: 800, color: '#FFFFFF', align: 'left', maxW: W - u * 9 })
      const [hh, mm, ss] = m.s('start', '02:35:12').split(':').map((v) => Number(v) || 0)
      const sec = hh * 3600 + mm * 60 + ss + Math.floor(m.t)
      const pad = (v: number): string => String(Math.floor(v)).padStart(2, '0')
      text(c, `${pad(sec / 3600)}:${pad((sec % 3600) / 60)}:${pad(sec % 60)}`, x + W / 2, y + H * 0.42, { size: H * 0.24, weight: 800, fam: 'num', color: '#FFFFFF' })
      const ay = y + H * 0.68
      const ar = u * 2.2
      const R = rng(809)
      for (let i = 0; i < 5; i++) {
        const ax = x + u * 4 + i * ar * 1.4
        dot(c, ax, ay, ar + u * 0.3, '#1F2937')
        dot(c, ax, ay, ar, `hsl(${Math.floor(R() * 360)} 55% 62%)`)
        icon(c, 'user', ax, ay + u * 0.2, ar * 1.3, 'rgba(255,255,255,0.9)', { fill: true })
      }
      text(c, `${m.s('people')} 人正在学习`, x + u * 4 + 5 * ar * 1.4 + u * 1, ay, { size: m.P ? u * 2.8 : u * 2.4, weight: 700, color: 'rgba(230,236,245,0.9)', align: 'left' })
      line(c, x + u * 3, y + H * 0.82, x + W - u * 3, y + H * 0.82, 'rgba(255,255,255,0.1)', Math.max(1, u * 0.12))
      text(c, m.s('task'), x + u * 3.4, y + H * 0.91, { size: m.P ? u * 2.8 : u * 2.4, weight: 700, color: acc, align: 'left', maxW: W - u * 6 })
      m.alpha(1)
    }
  }),

  motion({
    id: 'st-course-ring',
    name: '课程章节进度环',
    cat: 'study',
    sec: 5.5,
    build: 2.4,
    note: '一圈分成 N 段的进度环（一段一章）：学完的段依次亮起，当前这一章那段一闪一闪，环心大字「第 3 章」+「共 12 章」，下面写章节名和完成百分比。系列课程 / 学习进度汇报用',
    params: [P.num('cur', '当前第几章', 4, 1, 40, 1), P.num('total', '一共几章', 12, 2, 40, 1), P.text('text', '章节名', '函数的单调性与极值'), P.accent('#6366F1')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#6366F1')
      const total = Math.round(clamp(m.n('total', 12), 2, 40))
      const cur = Math.round(clamp(m.n('cur', 4), 1, total))
      const R = m.P ? u * 15 : u * 13
      const cx = z.cx
      const cy = m.P ? z.title + u * 8 : z.mid - u * 4
      const k = m.k(0, 0.5, E.outBack)
      c.save()
      c.translate(cx, cy)
      c.scale(clamp(k, 0, 1.08), clamp(k, 0, 1.08))
      dot(c, 0, 0, R * 1.18, 'rgba(12,14,20,0.6)')
      const seg = TAU / total
      const gapA = Math.min(0.08, seg * 0.18)
      for (let i = 0; i < total; i++) {
        const a0 = -Math.PI / 2 + i * seg + gapA / 2
        const a1 = a0 + seg - gapA
        const kk = m.k(0.4 + (i / total) * 1.2, 0.25)
        const done = i < cur - 1
        const on = i === cur - 1
        let col = 'rgba(255,255,255,0.14)'
        if (done && kk > 0) col = rgba(acc, 0.35 + 0.65 * kk)
        if (on && kk > 0) col = rgba('#FDE047', 0.55 + 0.45 * Math.sin(m.t * 5) ** 2)
        c.strokeStyle = col
        c.lineWidth = R * 0.16
        c.beginPath()
        c.arc(0, 0, R, a0, a1)
        c.stroke()
      }
      text(c, `第 ${Math.round(cur * m.k(0.4, 1.2, E.out3))} 章`, 0, -R * 0.08, { size: R * 0.34, weight: 900, color: '#FFFFFF', maxW: R * 1.5 })
      text(c, `共 ${total} 章`, 0, R * 0.3, { size: R * 0.15, weight: 700, color: 'rgba(255,255,255,0.7)' })
      c.restore()
      text(c, m.s('text'), cx, cy + R * 1.18 + u * 4.4, { size: m.P ? u * 4.2 : u * 3.6, weight: 900, color: '#FFFFFF', a: m.k(1.4, 0.5), maxW: z.W, shadow: HALO, blur: u })
      text(c, `已完成 ${Math.round(((cur - 1) / total) * 100)}%`, cx, cy + R * 1.18 + u * 9.4, { size: m.P ? u * 3 : u * 2.6, weight: 800, fam: 'num', color: acc, a: m.k(1.6, 0.5), shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'st-emphasis-dots',
    name: '着重号',
    cat: 'study',
    sec: 5,
    build: 2.2,
    note: '语文课本里的着重号：一句话写出来，**词** 标出的那几个字下面一个字一个字点上小圆点（同时变成强调色），可选再加一道波浪线。古文字词 / 关键词强调 / 语文讲解用',
    params: [P.text('text', '句子（**词** 加着重号）', '学而**时习**之，不亦**说**乎'), P.flag('wave', '同时画波浪线', false), P.accent('#EF4444')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#EF4444')
      const { list, hi } = richChars(m.s('text'))
      const n = list.length
      if (!n) return
      let fs = m.P ? u * 7.4 : u * 6.4
      const raw = list.reduce((a, ch) => a + measure(c, ch, { size: fs, weight: 700, fam: 'kai' }), 0)
      if (raw > z.W) fs *= z.W / raw
      const y = m.P ? z.title + u * 4 : z.mid - u * 4
      const ws = list.map((ch) => measure(c, ch, { size: fs, weight: 700, fam: 'kai' }))
      const total = ws.reduce((a, b) => a + b, 0)
      let x = z.cx - total / 2
      const k = m.k(0, 0.5, E.out3)
      let hiIdx = 0
      list.forEach((ch, i) => {
        const cxx = x + ws[i] / 2
        const isHi = hi[i]
        const kd = isHi ? m.k(0.7 + hiIdx * 0.18, 0.3, E.outBack) : 0
        text(c, ch, cxx, y, { size: fs, weight: 700, fam: 'kai', color: isHi && kd > 0.5 ? acc : '#FFFFFF', a: k, shadow: HALO, blur: u * 1.2, stroke: 'rgba(0,0,0,0.35)', sw: u * 0.4 })
        if (isHi) {
          if (kd > 0) dot(c, cxx, y + fs * 0.72, fs * 0.075 * clamp(kd, 0, 1.3), acc)
          hiIdx++
        }
        x += ws[i]
      })
      if (m.b('wave', false)) {
        let wx = z.cx - total / 2
        let started = -1
        const kw = m.k(1.4, 0.8, E.io2)
        for (let i = 0; i <= n; i++) {
          const isHi = i < n && hi[i]
          if (isHi && started < 0) started = wx
          if (!isHi && started >= 0) {
            const pts: Pt[] = []
            for (let j = 0; j <= 30; j++) {
              const px = lerp(started, wx, j / 30)
              pts.push([px, y + fs * 0.92 + Math.sin(j * 1.1) * u * 0.5])
            }
            polyline(c, pts, kw, acc, u * 0.35)
            started = -1
          }
          if (i < n) wx += ws[i]
        }
      }
    }
  }),

  motion({
    id: 'st-pinyin',
    name: '田字格拼音',
    cat: 'study',
    sec: 6,
    build: 2.8,
    note: '小学语文本样式：每个字一个红线田字格（米字虚线辅助线），字一个个写进格子里，拼音同时出现在上方的四线格里。识字 / 拼音教学 / 生字讲解用。拼音用空格分开，和字一一对应',
    params: [P.text('text', '汉字', '春眠不觉晓'), P.text('pinyin', '拼音（空格分隔）', 'chūn mián bù jué xiǎo'), P.accent('#DC2626')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#DC2626')
      const chs = Array.from(m.s('text').replace(/\s+/g, '')).slice(0, 8)
      const py = m.s('pinyin').split(/\s+/).filter(Boolean)
      const n = chs.length
      if (!n) return
      const cell = Math.min(m.P ? u * 16 : u * 14, (z.W - u * 1 * (n - 1)) / n)
      const gap = u * 1
      const total = cell * n + gap * (n - 1)
      const x0 = z.cx - total / 2
      const y = m.P ? z.title + u * 4 : z.mid - u * 2
      const k = m.k(0, 0.5, E.out3)
      const pyH = cell * 0.42
      chs.forEach((ch, i) => {
        const x = x0 + i * (cell + gap)
        const kc = m.k(0.1 + i * 0.08, 0.35, E.outBack)
        if (kc <= 0) return
        m.alpha(k)
        fillRR(c, x, y - pyH - u * 0.6, cell, pyH, 0, 'rgba(255,255,255,0.92)')
        for (let j = 0; j < 4; j++) line(c, x, y - pyH - u * 0.6 + (pyH * j) / 3, x + cell, y - pyH - u * 0.6 + (pyH * j) / 3, rgba(acc, j === 0 || j === 3 ? 0.6 : 0.3), Math.max(1, u * 0.12))
        fillRR(c, x, y, cell, cell, 0, 'rgba(255,255,255,0.94)')
        c.strokeStyle = acc
        c.lineWidth = Math.max(1, u * 0.3)
        c.strokeRect(x, y, cell, cell)
        c.save()
        c.setLineDash([u * 0.6, u * 0.6])
        line(c, x, y + cell / 2, x + cell, y + cell / 2, rgba(acc, 0.5), Math.max(1, u * 0.14))
        line(c, x + cell / 2, y, x + cell / 2, y + cell, rgba(acc, 0.5), Math.max(1, u * 0.14))
        line(c, x, y, x + cell, y + cell, rgba(acc, 0.25), Math.max(1, u * 0.12))
        line(c, x + cell, y, x, y + cell, rgba(acc, 0.25), Math.max(1, u * 0.12))
        c.restore()
        const kw = m.k(0.7 + i * 0.32, 0.4, E.out2)
        if (kw > 0) {
          c.save()
          c.beginPath()
          c.rect(x, y, cell, cell * kw)
          c.clip()
          text(c, ch, x + cell / 2, y + cell * 0.53, { size: cell * 0.78, weight: 400, fam: 'kai', color: '#111827' })
          c.restore()
          // 拼音用中文字体：带声调的 ǎ / ǚ 西文衬线字体里常常没有，会拆成字母 + 浮着的符号
          text(c, py[i] ?? '', x + cell / 2, y - pyH / 2 - u * 0.6, { size: pyH * 0.62, weight: 500, fam: 'sans', color: '#1F2937', a: kw, maxW: cell * 0.96 })
        }
        m.alpha(1)
      })
    }
  }),

  motion({
    id: 'st-function-graph',
    name: '函数图像',
    cat: 'study',
    sec: 6,
    build: 2.6,
    note: '一张带网格的坐标系：函数曲线从左往右画出来，一个点沿曲线滑动，虚线投影到两条坐标轴上，旁边实时显示 (x, y)。可选抛物线 / 正弦 / 一次函数 / 指数 / 反比例。数学讲解用',
    params: [P.pick('fn', '函数', 'quad', [['quad', 'y = x²'], ['sin', 'y = sin x'], ['line', 'y = 2x + 1'], ['exp', 'y = 2ˣ'], ['inv', 'y = 1 / x']]), P.text('text', '标题（留空显示表达式）', ''), P.accent('#38BDF8')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#38BDF8')
      const fnKey = m.s('fn', 'quad')
      const defs: Record<string, { f: (x: number) => number; xr: [number, number]; yr: [number, number]; label: string }> = {
        quad: { f: (x) => x * x, xr: [-3, 3], yr: [-1, 9], label: 'y = x²' },
        sin: { f: (x) => Math.sin(x), xr: [-Math.PI * 2, Math.PI * 2], yr: [-1.5, 1.5], label: 'y = sin x' },
        line: { f: (x) => 2 * x + 1, xr: [-3, 3], yr: [-5, 7], label: 'y = 2x + 1' },
        exp: { f: (x) => Math.pow(2, x), xr: [-3, 3.2], yr: [-1, 9], label: 'y = 2ˣ' },
        inv: { f: (x) => 1 / x, xr: [-4, 4], yr: [-4, 4], label: 'y = 1 / x' }
      }
      const d = defs[fnKey] ?? defs.quad
      const W = m.P ? z.W : m.w * 0.48
      const H = W * (m.P ? 0.86 : 0.7)
      const x0 = m.P ? z.L : z.R - W
      const y0 = m.P ? z.title - u * 7 : m.h * 0.14
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      glass(c, x0, y0, W, H, u * 2, { a: 0.86 })
      const pad = u * 4
      const gx = x0 + pad
      const gy = y0 + pad + u * 4
      const gw = W - pad * 2
      const gh = H - pad * 2 - u * 4
      const X = (v: number): number => gx + ((v - d.xr[0]) / (d.xr[1] - d.xr[0])) * gw
      const Y = (v: number): number => gy + gh - ((v - d.yr[0]) / (d.yr[1] - d.yr[0])) * gh
      for (let i = 0; i <= 10; i++) {
        line(c, gx + (gw * i) / 10, gy, gx + (gw * i) / 10, gy + gh, 'rgba(255,255,255,0.06)', Math.max(1, u * 0.1))
        line(c, gx, gy + (gh * i) / 10, gx + gw, gy + (gh * i) / 10, 'rgba(255,255,255,0.06)', Math.max(1, u * 0.1))
      }
      const ax = clamp(X(0), gx, gx + gw)
      const ay = clamp(Y(0), gy, gy + gh)
      line(c, gx, ay, gx + gw, ay, 'rgba(255,255,255,0.7)', u * 0.25)
      line(c, ax, gy, ax, gy + gh, 'rgba(255,255,255,0.7)', u * 0.25)
      text(c, 'x', gx + gw - u * 1, ay - u * 2, { size: u * 2.4, weight: 700, fam: 'en', italic: true, color: 'rgba(255,255,255,0.8)' })
      text(c, 'y', ax + u * 2, gy + u * 1.2, { size: u * 2.4, weight: 700, fam: 'en', italic: true, color: 'rgba(255,255,255,0.8)' })
      text(c, m.s('text') || d.label, x0 + u * 3, y0 + u * 4.4, { size: m.P ? u * 4 : u * 3.4, weight: 800, fam: 'en', italic: true, color: acc, align: 'left' })
      const kc = m.k(0.5, 1.6, E.io2)
      const segs: Pt[][] = [[]]
      const N = 160
      for (let i = 0; i <= N; i++) {
        const xv = lerp(d.xr[0], d.xr[1], i / N)
        const yv = d.f(xv)
        if (!Number.isFinite(yv) || yv < d.yr[0] - 2 || yv > d.yr[1] + 2) {
          if (segs[segs.length - 1].length) segs.push([])
          continue
        }
        segs[segs.length - 1].push([X(xv), Y(yv)])
      }
      c.save()
      c.beginPath()
      c.rect(gx, gy, gw * kc, gh)
      c.clip()
      c.shadowColor = rgba(acc, 0.8)
      c.shadowBlur = u
      for (const sgm of segs) if (sgm.length > 1) polyline(c, sgm, 1, acc, u * 0.55)
      c.restore()
      if (kc >= 1) {
        const ph = 0.5 + 0.42 * Math.sin((m.t - 2.1) * 0.9)
        let xv = lerp(d.xr[0], d.xr[1], ph)
        if (fnKey === 'inv' && Math.abs(xv) < 0.3) xv = 0.3 * Math.sign(xv || 1)
        const yv = d.f(xv)
        if (Number.isFinite(yv) && yv >= d.yr[0] && yv <= d.yr[1]) {
          const px = X(xv)
          const py = Y(yv)
          c.save()
          c.setLineDash([u * 0.6, u * 0.6])
          line(c, px, py, px, ay, 'rgba(255,255,255,0.6)', Math.max(1, u * 0.18))
          line(c, px, py, ax, py, 'rgba(255,255,255,0.6)', Math.max(1, u * 0.18))
          c.restore()
          dot(c, px, py, u * 1.4, '#FFFFFF')
          dot(c, px, py, u * 0.8, acc)
          const lab = `(${xv.toFixed(1)}, ${yv.toFixed(1)})`
          const lw = measure(c, lab, { size: u * 2.4, weight: 800, fam: 'num' }) + u * 2
          const lx = clamp(px + u * 2, gx, gx + gw - lw)
          fillRR(c, lx, py - u * 5.2, lw, u * 3.4, u * 0.8, 'rgba(10,12,18,0.8)')
          text(c, lab, lx + lw / 2, py - u * 3.5, { size: u * 2.4, weight: 800, fam: 'num', color: '#FFFFFF' })
        }
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'st-pythagoras',
    name: '勾股定理图解',
    cat: 'study',
    sec: 6.5,
    build: 3.2,
    note: '一个直角三角形先画出来（直角处画小方块），三条边外侧依次长出正方形并填色、写上面积 a² / b² / c²，最后两个小正方形的面积加起来等于大正方形，公式 a² + b² = c² 亮出来。数学讲解用',
    params: [P.num('a', '直角边 a', 3, 1, 12, 1), P.num('b', '直角边 b', 4, 1, 12, 1), P.accent('#F59E0B')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F59E0B')
      const a = clamp(m.n('a', 3), 1, 12)
      const b = clamp(m.n('b', 4), 1, 12)
      const cc = Math.hypot(a, b)
      // 整个图（三角形 + 三个外接正方形）的外框：横向 -a … a+b，纵向 -(a+b) … b（以直角顶点为原点、单位 = 边长 1）
      const boxW = m.P ? z.W : m.w * 0.46
      const boxH = m.P ? m.h * 0.4 : m.h * 0.7
      const unit = Math.min(boxW / (2 * a + b), boxH / (a + 2 * b))
      const fcx = m.P ? z.cx : m.w * 0.68
      const fcy = m.P ? m.h * 0.36 : m.h * 0.5
      const ox = fcx - (b / 2) * unit
      const oy = fcy + (a / 2) * unit
      const A: Pt = [ox, oy]
      const B: Pt = [ox + b * unit, oy]
      const C: Pt = [ox, oy - a * unit]
      const kt = m.k(0, 0.7, E.io2)
      polyline(c, [A, B, C, A], kt, '#FFFFFF', u * 0.5)
      if (kt >= 1) {
        c.strokeStyle = '#FFFFFF'
        c.lineWidth = u * 0.25
        c.strokeRect(ox, oy - u * 2.4, u * 2.4, u * 2.4)
      }
      const sq = (p: Pt, q: Pt, col: string, k: number, label: string): void => {
        if (k <= 0) return
        const dx = q[0] - p[0]
        const dy = q[1] - p[1]
        // 三条边按 C→A→B→C 走（屏幕坐标下逆时针），(-dy, dx) 指向三角形外侧
        const nx = -dy
        const ny = dx
        const pts: Pt[] = [p, q, [q[0] + nx * k, q[1] + ny * k], [p[0] + nx * k, p[1] + ny * k]]
        c.beginPath()
        pts.forEach((pt, i) => (i ? c.lineTo(pt[0], pt[1]) : c.moveTo(pt[0], pt[1])))
        c.closePath()
        c.fillStyle = rgba(col, 0.42)
        c.fill()
        c.strokeStyle = col
        c.lineWidth = u * 0.35
        c.stroke()
        const mx = (p[0] + q[0]) / 2 + nx * 0.5 * k
        const my = (p[1] + q[1]) / 2 + ny * 0.5 * k
        text(c, label, mx, my, { size: Math.min(u * 4.4, Math.hypot(dx, dy) * 0.28), weight: 900, fam: 'en', italic: true, color: '#FFFFFF', a: clamp(k * 2 - 1), shadow: HALO, blur: u })
      }
      sq(C, A, '#60A5FA', m.k(0.8, 0.6, E.out3), `a² = ${a * a}`)
      sq(A, B, '#34D399', m.k(1.3, 0.6, E.out3), `b² = ${b * b}`)
      sq(B, C, acc, m.k(1.8, 0.7, E.out3), `c² = ${Number((cc * cc).toFixed(2))}`)
      const kf = m.k(2.6, 0.5, E.outBack)
      if (kf > 0) {
        const fy = m.P ? oy + b * unit + u * 9 : m.h * 0.46
        c.save()
        c.translate(m.P ? z.cx : m.w * 0.24, fy)
        c.scale(clamp(kf, 0, 1.1), clamp(kf, 0, 1.1))
        text(c, 'a² + b² = c²', 0, 0, { size: m.P ? u * 8 : u * 7, weight: 700, fam: 'en', italic: true, color: '#FFFFFF', shadow: rgba(acc, 0.9), blur: u * 2 })
        text(c, `${a * a} + ${b * b} = ${Number((cc * cc).toFixed(2))}`, 0, m.P ? u * 7 : u * 6, { size: m.P ? u * 3.6 : u * 3.1, weight: 800, fam: 'num', color: acc })
        c.restore()
      }
    }
  }),

  motion({
    id: 'st-grammar-tree',
    name: '句子成分分析',
    cat: 'study',
    sec: 6,
    build: 2.8,
    note: '一句英文（或中文）按成分分成几块，每块下面依次画出彩色括号并标上成分名（主语 / 谓语 / 宾语 / 状语…），主干成分颜色更重。英语语法 / 语文病句分析用。词块用 | 分隔，成分名也用 | 分隔',
    params: [P.text('text', '句子（| 分隔词块）', 'She | has been learning | Japanese | for three years'), P.text('roles', '成分（| 分隔）', '主语|谓语|宾语|状语'), P.accent('#F472B6')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F472B6')
      const chunks = m.s('text').split(/[|｜]/).map((s) => s.trim()).filter(Boolean)
      const roles = m.s('roles').split(/[|｜]/).map((s) => s.trim())
      const n = chunks.length
      if (!n) return
      let fs = m.P ? u * 6 : u * 5.2
      const gap = u * 2.2
      let widths = chunks.map((s) => measure(c, s, { size: fs, weight: 700, fam: 'en' }))
      let total = widths.reduce((a, b) => a + b, 0) + gap * (n - 1)
      if (total > z.W) {
        fs *= z.W / total
        widths = chunks.map((s) => measure(c, s, { size: fs, weight: 700, fam: 'en' }))
        total = z.W
      }
      const y = m.P ? z.title + u * 4 : z.mid - u * 6
      const pal = ['#60A5FA', '#F87171', '#34D399', '#FBBF24', '#A78BFA', acc]
      let x = z.cx - total / 2
      chunks.forEach((s, i) => {
        const k = m.k(0.1 + i * 0.15, 0.4, E.out3)
        const col = pal[i % pal.length]
        text(c, s, x + widths[i] / 2, y - (1 - k) * u * 2, { size: fs, weight: 700, fam: 'en', color: '#FFFFFF', a: k, shadow: HALO, blur: u * 1.2 })
        const kb = m.k(0.9 + i * 0.3, 0.4, E.io2)
        if (kb > 0) {
          const by = y + fs * 0.7
          const bx0 = x
          const bx1 = x + widths[i]
          const mid = (bx0 + bx1) / 2
          const pts: Pt[] = [[bx0, by], [bx0 + u * 1.2, by + u * 2], [mid - u * 1.2, by + u * 2], [mid, by + u * 3.4], [mid + u * 1.2, by + u * 2], [bx1 - u * 1.2, by + u * 2], [bx1, by]]
          polyline(c, pts, kb, col, u * 0.45)
          const role = roles[i] ?? ''
          if (role) {
            const rs = m.P ? u * 3 : u * 2.6
            const rw = measure(c, role, { size: rs, weight: 900 }) + u * 2.4
            const main = /主|谓|宾|subject|verb|object/i.test(role)
            c.save()
            c.translate(mid, by + u * 7)
            c.scale(clamp(kb, 0, 1), clamp(kb, 0, 1))
            fillRR(c, -rw / 2, -rs * 0.85, rw, rs * 1.7, rs * 0.85, main ? col : rgba(col, 0.35))
            text(c, role, 0, u * 0.05, { size: rs, weight: 900, color: main ? onColor(col) : '#FFFFFF' })
            c.restore()
          }
        }
        x += widths[i] + gap
      })
    }
  }),

  motion({
    id: 'st-poem-vertical',
    name: '古诗竖排',
    cat: 'study',
    sec: 7,
    build: 3.8,
    note: '宣纸底的竖排古诗：从右往左，先是诗题、作者，再一列一列写出诗句（每列从上往下逐字晕开，像墨落在纸上），最后左下角盖一枚朱红印章。古诗词赏析 / 语文课 / 国风内容用',
    params: [P.text('title', '诗题', '静夜思'), P.text('author', '作者', '〔唐〕李白'), P.text('lines', '诗句（/ 分隔）', '床前明月光/疑是地上霜/举头望明月/低头思故乡'), P.text('seal', '印章字', '诗韵'), P.accent('#B91C1C')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#B91C1C')
      const lines = m.s('lines').split(/[/／|]+/).map((s) => s.trim()).filter(Boolean).slice(0, 8)
      const cols = [m.s('title'), m.s('author'), ...lines]
      const maxChars = Math.max(...cols.map((s) => Array.from(s).length), 5)
      const W = m.P ? z.W : m.w * 0.5
      const colW = W / (cols.length + 1.2)
      const fs = Math.min(colW * 0.72, ((m.P ? m.h * 0.42 : m.h * 0.64) - u * 8) / (maxChars * 1.12))
      const H = fs * 1.12 * maxChars + u * 10
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 9 : m.h * 0.12
      const k = m.k(0, 0.6, E.out3)
      if (k <= 0) return
      m.alpha(k)
      paper(c, x, y, W, H, u * 0.4, { tone: ['#F7F1E3', '#EADFC8'], seed: 907 })
      strokeRR(c, x + u * 1.2, y + u * 1.2, W - u * 2.4, H - u * 2.4, 0, rgba(acc, 0.35), Math.max(1, u * 0.14))
      let ci = 0
      let t0 = 0.4
      cols.forEach((s, i) => {
        const chs = Array.from(s)
        const cx = x + W - colW * (i + 0.85)
        const isTitle = i === 0
        const isAuthor = i === 1
        const size = isTitle ? fs * 1.08 : isAuthor ? fs * 0.62 : fs
        const step = isAuthor ? size * 1.3 : size * 1.12
        const top = y + u * 5 + (isAuthor ? fs * 0.6 : 0)
        chs.forEach((ch, j) => {
          const kc = m.k(t0 + j * 0.07, 0.35, E.out2)
          if (kc <= 0) return
          text(c, ch, cx, top + step * (j + 0.5), { size, weight: isTitle ? 900 : 600, fam: 'kai', color: isAuthor ? '#6B4E2E' : '#1C1917', a: kc, shadow: kc < 1 ? 'rgba(28,25,23,0.4)' : undefined, blur: (1 - kc) * u * 3 })
        })
        t0 += chs.length * 0.07 + 0.15
        ci++
      })
      void ci
      const ks = m.k(t0, 0.22, E.in2)
      if (ks > 0) {
        const ss = Math.min(colW * 0.8, u * 9)
        c.save()
        c.translate(x + colW * 0.6, y + H - ss * 0.9)
        c.scale(lerp(1.5, 1, ks), lerp(1.5, 1, ks))
        c.globalAlpha = m.A * k * clamp(ks) * 0.9
        fillRR(c, -ss / 2, -ss / 2, ss, ss, u * 0.4, acc)
        const sc = Array.from(m.s('seal')).slice(0, 4)
        if (sc.length <= 2) sc.forEach((ch, j) => text(c, ch, 0, -ss * 0.22 + j * ss * 0.44, { size: ss * 0.38, weight: 900, fam: 'kai', color: '#FBEAEA' }))
        else sc.forEach((ch, j) => text(c, ch, (j < 2 ? ss * 0.22 : -ss * 0.22), -ss * 0.22 + (j % 2) * ss * 0.44, { size: ss * 0.36, weight: 900, fam: 'kai', color: '#FBEAEA' }))
        c.restore()
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'st-quadrant',
    name: '四象限时间管理',
    cat: 'study',
    sec: 6.5,
    build: 3,
    note: '艾森豪威尔矩阵：十字坐标轴画出来（横轴紧急、纵轴重要），四个象限各一种底色和名称，每个象限的事项胶囊一个个掉进去。时间管理 / 优先级排序 / 任务规划用',
    params: [P.text('q1', '重要且紧急（/ 分隔）', '明早的考试/交作业'), P.text('q2', '重要不紧急', '每天背单词/锻炼身体'), P.text('q3', '紧急不重要', '群消息/临时跑腿'), P.text('q4', '不重要不紧急', '刷短视频/漫无目的逛'), P.accent('#EF4444')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const W = m.P ? z.W : m.w * 0.5
      const H = W * (m.P ? 1.0 : 0.78)
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 9 : m.h * 0.12
      const cx = x + W / 2
      const cy = y + H / 2
      const ka = m.k(0, 0.6, E.io2)
      const quads: Array<[string, string, string, number, number]> = [
        ['重要 · 紧急', m.s('q1'), m.col('accent', '#EF4444'), 1, -1],
        ['重要 · 不紧急', m.s('q2'), '#22C55E', -1, -1],
        ['紧急 · 不重要', m.s('q3'), '#F59E0B', 1, 1],
        ['不重要 · 不紧急', m.s('q4'), '#94A3B8', -1, 1]
      ]
      quads.forEach(([name, items, col, sx, sy], qi) => {
        const kq = m.k(0.3 + qi * 0.15, 0.45, E.out3)
        if (kq <= 0) return
        const qx = sx > 0 ? cx + u * 0.6 : x
        const qy = sy > 0 ? cy + u * 0.6 : y
        const qw = W / 2 - u * 0.6
        const qh = H / 2 - u * 0.6
        m.alpha(kq)
        fillRR(c, qx, qy, qw, qh, u * 1.6, rgba(col, 0.2))
        strokeRR(c, qx, qy, qw, qh, u * 1.6, rgba(col, 0.6), Math.max(1, u * 0.2))
        text(c, name, qx + u * 2, qy + u * 3.4, { size: m.P ? u * 2.8 : u * 2.4, weight: 900, color: col, align: 'left', maxW: qw - u * 3 })
        m.alpha(1)
        const list = items.split(/[/／,，、|]+/).map((s) => s.trim()).filter(Boolean).slice(0, 3)
        list.forEach((s, i) => {
          const kd = m.k(1.0 + qi * 0.35 + i * 0.15, 0.45, E.outBounce)
          if (kd <= 0) return
          const fs = m.P ? u * 2.8 : u * 2.4
          const pw = Math.min(qw - u * 3, measure(c, s, { size: fs, weight: 700 }) + u * 3)
          const px = qx + u * 1.6
          const py = qy + u * 8 + i * fs * 2.3
          c.save()
          c.translate(0, -(1 - kd) * u * 10)
          c.globalAlpha = m.A * clamp(kd * 2)
          fillRR(c, px, py - fs * 0.9, pw, fs * 1.8, fs * 0.9, 'rgba(255,255,255,0.92)')
          text(c, s, px + pw / 2, py + u * 0.05, { size: fs, weight: 700, color: '#1F2937', maxW: pw - u * 2 })
          c.restore()
        })
      })
      line(c, cx, cy - (H / 2) * ka, cx, cy + (H / 2) * ka, 'rgba(255,255,255,0.85)', u * 0.35)
      line(c, cx - (W / 2) * ka, cy, cx + (W / 2) * ka, cy, 'rgba(255,255,255,0.85)', u * 0.35)
      if (ka >= 1) {
        text(c, '重要 ↑', cx, y - u * 2.2, { size: u * 2.4, weight: 800, color: '#FFFFFF', shadow: HALO, blur: u })
        text(c, '紧急 →', x + W, cy + u * 2.6, { size: u * 2.2, weight: 800, color: '#FFFFFF', align: 'right', shadow: HALO, blur: u })
      }
    }
  }),

  motion({
    id: 'st-bookmark-tassel',
    name: '流苏书签金句',
    cat: 'study',
    sec: 6,
    build: 2,
    note: '一枚竖长的书签从上面滑下来，顶部圆孔系着一条流苏来回荡（带阻尼摆动），书签上一句书摘竖排或横排写出、下面署名，底部一枝小叶子装饰。读书摘抄 / 金句分享 / 文艺向内容用',
    params: [P.text('text', '书摘', '凡是过往，皆为序章'), P.text('from', '出处', '—— 莎士比亚《暴风雨》'), P.color('card', '书签颜色', '#F4EBDD'), P.accent('#B45309')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#B45309')
      const cardC = m.col('card', '#F4EBDD')
      const W = m.P ? u * 26 : u * 22
      const H = W * 2.6
      const cx = m.P ? z.cx : z.R - W
      const k = m.k(0, 0.6, E.out4)
      const y = (m.P ? z.top - u * 2 : m.h * 0.1) - (1 - k) * H * 0.6
      if (k <= 0) return
      c.save()
      c.globalAlpha = m.A * clamp(k * 1.4)
      c.shadowColor = 'rgba(0,0,0,0.38)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      c.beginPath()
      c.moveTo(cx - W / 2, y)
      c.lineTo(cx + W / 2, y)
      c.lineTo(cx + W / 2, y + H)
      c.lineTo(cx, y + H - W * 0.22)
      c.lineTo(cx - W / 2, y + H)
      c.closePath()
      c.fillStyle = lin(c, cx - W / 2, y, cx + W / 2, y + H, [cardC, shade(cardC, -0.08)])
      c.fill()
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      c.strokeStyle = rgba(acc, 0.45)
      c.lineWidth = Math.max(1, u * 0.18)
      c.strokeRect(cx - W / 2 + u * 1.2, y + u * 1.2, W - u * 2.4, H - W * 0.3 - u * 1.2)
      dot(c, cx, y + W * 0.2, W * 0.07, 'rgba(60,40,20,0.55)')
      const chs = Array.from(m.s('text').replace(/[，,]/g, '，'))
      const fs = Math.min(W * 0.36, (H * 0.56) / Math.max(1, chs.length))
      chs.forEach((ch, j) => {
        const kc = m.k(0.6 + j * 0.08, 0.35, E.out2)
        if (kc > 0) text(c, ch, cx, y + W * 0.45 + fs * 1.06 * (j + 0.5), { size: fs, weight: 700, fam: 'kai', color: '#2B1D0E', a: kc })
      })
      text(c, m.s('from'), cx, y + H - W * 0.5, { size: W * 0.075, weight: 600, fam: 'kai', color: '#6B4E2E', maxW: W - u * 3, a: m.k(1.6, 0.5) })
      c.restore()
      // 流苏：绳子从圆孔往上绕过书签顶边、搭到右侧，流苏垂在书签右边像钟摆一样晃（阻尼摆动后轻微飘）
      const hx = cx
      const hy = y + W * 0.2
      const pvx = cx + W / 2 + u * 2.2
      const pvy = y + u * 1.5
      c.strokeStyle = acc
      c.lineWidth = u * 0.45
      c.beginPath()
      c.moveTo(hx, hy)
      c.bezierCurveTo(hx + u * 1, y - u * 4, pvx - u * 2, y - u * 3.5, pvx, pvy)
      c.stroke()
      const sw = 0.45 * Math.exp(-m.T * 0.9) * Math.sin(m.T * 4.2) + Math.sin(m.t * 1.3) * 0.05
      const L = u * 7
      const kx = pvx + Math.sin(sw) * L
      const ky = pvy + Math.cos(sw) * L
      line(c, pvx, pvy, kx, ky, acc, u * 0.45)
      c.save()
      c.translate(kx, ky)
      c.rotate(-sw)
      fillRR(c, -u * 1.3, -u * 0.4, u * 2.6, u * 2.2, u * 0.7, shade(acc, -0.15))
      fillRR(c, -u * 1.1, u * 1.9, u * 2.2, u * 0.6, u * 0.3, '#FDE68A')
      for (let i = 0; i < 9; i++) line(c, -u * 1 + i * u * 0.25, u * 2.4, -u * 1.25 + i * u * 0.31, u * 11 + Math.sin(m.t * 3 + i) * u * 0.3, rgba(acc, 0.9), Math.max(1, u * 0.22))
      c.restore()
    }
  }),

  motion({
    id: 'st-course-card',
    name: '网课进度卡',
    cat: 'study',
    sec: 6,
    build: 2.4,
    note: '在线课程卡片：封面缩略图（可换图）带播放键和时长角标，课程名 / 讲师，进度条显示「已学 18 / 32 课时」，右下「继续学习」按钮一圈圈发光提示点击。课程推荐 / 学习打卡 / 学习路线分享用',
    params: [P.text('text', '课程名', 'Python 数据分析入门'), P.text('teacher', '讲师', '林老师 · 12.6 万人在学'), P.num('done', '已学课时', 18, 0, 999, 1), P.num('total', '总课时', 32, 1, 999, 1), P.text('dur', '时长角标', '24:16'), P.image('img', '封面'), P.accent('#2563EB')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#2563EB')
      const W = m.P ? z.W : m.w * 0.42
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 7 : m.h * 0.16
      const imgH = W * 0.5
      const H = imgH + u * 26
      const k = m.k(0, 0.5, E.out4)
      if (k <= 0) return
      c.save()
      c.translate(0, (1 - k) * u * 6)
      m.alpha(k)
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u * 3
      fillRR(c, x, y, W, H, u * 2, '#FFFFFF')
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      photo(c, m.s('img'), x, y, W, imgH, [u * 2, u * 2, 0, 0], 220)
      dot(c, x + W / 2, y + imgH / 2, imgH * 0.16, 'rgba(0,0,0,0.5)')
      icon(c, 'player-play', x + W / 2 + u * 0.4, y + imgH / 2, imgH * 0.16, '#FFFFFF', { fill: true })
      const ds = m.s('dur')
      const dw = measure(c, ds, { size: u * 2.2, weight: 800, fam: 'num' }) + u * 2
      fillRR(c, x + W - dw - u * 2, y + imgH - u * 5, dw, u * 3.2, u * 0.6, 'rgba(0,0,0,0.65)')
      text(c, ds, x + W - dw / 2 - u * 2, y + imgH - u * 3.35, { size: u * 2.2, weight: 800, fam: 'num', color: '#FFFFFF' })
      text(c, m.s('text'), x + u * 3, y + imgH + u * 5, { size: m.P ? u * 4.2 : u * 3.6, weight: 900, color: '#111827', align: 'left', maxW: W - u * 6 })
      text(c, m.s('teacher'), x + u * 3, y + imgH + u * 10, { size: u * 2.5, weight: 600, color: '#6B7280', align: 'left', maxW: W - u * 6 })
      const total = Math.max(1, m.n('total', 32))
      const done = clamp(m.n('done', 18), 0, total)
      const kp = m.k(0.6, 1.0, E.out3)
      const by = y + imgH + u * 15.5
      const bw = W - u * 6
      fillRR(c, x + u * 3, by, bw, u * 1.1, u * 0.55, '#E5E7EB')
      fillRR(c, x + u * 3, by, bw * (done / total) * kp, u * 1.1, u * 0.55, acc)
      text(c, `已学 ${Math.round(done * kp)} / ${total} 课时`, x + u * 3, by + u * 4.6, { size: u * 2.4, weight: 700, fam: 'num', color: '#374151', align: 'left' })
      const btn = '继续学习'
      const bts = u * 2.6
      const btw = measure(c, btn, { size: bts, weight: 900 }) + u * 5
      const bx = x + W - u * 3 - btw
      const byy = by + u * 2.6
      const pulse = fract(m.t * 0.8)
      if (m.T > 1.4) strokeRR(c, bx - pulse * u * 1.6, byy - pulse * u * 1.6, btw + pulse * u * 3.2, u * 4.4 + pulse * u * 3.2, u * 2.2 + pulse * u * 1.6, rgba(acc, 1 - pulse), u * 0.35)
      fillRR(c, bx, byy, btw, u * 4.4, u * 2.2, acc)
      text(c, btn, bx + btw / 2, byy + u * 2.25, { size: bts, weight: 900, color: '#FFFFFF' })
      m.alpha(1)
      c.restore()
    }
  })
]

export const STUDY: MotionAssetDef[] = STUDY_A
