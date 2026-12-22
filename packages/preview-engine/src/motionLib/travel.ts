/**
 * 题材动效 · 旅游（tr-）：旅行 vlog / 攻略 / 探店用的 30 个包装——登机牌、航线、护照章、目的地大字、天气、
 * 行程单、地图打卡、明信片、行李牌、火车票、指南针、海拔、账单小票、里程表、日落标题、时差、汇率、行李清单……
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  TAU,
  arcText,
  barcode,
  check,
  circle,
  clamp,
  countUp,
  dot,
  fillRR,
  glass,
  glow,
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
  photoCircle,
  polyline,
  quadPts,
  qr,
  radial,
  rays,
  rgba,
  rng,
  shade,
  spring,
  star,
  strokeRR,
  text,
  typed,
  zone,
  type Pt
} from './kit'

const SKY = '#0EA5E9'

const TRAVEL_A: MotionAssetDef[] = [
  motion({
    id: 'tr-boarding',
    name: '登机牌',
    cat: 'travel',
    sec: 6,
    build: 2.4,
    note: '一张登机牌从右边滑进来：出发 / 到达三字码大字，中间小飞机沿虚线飞过去，下面航班、登机口、座位、时间，右边撕票副联带条形码，最后副联沿虚线轻轻撕开一点。出发 / 开箱旅程用',
    params: [P.text('from', '出发三字码', 'PEK'), P.text('fromCity', '出发城市', '北京首都'), P.text('to', '到达三字码', 'CTU'), P.text('toCity', '到达城市', '成都天府'), P.text('flight', '航班', 'CA4193'), P.text('gate', '登机口', 'C17'), P.text('seat', '座位', '32A'), P.text('time', '起飞', '08:35'), P.accent(SKY)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', SKY)
      const W = m.P ? z.W : m.w * 0.5
      const H = W * 0.42
      const k = m.k(0, 0.6, E.out4)
      const x = (m.P ? z.L : z.R - W) + (1 - k) * (W + u * 10)
      const y = m.P ? z.title - u * 6 : m.h * 0.18
      const stubW = W * 0.27
      const tear = m.k(2.0, 0.5, E.out3)
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.38)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      fillRR(c, x, y, W - stubW, H, [u * 1.6, 0, 0, u * 1.6], '#FFFFFF')
      c.save()
      c.translate(x + W - stubW + tear * u * 1.4, y)
      c.rotate(tear * 0.035)
      fillRR(c, 0, 0, stubW, H, [0, u * 1.6, u * 1.6, 0], '#FFFFFF')
      c.shadowColor = 'rgba(0,0,0,0)'
      fillRR(c, 0, 0, stubW, H * 0.2, [0, u * 1.6, 0, 0], acc)
      text(c, 'BOARDING', stubW / 2, H * 0.1, { size: H * 0.07, weight: 800, fam: 'num', color: '#FFFFFF', ls: u * 0.2 })
      text(c, m.s('seat'), stubW / 2, H * 0.38, { size: H * 0.14, weight: 900, fam: 'num', color: '#111827' })
      text(c, m.s('flight'), stubW / 2, H * 0.53, { size: H * 0.07, weight: 700, fam: 'num', color: '#6B7280' })
      barcode(c, stubW * 0.12, H * 0.66, stubW * 0.76, H * 0.22, 7, '#111827')
      c.restore()
      c.restore()
      fillRR(c, x, y, W - stubW, H * 0.2, [u * 1.6, 0, 0, 0], acc)
      text(c, 'BOARDING PASS  登机牌', x + u * 3, y + H * 0.1, { size: H * 0.065, weight: 800, color: '#FFFFFF', align: 'left' })
      c.save()
      c.setLineDash([u * 0.6, u * 0.6])
      line(c, x + W - stubW, y + u, x + W - stubW, y + H - u, 'rgba(17,24,39,0.3)', Math.max(1, u * 0.18))
      c.restore()
      const mw = W - stubW
      const cs = H * 0.2
      text(c, m.s('from'), x + mw * 0.2, y + H * 0.42, { size: cs, weight: 900, fam: 'num', color: '#111827' })
      text(c, m.s('fromCity'), x + mw * 0.2, y + H * 0.58, { size: H * 0.06, weight: 600, color: '#6B7280' })
      text(c, m.s('to'), x + mw * 0.8, y + H * 0.42, { size: cs, weight: 900, fam: 'num', color: '#111827' })
      text(c, m.s('toCity'), x + mw * 0.8, y + H * 0.58, { size: H * 0.06, weight: 600, color: '#6B7280' })
      const kp = m.k(0.6, 1.2, E.io2)
      c.save()
      c.setLineDash([u * 0.5, u * 0.7])
      line(c, x + mw * 0.36, y + H * 0.42, x + mw * 0.64, y + H * 0.42, rgba(acc, 0.6), Math.max(1, u * 0.18))
      c.restore()
      icon(c, 'plane', x + lerp(mw * 0.36, mw * 0.64, kp), y + H * 0.42, H * 0.12, acc, { fill: true })
      const info: Array<[string, string]> = [
        ['航班', m.s('flight')],
        ['登机口', m.s('gate')],
        ['座位', m.s('seat')],
        ['起飞', m.s('time')]
      ]
      info.forEach(([kk, v], i) => {
        const ix = x + u * 3 + (mw - u * 6) * (i / 4)
        text(c, kk, ix, y + H * 0.76, { size: H * 0.05, weight: 600, color: '#9CA3AF', align: 'left' })
        text(c, v, ix, y + H * 0.88, { size: H * 0.08, weight: 900, fam: 'num', color: i === 1 ? acc : '#111827', align: 'left', a: m.k(0.8 + i * 0.1, 0.4) })
      })
    }
  }),

  motion({
    id: 'tr-flight-route',
    name: '飞行航线',
    cat: 'travel',
    sec: 5.5,
    build: 2.6,
    note: '两座城市各一个发光圆点，中间一道弧形航线从起点画到终点，小飞机沿弧线飞过去、机头始终朝前，到达后终点荡开涟漪，中间写距离 / 飞行时间。「从 A 飞到 B」时用',
    params: [P.text('from', '出发城市', '上海'), P.text('to', '到达城市', '三亚'), P.text('text', '中间信息', '1,840 km · 约 3 小时'), P.accent('#38BDF8')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#38BDF8')
      const y = m.P ? z.title + u * 8 : z.mid + u * 4
      const ax = z.L + z.W * 0.12
      const bx = z.R - z.W * 0.12
      const peak = m.P ? u * 16 : u * 18
      const pts = quadPts(ax, y, (ax + bx) / 2, y - peak * 2, bx, y, 60)
      const k0 = m.k(0, 0.4, E.outBack)
      for (const [px, label, d] of [[ax, m.s('from'), 0], [bx, m.s('to'), 1]] as Array<[number, string, number]>) {
        glow(c, px, y, u * 5, acc, 0.5 * clamp(k0))
        dot(c, px, y, u * 1.4 * clamp(k0, 0, 1.2), '#FFFFFF')
        text(c, label, px, y + u * 5, { size: m.P ? u * 4.4 : u * 3.8, weight: 900, color: '#FFFFFF', a: clamp(k0), shadow: HALO, blur: u })
        void d
      }
      const kf = m.k(0.5, 1.6, E.io2)
      c.save()
      c.setLineDash([u * 1, u * 0.8])
      polyline(c, pts, 1, rgba(acc, 0.28), u * 0.3)
      c.restore()
      c.shadowColor = rgba(acc, 0.8)
      c.shadowBlur = u * 1.5
      const head = polyline(c, pts, kf, acc, u * 0.5)
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      const i = Math.min(pts.length - 2, Math.floor(kf * (pts.length - 1)))
      const ang = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0])
      // Tabler 的飞机图标机头朝右：直接按切线角度转
      if (kf > 0 && kf < 1.001) icon(c, 'plane', head[0], head[1], u * 5, '#FFFFFF', { fill: true, rot: ang })
      if (m.T > 2.1) {
        const f = ((m.T - 2.1) % 1.4) / 1.4
        c.strokeStyle = rgba(acc, 1 - f)
        c.lineWidth = u * 0.4
        circle(c, bx, y, u * (1.5 + f * 6))
        c.stroke()
      }
      text(c, m.s('text'), (ax + bx) / 2, y - peak * 0.62, { size: m.P ? u * 3.4 : u * 3, weight: 800, fam: 'num', color: '#FFFFFF', a: m.k(1.4, 0.5), shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'tr-passport',
    name: '护照入境章',
    cat: 'travel',
    sec: 5.5,
    build: 2.6,
    note: '一页护照内页（底纹 + 页码）上依次「咚咚咚」盖下三枚不同形状的入境章（圆形 / 方形 / 椭圆，不同颜色、各自歪着），每枚写城市和日期。旅行合集 / 去过的地方用',
    params: [P.text('s1', '第 1 枚', '东京 TOKYO'), P.text('d1', '日期 1', '2024.03.12'), P.text('s2', '第 2 枚', '曼谷 BANGKOK'), P.text('d2', '日期 2', '2024.06.02'), P.text('s3', '第 3 枚', '巴黎 PARIS'), P.text('d3', '日期 3', '2024.10.01'), P.accent('#7C3AED')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const W = m.P ? z.W * 0.86 : m.w * 0.36
      const H = W * 1.25
      const x = m.P ? z.cx - W / 2 : z.R - W
      const y = m.P ? z.title - u * 9 : m.h * 0.1
      const k = m.k(0, 0.5, E.out3)
      if (k <= 0) return
      m.alpha(k)
      paper(c, x, y, W, H, u * 1.2, { tone: ['#EEF2E6', '#DDE5D2'], seed: 111 })
      c.save()
      c.beginPath()
      c.rect(x, y, W, H)
      c.clip()
      c.strokeStyle = 'rgba(70,110,90,0.12)'
      c.lineWidth = Math.max(1, u * 0.12)
      for (let i = 0; i < 26; i++) {
        c.beginPath()
        for (let j = 0; j <= 40; j++) {
          const px = x + (W * j) / 40
          const py = y + (H * i) / 25 + Math.sin(j * 0.5 + i * 0.7) * u * 0.8
          if (j) c.lineTo(px, py)
          else c.moveTo(px, py)
        }
        c.stroke()
      }
      c.restore()
      text(c, 'VISAS / 签证', x + W / 2, y + u * 4, { size: u * 2.2, weight: 700, color: 'rgba(40,70,55,0.55)', ls: u * 0.3 })
      text(c, '17', x + W - u * 3, y + H - u * 3, { size: u * 2.2, weight: 700, fam: 'num', color: 'rgba(40,70,55,0.55)' })
      const cols = [m.col('accent', '#7C3AED'), '#DC2626', '#0E7490']
      const spots: Array<[number, number, number]> = [
        [0.32, 0.27, -0.2],
        [0.66, 0.5, 0.14],
        [0.38, 0.76, -0.06]
      ]
      spots.forEach(([sx, sy, rot], i) => {
        const ks = m.k(0.5 + i * 0.5, 0.2, E.in2)
        if (ks <= 0) return
        const col = cols[i]
        const r = W * 0.17
        c.save()
        c.translate(x + W * sx, y + H * sy)
        c.rotate(rot)
        c.scale(lerp(1.6, 1, ks), lerp(1.6, 1, ks))
        c.globalAlpha = m.A * k * clamp(ks) * 0.82
        c.strokeStyle = col
        c.lineWidth = r * 0.06
        if (i === 0) {
          circle(c, 0, 0, r)
          c.stroke()
          circle(c, 0, 0, r * 0.8)
          c.lineWidth = r * 0.02
          c.stroke()
          arcText(c, 'ARRIVAL · 入境', 0, 0, r * 0.9, -Math.PI * 0.9, -Math.PI * 0.1, { size: r * 0.12, weight: 800, color: col })
        } else if (i === 1) {
          strokeRR(c, -r * 1.2, -r * 0.7, r * 2.4, r * 1.4, r * 0.12, col, r * 0.06)
          strokeRR(c, -r * 1.08, -r * 0.58, r * 2.16, r * 1.16, r * 0.08, col, r * 0.02)
          text(c, 'IMMIGRATION', 0, -r * 0.42, { size: r * 0.13, weight: 800, color: col })
        } else {
          c.beginPath()
          c.ellipse(0, 0, r * 1.2, r * 0.78, 0, 0, TAU)
          c.stroke()
          star(c, 0, -r * 0.48, r * 0.12, r * 0.05)
          c.fillStyle = col
          c.fill()
        }
        const name = m.s(`s${i + 1}`)
        text(c, name, 0, i === 1 ? r * 0.02 : -r * 0.06, { size: r * 0.2, weight: 900, color: col, maxW: r * 1.7 })
        text(c, m.s(`d${i + 1}`), 0, r * 0.3, { size: r * 0.16, weight: 800, fam: 'mono', color: col })
        c.restore()
      })
      m.alpha(1)
    }
  }),

  motion({
    id: 'tr-destination',
    name: '目的地大字',
    cat: 'travel',
    sec: 5,
    build: 2.2,
    note: '电影片头感的目的地标题：超大衬线体地名字间距从宽收紧着浮现，上方细线 + 国家 / 地区，下方经纬度坐标像打字一样跳出来。到达一个新城市的第一个镜头用',
    params: [P.text('text', '地名', '大理'), P.text('text2', '上方小字', '中国 · 云南'), P.text('coord', '坐标', '25.6065° N, 100.2676° E'), P.accent('#FDE68A')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FDE68A')
      const y = m.P ? z.title + u * 2 : z.mid - u * 2
      const size = m.P ? u * 17 : u * 15
      const k = m.k(0.2, 1.4, E.out4)
      const ls = lerp(u * 6, u * 1.2, k)
      text(c, m.s('text'), z.cx, y, { size, weight: 900, fam: 'serif', color: '#FFFFFF', ls, a: clamp(k * 1.4), maxW: z.W, shadow: 'rgba(0,0,0,0.45)', blur: u * 3 })
      const kl = m.k(0.6, 0.8, E.io3)
      const sub = m.s('text2')
      const sw = measure(c, sub, { size: u * 3, weight: 600, ls: u * 0.8 })
      const sy = y - size * 0.78
      text(c, sub, z.cx, sy, { size: u * 3, weight: 600, color: acc, ls: u * 0.8, a: kl, shadow: HALO, blur: u })
      line(c, z.cx - sw / 2 - u * 2, sy, z.cx - sw / 2 - u * 2 - u * 10 * kl, sy, rgba(acc, 0.85), Math.max(1, u * 0.2))
      line(c, z.cx + sw / 2 + u * 2, sy, z.cx + sw / 2 + u * 2 + u * 10 * kl, sy, rgba(acc, 0.85), Math.max(1, u * 0.2))
      const kc = m.k(1.2, 0.9, E.lin)
      text(c, typed(m.s('coord'), kc), z.cx, y + size * 0.72, { size: u * 2.6, weight: 600, fam: 'mono', color: 'rgba(255,255,255,0.88)', ls: u * 0.3, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'tr-weather',
    name: '当地天气',
    cat: 'travel',
    sec: 5,
    build: 2,
    note: '天气小卡：太阳光芒在慢慢转（多云时一朵云飘过太阳），温度数字滚上去，城市名和天气、体感 / 湿度 / 风力三个小指标。旅行到一个地方报天气 / 穿衣建议用',
    params: [P.text('text', '城市', '厦门'), P.num('temp', '温度', 27, -40, 50, 1, '°'), P.pick('sky', '天气', 'partly', [['sun', '晴'], ['partly', '多云'], ['rain', '雨']]), P.text('desc', '天气描述', '多云转晴'), P.text('extra', '小指标（/ 分隔）', '体感 29°/湿度 72%/东南风 3 级'), P.accent('#FBBF24')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FBBF24')
      const W = m.P ? z.W * 0.86 : m.w * 0.34
      const H = W * 0.62
      const x = m.P ? z.cx - W / 2 : z.R - W
      const y = m.P ? z.title - u * 6 : m.h * 0.14
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      fillRR(c, x, y, W, H, u * 2.4, lin(c, x, y, x, y + H, ['rgba(56,140,220,0.92)', 'rgba(30,80,160,0.92)']))
      const sky = m.s('sky', 'partly')
      const sx = x + W * 0.24
      const sy = y + H * 0.36
      const R = H * 0.16
      if (sky !== 'rain') {
        c.save()
        c.globalAlpha = m.A * k * 0.7
        rays(c, sx, sy, R * 1.25, R * 1.8, 12, m.t * 0.4, acc, 0.4)
        c.restore()
        c.fillStyle = radial(c, sx, sy, 0, R, ['#FFF7CC', acc])
        circle(c, sx, sy, R)
        c.fill()
      }
      if (sky !== 'sun') {
        const cx0 = sx + R * 0.6 + Math.sin(m.t * 0.6) * R * 0.3
        const cy0 = sy + R * 0.45
        c.fillStyle = sky === 'rain' ? '#CBD5E1' : '#FFFFFF'
        c.beginPath()
        c.arc(cx0 - R * 0.6, cy0, R * 0.48, 0, TAU)
        c.arc(cx0, cy0 - R * 0.3, R * 0.62, 0, TAU)
        c.arc(cx0 + R * 0.62, cy0, R * 0.46, 0, TAU)
        c.fill()
        fillRR(c, cx0 - R * 1.08, cy0, R * 2.16, R * 0.46, R * 0.23, c.fillStyle as string)
        if (sky === 'rain')
          for (let i = 0; i < 6; i++) {
            const f = (m.t * 1.6 + i / 6) % 1
            line(c, cx0 - R * 0.8 + i * R * 0.32, cy0 + R * 0.6 + f * R * 1.1, cx0 - R * 0.86 + i * R * 0.32, cy0 + R * 0.86 + f * R * 1.1, rgba('#BFDBFE', 1 - f), u * 0.35)
          }
      }
      const kt = m.k(0.4, 1.0, E.out3)
      const temp = Math.round(m.n('temp', 27) * kt)
      text(c, `${temp}°`, x + W * 0.88, y + H * 0.36, { size: H * 0.36, weight: 800, fam: 'num', color: '#FFFFFF', align: 'right' })
      text(c, m.s('text'), x + W * 0.88, y + H * 0.62, { size: H * 0.1, weight: 900, color: '#FFFFFF', align: 'right', maxW: W * 0.5 })
      text(c, m.s('desc'), x + W * 0.88, y + H * 0.75, { size: H * 0.065, weight: 600, color: 'rgba(255,255,255,0.85)', align: 'right' })
      const ex = m.s('extra').split(/[/／|]/).map((s) => s.trim()).filter(Boolean).slice(0, 3)
      line(c, x + u * 3, y + H * 0.84, x + W - u * 3, y + H * 0.84, 'rgba(255,255,255,0.2)', Math.max(1, u * 0.12))
      ex.forEach((s, i) => text(c, s, x + W * (0.17 + i * 0.33), y + H * 0.92, { size: H * 0.055, weight: 700, color: 'rgba(255,255,255,0.9)', maxW: W * 0.3, a: m.k(1.0 + i * 0.12, 0.4) }))
      m.alpha(1)
    }
  }),

  motion({
    id: 'tr-itinerary',
    name: '行程安排',
    cat: 'travel',
    sec: 7,
    build: 3.2,
    note: '一天的行程单：左边时间、中间圆点连线、右边地点 + 交通方式小图标，一站一站点亮，「现在」那一站放大。攻略视频讲「Day 1 怎么玩」用。每站写 `时间|地点|图标`',
    params: [P.text('text', '标题', 'DAY 1 · 古城慢游'), P.text('s1', '第 1 站', '09:00|洱海骑行|bike'), P.text('s2', '第 2 站', '12:30|双廊午餐|tools-kitchen-2'), P.text('s3', '第 3 站', '15:00|喜洲古镇|building-arch'), P.text('s4', '第 4 站', '19:00|古城夜市|moon'), P.num('cur', '当前第几站', 2, 1, 6, 1), P.accent('#14B8A6')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#14B8A6')
      const stops = [m.s('s1'), m.s('s2'), m.s('s3'), m.s('s4')].filter((s) => s.trim()).map((s) => s.split(/[|｜]/).map((t) => t.trim()))
      const n = stops.length
      const cur = Math.round(clamp(m.n('cur', 2), 1, n)) - 1
      const W = m.P ? z.W : m.w * 0.42
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 8 : m.h * 0.14
      const rh = m.P ? u * 10 : u * 9
      const H = u * 11 + rh * n
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      glass(c, x, y, W, H, u * 2, { a: 0.86 })
      text(c, m.s('text'), x + u * 3.4, y + u * 5.4, { size: m.P ? u * 4.2 : u * 3.6, weight: 900, color: '#FFFFFF', align: 'left', maxW: W - u * 6 })
      const lx = x + u * 15
      const y0 = y + u * 11 + rh * 0.5
      line(c, lx, y0, lx, y0 + rh * (n - 1) * m.k(0.4, 0.4 + n * 0.4, E.lin), rgba(acc, 0.5), u * 0.35)
      stops.forEach(([time, place, ic], i) => {
        const ks = m.k(0.45 + i * 0.4, 0.4, E.outBack)
        if (ks <= 0) return
        const sy = y0 + rh * i
        const on = i === cur
        const done = i < cur
        text(c, time ?? '', lx - u * 3, sy, { size: u * 2.8, weight: 800, fam: 'num', color: on ? acc : 'rgba(255,255,255,0.75)', align: 'right', a: clamp(ks) })
        if (on) dot(c, lx, sy, u * 2.6 * clamp(ks), rgba(acc, 0.25))
        dot(c, lx, sy, u * (on ? 1.5 : 1.1) * clamp(ks, 0, 1.15), on || done ? acc : '#FFFFFF')
        const ix = lx + u * 4.6
        dot(c, ix, sy, u * 2.4, on ? acc : 'rgba(255,255,255,0.12)')
        icon(c, ic || 'map-pin', ix, sy, u * 2.8, on ? onColor(acc) : '#FFFFFF', { lw: 2 })
        text(c, place ?? '', ix + u * 3.8, sy, { size: on ? (m.P ? u * 4 : u * 3.4) : m.P ? u * 3.4 : u * 2.9, weight: on ? 900 : 700, color: '#FFFFFF', align: 'left', maxW: x + W - ix - u * 6, a: clamp(ks) })
      })
      m.alpha(1)
    }
  }),

  motion({
    id: 'tr-city-map',
    name: '城市打卡地图',
    cat: 'travel',
    sec: 6.5,
    build: 3,
    note: '米色城市底图（街道网格、一条河、一块公园）上，定位针按顺序一颗颗掉下来并编号，虚线路线把它们连起来，每颗针旁边写地点名。「一天打卡 4 个地方」用',
    params: [P.text('text', '标题', '成都 City Walk 路线'), P.text('p1', '地点 1', '宽窄巷子'), P.text('p2', '地点 2', '人民公园'), P.text('p3', '地点 3', '太古里'), P.text('p4', '地点 4', '九眼桥'), P.accent('#EF4444')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#EF4444')
      const W = m.P ? z.W : m.w * 0.46
      const H = W * 0.8
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 6 : m.h * 0.15
      const k = m.k(0, 0.5, E.out3)
      if (k <= 0) return
      m.alpha(k)
      fillRR(c, x, y, W, H, u * 1.6, '#F3EEE3')
      c.save()
      c.beginPath()
      c.roundRect(x, y, W, H, u * 1.6)
      c.clip()
      const R = rng(127)
      c.strokeStyle = '#FFFFFF'
      for (let i = 0; i < 7; i++) {
        c.lineWidth = u * (i % 3 === 0 ? 1.4 : 0.7)
        const gx = x + W * (0.08 + i * 0.14) + (R() - 0.5) * u * 2
        line(c, gx, y, gx + (R() - 0.5) * W * 0.12, y + H, '#FFFFFF', u * (i % 3 === 0 ? 1.4 : 0.7))
        const gy = y + H * (0.1 + i * 0.14)
        line(c, x, gy, x + W, gy + (R() - 0.5) * H * 0.1, '#FFFFFF', u * (i % 3 === 1 ? 1.4 : 0.7))
      }
      fillRR(c, x + W * 0.55, y + H * 0.15, W * 0.24, H * 0.22, u * 2, '#C9E4B8')
      c.beginPath()
      c.moveTo(x - u, y + H * 0.82)
      c.bezierCurveTo(x + W * 0.3, y + H * 0.64, x + W * 0.6, y + H * 1.0, x + W + u, y + H * 0.7)
      c.strokeStyle = '#A7D3F0'
      c.lineWidth = u * 2.6
      c.stroke()
      c.restore()
      fillRR(c, x + u * 2, y + u * 2, measure(c, m.s('text'), { size: u * 2.8, weight: 900 }) + u * 3, u * 5, u * 2.5, 'rgba(255,255,255,0.92)')
      text(c, m.s('text'), x + u * 3.5, y + u * 4.5, { size: u * 2.8, weight: 900, color: '#1F2937', align: 'left' })
      const spots: Pt[] = [
        [x + W * 0.18, y + H * 0.42],
        [x + W * 0.46, y + H * 0.3],
        [x + W * 0.74, y + H * 0.48],
        [x + W * 0.58, y + H * 0.74]
      ]
      const kr = m.k(0.8, 2.0, E.io2)
      c.save()
      c.setLineDash([u * 1, u * 0.8])
      polyline(c, spots, kr, rgba(acc, 0.85), u * 0.5, true)
      c.restore()
      spots.forEach(([px, py], i) => {
        const kp = m.k(0.6 + i * 0.5, 0.45, E.outBounce)
        if (kp <= 0) return
        const dy = (1 - kp) * -u * 12
        dot(c, px, py + u * 0.6, u * 1.2 * clamp(kp), 'rgba(0,0,0,0.25)')
        icon(c, 'map-pin', px, py - u * 3 + dy, u * 6.5, acc, { fill: true })
        text(c, String(i + 1), px, py - u * 3.6 + dy, { size: u * 2, weight: 900, fam: 'num', color: '#FFFFFF' })
        const lab = m.s(`p${i + 1}`)
        const lw = measure(c, lab, { size: u * 2.4, weight: 800 }) + u * 2
        const left = px > x + W * 0.7
        const lx = left ? px - u * 3.4 - lw : px + u * 3.4
        fillRR(c, lx, py - u * 4.5, lw, u * 3.4, u * 1.7, 'rgba(255,255,255,0.95)')
        text(c, lab, lx + lw / 2, py - u * 2.8, { size: u * 2.4, weight: 800, color: '#1F2937', a: clamp(kp) })
      })
      m.alpha(1)
    }
  }),

  motion({
    id: 'tr-postcard',
    name: '明信片',
    cat: 'travel',
    sec: 6,
    build: 2.4,
    note: '一张明信片斜着飞进来：左半边风景照（可换图），右半边手写寄语和地址横线，右上角齿孔邮票，最后邮戳「咚」地盖在邮票上（圆戳 + 波浪线）。「寄给你」/ 旅行感想 / 结尾用',
    params: [P.image('img', '照片'), P.text('text', '寄语', '这里的风很温柔，\n下次一起来。'), P.text('to', '寄给', 'To：未来的自己'), P.text('mark', '邮戳文字', 'DALI 2024.10.01'), P.accent('#B45309')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#B45309')
      // 竖屏留出旋转后的余量：卡片转 -0.04 弧度，角会往外多伸出 2% 左右
      const W = m.P ? z.W * 0.92 : m.w * 0.46
      const H = W * 0.64
      const cx = m.P ? z.cx : z.R - W / 2
      const cy = m.P ? z.title + u * 6 : m.h * 0.36
      const k = m.k(0, 0.6, E.out4)
      if (k <= 0) return
      c.save()
      c.translate(cx + (1 - k) * u * 30, cy - (1 - k) * u * 10)
      c.rotate(-0.04 + (1 - k) * 0.3)
      paper(c, -W / 2, -H / 2, W, H, u * 0.6, { tone: ['#FFFDF7', '#F4EEDF'], seed: 131 })
      photo(c, m.s('img'), -W / 2 + u * 1.6, -H / 2 + u * 1.6, W * 0.46, H - u * 3.2, u * 0.4, 190)
      line(c, u * 1.5, -H / 2 + u * 4, u * 1.5, H / 2 - u * 4, 'rgba(120,90,40,0.3)', Math.max(1, u * 0.15))
      const rx = u * 4
      const rw = W / 2 - u * 6
      for (let i = 0; i < 3; i++) line(c, rx, H * 0.12 + i * H * 0.13, rx + rw, H * 0.12 + i * H * 0.13, 'rgba(120,90,40,0.35)', Math.max(1, u * 0.14))
      text(c, m.s('to'), rx, H * 0.37, { size: H * 0.06, weight: 700, fam: 'hand', color: '#3A2A0E', align: 'left', maxW: rw })
      const msg = m.s('text').split('\n')
      msg.forEach((ln, i) => text(c, typed(ln, m.k(0.7 + i * 0.5, 0.6, E.lin)), rx, -H * 0.2 + i * H * 0.13, { size: H * 0.075, weight: 700, fam: 'hand', color: '#1E3A8A', align: 'left', maxW: rw }))
      const sw = W * 0.14
      const sh = sw * 1.2
      const sx = W / 2 - u * 2.4 - sw
      const sy = -H / 2 + u * 2.4
      c.fillStyle = '#FFFFFF'
      c.fillRect(sx, sy, sw, sh)
      for (let i = 0; i <= 8; i++) {
        dot(c, sx + (sw * i) / 8, sy, u * 0.35, '#F4EEDF')
        dot(c, sx + (sw * i) / 8, sy + sh, u * 0.35, '#F4EEDF')
      }
      fillRR(c, sx + sw * 0.1, sy + sh * 0.08, sw * 0.8, sh * 0.84, 0, lin(c, 0, sy, 0, sy + sh, ['#7DD3FC', '#FDBA74']))
      c.beginPath()
      c.moveTo(sx + sw * 0.1, sy + sh * 0.92)
      c.lineTo(sx + sw * 0.4, sy + sh * 0.52)
      c.lineTo(sx + sw * 0.6, sy + sh * 0.7)
      c.lineTo(sx + sw * 0.75, sy + sh * 0.58)
      c.lineTo(sx + sw * 0.9, sy + sh * 0.92)
      c.closePath()
      c.fillStyle = '#15803D'
      c.fill()
      // 邮戳：圆戳盖在邮票左边的空白处，波浪注销线从圆戳往右压过邮票，止于邮票右边缘（不出卡片）
      const kp = m.k(1.4, 0.2, E.in2)
      if (kp > 0) {
        const r = sw * 0.55
        const pcx = sx - r * 1.25
        const pcy = sy + sh * 0.55
        c.save()
        c.translate(pcx, pcy)
        c.rotate(-0.12)
        c.scale(lerp(1.5, 1, kp), lerp(1.5, 1, kp))
        c.globalAlpha = m.A * clamp(kp) * 0.78
        c.strokeStyle = acc
        c.lineWidth = u * 0.3
        circle(c, 0, 0, r)
        c.stroke()
        circle(c, 0, 0, r * 0.62)
        c.lineWidth = u * 0.15
        c.stroke()
        arcText(c, m.s('mark'), 0, 0, r * 0.8, -Math.PI * 0.95, -Math.PI * 0.05, { size: r * 0.19, weight: 800, fam: 'mono', color: acc })
        star(c, 0, 0, r * 0.2, r * 0.08)
        c.fillStyle = acc
        c.fill()
        const len = sx + sw - (pcx + r * 1.05)
        c.lineWidth = u * 0.3
        for (let i = 0; i < 4; i++) {
          c.beginPath()
          for (let j = 0; j <= 24; j++) {
            const px = r * 1.05 + (len * j) / 24
            const py = (i - 1.5) * r * 0.36 + Math.sin(j * 0.85 + i) * u * 0.55
            if (j) c.lineTo(px, py)
            else c.moveTo(px, py)
          }
          c.stroke()
        }
        c.restore()
      }
      c.restore()
    }
  }),

  motion({
    id: 'tr-luggage-tag',
    name: '行李牌',
    cat: 'travel',
    sec: 5,
    build: 2,
    note: '一枚行李牌挂着绳子荡下来（带阻尼来回晃几下），牌子上「FROM / TO」两栏和名字，金属孔圈。出发 / 搬家 / 「这次去哪」用',
    params: [P.text('from', '出发', '杭州 HGH'), P.text('to', '目的地', '冰岛 KEF'), P.text('text', '名字', 'Traveler · 小满'), P.accent('#F59E0B')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F59E0B')
      const W = m.P ? u * 34 : u * 28
      const H = W * 1.5
      const px = m.P ? z.cx : z.R - W * 0.7
      const top = m.P ? m.h * 0.14 : m.h * 0.08
      const drop = m.k(0, 0.6, E.out3)
      const swing = 0.5 * Math.exp(-m.T * 1.6) * Math.cos(m.T * 5.5) + Math.sin(m.t * 1.4) * 0.03
      c.save()
      c.translate(px, top)
      c.rotate(swing)
      const len = u * 10 * drop + u * 2
      c.strokeStyle = '#E5E7EB'
      c.lineWidth = u * 0.4
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(-u * 2, len * 0.5, u * 2, len * 0.7, 0, len)
      c.stroke()
      c.translate(0, len)
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 2.4
      c.beginPath()
      c.moveTo(-W * 0.3, 0)
      c.lineTo(W * 0.3, 0)
      c.lineTo(W / 2, W * 0.22)
      c.lineTo(W / 2, H)
      c.lineTo(-W / 2, H)
      c.lineTo(-W / 2, W * 0.22)
      c.closePath()
      c.fillStyle = lin(c, 0, 0, 0, H, [shade(acc, 0.1), shade(acc, -0.15)])
      c.fill()
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      dot(c, 0, W * 0.16, W * 0.08, '#D1D5DB')
      dot(c, 0, W * 0.16, W * 0.05, '#1F2937')
      fillRR(c, -W * 0.4, W * 0.38, W * 0.8, H - W * 0.5, u * 0.8, '#FFFFFF')
      const fx = -W * 0.34
      const rows: Array<[string, string]> = [
        ['FROM', m.s('from')],
        ['TO', m.s('to')]
      ]
      rows.forEach(([kk, v], i) => {
        const ry = W * 0.52 + i * H * 0.26
        text(c, kk, fx, ry, { size: W * 0.06, weight: 800, fam: 'num', color: '#9CA3AF', align: 'left', ls: u * 0.2 })
        text(c, v, fx, ry + W * 0.12, { size: W * 0.1, weight: 900, color: '#111827', align: 'left', maxW: W * 0.68, a: m.k(0.5 + i * 0.15, 0.4) })
        line(c, fx, ry + W * 0.2, -fx, ry + W * 0.2, 'rgba(17,24,39,0.15)', Math.max(1, u * 0.12))
      })
      text(c, m.s('text'), 0, H - W * 0.2, { size: W * 0.065, weight: 700, color: '#6B7280', maxW: W * 0.7 })
      c.restore()
    }
  }),

  motion({
    id: 'tr-train-ticket',
    name: '高铁车票',
    cat: 'travel',
    sec: 6,
    build: 2.4,
    note: '浅蓝底纹的高铁票像从取票机里吐出来：红色票号、起止站大字（中间车次和箭头）、日期时间、车厢座位、票价、乘客信息和二维码。坐高铁出发 / 返乡 / 「这趟车」用',
    params: [P.text('from', '出发站', '北京南'), P.text('to', '到达站', '上海虹桥'), P.text('train', '车次', 'G1'), P.text('date', '日期时间', '2024 年 10 月 01 日 07:00 开'), P.text('seat', '车厢座位', '05 车 12F 号'), P.text('price', '票价', '¥553.0'), P.text('name', '乘客', '林** 1101**********1234'), P.accent('#DC2626')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#DC2626')
      const W = m.P ? z.W : m.w * 0.46
      const H = W * 0.6
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 7 : m.h * 0.18
      const ke = m.k(0, 0.9, E.out3)
      if (ke <= 0) return
      c.save()
      c.beginPath()
      c.rect(x - u * 2, y - u, W + u * 4, (H + u * 3) * ke)
      c.clip()
      c.translate(0, -(1 - ke) * H * 0.3)
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u * 2.4
      fillRR(c, x, y, W, H, u * 1, lin(c, x, y, x + W, y + H, ['#DDEFFB', '#BFE0F5']))
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      c.save()
      c.beginPath()
      c.roundRect(x, y, W, H, u * 1)
      c.clip()
      c.strokeStyle = 'rgba(30,100,170,0.08)'
      c.lineWidth = Math.max(1, u * 0.12)
      for (let i = -10; i < 30; i++) {
        c.beginPath()
        c.moveTo(x + i * u * 3, y)
        c.lineTo(x + i * u * 3 + H, y + H)
        c.stroke()
      }
      c.restore()
      text(c, 'Z128A046591', x + u * 3, y + H * 0.1, { size: H * 0.06, weight: 800, fam: 'mono', color: acc, align: 'left' })
      text(c, '检票：B12', x + W - u * 3, y + H * 0.1, { size: H * 0.055, weight: 700, color: '#1E3A5F', align: 'right' })
      const ss = H * 0.13
      text(c, `${m.s('from')}站`, x + W * 0.2, y + H * 0.28, { size: ss, weight: 900, color: '#0F172A', maxW: W * 0.34 })
      text(c, `${m.s('to')}站`, x + W * 0.8, y + H * 0.28, { size: ss, weight: 900, color: '#0F172A', maxW: W * 0.34 })
      text(c, m.s('train'), x + W / 2, y + H * 0.23, { size: H * 0.1, weight: 900, fam: 'num', color: '#0F172A' })
      const ka = m.k(0.8, 0.6, E.io2)
      line(c, x + W * 0.4, y + H * 0.32, x + W * 0.4 + W * 0.2 * ka, y + H * 0.32, '#0F172A', u * 0.3)
      if (ka >= 1) polyline(c, [[x + W * 0.58, y + H * 0.29], [x + W * 0.6, y + H * 0.32]], 1, '#0F172A', u * 0.3)
      text(c, m.s('date'), x + u * 3, y + H * 0.48, { size: H * 0.06, weight: 700, color: '#0F172A', align: 'left', maxW: W * 0.6 })
      text(c, m.s('seat'), x + W - u * 3, y + H * 0.48, { size: H * 0.07, weight: 900, color: '#0F172A', align: 'right' })
      text(c, m.s('price'), x + u * 3, y + H * 0.62, { size: H * 0.075, weight: 900, fam: 'num', color: '#0F172A', align: 'left' })
      text(c, '二等座', x + u * 3 + W * 0.22, y + H * 0.62, { size: H * 0.06, weight: 700, color: '#0F172A', align: 'left' })
      text(c, m.s('name'), x + u * 3, y + H * 0.76, { size: H * 0.055, weight: 600, fam: 'mono', color: '#0F172A', align: 'left', maxW: W * 0.6 })
      text(c, '仅供报销使用', x + u * 3, y + H * 0.88, { size: H * 0.045, weight: 600, color: '#475569', align: 'left' })
      qr(c, x + W - u * 3 - H * 0.3, y + H * 0.58, H * 0.3, 19, '#0F172A')
      c.restore()
    }
  }),

  motion({
    id: 'tr-compass',
    name: '指南针',
    cat: 'travel',
    sec: 5,
    build: 2.4,
    note: '黄铜指南针：刻度盘带 N E S W，指针先乱晃几圈再带弹簧停到设定方向，下面写方向 + 距离。「往这边走 / 下一站在东北方向」用',
    params: [P.num('heading', '方向（度，0 = 北）', 45, 0, 360, 1, '°'), P.text('text', '说明', '东北方向 · 步行 1.2 公里'), P.accent('#D4A017')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#D4A017')
      const R = m.P ? u * 15 : u * 13
      const cx = z.cx
      const cy = m.P ? z.title + u * 4 : z.mid - u * 4
      const k = m.k(0, 0.5, E.outBack)
      c.save()
      c.translate(cx, cy)
      c.scale(clamp(k, 0, 1.1), clamp(k, 0, 1.1))
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = u * 3
      c.fillStyle = radial(c, -R * 0.3, -R * 0.3, 0, R * 1.3, [shade(acc, 0.35), acc, shade(acc, -0.45)])
      circle(c, 0, 0, R * 1.1)
      c.fill()
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      c.fillStyle = radial(c, 0, 0, 0, R, ['#FBF8EF', '#E9E1CB'])
      circle(c, 0, 0, R)
      c.fill()
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * TAU - Math.PI / 2
        const major = i % 9 === 0
        line(c, Math.cos(a) * R * 0.94, Math.sin(a) * R * 0.94, Math.cos(a) * R * (major ? 0.8 : 0.88), Math.sin(a) * R * (major ? 0.8 : 0.88), '#5B4A2A', Math.max(1, u * (major ? 0.3 : 0.12)))
      }
      const dirs = ['N', 'E', 'S', 'W']
      dirs.forEach((d, i) => {
        const a = (i / 4) * TAU - Math.PI / 2
        text(c, d, Math.cos(a) * R * 0.66, Math.sin(a) * R * 0.66, { size: R * 0.16, weight: 900, fam: 'en', color: i === 0 ? '#B91C1C' : '#3F3420' })
      })
      const target = (m.n('heading', 45) * Math.PI) / 180
      const s = spring(Math.max(0, m.T - 0.4), 6, 0.25)
      const wob = Math.sin(m.T * 13) * 0.8 * Math.exp(-m.T * 1.2)
      const ang = target * s + wob + (1 - s) * 2.4
      c.rotate(ang)
      c.beginPath()
      c.moveTo(0, -R * 0.72)
      c.lineTo(R * 0.09, 0)
      c.lineTo(-R * 0.09, 0)
      c.closePath()
      c.fillStyle = '#DC2626'
      c.fill()
      c.beginPath()
      c.moveTo(0, R * 0.72)
      c.lineTo(R * 0.09, 0)
      c.lineTo(-R * 0.09, 0)
      c.closePath()
      c.fillStyle = '#E5E7EB'
      c.fill()
      dot(c, 0, 0, R * 0.07, '#3F3420')
      c.restore()
      text(c, m.s('text'), cx, cy + R * 1.1 + u * 5, { size: m.P ? u * 4 : u * 3.4, weight: 900, color: '#FFFFFF', a: m.k(1.4, 0.5), maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'tr-altitude',
    name: '登顶海拔',
    cat: 'travel',
    sec: 6,
    build: 3,
    note: '一座山的剪影从下往上升起（远山更淡），小圆点沿虚线路线一路爬到山顶插上旗子，上方海拔数字跟着往上滚。爬山 / 徒步 / 高原旅行「我登顶了」用',
    params: [P.text('text', '山名', '哈巴雪山'), P.num('alt', '海拔', 5396, 0, 9000, 1), P.text('unit', '单位', 'm'), P.text('text2', '小字', '历时 11 小时 · 登顶成功'), P.accent('#F8FAFC')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F8FAFC')
      const W = m.P ? z.W : m.w * 0.5
      const x = z.cx - W / 2
      const base = m.P ? z.mid + u * 6 : z.low + u * 4
      const Hm = m.P ? u * 32 : u * 26
      const kr = m.k(0, 0.8, E.out3)
      const far: Pt[] = [[x, base], [x + W * 0.14, base - Hm * 0.45], [x + W * 0.3, base - Hm * 0.3], [x + W * 0.5, base - Hm * 0.6], [x + W * 0.78, base - Hm * 0.35], [x + W, base - Hm * 0.5], [x + W, base]]
      const near: Pt[] = [[x, base], [x + W * 0.2, base - Hm * 0.35], [x + W * 0.38, base - Hm * 0.62], [x + W * 0.55, base - Hm], [x + W * 0.72, base - Hm * 0.55], [x + W * 0.86, base - Hm * 0.42], [x + W, base - Hm * 0.2], [x + W, base]]
      const lift = (1 - kr) * Hm
      c.save()
      c.beginPath()
      c.rect(x - u, base - Hm * 1.3, W + u * 2, Hm * 1.3 + 1)
      c.clip()
      c.translate(0, lift)
      c.beginPath()
      far.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
      c.closePath()
      c.fillStyle = 'rgba(148,163,184,0.45)'
      c.fill()
      c.beginPath()
      near.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
      c.closePath()
      c.fillStyle = lin(c, 0, base - Hm, 0, base, ['#334155', '#0F172A'])
      c.fill()
      c.beginPath()
      c.moveTo(near[2][0] + (near[3][0] - near[2][0]) * 0.55, near[2][1] + (near[3][1] - near[2][1]) * 0.55)
      c.lineTo(near[3][0], near[3][1])
      c.lineTo(near[3][0] + (near[4][0] - near[3][0]) * 0.4, near[3][1] + (near[4][1] - near[3][1]) * 0.4)
      c.lineTo(near[3][0] + W * 0.02, near[3][1] + Hm * 0.22)
      c.lineTo(near[3][0] - W * 0.03, near[3][1] + Hm * 0.2)
      c.closePath()
      c.fillStyle = acc
      c.fill()
      c.restore()
      const route: Pt[] = [[x + W * 0.08, base - u], [x + W * 0.24, base - Hm * 0.3], [x + W * 0.36, base - Hm * 0.5], [x + W * 0.45, base - Hm * 0.66], [x + W * 0.5, base - Hm * 0.82], near[3]]
      const kc = m.k(0.7, 1.8, E.io2)
      c.save()
      c.setLineDash([u * 0.8, u * 0.7])
      polyline(c, route, kc, '#FBBF24', u * 0.4)
      c.restore()
      const head = polyline(c, route, kc, 'rgba(0,0,0,0)', 0.01)
      if (kc < 1) dot(c, head[0], head[1], u * 1, '#FBBF24')
      else {
        const kf = m.k(2.5, 0.4, E.outBack)
        line(c, near[3][0], near[3][1], near[3][0], near[3][1] - u * 7 * kf, '#FFFFFF', u * 0.35)
        c.beginPath()
        c.moveTo(near[3][0], near[3][1] - u * 7 * kf)
        c.lineTo(near[3][0] + u * 4.4 * kf, near[3][1] - u * 5.8 * kf + Math.sin(m.t * 6) * u * 0.4)
        c.lineTo(near[3][0], near[3][1] - u * 4.6 * kf)
        c.closePath()
        c.fillStyle = '#EF4444'
        c.fill()
      }
      const alt = Math.round(m.n('alt', 5396) * kc)
      const ty = base - Hm - u * 12
      text(c, m.s('text'), z.cx, ty - u * 6, { size: m.P ? u * 4 : u * 3.4, weight: 800, color: '#FFFFFF', a: m.k(0.3, 0.4), shadow: HALO, blur: u })
      text(c, `${alt.toLocaleString('en-US')} ${m.s('unit', 'm')}`, z.cx, ty, { size: m.P ? u * 9 : u * 7.6, weight: 900, fam: 'num', color: '#FFFFFF', shadow: HALO, blur: u * 1.4 })
      text(c, m.s('text2'), z.cx, base + u * 4.5, { size: m.P ? u * 3.2 : u * 2.8, weight: 700, color: 'rgba(255,255,255,0.9)', a: m.k(2.6, 0.5), maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'tr-receipt',
    name: '旅行花费小票',
    cat: 'travel',
    sec: 6.5,
    build: 3,
    note: '热敏纸小票从打印口一行行吐出来：店名、每一项花费（虚线对齐）、合计加粗，底部锯齿边和条形码。「这趟旅行一共花了多少」/ 消费复盘用。每项写 `项目:金额`',
    params: [P.text('text', '抬头', '三亚 5 天 4 晚 · 花费清单'), P.text('data', '花费（项目:金额，逗号分隔）', '往返机票:2380, 酒店 4 晚:3120, 吃吃喝喝:1460, 门票 & 项目:980, 交通:320'), P.text('cur', '货币', '¥'), P.accent('#111827')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const ink = m.col('accent', '#111827')
      const rows = m.s('data').split(/[,，;；\n]+/).map((s) => s.trim()).filter(Boolean).map((s) => {
        const mm = s.match(/^(.*?)[:：]\s*([\d.]+)/)
        return mm ? { name: mm[1].trim(), v: Number(mm[2]) } : { name: s, v: 0 }
      }).slice(0, 8)
      const total = rows.reduce((a, r) => a + r.v, 0)
      const W = m.P ? z.W * 0.74 : m.w * 0.3
      const x = m.P ? z.cx - W / 2 : z.R - W
      const top = m.P ? z.title - u * 9 : m.h * 0.1
      const rh = m.P ? u * 5.2 : u * 4.6
      const fullH = u * 14 + rh * rows.length + u * 22
      const kp = m.k(0.2, 1.6, E.io2)
      const H = fullH * kp
      fillRR(c, x - u * 2, top - u * 2.4, W + u * 4, u * 3.2, u * 1.6, '#1F2937')
      if (H <= 1) return
      c.save()
      c.beginPath()
      c.rect(x - u, top, W + u * 2, H + u * 2)
      c.clip()
      const y = top - fullH + H
      c.shadowColor = 'rgba(0,0,0,0.3)'
      c.shadowBlur = u * 2
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + W, y)
      const teeth = 16
      for (let i = teeth; i >= 0; i--) c.lineTo(x + (W * i) / teeth, y + fullH - (i % 2 ? u * 1.2 : 0))
      c.closePath()
      c.fillStyle = '#FBFBF8'
      c.fill()
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      const cx = x + W / 2
      text(c, m.s('text'), cx, y + u * 5, { size: u * 2.8, weight: 900, fam: 'mono', color: ink, maxW: W - u * 4 })
      const dash = (yy: number): void => {
        c.save()
        c.setLineDash([u * 0.6, u * 0.5])
        line(c, x + u * 2, yy, x + W - u * 2, yy, rgba(ink, 0.5), Math.max(1, u * 0.12))
        c.restore()
      }
      dash(y + u * 9)
      const cur = m.s('cur', '¥')
      rows.forEach((r, i) => {
        const ry = y + u * 12 + rh * (i + 0.5)
        text(c, r.name, x + u * 2.4, ry, { size: u * 2.4, weight: 600, fam: 'mono', color: ink, align: 'left', maxW: W * 0.6 })
        text(c, `${cur}${r.v.toLocaleString('en-US')}`, x + W - u * 2.4, ry, { size: u * 2.4, weight: 700, fam: 'mono', color: ink, align: 'right' })
      })
      const ty = y + u * 12 + rh * rows.length + u * 3
      dash(ty - u * 1.6)
      text(c, '合计 TOTAL', x + u * 2.4, ty + u * 2, { size: u * 2.8, weight: 900, fam: 'mono', color: ink, align: 'left' })
      text(c, `${cur}${total.toLocaleString('en-US')}`, x + W - u * 2.4, ty + u * 2, { size: u * 4, weight: 900, fam: 'mono', color: ink, align: 'right' })
      dash(ty + u * 5.4)
      text(c, '*** THANK YOU ***', cx, ty + u * 8.2, { size: u * 2.2, weight: 700, fam: 'mono', color: rgba(ink, 0.7) })
      barcode(c, x + W * 0.15, ty + u * 10.4, W * 0.7, u * 4.4, 3, ink)
      c.restore()
    }
  }),

  motion({
    id: 'tr-roadtrip',
    name: '自驾里程表',
    cat: 'travel',
    sec: 6,
    build: 2.4,
    note: '复古汽车仪表：镀铬圆框速度表指针在车速附近微微抖动，下方机械里程数字一格格往上滚，旁边写「自驾第 N 天 / 今日行驶」。自驾游 / 公路旅行用',
    params: [P.num('km', '累计里程', 1286, 0, 999999, 1), P.num('kmh', '车速', 92, 0, 200, 1), P.text('text', '说明', '川西自驾第 3 天'), P.text('text2', '小字', '今日行驶 386 km'), P.accent('#F97316')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F97316')
      const R = m.P ? u * 14 : u * 12
      const cx = m.P ? z.cx : z.L + R + u * 6
      const cy = m.P ? z.title + u * 6 : z.mid
      const k = m.k(0, 0.5, E.outBack)
      c.save()
      c.translate(cx, cy)
      c.scale(clamp(k, 0, 1.1), clamp(k, 0, 1.1))
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = u * 3
      c.fillStyle = lin(c, 0, -R * 1.1, 0, R * 1.1, ['#F1F5F9', '#64748B', '#E2E8F0'])
      circle(c, 0, 0, R * 1.12)
      c.fill()
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      c.fillStyle = radial(c, 0, -R * 0.2, 0, R, ['#1E293B', '#0B1120'])
      circle(c, 0, 0, R)
      c.fill()
      const a0 = Math.PI * 0.75
      const sweep = Math.PI * 1.5
      for (let i = 0; i <= 20; i++) {
        const a = a0 + (sweep * i) / 20
        const major = i % 2 === 0
        line(c, Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9, Math.cos(a) * R * (major ? 0.76 : 0.83), Math.sin(a) * R * (major ? 0.76 : 0.83), i > 15 ? '#F87171' : '#E2E8F0', Math.max(1, u * (major ? 0.35 : 0.15)))
        if (major) text(c, String(i * 10), Math.cos(a) * R * 0.62, Math.sin(a) * R * 0.62, { size: R * 0.1, weight: 700, fam: 'num', color: '#CBD5E1' })
      }
      const sp = clamp(m.n('kmh', 92), 0, 200)
      const ks = m.k(0.4, 1.0, E.out3)
      const jitter = Math.sin(m.t * 7) * 1.2 + Math.sin(m.t * 13) * 0.6
      const na = a0 + (sweep * clamp(((sp + jitter) * ks) / 200))
      c.save()
      c.rotate(na)
      c.shadowColor = rgba(acc, 0.8)
      c.shadowBlur = u
      fillRR(c, -R * 0.08, -R * 0.025, R * 0.86, R * 0.05, R * 0.025, acc)
      c.restore()
      dot(c, 0, 0, R * 0.08, '#CBD5E1')
      text(c, 'km/h', 0, R * 0.32, { size: R * 0.09, weight: 700, fam: 'num', color: '#94A3B8' })
      const digits = String(Math.round(m.n('km', 1286))).padStart(6, '0')
      const dw = R * 0.15
      const dh = R * 0.22
      const ox = -dw * 3
      const oy = R * 0.5
      fillRR(c, ox - u * 0.4, oy - u * 0.4, dw * 6 + u * 0.8, dh + u * 0.8, u * 0.4, '#020617')
      for (let i = 0; i < 6; i++) {
        const d = Number(digits[i])
        const kd = m.k(0.5 + i * 0.06, 1.2 + (5 - i) * 0.0 + i * 0.12, E.out4)
        const p = (d + (i >= 4 ? 10 : 0)) * kd
        const dx = ox + i * dw
        c.save()
        c.beginPath()
        c.rect(dx, oy, dw - u * 0.2, dh)
        c.clip()
        fillRR(c, dx, oy, dw - u * 0.2, dh, 0, i === 5 ? '#F8FAFC' : '#111827')
        const fl = Math.floor(p)
        for (let n2 = fl; n2 <= fl + 1; n2++) text(c, String(((n2 % 10) + 10) % 10), dx + dw / 2 - u * 0.1, oy + dh / 2 + (n2 - p) * dh, { size: dh * 0.8, weight: 800, fam: 'num', color: i === 5 ? '#111827' : '#F8FAFC' })
        c.restore()
      }
      c.restore()
      const tx = m.P ? z.cx : cx + R * 1.12 + u * 5
      const ty = m.P ? cy + R * 1.12 + u * 6 : cy - u * 2
      text(c, m.s('text'), tx, ty, { size: m.P ? u * 5.6 : u * 4.8, weight: 900, color: '#FFFFFF', align: m.P ? 'center' : 'left', a: m.k(1.2, 0.5), maxW: m.P ? z.W : z.R - tx, shadow: HALO, blur: u * 1.2 })
      text(c, m.s('text2'), tx, ty + (m.P ? u * 5.6 : u * 5), { size: m.P ? u * 3.2 : u * 2.8, weight: 700, color: acc, align: m.P ? 'center' : 'left', a: m.k(1.4, 0.5), maxW: m.P ? z.W : z.R - tx, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'tr-sunset',
    name: '日落标题',
    cat: 'travel',
    sec: 6,
    build: 2.4,
    note: '复古落日：一轮横条切开的渐变大太阳慢慢沉向地平线（沉下去的部分被地平线挡住），太阳后面柔光，前面大字标题和小字。看日落 / 旅行结尾 / 情绪片段用',
    params: [P.text('text', '标题', '日落时分'), P.text('text2', '小字', 'Sunset · 洱海西岸'), P.accent('#FB923C')],
    draw(m) {
      const { c, u, w } = m
      const z = zone(m)
      const acc = m.col('accent', '#FB923C')
      const R = m.P ? u * 22 : u * 18
      const hy = m.P ? z.title + u * 12 : m.h * 0.56
      const k = m.k(0, 0.8, E.out3)
      // 整个片段只沉下 1/4 个半径：结尾也还有大半个太阳露在地平线上
      const sink = clamp(m.t / Math.max(1, m.D)) * R * 0.25
      const sy = hy - R * 0.62 + sink
      glow(c, z.cx, sy, R * 2.4, acc, 0.35 * k)
      c.save()
      c.beginPath()
      c.rect(0, 0, w, hy)
      c.clip()
      c.globalAlpha = m.A * k
      // 复古太阳的横向切口是「透明的缝」：把太阳切成几段分别裁切填色，缝里露出底下的画面
      const grad = lin(c, 0, sy - R, 0, sy + R, ['#FDE68A', acc, '#DB2777'])
      let from = sy - R
      for (let i = 0; i <= 6; i++) {
        // 越往下缝越宽（经典复古落日）；从圆心稍上方开始切，地平线以上能看到 4–5 道
        const gapY = i < 6 ? sy + R * (-0.06 + i * 0.13) : sy + R + 1
        const gapH = i < 6 ? R * (0.03 + i * 0.018) : 0
        if (gapY > from) {
          c.save()
          c.beginPath()
          c.rect(z.cx - R - 1, from, R * 2 + 2, gapY - from)
          c.clip()
          c.fillStyle = grad
          circle(c, z.cx, sy, R)
          c.fill()
          c.restore()
        }
        from = gapY + gapH
      }
      c.restore()
      const kl = m.k(0.3, 0.8, E.io3)
      line(c, z.cx - z.W / 2 * kl, hy, z.cx + z.W / 2 * kl, hy, 'rgba(255,255,255,0.8)', Math.max(1, u * 0.25))
      const kt = m.k(0.9, 0.7, E.out3)
      text(c, m.s('text'), z.cx, hy + u * 8 + (1 - kt) * u * 3, { size: m.P ? u * 10 : u * 8.6, weight: 900, fam: 'serif', color: '#FFFFFF', ls: u * 0.8, a: kt, maxW: z.W, shadow: 'rgba(60,10,30,0.6)', blur: u * 2 })
      text(c, m.s('text2'), z.cx, hy + (m.P ? u * 17.5 : u * 15.5), { size: m.P ? u * 3.2 : u * 2.8, weight: 600, fam: 'en', italic: true, color: '#FED7AA', a: m.k(1.3, 0.6), shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'tr-timezone',
    name: '时差双时钟',
    cat: 'travel',
    sec: 5.5,
    build: 2.4,
    note: '两只并排的表盘：左边出发地、右边目的地，指针各自转到当地时间（夜里的表盘自动变深色），中间写「时差 X 小时」。出国旅行 / 倒时差 / 跨时区联系家人用',
    params: [P.text('cityA', '左城市', '北京'), P.text('timeA', '左时间', '22:30'), P.text('cityB', '右城市', '巴黎'), P.text('timeB', '右时间', '16:30'), P.text('text', '中间说明', '时差 6 小时'), P.accent('#38BDF8')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#38BDF8')
      const R = m.P ? u * 11 : u * 9.5
      const gap = m.P ? z.W * 0.5 : u * 34
      const cy = m.P ? z.title + u * 4 : z.mid - u * 2
      const clock = (cx: number, city: string, time: string, k: number): void => {
        if (k <= 0) return
        const [hh, mm] = time.split(/[:：]/).map((s) => Number(s) || 0)
        const night = hh >= 19 || hh < 6
        c.save()
        c.translate(cx, cy)
        c.scale(clamp(k, 0, 1.1), clamp(k, 0, 1.1))
        c.shadowColor = 'rgba(0,0,0,0.45)'
        c.shadowBlur = u * 2.4
        dot(c, 0, 0, R * 1.06, night ? '#1E293B' : '#FFFFFF')
        c.shadowBlur = 0
        c.shadowColor = 'rgba(0,0,0,0)'
        c.strokeStyle = acc
        c.lineWidth = u * 0.5
        circle(c, 0, 0, R * 1.06)
        c.stroke()
        const ink = night ? '#E2E8F0' : '#111827'
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU
          line(c, Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86, Math.cos(a) * R * 0.74, Math.sin(a) * R * 0.74, ink, Math.max(1, u * (i % 3 ? 0.18 : 0.4)))
        }
        icon(c, night ? 'moon' : 'sun', 0, -R * 0.4, R * 0.26, night ? '#FDE68A' : '#F59E0B', { fill: true })
        const kr = m.k(0.4, 1.2, E.io3)
        const total = ((hh % 12) * 60 + mm) * kr
        const ha = (total / 720) * TAU - Math.PI / 2
        const ma = (total / 60) * TAU - Math.PI / 2
        c.lineCap = 'round'
        line(c, 0, 0, Math.cos(ha) * R * 0.45, Math.sin(ha) * R * 0.45, ink, R * 0.07)
        line(c, 0, 0, Math.cos(ma) * R * 0.68, Math.sin(ma) * R * 0.68, ink, R * 0.04)
        c.lineCap = 'butt'
        dot(c, 0, 0, R * 0.07, acc)
        c.restore()
        text(c, city, cx, cy + R * 1.06 + u * 3.6, { size: m.P ? u * 4 : u * 3.4, weight: 900, color: '#FFFFFF', a: clamp(k), shadow: HALO, blur: u })
        text(c, time, cx, cy + R * 1.06 + u * 8.4, { size: m.P ? u * 3.6 : u * 3, weight: 800, fam: 'num', color: acc, a: m.k(1.5, 0.4), shadow: HALO, blur: u })
      }
      clock(z.cx - gap / 2, m.s('cityA'), m.s('timeA'), m.k(0, 0.5, E.outBack))
      clock(z.cx + gap / 2, m.s('cityB'), m.s('timeB'), m.k(0.15, 0.5, E.outBack))
      const kt = m.k(1.6, 0.45, E.outBack)
      if (kt > 0) {
        const s = m.s('text')
        const ps = m.P ? u * 3 : u * 2.6
        const pw = measure(c, s, { size: ps, weight: 900 }) + u * 4
        c.save()
        c.translate(z.cx, cy)
        c.scale(clamp(kt, 0, 1.1), clamp(kt, 0, 1.1))
        fillRR(c, -pw / 2, -ps, pw, ps * 2, ps, acc)
        text(c, s, 0, u * 0.1, { size: ps, weight: 900, color: onColor(acc) })
        c.restore()
      }
    }
  }),

  motion({
    id: 'tr-currency',
    name: '汇率换算',
    cat: 'travel',
    sec: 5,
    build: 2.2,
    note: '两枚硬币翻转着落下（左边外币、右边人民币），中间双向箭头转一下，下面「1 € = 7.83 ¥」大字，数字滚动。出国消费 / 换汇 / 物价对比用',
    params: [P.text('symA', '外币符号', '€'), P.text('nameA', '外币名', '欧元'), P.text('symB', '本币符号', '¥'), P.text('nameB', '本币名', '人民币'), P.text('rate', '汇率', '7.83'), P.text('text2', '小字', '以银行当日牌价为准'), P.accent('#EAB308')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#EAB308')
      const R = m.P ? u * 8 : u * 7
      const gap = m.P ? z.W * 0.52 : u * 34
      const cy = m.P ? z.title + u * 2 : z.mid - u * 4
      const coin = (cx: number, sym: string, name: string, delay: number, col: string): void => {
        const k = m.k(delay, 0.7, E.outBounce)
        if (k <= 0) return
        const flip = Math.cos(clamp((m.T - delay) / 0.7) * Math.PI * 3)
        c.save()
        c.translate(cx, cy - (1 - k) * u * 30)
        c.scale(Math.max(0.08, Math.abs(flip)), 1)
        c.shadowColor = 'rgba(0,0,0,0.45)'
        c.shadowBlur = u * 2
        c.fillStyle = radial(c, -R * 0.3, -R * 0.3, 0, R * 1.2, [shade(col, 0.4), col, shade(col, -0.4)])
        circle(c, 0, 0, R)
        c.fill()
        c.shadowBlur = 0
        c.shadowColor = 'rgba(0,0,0,0)'
        c.strokeStyle = shade(col, -0.3)
        c.lineWidth = u * 0.4
        circle(c, 0, 0, R * 0.82)
        c.stroke()
        text(c, sym, 0, R * 0.04, { size: R * 0.9, weight: 900, fam: 'en', color: shade(col, -0.55) })
        c.restore()
        text(c, name, cx, cy + R + u * 3.4, { size: m.P ? u * 3.2 : u * 2.8, weight: 800, color: '#FFFFFF', a: m.k(delay + 0.5, 0.3), shadow: HALO, blur: u })
      }
      coin(z.cx - gap / 2, m.s('symA', '€'), m.s('nameA'), 0, '#CBD5E1')
      coin(z.cx + gap / 2, m.s('symB', '¥'), m.s('nameB'), 0.15, acc)
      const ka = m.k(0.9, 0.6, E.io3)
      c.save()
      c.translate(z.cx, cy)
      c.rotate(ka * Math.PI)
      icon(c, 'arrows-exchange', 0, 0, u * 6 * clamp(ka * 3), '#FFFFFF', { lw: 2.4 })
      c.restore()
      const kn = m.k(1.2, 0.9, E.out3)
      const s = `1 ${m.s('symA', '€')} = ${countUp(m.s('rate'), kn)} ${m.s('symB', '¥')}`
      text(c, s, z.cx, cy + R + u * 11, { size: m.P ? u * 7 : u * 6, weight: 900, fam: 'num', color: '#FFFFFF', a: m.k(1.1, 0.4), maxW: z.W, shadow: HALO, blur: u * 1.2 })
      text(c, m.s('text2'), z.cx, cy + R + u * 17, { size: u * 2.4, weight: 600, color: 'rgba(255,255,255,0.75)', a: m.k(1.6, 0.4), shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'tr-packing',
    name: '行李箱清单',
    cat: 'travel',
    sec: 6.5,
    build: 3,
    note: '一只行李箱的箱盖向上打开，物品图标一个个从箱子里弹出来排成一圈，每个下面写名字并打勾。出发前收拾行李 / 「这些一定要带」用。每件写 `名字|图标`',
    params: [P.text('text', '标题', '出国必带清单'), P.text('i1', '物品 1', '护照|id'), P.text('i2', '物品 2', '充电宝|battery-charging'), P.text('i3', '物品 3', '转换插头|plug'), P.text('i4', '物品 4', '墨镜|sunglasses'), P.text('i5', '物品 5', '相机|camera'), P.accent('#F59E0B')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F59E0B')
      const items = [m.s('i1'), m.s('i2'), m.s('i3'), m.s('i4'), m.s('i5')].filter((s) => s.trim()).map((s) => s.split(/[|｜]/).map((t) => t.trim()))
      const n = items.length
      const W = m.P ? u * 40 : u * 34
      const H = W * 0.5
      const cx = z.cx
      const by = m.P ? z.mid + u * 4 : z.low - u * 2
      const k = m.k(0, 0.5, E.outBack)
      // 标题放在物品弧线的顶点上方：弧顶在 H + 4u + 0.7R，图标半径 4.4u
      const arcR = m.P ? z.W * 0.4 : u * 30
      text(c, m.s('text'), cx, by - H - u * 4 - arcR * 0.7 - u * 10, { size: m.P ? u * 5 : u * 4.2, weight: 900, color: '#FFFFFF', a: m.k(0, 0.4), maxW: z.W, shadow: HALO, blur: u })
      c.save()
      c.translate(cx, by)
      c.scale(clamp(k, 0, 1.08), clamp(k, 0, 1.08))
      fillRR(c, -W * 0.15, -H - u * 3.4, W * 0.3, u * 3.6, [u * 1.6, u * 1.6, 0, 0], '#374151')
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 3
      fillRR(c, -W / 2, -H, W, H, u * 2, lin(c, 0, -H, 0, 0, [acc, shade(acc, -0.35)]))
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      for (const fx of [-0.3, 0, 0.3]) fillRR(c, W * fx - u * 0.5, -H + u, u, H - u * 2, u * 0.5, rgba('#000000', 0.15))
      const lid = m.k(0.5, 0.5, E.out3)
      c.save()
      c.translate(0, -H)
      c.scale(1, lerp(1, -0.35, lid))
      fillRR(c, -W / 2, -H * 0.22, W, H * 0.22, [u * 2, u * 2, 0, 0], shade(acc, lid > 0.5 ? -0.2 : 0.1))
      c.restore()
      c.restore()
      const R = m.P ? z.W * 0.4 : u * 30
      items.forEach(([name, ic], i) => {
        const ki = m.k(1.0 + i * 0.25, 0.55, E.outBack)
        if (ki <= 0) return
        const a = Math.PI + (Math.PI * (i + 0.5)) / n
        const tx = cx + Math.cos(a) * R
        const ty = by - H - u * 4 + Math.sin(a) * R * 0.7
        const px = lerp(cx, tx, clamp(ki))
        const py = lerp(by - H, ty, clamp(ki))
        dot(c, px, py, u * 4.4 * clamp(ki, 0, 1.1), 'rgba(255,255,255,0.95)')
        icon(c, ic || 'package', px, py, u * 5, '#1F2937', { lw: 1.8 })
        text(c, name, px, py + u * 6.6, { size: m.P ? u * 2.8 : u * 2.4, weight: 800, color: '#FFFFFF', a: clamp(ki), shadow: HALO, blur: u })
        const kc = m.k(1.4 + i * 0.25, 0.3, E.io2)
        if (kc > 0) {
          dot(c, px + u * 3.2, py - u * 3.2, u * 1.6, '#22C55E')
          check(c, px + u * 3.2, py - u * 3.2, u * 2, kc, '#FFFFFF', u * 0.4)
        }
      })
    }
  }),

  motion({
    id: 'tr-hotel',
    name: '酒店评分卡',
    cat: 'travel',
    sec: 6,
    build: 2.6,
    note: '酒店测评卡：房子图标 + 酒店名、五颗星按评分填满（支持半颗）、右边大号评分数字滚上去，下面每晚价格和三个优点标签依次弹出。住宿测评 / 民宿推荐用',
    params: [P.text('text', '酒店名', '洱海边的白房子民宿'), P.num('score', '评分（5 分制）', 4.7, 0, 5, 0.1), P.text('price', '价格', '¥486 / 晚'), P.text('tags', '优点（/ 分隔）', '推窗见海/早餐超丰盛/管家很贴心'), P.accent('#F59E0B')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F59E0B')
      const W = m.P ? z.W : m.w * 0.42
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 6 : m.h * 0.18
      const H = m.P ? u * 30 : u * 27
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      fillRR(c, x, y, W, H, u * 2, '#FFFFFF')
      dot(c, x + u * 6, y + u * 6.4, u * 3.6, rgba(acc, 0.15))
      icon(c, 'building-cottage', x + u * 6, y + u * 6.4, u * 4.2, acc, { lw: 2 })
      text(c, m.s('text'), x + u * 11.4, y + u * 5, { size: m.P ? u * 3.8 : u * 3.2, weight: 900, color: '#111827', align: 'left', maxW: W - u * 28 })
      const score = clamp(m.n('score', 4.7), 0, 5)
      const ks = m.k(0.4, 1.0, E.out3)
      for (let i = 0; i < 5; i++) {
        const sx = x + u * 12.4 + i * u * 3.6
        const sy = y + u * 9.4
        icon(c, 'star', sx, sy, u * 3, '#E5E7EB', { fill: true })
        const part = clamp(score * ks - i)
        if (part > 0) {
          c.save()
          c.beginPath()
          c.rect(sx - u * 1.5, sy - u * 1.5, u * 3 * part, u * 3)
          c.clip()
          icon(c, 'star', sx, sy, u * 3, acc, { fill: true })
          c.restore()
        }
      }
      text(c, (score * ks).toFixed(1), x + W - u * 4, y + u * 7.6, { size: u * 8, weight: 900, fam: 'num', color: acc, align: 'right' })
      line(c, x + u * 3, y + u * 14, x + W - u * 3, y + u * 14, 'rgba(17,24,39,0.08)', Math.max(1, u * 0.14))
      text(c, m.s('price'), x + u * 3.4, y + u * 18, { size: m.P ? u * 4.2 : u * 3.6, weight: 900, fam: 'num', color: '#EF4444', align: 'left', a: m.k(0.9, 0.4) })
      const tags = m.s('tags').split(/[/／,，、|]+/).map((s) => s.trim()).filter(Boolean).slice(0, 3)
      let tx = x + u * 3.4
      tags.forEach((t, i) => {
        const kt = m.k(1.2 + i * 0.15, 0.35, E.outBack)
        const tw = measure(c, t, { size: u * 2.3, weight: 700 }) + u * 3
        if (tx + tw > x + W - u * 2) return
        if (kt > 0) {
          c.save()
          c.translate(tx + tw / 2, y + u * 23.6)
          c.scale(clamp(kt, 0, 1.1), clamp(kt, 0, 1.1))
          fillRR(c, -tw / 2, -u * 1.8, tw, u * 3.6, u * 1.8, rgba(acc, 0.14))
          text(c, t, 0, u * 0.05, { size: u * 2.3, weight: 700, color: shade(acc, -0.35) })
          c.restore()
        }
        tx += tw + u * 1.4
      })
      m.alpha(1)
    }
  }),

  motion({
    id: 'tr-food',
    name: '必吃美食推荐',
    cat: 'travel',
    sec: 5.5,
    build: 2.2,
    note: '美食卡：圆形菜品照片（可换图）转着弹出，旁边「必吃」红色印章、菜名、人均价格，下面辣度 / 推荐度用小火苗图标依次点亮，最后一行店名和地址。探店 / 当地美食推荐用',
    params: [P.image('img', '菜品照片'), P.text('text', '菜名', '过桥米线'), P.text('price', '人均', '人均 ¥38'), P.num('level', '推荐度（几颗火）', 4, 0, 5, 1), P.text('shop', '店名 · 地址', '建新园 · 宝善街店'), P.accent('#EF4444')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#EF4444')
      const R = m.P ? u * 11 : u * 9.5
      const cx = (m.P ? z.L : z.R - u * 52) + R + u * 1
      const cy = m.P ? z.title + u * 2 : m.h * 0.36
      const k = m.k(0, 0.6, E.outBack)
      c.save()
      c.translate(cx, cy)
      c.rotate((1 - clamp(k)) * -1.2)
      c.scale(clamp(k, 0, 1.08), clamp(k, 0, 1.08))
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 3
      dot(c, 0, 0, R * 1.08, '#FFFFFF')
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      photoCircle(c, m.s('img'), 0, 0, R, 20)
      c.restore()
      const ks = m.k(0.5, 0.25, E.in2)
      if (ks > 0) {
        c.save()
        c.translate(cx + R * 0.82, cy - R * 0.74)
        c.rotate(-0.28)
        c.scale(lerp(1.6, 1, ks), lerp(1.6, 1, ks))
        c.globalAlpha = m.A * clamp(ks)
        dot(c, 0, 0, R * 0.36, acc)
        c.strokeStyle = '#FFFFFF'
        c.lineWidth = u * 0.3
        circle(c, 0, 0, R * 0.3)
        c.stroke()
        text(c, '必吃', 0, u * 0.1, { size: R * 0.24, weight: 900, color: '#FFFFFF' })
        c.restore()
      }
      const tx = cx + R + u * 4
      const tw = z.R - tx
      const kt = m.k(0.6, 0.5, E.out3)
      text(c, m.s('text'), tx + (1 - kt) * u * 3, cy - R * 0.45, { size: m.P ? u * 6.4 : u * 5.4, weight: 900, color: '#FFFFFF', align: 'left', a: kt, maxW: tw, shadow: HALO, blur: u * 1.2 })
      text(c, m.s('price'), tx, cy + R * 0.02, { size: m.P ? u * 3.6 : u * 3.1, weight: 800, color: '#FDE68A', align: 'left', a: m.k(0.8, 0.4), shadow: HALO, blur: u })
      const lv = Math.round(clamp(m.n('level', 4), 0, 5))
      for (let i = 0; i < 5; i++) {
        const kf = m.k(1.0 + i * 0.12, 0.3, E.outBack)
        icon(c, 'flame', tx + u * 2 + i * u * 4.2, cy + R * 0.42, u * 3.6 * clamp(kf, 0, 1.15), i < lv ? '#F97316' : 'rgba(255,255,255,0.3)', { fill: i < lv })
      }
      text(c, m.s('shop'), tx, cy + R * 0.82, { size: m.P ? u * 2.8 : u * 2.4, weight: 600, color: 'rgba(255,255,255,0.85)', align: 'left', a: m.k(1.5, 0.4), maxW: tw, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'tr-road-sign',
    name: '高速指路牌',
    cat: 'travel',
    sec: 5,
    build: 1.8,
    note: '绿底白字的高速公路指路牌（白色描边、立柱），三行目的地 + 箭头 + 公里数依次亮起，牌子从远处推近。自驾 / 「离 XX 还有多远」/ 人生方向类口播比喻用',
    params: [P.text('r1', '第 1 行（地名|公里|方向）', '香格里拉|176|up'), P.text('r2', '第 2 行', '丽江|38|left'), P.text('r3', '第 3 行', '大理|142|right'), P.accent('#0F7B3F')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const green = m.col('accent', '#0F7B3F')
      const rows = [m.s('r1'), m.s('r2'), m.s('r3')].filter((s) => s.trim()).map((s) => s.split(/[|｜]/).map((t) => t.trim()))
      const W = m.P ? z.W * 0.86 : m.w * 0.4
      const rh = m.P ? u * 9 : u * 8
      const H = rh * rows.length + u * 4
      const cx = m.P ? z.cx : z.R - W / 2
      const y = m.P ? z.title - u * 6 : m.h * 0.16
      const k = m.k(0, 0.6, E.out3)
      c.save()
      c.translate(cx, y + H / 2)
      const s = lerp(0.5, 1, k)
      c.scale(s, s)
      c.translate(-cx, -(y + H / 2))
      m.alpha(clamp(k * 1.5))
      fillRR(c, cx - u * 1.2, y + H, u * 2.4, u * 14, 0, '#9CA3AF')
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 2
      fillRR(c, cx - W / 2, y, W, H, u * 1.2, green)
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      strokeRR(c, cx - W / 2 + u * 0.8, y + u * 0.8, W - u * 1.6, H - u * 1.6, u * 0.8, '#FFFFFF', u * 0.4)
      rows.forEach(([name, km, dir], i) => {
        const kr = m.k(0.5 + i * 0.25, 0.35)
        const ry = y + u * 2 + rh * (i + 0.5)
        const ax = cx - W / 2 + u * 5
        const rot = dir === 'left' ? -Math.PI / 2 : dir === 'right' ? Math.PI / 2 : 0
        c.save()
        c.translate(ax, ry)
        c.rotate(rot)
        c.globalAlpha *= kr
        c.beginPath()
        c.moveTo(0, -rh * 0.32)
        c.lineTo(rh * 0.22, -rh * 0.08)
        c.lineTo(rh * 0.08, -rh * 0.08)
        c.lineTo(rh * 0.08, rh * 0.3)
        c.lineTo(-rh * 0.08, rh * 0.3)
        c.lineTo(-rh * 0.08, -rh * 0.08)
        c.lineTo(-rh * 0.22, -rh * 0.08)
        c.closePath()
        c.fillStyle = '#FFFFFF'
        c.fill()
        c.restore()
        text(c, name ?? '', ax + u * 4.4, ry, { size: rh * 0.46, weight: 900, color: '#FFFFFF', align: 'left', a: kr, maxW: W * 0.5 })
        text(c, `${km ?? ''} km`, cx + W / 2 - u * 3, ry, { size: rh * 0.42, weight: 800, fam: 'num', color: '#FFFFFF', align: 'right', a: kr })
        if (i < rows.length - 1) line(c, cx - W / 2 + u * 2, ry + rh / 2, cx + W / 2 - u * 2, ry + rh / 2, 'rgba(255,255,255,0.35)', Math.max(1, u * 0.14))
      })
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'tr-scenic-info',
    name: '景区信息卡',
    cat: 'travel',
    sec: 6,
    build: 2.6,
    note: '景区信息卡：顶部景区名 + 等级星（5A），下面四格图标信息（门票 / 开放时间 / 建议游玩 / 最佳季节）依次翻出来。攻略视频交代景区基本信息用',
    params: [P.text('text', '景区名', '黄山风景区'), P.text('level', '等级', '5A'), P.text('ticket', '门票', '旺季 ¥190'), P.text('open', '开放时间', '06:30–17:30'), P.text('stay', '建议游玩', '1–2 天'), P.text('season', '最佳季节', '春秋两季'), P.accent('#10B981')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#10B981')
      const W = m.P ? z.W : m.w * 0.44
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 7 : m.h * 0.16
      const cellH = m.P ? u * 14 : u * 12
      const H = u * 12 + cellH * 2 + u * 3
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      glass(c, x, y, W, H, u * 2, { a: 0.88 })
      icon(c, 'mountain', x + u * 5, y + u * 6, u * 5, acc, { lw: 2 })
      text(c, m.s('text'), x + u * 9.4, y + u * 6, { size: m.P ? u * 4.6 : u * 3.9, weight: 900, color: '#FFFFFF', align: 'left', maxW: W - u * 24 })
      const lv = m.s('level')
      if (lv) {
        const lw = measure(c, lv, { size: u * 2.6, weight: 900, fam: 'num' }) + u * 7
        fillRR(c, x + W - u * 3 - lw, y + u * 3.8, lw, u * 4.4, u * 2.2, acc)
        icon(c, 'star', x + W - u * 3 - lw + u * 2.6, y + u * 6, u * 2.4, '#FFFFFF', { fill: true })
        text(c, lv, x + W - u * 3 - lw / 2 + u * 1.4, y + u * 6.1, { size: u * 2.6, weight: 900, fam: 'num', color: onColor(acc) })
      }
      const cells: Array<[string, string, string]> = [
        ['ticket', '门票', m.s('ticket')],
        ['clock', '开放时间', m.s('open')],
        ['hourglass', '建议游玩', m.s('stay')],
        ['leaf', '最佳季节', m.s('season')]
      ]
      const cw = (W - u * 7) / 2
      cells.forEach(([ic, label, v], i) => {
        const kc = m.k(0.4 + i * 0.2, 0.45, E.out3)
        if (kc <= 0) return
        const cx0 = x + u * 3 + (i % 2) * (cw + u)
        const cy0 = y + u * 11 + Math.floor(i / 2) * (cellH + u)
        c.save()
        c.translate(cx0 + cw / 2, cy0)
        c.scale(1, clamp(kc, 0, 1.05))
        c.translate(-(cx0 + cw / 2), -cy0)
        fillRR(c, cx0, cy0, cw, cellH, u * 1.2, 'rgba(255,255,255,0.08)')
        icon(c, ic, cx0 + u * 4, cy0 + cellH / 2, u * 4, acc, { lw: 2 })
        text(c, label, cx0 + u * 8, cy0 + cellH * 0.34, { size: u * 2.3, weight: 600, color: 'rgba(225,232,242,0.7)', align: 'left' })
        text(c, v, cx0 + u * 8, cy0 + cellH * 0.66, { size: m.P ? u * 3.2 : u * 2.8, weight: 800, color: '#FFFFFF', align: 'left', maxW: cw - u * 9 })
        c.restore()
      })
      m.alpha(1)
    }
  }),

  motion({
    id: 'tr-day-counter',
    name: '旅行第 N 天',
    cat: 'travel',
    sec: 4.5,
    build: 1.8,
    note: '超大「DAY 3」：数字从上一天翻上来，下面一排小圆点代表整趟旅程（走过的实心、今天发光、没到的空心），再下面今天的主题。多天旅行 vlog 每天开头用',
    params: [P.num('day', '今天第几天', 3, 1, 30, 1), P.num('total', '一共几天', 7, 1, 30, 1), P.text('text', '今日主题', '雨崩徒步 · 冰湖'), P.accent('#FDE047')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FDE047')
      const day = Math.round(clamp(m.n('day', 3), 1, 30))
      const total = Math.max(day, Math.round(clamp(m.n('total', 7), 1, 30)))
      const y = m.P ? z.title : z.mid - u * 4
      const size = m.P ? u * 18 : u * 16
      const kd = m.k(0, 0.6, E.out4)
      text(c, 'DAY', z.cx - size * 0.62, y - size * 0.22, { size: size * 0.32, weight: 900, fam: 'cond', color: acc, align: 'right', a: kd, shadow: HALO, blur: u })
      c.save()
      c.beginPath()
      c.rect(z.cx - size * 0.6, y - size * 0.62, size * 1.6, size * 1.2)
      c.clip()
      const roll = m.k(0.3, 0.7, E.out4)
      text(c, String(day - 1), z.cx - size * 0.55, y - roll * size * 1.1, { size, weight: 900, fam: 'cond', color: '#FFFFFF', align: 'left', a: 1 - roll, shadow: HALO, blur: u * 2 })
      text(c, String(day), z.cx - size * 0.55, y + (1 - roll) * size * 1.1, { size, weight: 900, fam: 'cond', color: '#FFFFFF', align: 'left', shadow: HALO, blur: u * 2 })
      c.restore()
      const dy = y + size * 0.66
      const gap = Math.min(u * 5, (z.W * 0.8) / total)
      for (let i = 0; i < total; i++) {
        const dx = z.cx + (i - (total - 1) / 2) * gap
        const kk = m.k(0.6 + i * 0.05, 0.3, E.outBack)
        if (kk <= 0) continue
        if (i + 1 < day) dot(c, dx, dy, u * 0.9 * clamp(kk, 0, 1.1), '#FFFFFF')
        else if (i + 1 === day) {
          dot(c, dx, dy, u * 2 * (0.8 + 0.2 * Math.sin(m.t * 5)), rgba(acc, 0.35))
          dot(c, dx, dy, u * 1.2 * clamp(kk, 0, 1.1), acc)
        } else {
          c.strokeStyle = 'rgba(255,255,255,0.7)'
          c.lineWidth = u * 0.25
          circle(c, dx, dy, u * 0.9 * clamp(kk, 0, 1.1))
          c.stroke()
        }
        if (i < total - 1) line(c, dx + u * 1.4, dy, dx + gap - u * 1.4, dy, 'rgba(255,255,255,0.35)', Math.max(1, u * 0.14))
      }
      text(c, m.s('text'), z.cx, dy + u * 6, { size: m.P ? u * 4.4 : u * 3.8, weight: 800, color: '#FFFFFF', a: m.k(1.0, 0.5), maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'tr-badge',
    name: '复古旅行徽章',
    cat: 'travel',
    sec: 4.5,
    build: 1.8,
    note: '户外风格的复古圆徽章：双圈边框上沿弧形写「EXPLORE · 城市名」，中间三角雪山 + 太阳 + 松树剪影，下方飘带写年份，整体转着盖上来。旅行片头 / 片尾 logo 用',
    params: [P.text('text', '城市 / 地点', 'YUNNAN'), P.text('top', '弧形大字', 'EXPLORE'), P.text('year', '年份', 'EST. 2024'), P.accent('#F97316')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F97316')
      const R = m.P ? u * 16 : u * 14
      const cx = z.cx
      const cy = m.P ? z.title + u * 4 : z.mid - u * 2
      const k = m.k(0, 0.6, E.outBack)
      c.save()
      c.translate(cx, cy)
      c.rotate((1 - clamp(k)) * -1.4)
      c.scale(clamp(k, 0, 1.08), clamp(k, 0, 1.08))
      const cream = '#FEF3E2'
      const ink = '#1F2937'
      dot(c, 0, 0, R, ink)
      c.strokeStyle = cream
      c.lineWidth = u * 0.5
      circle(c, 0, 0, R * 0.93)
      c.stroke()
      circle(c, 0, 0, R * 0.64)
      c.lineWidth = u * 0.3
      c.stroke()
      arcText(c, `${m.s('top')} · ${m.s('text')}`, 0, 0, R * 0.79, -Math.PI * 1.1, Math.PI * 0.1, { size: R * 0.13, weight: 900, fam: 'cond', color: cream })
      c.save()
      c.beginPath()
      c.arc(0, 0, R * 0.62, 0, TAU)
      c.clip()
      c.fillStyle = lin(c, 0, -R * 0.6, 0, R * 0.6, [shade(acc, 0.25), acc])
      c.fillRect(-R, -R, R * 2, R * 2)
      dot(c, R * 0.18, -R * 0.12, R * 0.17, '#FEF3C7')
      c.beginPath()
      c.moveTo(-R * 0.7, R * 0.4)
      c.lineTo(-R * 0.2, -R * 0.25)
      c.lineTo(0.05 * R, R * 0.05)
      c.lineTo(R * 0.25, -R * 0.12)
      c.lineTo(R * 0.7, R * 0.4)
      c.closePath()
      c.fillStyle = ink
      c.fill()
      c.beginPath()
      c.moveTo(-R * 0.31, -R * 0.1)
      c.lineTo(-R * 0.2, -R * 0.25)
      c.lineTo(-R * 0.09, -R * 0.1)
      c.closePath()
      c.fillStyle = cream
      c.fill()
      for (let i = 0; i < 5; i++) {
        const tx = -R * 0.5 + i * R * 0.25
        c.beginPath()
        c.moveTo(tx, R * 0.18)
        c.lineTo(tx + R * 0.07, R * 0.42)
        c.lineTo(tx - R * 0.07, R * 0.42)
        c.closePath()
        c.fillStyle = '#0F2A1D'
        c.fill()
      }
      fillRR(c, -R, R * 0.4, R * 2, R, 0, '#0F2A1D')
      c.restore()
      const rw = R * 1.5
      const ry = R * 0.78
      c.beginPath()
      c.moveTo(-rw / 2 - R * 0.15, ry - R * 0.1)
      c.lineTo(rw / 2 + R * 0.15, ry - R * 0.1)
      c.lineTo(rw / 2 + R * 0.05, ry + R * 0.06)
      c.lineTo(rw / 2 + R * 0.15, ry + R * 0.22)
      c.lineTo(-rw / 2 - R * 0.15, ry + R * 0.22)
      c.lineTo(-rw / 2 - R * 0.05, ry + R * 0.06)
      c.closePath()
      c.fillStyle = acc
      c.fill()
      text(c, m.s('year'), 0, ry + R * 0.06, { size: R * 0.13, weight: 900, fam: 'cond', color: cream, ls: u * 0.3 })
      c.restore()
    }
  }),

  motion({
    id: 'tr-trail',
    name: '徒步海拔剖面',
    cat: 'travel',
    sec: 6.5,
    build: 3,
    note: '徒步路线的海拔剖面：起伏的山线从左往右画出来，下面渐变填充，一个小人沿着曲线走，经过的补给点标签弹出，右上角实时显示已走距离和当前海拔。徒步 / 越野跑路线讲解用',
    params: [P.text('text', '路线', '虎跳峡高路 · 22 km'), P.text('alts', '沿途海拔（逗号分隔）', '1800,2050,2380,2600,2470,2670,2400,2150,1950'), P.text('stops', '补给点（/ 分隔，均匀分布）', '纳西客栈/28 道拐/中途客栈/观景台'), P.num('dist', '全程（km）', 22, 1, 200, 0.5), P.accent('#22C55E')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#22C55E')
      const alts = m.s('alts').split(/[,，\s]+/).map(Number).filter((v) => Number.isFinite(v))
      if (alts.length < 2) return
      const W = m.P ? z.W : m.w * 0.6
      const H = m.P ? u * 26 : u * 24
      const x = z.cx - W / 2
      const y = m.P ? z.title - u * 2 : m.h * 0.3
      const lo = Math.min(...alts)
      const hi = Math.max(...alts)
      const pts: Pt[] = []
      for (let i = 0; i <= 80; i++) {
        const t = i / 80
        const p = t * (alts.length - 1)
        const a = Math.floor(Math.min(alts.length - 2, p))
        const f = p - a
        const s = f * f * (3 - 2 * f)
        const v = alts[a] + (alts[a + 1] - alts[a]) * s
        pts.push([x + W * t, y + H - ((v - lo) / (hi - lo || 1)) * H * 0.82])
      }
      const k = m.k(0.4, 2.2, E.io2)
      const hx = x + W * k
      c.save()
      c.beginPath()
      c.rect(x, y - u * 4, W * k + 1, H + u * 6)
      c.clip()
      c.beginPath()
      c.moveTo(x, y + H)
      pts.forEach((p) => c.lineTo(p[0], p[1]))
      c.lineTo(x + W, y + H)
      c.closePath()
      c.fillStyle = lin(c, 0, y, 0, y + H, [rgba(acc, 0.55), rgba(acc, 0.05)])
      c.fill()
      polyline(c, pts, 1, acc, u * 0.5)
      c.restore()
      line(c, x, y + H, x + W, y + H, 'rgba(255,255,255,0.5)', Math.max(1, u * 0.18))
      const idx = Math.min(pts.length - 1, Math.round(k * (pts.length - 1)))
      const [px, py] = pts[idx]
      if (k > 0) {
        icon(c, 'walk', px, py - u * 3, u * 4.6, '#FFFFFF', { lw: 2.2 })
        dot(c, px, py, u * 0.8, '#FFFFFF')
      }
      const stops = m.s('stops').split(/[/／,，、|]+/).map((s) => s.trim()).filter(Boolean)
      stops.forEach((s, i) => {
        const t = (i + 1) / (stops.length + 1)
        if (t > k) return
        const sp = pts[Math.round(t * (pts.length - 1))]
        const ks = clamp((hx - sp[0]) / (u * 6))
        line(c, sp[0], sp[1], sp[0], y + H, 'rgba(255,255,255,0.35)', Math.max(1, u * 0.12), [u * 0.4, u * 0.5])
        dot(c, sp[0], sp[1], u * 0.8, '#FDE047')
        text(c, s, sp[0], y + H + u * 3, { size: u * 2.2, weight: 700, color: '#FFFFFF', a: ks, shadow: HALO, blur: u })
      })
      const cur = Math.round(lo + (hi - lo) * ((y + H - py) / (H * 0.82)))
      text(c, m.s('text'), x, y - u * 8, { size: m.P ? u * 4 : u * 3.4, weight: 900, color: '#FFFFFF', align: 'left', a: m.k(0, 0.4), maxW: W * 0.6, shadow: HALO, blur: u })
      text(c, `${(m.n('dist', 22) * k).toFixed(1)} km`, x + W, y - u * 9.4, { size: m.P ? u * 3.6 : u * 3.1, weight: 900, fam: 'num', color: acc, align: 'right', shadow: HALO, blur: u })
      text(c, `海拔 ${cur.toLocaleString('en-US')} m`, x + W, y - u * 5.2, { size: m.P ? u * 2.6 : u * 2.3, weight: 700, fam: 'num', color: '#FFFFFF', align: 'right', shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'tr-departures',
    name: '航班翻牌大屏',
    cat: 'travel',
    sec: 6,
    build: 3,
    note: '机场出发大屏：黄色表头，每一格字符像机械翻牌一样乱跳后落定（一行行依次停下），被选中的那趟「登机」状态绿色闪烁。出发 / 转机 / 「我的航班」用。每行写 `时间|航班|目的地|状态`',
    params: [P.text('r1', '第 1 行', '08:35|CA4193|成都天府|登机'), P.text('r2', '第 2 行', '08:50|MU5101|上海虹桥|延误'), P.text('r3', '第 3 行', '09:10|CZ3108|广州白云|值机'), P.text('r4', '第 4 行', '09:25|HU7181|三亚凤凰|值机'), P.num('hi', '高亮第几行', 1, 1, 6, 1), P.accent('#FACC15')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FACC15')
      const rows = [m.s('r1'), m.s('r2'), m.s('r3'), m.s('r4')].filter((s) => s.trim()).map((s) => s.split(/[|｜]/).map((t) => t.trim()))
      const W = m.P ? z.W : m.w * 0.56
      const x = m.P ? z.L : z.cx - W / 2
      const y = m.P ? z.title - u * 7 : m.h * 0.18
      const rh = m.P ? u * 6.6 : u * 6
      const H = u * 9 + rh * rows.length + u * 2
      const k = m.k(0, 0.45, E.out3)
      m.alpha(k)
      fillRR(c, x, y, W, H, u * 1.2, '#0B0F17')
      fillRR(c, x, y, W, u * 7, [u * 1.2, u * 1.2, 0, 0], '#141A26')
      icon(c, 'plane-departure', x + u * 4, y + u * 3.5, u * 3.6, acc, { lw: 2 })
      text(c, '出发  DEPARTURES', x + u * 7.4, y + u * 3.6, { size: u * 2.8, weight: 900, color: acc, align: 'left' })
      const colX = [0.03, 0.2, 0.4, 0.74]
      const heads = ['时间', '航班', '目的地', '状态']
      heads.forEach((hh, i) => text(c, hh, x + W * colX[i], y + u * 8.4, { size: u * 1.9, weight: 700, color: 'rgba(250,204,21,0.6)', align: 'left' }))
      const hi = Math.round(m.n('hi', 1)) - 1
      const CH = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789'
      rows.forEach((cells, ri) => {
        const ry = y + u * 11 + rh * (ri + 0.5)
        const settle = 0.5 + ri * 0.45
        cells.forEach((s, ci) => {
          const cx0 = x + W * colX[ci]
          const chars = Array.from(s)
          let cx = cx0
          const fs = m.P ? u * 2.9 : u * 2.5
          chars.forEach((ch, j) => {
            const done = m.T > settle + j * 0.04 + ci * 0.08
            const shown = done ? ch : CH[Math.floor(Math.abs(Math.sin((m.t * 22 + j * 3 + ci * 7 + ri * 11) * 1.3)) * CH.length) % CH.length]
            const cw = measure(c, ch, { size: fs, weight: 800, fam: 'mono' }) + u * 0.5
            fillRR(c, cx - u * 0.15, ry - fs * 0.72, cw, fs * 1.44, u * 0.2, '#1C2433')
            line(c, cx - u * 0.15, ry, cx + cw - u * 0.15, ry, 'rgba(0,0,0,0.6)', Math.max(1, u * 0.1))
            let col = '#F3F4F6'
            if (ci === 3 && done) col = /登机|BOARD/.test(s) ? '#22C55E' : /延误|DELAY|取消/.test(s) ? '#EF4444' : '#F3F4F6'
            // 闪烁但始终可读（最暗也有 0.45）
            const blink = ci === 3 && ri === hi && done && /登机|BOARD/.test(s) ? 0.72 + 0.28 * Math.sin(m.t * 6) : 1
            text(c, shown, cx + cw / 2 - u * 0.15, ry + u * 0.05, { size: fs, weight: 800, fam: 'mono', color: col, a: blink })
            cx += cw + u * 0.2
          })
        })
        if (ri === hi) strokeRR(c, x + u * 0.8, ry - rh / 2 + u * 0.3, W - u * 1.6, rh - u * 0.6, u * 0.6, rgba(acc, 0.8), u * 0.3)
      })
      m.alpha(1)
    }
  }),

  motion({
    id: 'tr-photo-spot',
    name: '拍照机位推荐',
    cat: 'travel',
    sec: 5.5,
    build: 2.2,
    note: '机位卡：取景框四角括号框住画面中间，左上角「机位 03」+ 相机图标，右侧三条拍摄参数（焦段 / 时间 / 站位）逐条滑入，中间一个方向箭头轻轻点动。旅拍攻略 / 出片机位分享用',
    params: [P.text('no', '机位编号', '机位 03'), P.text('text', '机位名', '双廊 · 玉几岛码头'), P.text('t1', '参数 1', '焦段 24mm 广角'), P.text('t2', '参数 2', '日落前 30 分钟'), P.text('t3', '参数 3', '站在第二根栏杆'), P.accent('#FDE047')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#FDE047')
      const kb = m.k(0, 0.6, E.out4)
      const bw = w * (m.P ? 0.8 : 0.5)
      const bh = h * (m.P ? 0.32 : 0.5)
      const bx = w / 2 - bw / 2
      const by = (m.P ? h * 0.22 : h * 0.22)
      const pad = (1 - kb) * u * 8
      c.shadowColor = HALO
      c.shadowBlur = u
      const cornerL = Math.min(bw, bh) * 0.16
      const lw0 = u * 0.6
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = lw0
      for (const [qx, qy, sx, sy] of [[bx - pad, by - pad, 1, 1], [bx + bw + pad, by - pad, -1, 1], [bx - pad, by + bh + pad, 1, -1], [bx + bw + pad, by + bh + pad, -1, -1]] as Array<[number, number, number, number]>) {
        c.beginPath()
        c.moveTo(qx, qy + sy * cornerL)
        c.lineTo(qx, qy)
        c.lineTo(qx + sx * cornerL, qy)
        c.stroke()
      }
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      const nb = m.k(0.4, 0.4, E.outBack)
      const no = m.s('no')
      const nw = measure(c, no, { size: u * 2.8, weight: 900 }) + u * 8
      c.save()
      c.translate(bx + nw / 2, by - u * 4.6)
      c.scale(clamp(nb, 0, 1.1), clamp(nb, 0, 1.1))
      fillRR(c, -nw / 2, -u * 2.4, nw, u * 4.8, u * 2.4, acc)
      icon(c, 'camera', -nw / 2 + u * 3, 0, u * 3, onColor(acc), { lw: 2 })
      text(c, no, u * 1.6, u * 0.1, { size: u * 2.8, weight: 900, color: onColor(acc) })
      c.restore()
      text(c, m.s('text'), bx, by + bh + u * 6, { size: m.P ? u * 4.4 : u * 3.8, weight: 900, color: '#FFFFFF', align: 'left', a: m.k(0.6, 0.4), maxW: bw, shadow: HALO, blur: u })
      const tips = [m.s('t1'), m.s('t2'), m.s('t3')]
      const icons = ['aperture', 'sunset', 'walk']
      tips.forEach((s, i) => {
        const kt = m.k(0.8 + i * 0.2, 0.4, E.out3)
        if (kt <= 0) return
        const ty = by + bh + u * 11.5 + i * u * 5
        const tx = bx + (1 - kt) * u * 4
        m.alpha(kt)
        dot(c, tx + u * 1.8, ty, u * 1.8, rgba(acc, 0.25))
        icon(c, icons[i], tx + u * 1.8, ty, u * 2.4, acc, { lw: 2 })
        text(c, s, tx + u * 4.6, ty, { size: m.P ? u * 3 : u * 2.6, weight: 700, color: '#FFFFFF', align: 'left', maxW: bw - u * 5, shadow: HALO, blur: u })
        m.alpha(1)
      })
      const nudge = Math.sin(m.t * 4) * u * 0.8
      icon(c, 'arrow-narrow-right', w / 2 + nudge, by + bh / 2, u * 7 * m.k(1.2, 0.4, E.outBack), '#FFFFFF', { lw: 2.2 })
    }
  }),

  motion({
    id: 'tr-transport',
    name: '交通方式对比',
    cat: 'travel',
    sec: 6,
    build: 2.8,
    note: '三种交通方式各一行（飞机 / 高铁 / 自驾）：图标 + 名称，后面一根按耗时长短生长的时间条，右侧价格，最划算的那行贴「推荐」标签。「怎么去最省事」攻略用。每行写 `名称|图标|小时|价格`',
    params: [P.text('text', '标题', '北京 → 西安 怎么去'), P.text('r1', '第 1 行', '飞机|plane|2.2|¥980'), P.text('r2', '第 2 行', '高铁|train|4.5|¥515'), P.text('r3', '第 3 行', '自驾|car|11|¥860'), P.num('best', '推荐第几行', 2, 1, 3, 1), P.accent('#22C55E')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#22C55E')
      const rows = [m.s('r1'), m.s('r2'), m.s('r3')].filter((s) => s.trim()).map((s) => s.split(/[|｜]/).map((t) => t.trim()))
      const W = m.P ? z.W : m.w * 0.46
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 7 : m.h * 0.18
      const rh = m.P ? u * 10 : u * 9
      const H = u * 10 + rh * rows.length + u * 2
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      glass(c, x, y, W, H, u * 2, { a: 0.88 })
      text(c, m.s('text'), x + u * 3.4, y + u * 5.4, { size: m.P ? u * 4.2 : u * 3.6, weight: 900, color: '#FFFFFF', align: 'left', maxW: W - u * 6 })
      const maxH = Math.max(...rows.map((r) => Number(r[2]) || 0), 0.1)
      const best = Math.round(m.n('best', 2)) - 1
      rows.forEach(([name, ic, hrs, price], i) => {
        const ry = y + u * 10 + rh * (i + 0.5)
        const kr = m.k(0.4 + i * 0.3, 0.4)
        const hot = i === best
        m.alpha(k * kr)
        dot(c, x + u * 6, ry, u * 3.2, hot ? acc : 'rgba(255,255,255,0.12)')
        icon(c, ic || 'route', x + u * 6, ry, u * 3.8, hot ? onColor(acc) : '#FFFFFF', { lw: 2 })
        text(c, name, x + u * 11, ry - u * 1.8, { size: m.P ? u * 3.2 : u * 2.8, weight: 800, color: '#FFFFFF', align: 'left' })
        // 时间条最长时，后面的「11 小时」标签也不能撞上右侧价格
        const bx = x + u * 11
        const bwMax = W - u * 37
        const kb = m.k(0.6 + i * 0.3, 0.8, E.out4)
        const hv = Number(hrs) || 0
        fillRR(c, bx, ry + u * 0.6, bwMax, u * 1.4, u * 0.7, 'rgba(255,255,255,0.1)')
        fillRR(c, bx, ry + u * 0.6, bwMax * (hv / maxH) * kb, u * 1.4, u * 0.7, hot ? acc : 'rgba(255,255,255,0.55)')
        text(c, `${fmtHours(hv * kb)}`, bx + bwMax * (hv / maxH) * kb + u * 1.2, ry + u * 1.3, { size: u * 2.2, weight: 700, fam: 'num', color: 'rgba(255,255,255,0.85)', align: 'left' })
        text(c, price ?? '', x + W - u * 3.4, ry, { size: m.P ? u * 3.6 : u * 3.1, weight: 900, fam: 'num', color: hot ? acc : '#FFFFFF', align: 'right' })
        if (hot) {
          const kt = m.k(1.6, 0.4, E.outBack)
          if (kt > 0) {
            const tw = measure(c, '推荐', { size: u * 2, weight: 900 }) + u * 2
            c.save()
            c.translate(x + u * 13 + measure(c, name, { size: m.P ? u * 3.2 : u * 2.8, weight: 800 }) + tw / 2, ry - u * 1.8)
            c.scale(clamp(kt, 0, 1.1), clamp(kt, 0, 1.1))
            fillRR(c, -tw / 2, -u * 1.4, tw, u * 2.8, u * 0.6, acc)
            text(c, '推荐', 0, u * 0.05, { size: u * 2, weight: 900, color: onColor(acc) })
            c.restore()
          }
        }
      })
      m.alpha(1)
    }
  }),

  motion({
    id: 'tr-brochure',
    name: '三折页避坑指南',
    cat: 'travel',
    sec: 6.5,
    build: 2.6,
    note: '一张三折页导览手册从合着的状态展开（左右两页向外翻开），每一页一个图标 + 编号 + 一条避坑建议，顶部大标题。旅行攻略「注意事项 / 避坑指南」用',
    params: [P.text('text', '标题', '大理避坑指南'), P.text('t1', '第 1 条', '古城客栈提前订，节假日翻倍'), P.text('i1', '图标 1', 'building-cottage'), P.text('t2', '第 2 条', '洱海骑行别走主路，选生态廊道'), P.text('i2', '图标 2', 'bike'), P.text('t3', '第 3 条', '紫外线很强，防晒一定要做'), P.text('i3', '图标 3', 'sun'), P.accent('#0EA5E9')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#0EA5E9')
      const W = m.P ? z.W : m.w * 0.6
      const pw = W / 3
      const H = m.P ? pw * 1.5 : pw * 1.3
      const x = z.cx - W / 2
      const y = m.P ? z.title - u * 4 : m.h * 0.24
      text(c, m.s('text'), z.cx, y - u * 5, { size: m.P ? u * 5.2 : u * 4.4, weight: 900, color: '#FFFFFF', a: m.k(0, 0.4), maxW: z.W, shadow: HALO, blur: u * 1.2 })
      const ko = m.k(0.3, 0.9, E.out4)
      const colors = ['#F0F9FF', '#FFFFFF', '#F0F9FF']
      for (let i = 0; i < 3; i++) {
        const px = x + pw * i
        let sx = 1
        let ox = px
        if (i === 0) {
          sx = ko
          ox = x + pw * (1 - ko)
        } else if (i === 2) {
          sx = ko
          ox = x + pw * 2
        }
        if (sx <= 0.01) continue
        c.save()
        c.translate(ox, y)
        c.scale(sx, 1)
        c.shadowColor = 'rgba(0,0,0,0.35)'
        c.shadowBlur = u * 2
        fillRR(c, 0, 0, pw, H, i === 0 ? [u, 0, 0, u] : i === 2 ? [0, u, u, 0] : 0, colors[i])
        c.shadowBlur = 0
        c.shadowColor = 'rgba(0,0,0,0)'
        if (i !== 1) {
          c.fillStyle = `rgba(0,0,0,${((1 - ko) * 0.25).toFixed(3)})`
          c.fillRect(0, 0, pw, H)
        }
        const kc = m.k(0.9 + i * 0.25, 0.4, E.out3)
        if (kc > 0) {
          c.globalAlpha *= kc
          dot(c, pw / 2, H * 0.2, pw * 0.16, rgba(acc, 0.15))
          icon(c, m.s(`i${i + 1}`, 'info-circle'), pw / 2, H * 0.2, pw * 0.18, acc, { lw: 2 })
          text(c, `0${i + 1}`, pw / 2, H * 0.38, { size: pw * 0.12, weight: 900, fam: 'num', color: acc })
          para(c, m.s(`t${i + 1}`), pw / 2, H * 0.52, { size: Math.min(m.P ? u * 3.4 : u * 3, pw * 0.105), weight: 700, color: '#0F172A', align: 'center', maxW: pw * 0.82, lines: 4, lh: 1.45 })
        }
        c.restore()
      }
      if (ko > 0.2) {
        line(c, x + pw, y, x + pw, y + H, 'rgba(0,0,0,0.12)', Math.max(1, u * 0.14))
        line(c, x + pw * 2, y, x + pw * 2, y + H, 'rgba(0,0,0,0.12)', Math.max(1, u * 0.14))
      }
    }
  }),

  motion({
    id: 'tr-next-stop',
    name: '下一站地球仪',
    cat: 'travel',
    sec: 5,
    build: 2,
    note: '线框地球仪慢慢自转（经线跟着移动、纬线固定），一颗定位针扎在上面弹一下，旁边「下一站，」+ 超大城市名。旅行 vlog 结尾预告下一站用',
    params: [P.text('lead', '前导', '下一站，'), P.text('text', '城市', '冰岛'), P.text('text2', '小字', 'Iceland · 极光季'), P.accent('#38BDF8')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#38BDF8')
      const R = m.P ? u * 14 : u * 13
      const gx = m.P ? z.cx : z.L + R + u * 6
      const gy = m.P ? z.title + u * 2 : z.mid
      const k = m.k(0, 0.6, E.outBack)
      c.save()
      c.translate(gx, gy)
      c.scale(clamp(k, 0, 1.08), clamp(k, 0, 1.08))
      c.fillStyle = radial(c, -R * 0.35, -R * 0.35, 0, R * 1.2, [rgba(acc, 0.35), rgba(acc, 0.08)])
      circle(c, 0, 0, R)
      c.fill()
      c.strokeStyle = rgba(acc, 0.9)
      c.lineWidth = u * 0.35
      circle(c, 0, 0, R)
      c.stroke()
      c.lineWidth = u * 0.18
      for (let i = -2; i <= 2; i++) {
        const ly = (i / 3) * R
        const lr = Math.sqrt(Math.max(0, R * R - ly * ly))
        c.beginPath()
        c.ellipse(0, ly, lr, lr * 0.16, 0, 0, TAU)
        c.strokeStyle = rgba(acc, 0.45)
        c.stroke()
      }
      const rot = m.t * 0.5
      for (let i = 0; i < 6; i++) {
        const ph = ((i / 6) * Math.PI + rot) % Math.PI
        const rx = Math.abs(Math.cos(ph)) * R
        c.beginPath()
        c.ellipse(0, 0, Math.max(0.5, rx), R, 0, 0, TAU)
        c.strokeStyle = rgba(acc, 0.25 + 0.4 * Math.abs(Math.sin(ph)))
        c.stroke()
      }
      const kp = m.k(0.6, 0.5, E.outBounce)
      if (kp > 0) {
        icon(c, 'map-pin', R * 0.25, -R * 0.42 - (1 - kp) * u * 10, R * 0.42, '#EF4444', { fill: true })
        dot(c, R * 0.25, -R * 0.22, u * 0.6, '#EF4444')
      }
      c.restore()
      const tx = m.P ? z.cx : gx + R + u * 6
      const ty = m.P ? gy + R + u * 7 : gy - u * 2
      const al = m.P ? 'center' : 'left'
      text(c, m.s('lead'), tx, ty - (m.P ? 0 : u * 8), { size: m.P ? u * 4 : u * 3.4, weight: 700, color: 'rgba(255,255,255,0.9)', align: al, a: m.k(0.8, 0.4), shadow: HALO, blur: u })
      text(c, m.s('text'), tx, ty + (m.P ? u * 10 : u * 2), { size: m.P ? u * 12 : u * 11, weight: 900, color: '#FFFFFF', align: al, a: m.k(1.0, 0.5), maxW: m.P ? z.W : z.R - tx, shadow: HALO, blur: u * 2 })
      text(c, m.s('text2'), tx, ty + (m.P ? u * 19.5 : u * 11.5), { size: m.P ? u * 3.2 : u * 2.8, weight: 600, fam: 'en', italic: true, color: acc, align: al, a: m.k(1.3, 0.5), shadow: HALO, blur: u })
    }
  })
]

/** 小时数写成「2 小时 12 分」 */
function fmtHours(v: number): string {
  const hh = Math.floor(v)
  const mm = Math.round((v - hh) * 60)
  return hh ? (mm ? `${hh} 小时 ${mm} 分` : `${hh} 小时`) : `${mm} 分钟`
}

export const TRAVEL: MotionAssetDef[] = TRAVEL_A
