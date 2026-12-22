/**
 * 动效「人物聚焦」分类（eb1-）：配套的文字包装和标注元件，按《剪辑技巧整理》里的字幕审美和包装手法做：
 * 低饱和重点词、黑屏竖排大字、四角字、字在两边、话外音碎碎念、内心戏星号、说话人标签、剧情标题卡、
 * 示意线条生长、原 / 新标记、章节进度条、vlog 片头字、综艺角标、摄像机取景框、颜色词色卡，
 * 以及手作一组：便利贴小提示、手写标题、手帐日记抬头、手绘框重点句、胶带拼字标题（笔触在 ../eb1Craft.ts，和效果 / 贴纸 / 转场共用）。
 *
 * 约定同 kit.ts：尺寸按 m.u（短边 1%），动作按秒；竖屏是主场景，横屏字号收 15%。
 * 「加效果就配音效」：会出现 / 弹出的元件自带 sounds（放上时间线时由桌面端合成挂到片段上）。
 */
import type { MotionAssetDef } from '../motion'
import type { MotionSoundCue } from '../motionSound'
import {
  E,
  P,
  TAU,
  arrowHead,
  chars,
  clamp,
  dot,
  fillRR,
  hash,
  lerp,
  lin,
  measure,
  motion,
  polyline,
  quadPts,
  rgba,
  richChars,
  rr,
  shade,
  sparkle,
  splitItems,
  strokeRR,
  text,
  type C,
  type M,
  type MotionSpec
} from './kit'
import {
  DOODLE_OPTIONS,
  boilSeed,
  doodle,
  inkStrokes,
  loopLine,
  sketchBox,
  strokePath,
  washi,
  wobblePts,
  wobbleStrokes,
  type CraftPt,
  type CraftStrokes,
  type DoodleKind,
  type TapeLook
} from '../eb1Craft'

const SOFT_SHADOW = 'rgba(0,0,0,0.42)'
/** 手作元件的深色墨（便利贴 / 胶带上的字） */
const INK = '#4A3F38'
/** 便利贴纸色：同一套低饱和色名，比文字色再浅一档 */
const PAPER_HEX: Record<string, string> = {
  mint: '#d6eddf',
  peach: '#fadccb',
  lilac: '#e3dcf5',
  butter: '#f8efb8',
  sky: '#d7e7f5',
  rose: '#f7d7df'
}
/** 白线压在亮画面上时垫的那道淡影 */
const LINE_UNDER = 'rgba(0,0,0,0.2)'
/** 胶带拼字的几套低饱和配色 */
const TAPE_SETS: Record<string, string[]> = {
  candy: ['#F6C9A8', '#BCD8E8', '#F3E3A3', '#CFE9DC', '#F6D3DC'],
  earth: ['#DCC3A4', '#CDC6A2', '#E8D6BC', '#C7B49C', '#DCCAB8'],
  sea: ['#BCD8E8', '#D2E5F1', '#AFCFDC', '#D8EAE5', '#C6D5EB'],
  berry: ['#EBBAC6', '#DAC6E8', '#F2D0D8', '#CDB8DC', '#F1DCE4']
}

/** 低饱和配色（文字色板最后三行那种，再往亮里提一点） */
const SOFT_PALETTE: Array<[string, string]> = [
  ['mint', '薄荷绿'],
  ['peach', '蜜桃橘'],
  ['lilac', '雾紫'],
  ['butter', '奶油黄'],
  ['sky', '雾霾蓝'],
  ['rose', '豆沙粉']
]
const SOFT_HEX: Record<string, string> = {
  mint: '#a8dcc8',
  peach: '#f6bea6',
  lilac: '#c9bdf0',
  butter: '#f3e3a3',
  sky: '#aed0ec',
  rose: '#efb7c4'
}

const POS: Array<[string, string]> = [
  ['chest', '胸前'],
  ['center', '画面中间'],
  ['top', '顶部'],
  ['low', '字幕上方']
]

function posY(m: M, pos: string): number {
  const P0: Record<string, number> = { chest: 0.62, center: 0.5, top: 0.13, low: 0.71 }
  const L0: Record<string, number> = { chest: 0.7, center: 0.5, top: 0.16, low: 0.8 }
  return m.h * ((m.P ? P0 : L0)[pos] ?? (m.P ? 0.62 : 0.7))
}

/** 字号：参数按 u，横屏收 15% */
const sz = (m: M, n: number): number => m.u * n * (m.P ? 1 : 0.85)

const FACE = [P.num('faceX', '人脸中心·水平', 0.5, 0, 1, 0.005), P.num('faceY', '人脸中心·垂直', 0.34, 0, 1, 0.005)]

/** 加声音：motion() 不管声音，这里挂到返回的定义上 */
function withSound(spec: MotionSpec, sounds: MotionSoundCue[]): MotionAssetDef {
  return { ...motion(spec), sounds }
}

function scaledAt(c: C, x: number, y: number, s: number, draw: () => void): void {
  if (s <= 0.002) return
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  c.translate(-x, -y)
  draw()
  c.restore()
}

/** 四角星小闪光 */
function twinkle(c: C, x: number, y: number, r: number, color: string, a: number): void {
  if (r <= 0.3 || a <= 0.01) return
  c.save()
  c.globalAlpha *= clamp(a)
  c.fillStyle = color
  c.shadowColor = color
  c.shadowBlur = r * 0.9
  c.beginPath()
  c.moveTo(x, y - r)
  c.quadraticCurveTo(x + r * 0.16, y - r * 0.16, x + r, y)
  c.quadraticCurveTo(x + r * 0.16, y + r * 0.16, x, y + r)
  c.quadraticCurveTo(x - r * 0.16, y + r * 0.16, x - r, y)
  c.quadraticCurveTo(x - r * 0.16, y - r * 0.16, x, y - r)
  c.fill()
  c.restore()
}

export const EB1_MOTIONS: MotionAssetDef[] = [
  // ── 低饱和重点词 ───────────────────────────────────────────────────
  withSound(
    {
      id: 'eb1-soft-keyword',
      name: '低饱和重点词（柔投影 + 下划笔触）',
      cat: 'eb1',
      sec: 2.5,
      build: 0.55,
      exit: 0.22,
      note: '一句里的重点词：白字 + 低饱和色的 **重点**，柔和投影（不用厚描边），下面一笔同色笔触扫出来。干净高级感口播的重点句用，一屏只放一个',
      params: [
        P.text('text', '文案（**词** = 重点色）', '先把**字体**选对'),
        P.pick('pos', '位置', 'chest', POS),
        P.num('size', '字号', 11, 4, 24, 0.5),
        P.pick('palette', '重点色', 'peach', SOFT_PALETTE),
        P.color('fill', '其它字的颜色', '#FFFFFF'),
        P.flag('under', '下划笔触', true)
      ],
      draw(m) {
        const { c } = m
        const str = m.s('text').trim()
        if (!str) return
        const size = sz(m, m.n('size', 11))
        const y = posY(m, m.s('pos', 'chest'))
        const hi = SOFT_HEX[m.s('palette', 'peach')] ?? SOFT_HEX.peach
        const k = m.k(0, 0.34, E.outBack)
        const a = clamp(m.T / 0.1)
        const spread = (1 - m.k(0, 0.4, E.out3)) * size * 0.08
        const o = { size, weight: 900, color: m.col('fill', '#FFFFFF'), shadow: SOFT_SHADOW, blur: size * 0.16, oy: size * 0.05, maxW: m.w * 0.88 }
        let w = 0
        scaledAt(c, m.w / 2, y, lerp(0.7, 1, k), () => {
          c.globalAlpha *= a
          const { list, hi: flags } = richChars(str)
          w = chars(c, list.join(''), m.w / 2, y, { ...o, ls: spread }, (i) => ({ color: flags[i] ? hi : undefined }))
        })
        if (m.b('under', true)) {
          // 下划线是一笔蜡笔：主线 + 毛边 + 纸纹断点，底下垫一道淡影（白衣服 / 亮墙上也看得见）；画完右上角补一颗小闪光
          const ku = m.k(0.22, 0.32, E.out3)
          if (ku > 0) {
            const x0 = m.w / 2 - w / 2
            const seed = boilSeed(m.t)
            const pts = wobblePts(quadPts(x0, y + size * 0.64, m.w / 2, y + size * 0.8, x0 + w, y + size * 0.6, 32), size * 0.012, seed + 1)
            inkStrokes(c, [pts], ku, hi, size * 0.13, { crayon: true, under: 'rgba(0,0,0,0.16)', seed })
            const ks = m.k(0.5, 0.25, E.out2)
            if (ks > 0) inkStrokes(c, wobbleStrokes(doodle('sparkle', x0 + w + size * 0.42, y - size * 0.5, size * 0.55), size * 0.01, seed + 2), ks, hi, size * 0.08, { under: 'rgba(0,0,0,0.16)' })
          }
        }
      }
    },
    [{ at: 0.02, sfx: 'pop', gain: -9 }]
  ),

  // ── 黑屏竖排大字 ───────────────────────────────────────────────────
  withSound(
    {
      id: 'eb1-black-vertical',
      name: '黑屏竖排大字（打断单调口播）',
      cat: 'eb1',
      sec: 2.2,
      build: 0.9,
      exit: 0.2,
      note: '整屏黑底，一行大字竖排从上往下一个个亮起来，旁边一行竖着的英文小字。人一直在屏幕里说、没有别的素材换景时，插 1–2 秒打断乏味感',
      params: [
        P.text('text', '竖排大字（**词** 换色）', '别**内耗**'),
        P.text('sub', '旁边的英文小字（留空不显示）', 'STOP OVERTHINKING'),
        P.num('size', '字号', 15, 6, 26, 0.5),
        P.color('fill', '字色', '#F5F2EA'),
        P.color('accent', '强调色', '#F2C66D'),
        P.color('bg', '底色', '#0C0C0E')
      ],
      draw(m) {
        const { c } = m
        c.fillStyle = m.col('bg', '#0C0C0E')
        c.fillRect(0, 0, m.w, m.h)
        const { list, hi } = richChars(m.s('text').trim())
        if (!list.length) return
        let size = sz(m, m.n('size', 15))
        size = Math.min(size, (m.h * 0.76) / (list.length * 1.08))
        const step = size * 1.08
        const y0 = m.h / 2 - ((list.length - 1) * step) / 2
        const x = m.w / 2
        list.forEach((ch, i) => {
          const k = m.k(0.06 + i * 0.12, 0.3, E.out3)
          if (k <= 0) return
          text(c, ch, x, y0 + i * step - (1 - k) * size * 0.25, {
            size,
            weight: 900,
            color: hi[i] ? m.col('accent', '#F2C66D') : m.col('fill', '#F5F2EA'),
            a: k,
            shadow: k < 1 ? 'rgba(255,255,255,0.25)' : undefined,
            blur: (1 - k) * size * 0.4
          })
        })
        const sub = m.s('sub').trim()
        if (sub) {
          const ks = m.k(0.06 + list.length * 0.12, 0.4, E.out2)
          if (ks > 0) {
            c.save()
            c.translate(x + size * 0.95, m.h / 2)
            c.rotate(Math.PI / 2)
            text(c, sub, 0, 0, { size: size * 0.18, weight: 600, fam: 'en', color: 'rgba(245,242,234,0.7)', ls: size * 0.04, a: ks, maxW: m.h * 0.7 })
            c.restore()
          }
        }
      }
    },
    [{ at: 0.04, sfx: 'whoosh-soft', gain: -12 }]
  ),

  // ── 四角重点字 ─────────────────────────────────────────────────────
  withSound(
    {
      id: 'eb1-corner-words',
      name: '四角重点字（四个字放画面四个角）',
      cat: 'eb1',
      sec: 2.6,
      build: 0.8,
      exit: 0.22,
      note: '人物占满画面、中间没地方放字时：一个四字重点词拆到画面四个角，左上 → 右上 → 左下 → 右下依次弹出，每个字一声叮',
      params: [
        P.text('text', '四个字', '真的绝了'),
        P.num('size', '字号', 13, 6, 22, 0.5),
        P.pick('look', '样式', 'chip', [
          ['chip', '低饱和方块底'],
          ['plain', '只有字 + 柔投影']
        ]),
        P.pick('palette', '方块颜色', 'butter', SOFT_PALETTE),
        P.color('fill', '字色', '#2A2A2A'),
        P.num('stagger', '逐个间隔', 0.14, 0.04, 0.4, 0.01, '秒', 'anim')
      ],
      draw(m) {
        const { c } = m
        const list = Array.from(m.s('text').replace(/\s+/g, '')).slice(0, 4)
        if (!list.length) return
        const size = sz(m, m.n('size', 13))
        const mx = m.w * 0.16
        const myT = m.h * (m.P ? 0.2 : 0.2)
        const myB = m.h * (m.P ? 0.72 : 0.8)
        const spots: Array<[number, number, number]> = [
          [mx, myT, -0.08],
          [m.w - mx, myT, 0.07],
          [mx, myB, 0.06],
          [m.w - mx, myB, -0.07]
        ]
        const chip = m.s('look', 'chip') === 'chip'
        const bg = SOFT_HEX[m.s('palette', 'butter')] ?? SOFT_HEX.butter
        const st = m.n('stagger', 0.14)
        list.forEach((ch, i) => {
          const k = m.k(i * st, 0.3, E.outBack)
          if (k <= 0) return
          const [x, y, r] = spots[i]
          c.save()
          c.translate(x, y)
          c.rotate(r * (1.6 - 0.6 * clamp(k)))
          c.scale(k, k)
          if (chip) {
            c.shadowColor = 'rgba(0,0,0,0.25)'
            c.shadowBlur = size * 0.2
            c.shadowOffsetY = size * 0.06
            fillRR(c, -size * 0.72, -size * 0.72, size * 1.44, size * 1.44, size * 0.26, bg)
            c.shadowColor = 'rgba(0,0,0,0)'
            text(c, ch, 0, size * 0.02, { size, weight: 900, color: m.col('fill', '#2A2A2A') })
          } else text(c, ch, 0, 0, { size: size * 1.2, weight: 900, color: '#FFFFFF', shadow: SOFT_SHADOW, blur: size * 0.2, oy: size * 0.06 })
          c.restore()
        })
      }
    },
    [
      { at: 0.03, sfx: 'ding', gain: -12 },
      { at: 0.17, sfx: 'ding', gain: -12, pitch: 2 },
      { at: 0.31, sfx: 'ding', gain: -12, pitch: 4 },
      { at: 0.45, sfx: 'ding', gain: -12, pitch: 5 }
    ]
  ),

  // ── 字在两边 ───────────────────────────────────────────────────────
  withSound(
    {
      id: 'eb1-side-words',
      name: '字在两边（重点词分到人物左右）',
      cat: 'eb1',
      sec: 2.6,
      build: 0.5,
      exit: 0.22,
      note: '重点词只有 2 个或 4 个字时，拆成两半放在说话人脸两侧，从两边滑进来。按人脸位置摆（faceX / faceY 对准脸）',
      params: [
        P.text('text', '重点词（2 或 4 个字）', '高级'),
        ...FACE,
        P.num('size', '字号', 12, 5, 24, 0.5),
        P.color('fill', '字色', '#FFFFFF'),
        P.pick('palette', '描影颜色', 'sky', SOFT_PALETTE)
      ],
      draw(m) {
        const { c } = m
        const all = Array.from(m.s('text').replace(/\s+/g, ''))
        if (!all.length) return
        const half = Math.ceil(all.length / 2)
        const L = all.slice(0, half)
        const R = all.slice(half)
        const size = sz(m, m.n('size', 12))
        const fx = m.n('faceX', 0.5) * m.w
        const fy = m.n('faceY', 0.34) * m.h
        const gap = Math.min(m.w, m.h * 0.5625) * 0.26 + size * 0.6
        const k = m.k(0, 0.36, E.out3)
        const glow = SOFT_HEX[m.s('palette', 'sky')] ?? SOFT_HEX.sky
        const col = (side: string[], x: number, dir: number): void => {
          const n = side.length
          side.forEach((ch, i) => {
            const y = fy + (i - (n - 1) / 2) * size * 1.1
            text(c, ch, x - dir * (1 - k) * m.w * 0.3, y, {
              size,
              weight: 900,
              color: m.col('fill', '#FFFFFF'),
              shadow: rgba(glow, 0.9),
              blur: size * 0.28,
              a: clamp(k * 1.5)
            })
          })
        }
        col(L, clamp(fx - gap, size, m.w - size), 1)
        col(R, clamp(fx + gap, size, m.w - size), -1)
      }
    },
    [{ at: 0.02, sfx: 'swipe-text', gain: -10 }]
  ),

  // ── 话外音碎碎念 ───────────────────────────────────────────────────
  withSound(
    {
      id: 'eb1-aside',
      name: '话外音碎碎念（歪斜小字 + 小声线）',
      cat: 'eb1',
      sec: 2.4,
      build: 0.7,
      exit: 0.2,
      note: '博主说完一句，旁边补一句「又被我装到了」这种碎碎念：歪着的小手写字逐字打出来，旁边三道「小声」短线，轻轻飘。文案要像博主本人会说的话',
      params: [
        P.text('text', '碎碎念', '（又被我装到了）'),
        P.num('px', '位置·水平', 0.7, 0, 1, 0.005),
        P.num('py', '位置·垂直', 0.24, 0, 1, 0.005),
        P.num('size', '字号', 4.6, 2, 10, 0.1),
        P.num('tilt', '歪斜角度', -8, -25, 25, 1, '°'),
        P.color('fill', '字色', '#FFFFFF')
      ],
      draw(m) {
        const { c } = m
        const str = m.s('text').trim()
        if (!str) return
        const size = sz(m, m.n('size', 4.6))
        const x = m.n('px', 0.7) * m.w
        const y = m.n('py', 0.24) * m.h + Math.sin(m.t * 2.6) * size * 0.12
        const list = Array.from(str)
        const shown = m.k(0, 0.55, E.lin) * list.length
        c.save()
        c.translate(x, y)
        c.rotate((m.n('tilt', -8) * Math.PI) / 180)
        const w = chars(c, str, 0, 0, { size, weight: 700, fam: 'hand', color: m.col('fill', '#FFFFFF'), shadow: 'rgba(0,0,0,0.55)', blur: size * 0.25, oy: size * 0.05, maxW: m.w * 0.7 }, (i) => {
          const a = clamp(shown - i)
          return a <= 0 ? null : { a, dy: (1 - a) * size * 0.3 }
        })
        const kl = m.k(0.12, 0.25, E.out3)
        if (kl > 0) {
          c.strokeStyle = m.col('fill', '#FFFFFF')
          c.lineCap = 'round'
          c.lineWidth = Math.max(1, size * 0.09)
          c.globalAlpha *= kl
          for (let i = 0; i < 3; i += 1) {
            const ax = -w / 2 - size * 0.35
            const ay = -size * 0.55 + i * size * 0.42
            c.beginPath()
            c.moveTo(ax, ay)
            c.lineTo(ax - size * 0.45 * kl, ay - size * 0.18)
            c.stroke()
          }
        }
        c.restore()
      }
    },
    [{ at: 0.02, sfx: 'bubble', gain: -14 }]
  ),

  // ── 内心戏星号 ─────────────────────────────────────────────────────
  withSound(
    {
      id: 'eb1-inner-voice',
      name: '内心戏 *星号字*（思考云 + 逐字出现）',
      cat: 'eb1',
      sec: 2.6,
      build: 0.8,
      exit: 0.22,
      note: '剧情 / 口播里没说出口的内心戏：半透明思考云里一行 *…* 字，三颗小泡泡连到头边，字一个个冒出来。字小、一条条出，别和对白抢',
      params: [
        P.text('text', '内心戏', '怎么这么快'),
        ...FACE,
        P.pick('side', '云在哪边', 'right', [
          ['right', '头的右上'],
          ['left', '头的左上']
        ]),
        P.num('size', '字号', 4.4, 2, 9, 0.1),
        P.color('fill', '字色', '#33343A'),
        P.color('cloud', '云的颜色', '#FFFFFF')
      ],
      draw(m) {
        const { c } = m
        const raw = m.s('text').trim()
        if (!raw) return
        const str = `*${raw.replace(/^\*+|\*+$/g, '')}*`
        const size = sz(m, m.n('size', 4.4))
        const fx = m.n('faceX', 0.5) * m.w
        const fy = m.n('faceY', 0.34) * m.h
        const dir = m.s('side', 'right') === 'left' ? -1 : 1
        const tw = Math.min(measure(c, str, { size, weight: 700 }), m.w * 0.6)
        const bw = tw + size * 1.8
        const bh = size * 2.2
        const span = Math.min(m.w, m.h * 0.5625)
        const bx = clamp(fx + dir * span * 0.3, bw / 2 + m.u * 2, m.w - bw / 2 - m.u * 2)
        const by = clamp(fy - span * 0.36, bh + m.u * 2, m.h - bh)
        const kc = m.k(0, 0.3, E.outBack)
        // 三颗小泡泡（从头边往云里冒）
        for (let i = 0; i < 3; i += 1) {
          const kb = m.k(i * 0.06, 0.18, E.outBack)
          if (kb <= 0) continue
          const u = (i + 1) / 4
          dot(c, lerp(fx + dir * span * 0.12, bx, u), lerp(fy - span * 0.12, by + bh * 0.4, u), size * (0.14 + i * 0.07) * kb, rgba(m.col('cloud', '#FFFFFF'), 0.82))
        }
        scaledAt(c, bx, by, kc, () => {
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.18)'
          c.shadowBlur = size * 0.5
          fillRR(c, bx - bw / 2, by - bh / 2, bw, bh, bh / 2, rgba(m.col('cloud', '#FFFFFF'), 0.86))
          c.restore()
          const list = Array.from(str)
          const shown = m.k(0.18, 0.5, E.lin) * list.length
          chars(c, str, bx, by, { size, weight: 700, color: m.col('fill', '#33343A'), italic: true, maxW: m.w * 0.6 }, (i) => {
            const a = clamp(shown - i)
            return a <= 0 ? null : { a, s: lerp(0.6, 1, a) }
          })
        })
      }
    },
    [{ at: 0.03, sfx: 'notify-soft', gain: -14 }]
  ),

  // ── 说话人标签 ─────────────────────────────────────────────────────
  withSound(
    {
      id: 'eb1-speaker-tag',
      name: '说话人标签（头顶名牌 + 小三角）',
      cat: 'eb1',
      sec: 3,
      build: 0.4,
      exit: 0.2,
      note: '多人 / 一人分饰两角的剧情：说话人头顶一块圆角名牌（「闺蜜」「我」），小三角指向人，弹出后轻轻上下浮。谁说话就把标签放在谁头上',
      params: [
        P.text('text', '名字 / 身份', '闺蜜'),
        ...FACE,
        P.pick('palette', '名牌颜色', 'rose', SOFT_PALETTE),
        P.color('fill', '字色', '#2B2B2B'),
        P.num('size', '字号', 4.6, 2, 10, 0.1)
      ],
      draw(m) {
        const { c } = m
        const str = m.s('text').trim()
        if (!str) return
        const size = sz(m, m.n('size', 4.6))
        const fx = m.n('faceX', 0.5) * m.w
        const fy = m.n('faceY', 0.34) * m.h
        const span = Math.min(m.w, m.h * 0.5625)
        const w = measure(c, str, { size, weight: 800 }) + size * 1.4
        const h = size * 1.7
        const x = clamp(fx, w / 2 + m.u, m.w - w / 2 - m.u)
        const y = clamp(fy - span * 0.3, h + m.u * 3, m.h) + Math.sin(m.t * 3) * size * 0.08
        const bg = SOFT_HEX[m.s('palette', 'rose')] ?? SOFT_HEX.rose
        const k = m.k(0, 0.3, E.outBack)
        scaledAt(c, x, y + h * 0.6, k, () => {
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.3)'
          c.shadowBlur = size * 0.4
          c.shadowOffsetY = size * 0.1
          fillRR(c, x - w / 2, y - h / 2, w, h, h * 0.3, bg)
          c.beginPath()
          c.moveTo(x - size * 0.34, y + h / 2 - 1)
          c.lineTo(x, y + h / 2 + size * 0.42)
          c.lineTo(x + size * 0.34, y + h / 2 - 1)
          c.closePath()
          c.fillStyle = bg
          c.fill()
          c.restore()
          text(c, str, x, y + size * 0.02, { size, weight: 800, color: m.col('fill', '#2B2B2B') })
        })
      }
    },
    [{ at: 0.02, sfx: 'pop', gain: -12 }]
  ),

  // ── 剧情标题卡 ─────────────────────────────────────────────────────
  withSound(
    {
      id: 'eb1-story-title',
      name: '剧情标题卡（《标题》+ 马克笔底 + 集数）',
      cat: 'eb1',
      sec: 3,
      build: 0.8,
      exit: 0.25,
      note: '剧情类开头放故事标题：顶部《突发恶疾》大字，马克笔底色从左刷过去，上面一枚小集数章，下面一行人物小字。几乎所有剧情号开头都这么做',
      params: [
        P.text('title', '标题', '突发恶疾'),
        P.text('ep', '集数（留空不显示）', 'EP.01'),
        P.text('cast', '人物小字（留空不显示）', '闺蜜 × 我'),
        P.color('fill', '标题字色', '#1F1F1F'),
        P.color('mark', '马克笔底色', '#FFE36E'),
        P.num('size', '标题字号', 9, 4, 16, 0.5)
      ],
      draw(m) {
        const { c } = m
        const title = m.s('title').trim()
        if (!title) return
        const size = sz(m, m.n('size', 9))
        const y = m.h * (m.P ? 0.15 : 0.16)
        const str = `《${title}》`
        const w = Math.min(measure(c, str, { size, weight: 900 }), m.w * 0.9)
        const km = m.k(0.08, 0.35, E.out3)
        if (km > 0) {
          c.save()
          c.globalAlpha *= 0.95
          c.beginPath()
          const x0 = m.w / 2 - w / 2 - size * 0.2
          c.moveTo(x0, y + size * 0.05)
          c.lineTo(x0 + (w + size * 0.4) * km, y - size * 0.02)
          c.lineTo(x0 + (w + size * 0.4) * km, y + size * 0.5)
          c.lineTo(x0, y + size * 0.55)
          c.closePath()
          c.fillStyle = m.col('mark', '#FFE36E')
          c.fill()
          c.restore()
        }
        const kt = m.k(0, 0.3, E.outBack)
        scaledAt(c, m.w / 2, y, lerp(1.25, 1, kt), () => {
          text(c, str, m.w / 2, y, { size, weight: 900, color: m.col('fill', '#1F1F1F'), a: clamp(kt * 1.5), maxW: m.w * 0.9, stroke: '#FFFFFF', sw: size * 0.1 })
        })
        const ep = m.s('ep').trim()
        if (ep) {
          const ke = m.k(0.3, 0.25, E.outBack)
          if (ke > 0) {
            const ex = m.w / 2 + w / 2 - size * 0.3
            const ey = y - size * 0.85
            c.save()
            c.translate(ex, ey)
            c.rotate(0.12)
            c.scale(ke, ke)
            const ew = measure(c, ep, { size: size * 0.32, weight: 800, fam: 'en' }) + size * 0.5
            fillRR(c, -ew / 2, -size * 0.27, ew, size * 0.54, size * 0.12, '#1F1F1F')
            text(c, ep, 0, size * 0.01, { size: size * 0.32, weight: 800, fam: 'en', color: '#FFFFFF' })
            c.restore()
          }
        }
        const cast = m.s('cast').trim()
        if (cast) {
          const kc = m.k(0.45, 0.3, E.out3)
          if (kc > 0) text(c, cast, m.w / 2, y + size * 1.05 + (1 - kc) * size * 0.3, { size: size * 0.42, weight: 700, color: '#FFFFFF', shadow: SOFT_SHADOW, blur: size * 0.12, a: kc })
        }
      }
    },
    [{ at: 0.02, sfx: 'title-hit', gain: -10 }]
  ),

  // ── 示意线条生长 ───────────────────────────────────────────────────
  withSound(
    {
      id: 'eb1-line-grow',
      name: '示意线条生长（起点圆点 → 弯线 → 箭头 + 标签）',
      cat: 'eb1',
      sec: 3,
      build: 0.9,
      exit: 0.22,
      note: '干货 / 美妆教学的极简示意：从一个点长出一条白色弯线到另一处，末端箭头和一个小胶囊标签。画面定格讲解时用，箭头别太大也别太小',
      params: [
        P.num('ax', '起点·水平', 0.38, 0, 1, 0.005),
        P.num('ay', '起点·垂直', 0.36, 0, 1, 0.005),
        P.num('bx', '终点·水平', 0.72, 0, 1, 0.005),
        P.num('by', '终点·垂直', 0.5, 0, 1, 0.005),
        P.num('bend', '弯曲', 0.25, -0.8, 0.8, 0.01),
        P.text('label', '终点标签（留空不显示）', '往外拉长'),
        P.color('line', '线条颜色', '#FFFFFF'),
        P.flag('arrow', '末端箭头', true),
        P.flag('dashed', '虚线', false)
      ],
      draw(m) {
        const { c } = m
        const ax = m.n('ax', 0.38) * m.w
        const ay = m.n('ay', 0.36) * m.h
        const bx = m.n('bx', 0.72) * m.w
        const by = m.n('by', 0.5) * m.h
        const bend = m.n('bend', 0.25)
        const col = m.col('line', '#FFFFFF')
        const lw = Math.max(1.5, m.u * 0.55)
        const mx = (ax + bx) / 2 - (by - ay) * bend
        const my = (ay + by) / 2 + (bx - ax) * bend
        const pts = quadPts(ax, ay, mx, my, bx, by, 40)
        const kd = m.k(0, 0.2, E.outBack)
        const pulse = 1 + 0.25 * Math.sin(m.t * 5)
        if (kd > 0) {
          dot(c, ax, ay, m.u * 1.6 * pulse * kd, rgba(col, 0.25))
          dot(c, ax, ay, m.u * 0.85 * kd, col)
        }
        const kl = m.k(0.12, 0.5, E.io2)
        if (kl > 0) {
          c.save()
          if (m.b('dashed', false)) c.setLineDash([lw * 3, lw * 2.2])
          c.save()
          c.globalAlpha *= 0.35
          polyline(c, pts, kl, 'rgba(0,0,0,0.6)', lw * 2.4, true)
          c.restore()
          const tip = polyline(c, pts, kl, col, lw, true)
          c.restore()
          if (kl >= 0.98 && m.b('arrow', true)) {
            const prev = pts[pts.length - 4]
            arrowHead(c, tip[0], tip[1], Math.atan2(tip[1] - prev[1], tip[0] - prev[0]), m.u * 2.4, col)
          }
        }
        const lab = m.s('label').trim()
        const kt = m.k(0.62, 0.25, E.outBack)
        if (lab && kt > 0) {
          const size = sz(m, 3.6)
          const w = measure(c, lab, { size, weight: 700 }) + size * 1.2
          const right = bx >= ax
          const lx = clamp(bx + (right ? 1 : -1) * (w / 2 + size * 0.6), w / 2 + m.u, m.w - w / 2 - m.u)
          scaledAt(c, lx, by, kt, () => {
            fillRR(c, lx - w / 2, by - size * 0.85, w, size * 1.7, size * 0.85, 'rgba(255,255,255,0.94)')
            text(c, lab, lx, by + size * 0.02, { size, weight: 700, color: '#2A2A2A' })
          })
        }
      }
    },
    [{ at: 0.1, sfx: 'whoosh-soft', gain: -16 }]
  ),

  // ── 原 / 新标记 ────────────────────────────────────────────────────
  withSound(
    {
      id: 'eb1-before-after',
      name: '原 / 新标记（红点 → 蓝点 + 箭头）',
      cat: 'eb1',
      sec: 3.4,
      build: 1.2,
      exit: 0.22,
      note: '教学讲「原来在这、改到这」：先在原位置点一个红点 + 「原眼角」，再在新位置点一个蓝点 + 「新眼角」，最后一条虚线箭头连过去。构图干净，观众一眼就懂',
      params: [
        P.num('ax', '原位置·水平', 0.42, 0, 1, 0.005),
        P.num('ay', '原位置·垂直', 0.36, 0, 1, 0.005),
        P.num('bx', '新位置·水平', 0.6, 0, 1, 0.005),
        P.num('by', '新位置·垂直', 0.33, 0, 1, 0.005),
        P.text('t1', '原位置标签', '原眼角'),
        P.text('t2', '新位置标签', '新眼角'),
        P.color('c1', '原位置颜色', '#FF5A5A'),
        P.color('c2', '新位置颜色', '#4C8DFF')
      ],
      draw(m) {
        const { c } = m
        const size = sz(m, 3.6)
        const pts: Array<[number, number, string, string, number]> = [
          [m.n('ax', 0.42) * m.w, m.n('ay', 0.36) * m.h, m.s('t1', '原眼角'), m.col('c1', '#FF5A5A'), 0],
          [m.n('bx', 0.6) * m.w, m.n('by', 0.33) * m.h, m.s('t2', '新眼角'), m.col('c2', '#4C8DFF'), 0.5]
        ]
        const ka = m.k(0.95, 0.3, E.io2)
        if (ka > 0) {
          const [x0, y0] = pts[0]
          const [x1, y1] = pts[1]
          const d = Math.hypot(x1 - x0, y1 - y0)
          if (d > m.u * 4) {
            const ux = (x1 - x0) / d
            const uy = (y1 - y0) / d
            const sx = x0 + ux * m.u * 2
            const sy = y0 + uy * m.u * 2
            const ex = x1 - ux * m.u * 2.2
            const ey = y1 - uy * m.u * 2.2
            c.save()
            c.setLineDash([m.u * 1.1, m.u * 0.8])
            polyline(c, [[sx, sy], [ex, ey]], ka, '#FFFFFF', Math.max(1.2, m.u * 0.4))
            c.restore()
            if (ka >= 0.98) arrowHead(c, ex, ey, Math.atan2(uy, ux), m.u * 1.8, '#FFFFFF')
          }
        }
        pts.forEach(([x, y, lab, col, at], i) => {
          const k = m.k(at, 0.25, E.outBack)
          if (k <= 0) return
          dot(c, x, y, m.u * 1.5 * k, rgba(col, 0.3))
          dot(c, x, y, m.u * 0.8 * k, col)
          c.strokeStyle = '#FFFFFF'
          c.lineWidth = Math.max(1, m.u * 0.25)
          c.beginPath()
          c.arc(x, y, m.u * 0.8 * k, 0, TAU)
          c.stroke()
          if (lab.trim()) {
            const up = i === 0 ? 1 : -1
            const ly = y + up * size * 1.6
            const w = measure(c, lab, { size, weight: 800 }) + size
            scaledAt(c, x, ly, k, () => {
              fillRR(c, x - w / 2, ly - size * 0.78, w, size * 1.56, size * 0.4, col)
              text(c, lab, x, ly + size * 0.02, { size, weight: 800, color: '#FFFFFF' })
            })
          }
        })
      }
    },
    [
      { at: 0.03, sfx: 'ding', gain: -12 },
      { at: 0.53, sfx: 'ding', gain: -12, pitch: 3 },
      { at: 0.98, sfx: 'swipe-text', gain: -14 }
    ]
  ),

  // ── 章节进度条 ─────────────────────────────────────────────────────
  motion({
    id: 'eb1-progress',
    name: '章节进度条（小头像跟着走 + 章节名点亮）',
    cat: 'eb1',
    sec: 10,
    build: 0.4,
    exit: 0.3,
    note: '整段片子的进度条：底部（或顶部）一条圆角轨道，颜色跟着片段进度往前填，填到哪个章节哪个章节名亮起来，填色头上一个小头像一摆一摆。铺满整条视频，章节名用 | 分隔',
    params: [
      P.text('chapters', '章节（| 分隔）', '开场|三个技巧|总结'),
      P.text('avatar', '小头像（emoji 或一个字）', '🙂'),
      P.pick('pos', '位置', 'bottom', [
        ['bottom', '底部（字幕下面）'],
        ['top', '顶部']
      ]),
      P.color('bar', '进度颜色', '#F6BEA6'),
      P.color('track', '轨道颜色', 'rgba(255,255,255,0.35)'),
      P.color('label', '章节字色', '#FFFFFF')
    ],
    draw(m) {
      const { c } = m
      const list = splitItems(m.s('chapters', '开场|三个技巧|总结'))
      const n = Math.max(1, list.length)
      const top = m.s('pos', 'bottom') === 'top'
      const x0 = m.w * 0.08
      const x1 = m.w * 0.92
      const bw = x1 - x0
      const y = top ? m.h * (m.P ? 0.085 : 0.08) : m.h * (m.P ? 0.86 : 0.9)
      const th = Math.max(4, m.u * 1.3)
      const kin = m.k(0, 0.35, E.out3)
      const prog = clamp(m.p)
      c.save()
      c.globalAlpha *= kin
      fillRR(c, x0, y - th / 2, bw, th, th / 2, m.col('track', 'rgba(255,255,255,0.35)'))
      fillRR(c, x0, y - th / 2, Math.max(th, bw * prog), th, th / 2, m.col('bar', '#F6BEA6'))
      const size = sz(m, 3)
      for (let i = 0; i < n; i += 1) {
        const a = i / n
        const b = (i + 1) / n
        if (i > 0) dot(c, x0 + bw * a, y, th * 0.5, 'rgba(255,255,255,0.95)')
        const lit = prog >= a
        text(c, list[i], x0 + bw * (a + b) / 2, y + (top ? 1 : -1) * size * 1.25, {
          size,
          weight: lit ? 800 : 500,
          color: lit ? m.col('label', '#FFFFFF') : 'rgba(255,255,255,0.55)',
          shadow: SOFT_SHADOW,
          blur: size * 0.25,
          maxW: (bw / n) * 0.92
        })
      }
      const av = m.s('avatar', '🙂').trim()
      if (av) {
        const hx = x0 + bw * prog
        const r = th * 1.9
        c.save()
        c.translate(hx, y)
        c.rotate(Math.sin(m.t * 6) * 0.18)
        dot(c, 0, 0, r, '#FFFFFF')
        c.font = `${Math.round(r * 1.25)}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillStyle = '#333333'
        c.fillText(av, 0, r * 0.08)
        c.restore()
      }
      c.restore()
    }
  }),

  // ── vlog 片头字 ────────────────────────────────────────────────────
  withSound(
    {
      id: 'eb1-vlog-opener',
      name: '高级感 vlog 片头字（大 vlog + 装饰小字 + 目的地纸片）',
      cat: 'eb1',
      sec: 4,
      build: 1.4,
      exit: 0.3,
      note: '高级感 vlog 片头：中间白色大字 vlog，上方一行字距很宽的英文小字和期数，下方一行小字，最后一张写着目的地的纸片斜着落下来贴住。装饰小字第一眼不会注意，但会让画面不空',
      params: [
        P.text('title', '大字', 'vlog'),
        P.text('top', '上方小字', 'WELCOME TO MY DAILY VLOG'),
        P.text('num', '期数', '01'),
        P.text('bottom', '下方小字', 'a little trip · 2026'),
        P.text('tag', '纸片上的目的地（留空不显示）', '大理'),
        P.color('fill', '字色', '#FFFFFF'),
        P.color('paper', '纸片颜色', '#F7F1E3')
      ],
      draw(m) {
        const { c } = m
        const cy = m.h * 0.46
        const big = sz(m, 24)
        const kb = m.k(0, 0.6, E.out4)
        const title = m.s('title', 'vlog')
        text(c, title, m.w / 2, cy + (1 - kb) * big * 0.12, { size: big, weight: 700, fam: 'en', italic: true, color: m.col('fill', '#FFFFFF'), a: kb, ls: (1 - kb) * big * 0.2, shadow: 'rgba(0,0,0,0.25)', blur: big * 0.12, maxW: m.w * 0.9 })
        const small = Math.max(8, big * 0.075)
        const kt = m.k(0.25, 0.5, E.out3)
        const top = m.s('top').trim()
        if (top && kt > 0) text(c, top, m.w / 2, cy - big * 0.62, { size: small, weight: 600, fam: 'en', color: m.col('fill', '#FFFFFF'), ls: small * 0.55 * kt, a: kt, maxW: m.w * 0.86 })
        const num = m.s('num').trim()
        if (num && kt > 0) {
          const nx = m.w / 2 + measure(c, title, { size: big, weight: 700, fam: 'en', italic: true }) / 2 + small * 1.2
          c.save()
          c.globalAlpha *= kt
          c.strokeStyle = m.col('fill', '#FFFFFF')
          c.lineWidth = Math.max(1, small * 0.12)
          c.beginPath()
          c.arc(Math.min(nx, m.w - small * 1.6), cy - big * 0.22, small * 1.15, 0, TAU)
          c.stroke()
          c.restore()
          text(c, num, Math.min(nx, m.w - small * 1.6), cy - big * 0.22, { size: small * 1.1, weight: 700, fam: 'num', color: m.col('fill', '#FFFFFF'), a: kt })
        }
        const bottom = m.s('bottom').trim()
        const kd = m.k(0.4, 0.5, E.out3)
        if (bottom && kd > 0) text(c, bottom, m.w / 2, cy + big * 0.5, { size: small * 1.05, weight: 500, fam: 'en', italic: true, color: m.col('fill', '#FFFFFF'), a: kd * 0.9, maxW: m.w * 0.8 })
        const tag = m.s('tag').trim()
        if (tag) {
          const kp = m.k(0.75, 0.42, E.outBack)
          if (kp > 0) {
            const ts = big * 0.24
            const tw = measure(c, tag, { size: ts, weight: 800, fam: 'kai' }) + ts * 1.6
            const th = ts * 1.9
            const px = m.w / 2 + tw * 0.15
            const py = cy + big * 0.98 - (1 - kp) * m.h * 0.15
            c.save()
            c.translate(px, py)
            c.rotate(-0.08 - (1 - clamp(kp)) * 0.3)
            c.shadowColor = 'rgba(0,0,0,0.3)'
            c.shadowBlur = ts * 0.4
            c.shadowOffsetY = ts * 0.12
            fillRR(c, -tw / 2, -th / 2, tw, th, ts * 0.08, m.col('paper', '#F7F1E3'))
            c.shadowColor = 'rgba(0,0,0,0)'
            c.save()
            c.rotate(0.12)
            fillRR(c, -ts * 0.9, -th / 2 - ts * 0.32, ts * 1.8, ts * 0.6, 2, 'rgba(240,196,150,0.75)')
            c.restore()
            text(c, tag, 0, ts * 0.04, { size: ts, weight: 800, fam: 'kai', color: '#3A3A3A' })
            c.restore()
          }
        }
      }
    },
    [
      { at: 0.02, sfx: 'whoosh-soft', gain: -12 },
      { at: 0.95, sfx: 'page', gain: -10 }
    ]
  ),

  // ── 综艺角标 ───────────────────────────────────────────────────────
  withSound({
    id: 'eb1-variety-corner',
    name: '综艺角标（左上节目牌 + 右上台标 LIVE）',
    cat: 'eb1',
    sec: 8,
    build: 0.6,
    exit: 0.3,
    note: '综艺感 vlog 的画面角标：左上一块渐变节目牌（节目名 + 期数小字），右上台标胶囊带一个闪烁的 LIVE 红点。铺满整段，配韩综式双语字幕、表情包、反差剪切一起用',
    params: [
      P.text('show', '节目名', '周末出逃计划'),
      P.text('sub', '节目牌小字', 'EP.03 · 首尔篇'),
      P.text('channel', '台标', 'VLOG TV'),
      P.flag('live', 'LIVE 红点', true),
      P.color('c1', '节目牌渐变·左', '#FF7AA8'),
      P.color('c2', '节目牌渐变·右', '#FFB45C')
    ],
    draw(m) {
      const { c } = m
      const mgn = m.u * 4
      const size = sz(m, 3.8)
      const k1 = m.k(0, 0.35, E.outBack)
      const show = m.s('show').trim()
      if (show && k1 > 0) {
        const sub = m.s('sub').trim()
        const w = Math.min(Math.max(measure(c, show, { size, weight: 900 }), sub ? measure(c, sub, { size: size * 0.55, weight: 700 }) : 0) + size * 1.4, m.w * 0.56)
        const h = sub ? size * 2.5 : size * 1.7
        const x = mgn
        const y = mgn + (m.P ? m.h * 0.05 : 0)
        scaledAt(c, x, y, k1, () => {
          const g = c.createLinearGradient(x, y, x + w, y + h)
          g.addColorStop(0, m.col('c1', '#FF7AA8'))
          g.addColorStop(1, m.col('c2', '#FFB45C'))
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.3)'
          c.shadowBlur = size * 0.4
          c.shadowOffsetY = size * 0.1
          rr(c, x, y, w, h, size * 0.45)
          c.fillStyle = g
          c.fill()
          c.restore()
          strokeRR(c, x + 2, y + 2, w - 4, h - 4, size * 0.38, 'rgba(255,255,255,0.65)', Math.max(1, size * 0.06))
          text(c, show, x + w / 2, y + (sub ? size * 0.92 : h / 2), { size, weight: 900, color: '#FFFFFF', maxW: w - size * 0.8, stroke: rgba(shade(m.col('c1', '#FF7AA8'), -0.4), 0.9), sw: size * 0.12 })
          if (sub) text(c, sub, x + w / 2, y + size * 1.86, { size: size * 0.55, weight: 700, color: 'rgba(255,255,255,0.95)', maxW: w - size * 0.8 })
        })
      }
      const k2 = m.k(0.15, 0.35, E.outBack)
      const ch = m.s('channel').trim()
      if (ch && k2 > 0) {
        const live = m.b('live', true)
        const cs = size * 0.62
        const w = measure(c, ch, { size: cs, weight: 900, fam: 'en' }) + cs * (live ? 2.6 : 1.4)
        const h = cs * 1.8
        const x = m.w - mgn - w
        const y = mgn + (m.P ? m.h * 0.05 : 0)
        scaledAt(c, x + w, y, k2, () => {
          fillRR(c, x, y, w, h, h / 2, 'rgba(15,15,18,0.62)')
          strokeRR(c, x, y, w, h, h / 2, 'rgba(255,255,255,0.8)', Math.max(1, cs * 0.08))
          if (live && Math.sin(m.t * TAU * 0.9) > -0.2) dot(c, x + cs * 0.9, y + h / 2, cs * 0.3, '#FF3B30')
          text(c, ch, x + (live ? cs * 1.5 : cs * 0.7), y + h / 2 + cs * 0.03, { size: cs, weight: 900, fam: 'en', color: '#FFFFFF', align: 'left' })
        })
      }
    }
  }, [
    { at: 0.02, sfx: 'pop', gain: -12 },
    { at: 0.17, sfx: 'pop', gain: -14, pitch: 3 }
  ]),

  // ── 摄像机取景框 ───────────────────────────────────────────────────
  motion({
    id: 'eb1-viewfinder',
    name: '摄像机取景框（角框 + REC + 时间码，串全片）',
    cat: 'eb1',
    sec: 10,
    build: 0.4,
    exit: 0.3,
    note: '透明叠加的摄像机取景框：四角框线、中心十字、左上 REC 红点、右上时间码、左下电量、右下规格小字。访谈 / vlog 全片用同一个取景框串起来，画面不割裂（要连调色一起要，用视频效果「DV 记录感」）',
    params: [
      P.flag('rec', 'REC', true),
      P.flag('timecode', '时间码', true),
      P.flag('cross', '中心十字', true),
      P.text('spec', '右下规格小字（留空不显示）', '4K · 30fps'),
      P.color('ink', '线条颜色', '#FFFFFF')
    ],
    draw(m) {
      const { c } = m
      const ink = m.col('ink', '#FFFFFF')
      const k = m.k(0, 0.3, E.out3)
      const mg = m.u * 5.5
      const L = m.u * 7 * k
      const lw = Math.max(1.4, m.u * 0.3)
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = m.u * 0.8
      c.strokeStyle = ink
      c.lineWidth = lw
      c.beginPath()
      for (const [x, y, sx, sy] of [
        [mg, mg, 1, 1],
        [m.w - mg, mg, -1, 1],
        [mg, m.h - mg, 1, -1],
        [m.w - mg, m.h - mg, -1, -1]
      ] as Array<[number, number, number, number]>) {
        c.moveTo(x, y + sy * L)
        c.lineTo(x, y)
        c.lineTo(x + sx * L, y)
      }
      if (m.b('cross', true)) {
        const s = m.u * 2.2 * k
        c.moveTo(m.w / 2 - s, m.h / 2)
        c.lineTo(m.w / 2 + s, m.h / 2)
        c.moveTo(m.w / 2, m.h / 2 - s)
        c.lineTo(m.w / 2, m.h / 2 + s)
      }
      c.stroke()
      const size = sz(m, 3.2)
      const ins = mg + m.u * 2.5
      if (m.b('rec', true)) {
        if (((m.t % 1) + 1) % 1 < 0.62) dot(c, ins + size * 0.4, ins + size * 0.5, size * 0.34, '#FF3B30')
        text(c, 'REC', ins + size * 1.0, ins + size * 0.52, { size, weight: 800, fam: 'en', color: ink, align: 'left', a: k })
      }
      if (m.b('timecode', true)) {
        const t = m.t
        const tc = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}:${String(Math.floor((t % 1) * 30)).padStart(2, '0')}`
        text(c, tc, m.w - ins, ins + size * 0.52, { size, weight: 700, fam: 'mono', color: ink, align: 'right', a: k })
      }
      const bw = size * 1.6
      const bh = size * 0.8
      c.globalAlpha *= k
      c.strokeRect(ins, m.h - ins - bh, bw, bh)
      c.fillStyle = ink
      c.fillRect(ins + bw, m.h - ins - bh * 0.7, bh * 0.18, bh * 0.4)
      for (let i = 0; i < 3; i += 1) c.fillRect(ins + bw * (0.1 + i * 0.29), m.h - ins - bh * 0.8, bw * 0.22, bh * 0.6)
      const spec = m.s('spec').trim()
      if (spec) text(c, spec, m.w - ins, m.h - ins - bh / 2, { size: size * 0.9, weight: 700, fam: 'en', color: ink, align: 'right' })
      c.restore()
    }
  }),

  // ── 颜色词色卡 ─────────────────────────────────────────────────────
  withSound(
    {
      id: 'eb1-color-chips',
      name: '颜色词色卡（说到哪个颜色弹哪张）',
      cat: 'eb1',
      sec: 3,
      build: 1,
      exit: 0.25,
      note: '台词里一口气说几个颜色（橘色、蓝色、绿色、黑白灰）：每说一个，下方弹出一张对应颜色的小色卡 + 名字，让字幕和画面呼应',
      params: [
        P.text('items', '颜色名（| 分隔）', '橘色|蓝色|绿色|黑白灰'),
        P.text('swatches', '对应色值（| 分隔，黑白灰可写 #222,#999,#eee）', '#FF8A3D|#3D7BFF|#3CBF7A|#222222,#9A9A9A,#EEEEEE'),
        // 默认胸前：字幕在 y 0.72，「字幕上方」那一档会和它叠在一起
        P.pick('pos', '位置', 'chest', POS),
        P.num('stagger', '逐个间隔', 0.32, 0.08, 1, 0.01, '秒', 'anim')
      ],
      draw(m) {
        const { c } = m
        const items = splitItems(m.s('items', '橘色|蓝色|绿色|黑白灰')).slice(0, 6)
        const sw = m.s('swatches', '').split('|').map((s) => s.trim())
        if (!items.length) return
        const n = items.length
        const gap = m.u * 2.2
        const cw = Math.min((m.w * 0.9 - gap * (n - 1)) / n, m.u * 18)
        const chh = cw * 1.12
        const y = posY(m, m.s('pos', 'chest'))
        const x0 = m.w / 2 - ((n - 1) * (cw + gap)) / 2
        const st = m.n('stagger', 0.32)
        items.forEach((name, i) => {
          const k = m.k(i * st, 0.28, E.outBack)
          if (k <= 0) return
          const x = x0 + i * (cw + gap)
          const cols = (sw[i] || '#CCCCCC').split(',').map((s) => s.trim()).filter(Boolean)
          scaledAt(c, x, y, k, () => {
            c.save()
            c.shadowColor = 'rgba(0,0,0,0.3)'
            c.shadowBlur = cw * 0.12
            c.shadowOffsetY = cw * 0.04
            fillRR(c, x - cw / 2, y - chh / 2, cw, chh, cw * 0.12, '#FFFFFF')
            c.restore()
            const pw = cw * 0.8
            const ph = chh * 0.58
            const px = x - pw / 2
            const py = y - chh / 2 + cw * 0.1
            cols.forEach((col, j) => {
              const seg = ph / cols.length
              c.save()
              rr(c, px, py, pw, ph, cw * 0.08)
              c.clip()
              c.fillStyle = col
              c.fillRect(px, py + j * seg, pw, seg + 1)
              c.restore()
            })
            text(c, name, x, y + chh * 0.32, { size: cw * 0.19, weight: 800, color: '#2A2A2A', maxW: cw * 0.9 })
          })
        })
      }
    },
    [
      { at: 0.02, sfx: 'pop', gain: -12 },
      { at: 0.34, sfx: 'pop', gain: -12, pitch: 2 },
      { at: 0.66, sfx: 'pop', gain: -12, pitch: 4 },
      { at: 0.98, sfx: 'pop', gain: -12, pitch: 5 }
    ]
  ),

  // ── 小星星点缀（重点词旁边的闪光） ────────────────────────────────
  withSound({
    id: 'eb1-sparkle-burst',
    name: '重点闪光（几颗四角星围着重点词闪）',
    cat: 'eb1',
    sec: 1.6,
    build: 0.4,
    exit: 0.3,
    note: '说到「好看 / 绝了 / 高级」这种正面词时，在词周围冒出 4–6 颗四角星一闪一闪，配「叮～闪亮」。和低饱和重点词叠着用最好看',
    params: [
      P.num('px', '中心·水平', 0.5, 0, 1, 0.005),
      P.num('py', '中心·垂直', 0.6, 0, 1, 0.005),
      P.num('spread', '散开范围', 18, 6, 40, 0.5),
      P.num('count', '颗数', 5, 3, 8, 1),
      P.color('ink', '颜色', '#FFF4C2')
    ],
    draw(m) {
      const { c } = m
      const cx = m.n('px', 0.5) * m.w
      const cy = m.n('py', 0.6) * m.h
      const sp = m.u * m.n('spread', 18)
      const n = Math.round(clamp(m.n('count', 5), 3, 8))
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * TAU + hash(i, 3) * 0.8
        const r = sp * (0.65 + hash(i, 5) * 0.45)
        const k = m.k(i * 0.05, 0.25, E.outBack)
        if (k <= 0) continue
        const tw = 0.55 + 0.45 * Math.sin(m.t * 7 + i * 1.9)
        twinkle(c, cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * 0.6 * k, m.u * (3.4 + hash(i, 7) * 2.6) * k * tw, m.col('ink', '#FFF4C2'), tw)
        if (i % 2 === 0) sparkle(c, cx + Math.cos(a + 0.4) * r * 0.7, cy + Math.sin(a + 0.4) * r * 0.45, m.u * 1.2 * k, '#FFFFFF', tw * 0.8)
      }
    }
  }, [{ at: 0.02, sfx: 'bling', gain: -12 }]),

  // ── 便利贴小提示 ───────────────────────────────────────────────────
  withSound(
    {
      id: 'eb1-sticky-note',
      name: '便利贴小提示（纸胶带贴住 + 手写字 + 轻轻晃）',
      cat: 'eb1',
      sec: 3.2,
      build: 1.3,
      exit: 0.25,
      note: '一张低饱和便利贴从上面落下、被一小截和纸胶带贴住后轻轻晃两下：手写标题 + 一颗小星星，下面 1–3 行手写小字一个个写出来，右下角折起一个小角。干货里的小提示 / 注意事项、vlog 里的备忘用，放在人头旁边的空处',
      params: [
        P.text('title', '标题（留空不显示）', '小提示'),
        P.text('text', '内容（换行 = 分行，最多 3 行；**词** 换色）', '先卸妆再洗脸\n水温**别太烫**'),
        P.pick('paper', '纸色', 'butter', SOFT_PALETTE),
        P.num('px', '位置·水平', 0.74, 0, 1, 0.005),
        P.num('py', '位置·垂直', 0.2, 0, 1, 0.005),
        P.num('size', '字号', 4.8, 2.5, 9, 0.1),
        P.num('tilt', '歪斜角度', 4, -15, 15, 1, '°'),
        P.color('ink', '字色', INK),
        P.color('accent', '强调色', '#E0786A'),
        P.color('tape', '胶带颜色', '#BCD8E8')
      ],
      draw(m) {
        const { c } = m
        const title = m.s('title').trim()
        const lines = m
          .s('text')
          .replace(/\r\n?/g, '\n')
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 3)
        if (!title && !lines.length) return
        const size = sz(m, m.n('size', 4.8))
        const ts = size * 1.22
        const ink = m.col('ink', INK)
        const acc = m.col('accent', '#E0786A')
        const body = { size, weight: 700, fam: 'marker' as const }
        const lineW = Math.max(0, ...lines.map((l) => measure(c, l.replace(/\*\*/g, ''), body)))
        const tw = title ? measure(c, title, { ...body, size: ts }) : 0
        const w = clamp(Math.max(lineW, tw + ts * 1.2) + size * 2.6, size * 9, m.w * 0.62)
        const head = title ? ts * 1.7 : 0
        const h = Math.max(w * 0.78, size * 1.3 + head + lines.length * size * 1.6 + size * 0.9)
        const px = clamp(m.n('px', 0.74) * m.w, w / 2 + m.u * 2, m.w - w / 2 - m.u * 2)
        const py = clamp(m.n('py', 0.2) * m.h, h / 2 + m.u * 3, m.h - h / 2 - m.u * 3)
        // 落下 → 胶带贴住（0.36 秒）→ 绕胶带轻轻晃两下停住
        const kd = m.k(0, 0.36, E.out3)
        const land = 0.36
        const tilt = (m.n('tilt', 4) * Math.PI) / 180
        const swing = m.T < land ? (1 - kd) * 0.22 : Math.exp(-(m.T - land) * 4.5) * Math.sin((m.T - land) * 13) * 0.08
        const paper = PAPER_HEX[m.s('paper', 'butter')] ?? PAPER_HEX.butter
        const curl = Math.min(w, h) * 0.17
        c.save()
        c.globalAlpha *= m.k(0, 0.12, E.lin)
        c.translate(px, py - h / 2 - (1 - kd) * h * 0.8)
        c.rotate(tilt + swing)
        // 纸（右下角斜切掉，留给折角）
        c.save()
        c.shadowColor = 'rgba(60,40,20,0.3)'
        c.shadowBlur = size * 0.9
        c.shadowOffsetY = size * 0.32
        c.beginPath()
        c.moveTo(-w / 2, 0)
        c.lineTo(w / 2, 0)
        c.lineTo(w / 2, h - curl)
        c.lineTo(w / 2 - curl, h)
        c.lineTo(-w / 2, h)
        c.closePath()
        c.fillStyle = lin(c, 0, 0, 0, h, [shade(paper, 0.06), shade(paper, -0.05)])
        c.fill()
        c.restore()
        // 顶上一条背胶的深一点的带子
        c.fillStyle = 'rgba(80,60,30,0.05)'
        c.fillRect(-w / 2, 0, w, h * 0.11)
        // 折角
        c.save()
        c.shadowColor = 'rgba(60,40,20,0.22)'
        c.shadowBlur = size * 0.35
        c.shadowOffsetX = -size * 0.08
        c.shadowOffsetY = -size * 0.08
        c.beginPath()
        c.moveTo(w / 2, h - curl)
        c.quadraticCurveTo(w / 2 - curl * 0.5, h - curl * 0.62, w / 2 - curl * 0.88, h - curl * 0.88)
        c.quadraticCurveTo(w / 2 - curl * 0.62, h - curl * 0.5, w / 2 - curl, h)
        c.closePath()
        c.fillStyle = lin(c, w / 2, h - curl, w / 2 - curl, h, [shade(paper, 0.24), shade(paper, -0.03)])
        c.fill()
        c.restore()
        const x0 = -w / 2 + size * 1.3
        const seed = boilSeed(m.t)
        if (title) {
          const ty = size * 1.3 + ts * 0.5
          text(c, title, x0, ty, { ...body, size: ts, color: ink, align: 'left', a: m.k(0.32, 0.25) })
          const ks = m.k(0.48, 0.3, E.out2)
          if (ks > 0) inkStrokes(c, wobbleStrokes(doodle('star', x0 + tw + ts * 0.65, ty - ts * 0.05, ts * 0.72), size * 0.03, seed + 1), ks, acc, Math.max(1.5, size * 0.1), { crayon: true, seed })
        }
        // 正文：横线本那种淡线 + 手写字一个个写出来
        const y0 = size * 1.3 + head + size * 0.55
        const total = lines.reduce((n, l) => n + Array.from(l.replace(/\*\*/g, '')).length, 0)
        const cursor = (m.T - 0.55) / Math.max(0.03, Math.min(0.06, 0.9 / Math.max(1, total)))
        let base = 0
        lines.forEach((line, li) => {
          const ly = y0 + li * size * 1.6
          c.save()
          c.strokeStyle = rgba(ink, 0.13)
          c.lineWidth = Math.max(1, size * 0.04)
          c.beginPath()
          c.moveTo(x0 - size * 0.3, ly + size * 0.66)
          c.lineTo(w / 2 - size * 1.1, ly + size * 0.66)
          c.stroke()
          c.restore()
          const { list, hi } = richChars(line)
          const from = base
          chars(c, list.join(''), x0, ly, { ...body, color: ink, align: 'left', maxW: w - size * 2.6 }, (i) => {
            const a = clamp(cursor - (from + i))
            return a <= 0 ? null : { a, dy: (1 - a) * size * 0.15, color: hi[i] ? acc : undefined }
          })
          base += list.length
        })
        // 胶带最后贴上（压在纸的上沿）
        washi(c, 0, 0, w * 0.42, size * 1.25, -0.05, m.col('tape', '#BCD8E8'), { look: 'stripe', reveal: m.k(0.26, 0.18, E.out2), shadow: size * 0.2, seed: 3 })
        c.restore()
      }
    },
    [
      { at: 0.02, sfx: 'whoosh-soft', gain: -16 },
      { at: 0.36, sfx: 'page', gain: -12 }
    ]
  ),

  // ── 手写标题 ───────────────────────────────────────────────────────
  withSound(
    {
      id: 'eb1-handwrite',
      name: '手写标题（一笔笔写出来 + 圈圈下划线 + 小涂鸦）',
      cat: 'eb1',
      sec: 3,
      build: 1.6,
      exit: 0.3,
      note: '一行手写体标题像拿笔现写出来：字从左往右一个个「写」出来、笔尖带一个小亮点，写完下面一道连笔圈圈线，末尾画一个小涂鸦（爱心 / 星星 / 笑脸…），线条会轻轻抖（手绘动画感）。vlog 段落标题、日常记录开场、口播里「今天聊聊…」这一句',
      params: [
        P.text('text', '标题（**词** 换色）', '今天的**碎碎念**'),
        P.text('sub', '上方英文小字（留空不显示）', 'little things'),
        P.pick('pos', '位置', 'top', POS),
        P.num('size', '字号', 9, 4, 18, 0.5),
        P.color('fill', '字色', '#FFFFFF'),
        P.pick('palette', '强调色 / 线条色', 'peach', SOFT_PALETTE),
        P.pick('doodle', '末尾涂鸦', 'heart', DOODLE_OPTIONS),
        P.flag('loop', '圈圈下划线', true)
      ],
      draw(m) {
        const { c } = m
        const { list, hi } = richChars(m.s('text').trim())
        if (!list.length) return
        let size = sz(m, m.n('size', 9))
        let ws = list.map((ch) => measure(c, ch, { size, weight: 700, fam: 'marker' }))
        let total = ws.reduce((a, b) => a + b, 0)
        const maxW = m.w * 0.84
        if (total > maxW) {
          const f = maxW / total
          size *= f
          ws = ws.map((x) => x * f)
          total = maxW
        }
        const y = posY(m, m.s('pos', 'top')) + (m.s('pos', 'top') === 'top' ? size * 0.5 : 0)
        const x0 = m.w / 2 - total / 2
        const col = SOFT_HEX[m.s('palette', 'peach')] ?? SOFT_HEX.peach
        const fill = m.col('fill', '#FFFFFF')
        const seed = boilSeed(m.t)
        const sub = m.s('sub').trim()
        if (sub)
          text(c, sub, m.w / 2, y - size * 0.98, {
            size: size * 0.3,
            weight: 600,
            fam: 'hand',
            color: rgba(fill, 0.88),
            ls: size * 0.05,
            a: m.k(0, 0.4),
            shadow: SOFT_SHADOW,
            blur: size * 0.1,
            maxW: m.w * 0.8
          })
        const per = Math.min(0.11, 1 / list.length)
        const start = 0.1
        let pen: CraftPt | null = null
        let cx = x0
        for (let i = 0; i < list.length; i += 1) {
          const k = clamp((m.T - start - i * per) / (per * 1.3))
          if (k > 0 && list[i].trim()) {
            c.save()
            c.beginPath()
            c.rect(cx - size * 0.12, y - size * 0.85, ws[i] * k + size * 0.16, size * 1.7)
            c.clip()
            text(c, list[i], cx + ws[i] / 2, y, { size, weight: 700, fam: 'marker', color: hi[i] ? col : fill, shadow: SOFT_SHADOW, blur: size * 0.12, oy: size * 0.04 })
            c.restore()
            if (k < 1) pen = [cx + ws[i] * k, y + size * 0.28]
          }
          cx += ws[i]
        }
        if (pen) dot(c, pen[0], pen[1], Math.max(1.5, size * 0.07), col)
        const done = start + list.length * per + 0.05
        if (m.b('loop', true)) {
          const kl = m.k(done, 0.5, E.io2)
          if (kl > 0) {
            const pts = wobblePts(loopLine(x0 - size * 0.05, y + size * 0.78, total + size * 0.1, size * 0.34), size * 0.012, seed + 1)
            inkStrokes(c, [pts], kl, col, Math.max(1.5, size * 0.085), { crayon: true, under: 'rgba(0,0,0,0.16)', seed })
          }
        }
        const dk = m.s('doodle', 'heart')
        if (dk !== 'none') {
          const kd = m.k(done + 0.3, 0.35, E.out2)
          if (kd > 0) {
            const st = wobbleStrokes(doodle(dk as DoodleKind, x0 + total + size * 0.62, y - size * 0.42, size * 0.72), size * 0.018, seed + 3)
            inkStrokes(c, st, kd, col, Math.max(1.5, size * 0.08), { crayon: true, under: 'rgba(0,0,0,0.14)', seed })
          }
        }
      }
    },
    [
      { at: 0.08, sfx: 'swipe-text', gain: -13 },
      { at: 0.95, sfx: 'sparkle', gain: -15 }
    ]
  ),

  // ── 手帐日记抬头 ───────────────────────────────────────────────────
  withSound(
    {
      id: 'eb1-diary-head',
      name: '手帐日记抬头（DAY + 天气涂鸦 + 心情小心 + 地点）',
      cat: 'eb1',
      sec: 3.5,
      build: 1.4,
      exit: 0.3,
      note: 'vlog 日记的抬头：「DAY 03」手写编号、一个现画出来的天气小涂鸦（晴 / 多云 / 雨 / 雪）、五颗心情小心（亮几颗 = 今天几分），下一行地点 / 事件小字，最下面一道手绘线。放在画面顶部，一期 vlog 开头用一次',
      params: [
        P.text('day', '编号', 'DAY 03'),
        P.pick('weather', '天气', 'sunny', [
          ['sunny', '晴'],
          ['cloudy', '多云'],
          ['rain', '下雨'],
          ['snow', '下雪']
        ]),
        P.num('mood', '心情（亮几颗心）', 4, 0, 5, 1),
        P.text('place', '地点 / 事件（留空不显示）', '和朋友去海边'),
        P.pick('align', '对齐', 'left', [
          ['left', '靠左'],
          ['center', '居中']
        ]),
        P.num('py', '位置·垂直', 0.14, 0, 1, 0.005),
        P.num('size', '字号', 5.2, 2.5, 9, 0.1),
        P.color('ink', '线条 / 字色', '#FFFFFF'),
        P.pick('palette', '心情小心颜色', 'rose', SOFT_PALETTE)
      ],
      draw(m) {
        const { c } = m
        const size = sz(m, m.n('size', 5.2))
        const ink = m.col('ink', '#FFFFFF')
        const heartCol = SOFT_HEX[m.s('palette', 'rose')] ?? SOFT_HEX.rose
        const day = m.s('day', 'DAY 03').trim()
        const place = m.s('place').trim()
        const center = m.s('align', 'left') === 'center'
        const dayO = { size: size * 1.25, weight: 700, fam: 'hand' as const }
        const placeO = { size, weight: 700, fam: 'marker' as const }
        const dayW = day ? measure(c, day, dayO) : 0
        const icon = size * 1.6
        const hs = size * 0.8
        const hg = size * 0.24
        const gap = size * 0.9
        const heartsW = 5 * hs + 4 * hg
        const rowW = dayW + (dayW ? gap : 0) + icon + gap + heartsW
        const placeW = place ? Math.min(measure(c, place, placeO), m.w * 0.8) : 0
        const blockW = Math.max(rowW, placeW)
        const x0 = center ? m.w / 2 - blockW / 2 : clamp(m.w * 0.07, m.u * 3, Math.max(m.u * 3, m.w - blockW - m.u * 3))
        const y1 = clamp(m.n('py', 0.14), 0, 1) * m.h
        const y2 = y1 + size * 1.75
        const seed = boilSeed(m.t)
        const shadowO = { shadow: SOFT_SHADOW, blur: size * 0.18, oy: size * 0.04 }
        if (day) {
          const k = m.k(0, 0.3)
          text(c, day, x0, y1 + (1 - k) * size * 0.3, { ...dayO, color: ink, align: 'left', a: k, ...shadowO })
        }
        // 天气：现画的小涂鸦（白线垫淡影）
        const ix = x0 + dayW + (dayW ? gap : 0) + icon / 2
        const iy = y1
        const ku = m.k(0.15, 0.55, E.lin)
        const weather = m.s('weather', 'sunny')
        const st: CraftStrokes = []
        let fillPath: CraftPt[] | null = null
        let fillCol = ''
        if (weather === 'sunny') {
          st.push(...doodle('sun', ix, iy, icon))
          fillPath = st[0]
          fillCol = 'rgba(243,227,163,0.9)'
        } else {
          const cl = doodle('cloud', ix, iy - icon * 0.08, icon * 1.05)
          st.push(...cl)
          fillPath = cl[0]
          fillCol = 'rgba(255,255,255,0.28)'
          if (weather === 'rain')
            for (let i = 0; i < 3; i += 1) {
              const x = ix - icon * 0.26 + i * icon * 0.26
              st.push([
                [x, iy + icon * 0.32],
                [x - icon * 0.08, iy + icon * 0.56]
              ])
            }
          else if (weather === 'snow') for (let i = 0; i < 3; i += 1) st.push(...doodle('sparkle', ix - icon * 0.28 + i * icon * 0.28, iy + icon * 0.46, icon * 0.2))
          else st.push(...doodle('cloud', ix + icon * 0.36, iy - icon * 0.3, icon * 0.55))
        }
        const boiled = wobbleStrokes(st, size * 0.02, seed + 1)
        if (fillPath && ku > 0.3) {
          c.save()
          c.globalAlpha *= clamp((ku - 0.3) / 0.4)
          c.fillStyle = fillCol
          strokePath(c, wobbleStrokes([fillPath], size * 0.02, seed + 1)[0])
          c.fill()
          c.restore()
        }
        inkStrokes(c, boiled, ku, ink, Math.max(1.5, size * 0.1), { crayon: true, under: LINE_UNDER, seed })
        // 心情：五颗小心，亮 mood 颗
        const mood = Math.round(clamp(m.n('mood', 4), 0, 5))
        const hx0 = ix + icon / 2 + gap + hs / 2
        for (let i = 0; i < 5; i += 1) {
          const k = m.k(0.5 + i * 0.07, 0.24, E.outBack)
          if (k <= 0) continue
          const hx = hx0 + i * (hs + hg)
          const hp = wobbleStrokes(doodle('heart', hx, iy, hs), size * 0.015, seed + 5 + i)
          c.save()
          c.translate(hx, iy)
          c.scale(k, k)
          c.translate(-hx, -iy)
          if (i < mood) {
            c.fillStyle = heartCol
            strokePath(c, hp[0])
            c.fill()
          }
          inkStrokes(c, hp, 1, ink, Math.max(1.2, size * 0.075), { under: LINE_UNDER })
          c.restore()
        }
        if (place) {
          const cur = (m.T - 0.85) / 0.045
          chars(c, place, x0, y2, { ...placeO, color: ink, align: 'left', maxW: m.w * 0.8, ...shadowO }, (i) => {
            const a = clamp(cur - i)
            return a <= 0 ? null : { a, dy: (1 - a) * size * 0.2 }
          })
        }
        // 最下面一道手绘线
        const kl = m.k(1.0, 0.4, E.io2)
        if (kl > 0) {
          const ly = (place ? y2 : y1) + size * 0.95
          const line: CraftPt[] = []
          for (let i = 0; i <= 24; i += 1) line.push([x0 - size * 0.2 + ((blockW + size * 0.5) * i) / 24, ly + Math.sin(i * 0.5) * size * 0.04])
          inkStrokes(c, [wobblePts(line, size * 0.02, seed + 9)], kl, ink, Math.max(1.2, size * 0.08), { crayon: true, under: LINE_UNDER, seed })
        }
      }
    },
    [
      { at: 0.02, sfx: 'page', gain: -13 },
      { at: 0.52, sfx: 'pop', gain: -16 },
      { at: 1.0, sfx: 'swipe-text', gain: -16 }
    ]
  ),

  // ── 手绘框重点句 ───────────────────────────────────────────────────
  withSound(
    {
      id: 'eb1-doodle-frame',
      name: '手绘框重点句（两圈蜡笔框 + 角落小涂鸦）',
      cat: 'eb1',
      sec: 2.8,
      build: 1,
      exit: 0.25,
      note: '一句重点话外面用手绘线框住：两圈起笔落笔错开的圆角框一笔画出来，框里垫一层很淡的纸色，左上角一个小涂鸦、右下角一颗小爱心，线条会轻轻抖。干净高级感口播的金句、结论句用，比纯字幕多一点手作感，不抢人',
      params: [
        P.text('text', '句子（**词** = 重点色）', '**适合你**的才是最好的'),
        P.pick('pos', '位置', 'chest', POS),
        P.num('size', '字号', 7, 3, 14, 0.5),
        P.color('fill', '字色', '#FFFFFF'),
        P.pick('palette', '重点色 / 涂鸦色', 'butter', SOFT_PALETTE),
        P.color('line', '线框颜色', '#FFFFFF'),
        P.flag('wash', '框里垫一层淡纸色', true),
        P.pick('corner', '左上角涂鸦', 'sparkle', DOODLE_OPTIONS)
      ],
      draw(m) {
        const { c } = m
        const str = m.s('text').trim()
        if (!str) return
        const { list, hi } = richChars(str)
        const base = sz(m, m.n('size', 7))
        const maxW = m.w * 0.74
        const raw = measure(c, list.join(''), { size: base, weight: 800 })
        const size = raw > maxW ? (base * maxW) / raw : base
        const tw = Math.min(raw, maxW)
        const y = posY(m, m.s('pos', 'chest'))
        const col = SOFT_HEX[m.s('palette', 'butter')] ?? SOFT_HEX.butter
        const bw = tw + size * 1.8
        const bh = size * 2.3
        const bx = m.w / 2 - bw / 2
        const by = y - bh / 2
        const seed = boilSeed(m.t)
        if (m.b('wash', true)) {
          const kw = m.k(0.15, 0.4)
          if (kw > 0) {
            c.save()
            c.globalAlpha *= kw
            fillRR(c, bx + size * 0.12, by + size * 0.12, bw - size * 0.24, bh - size * 0.24, bh * 0.3, rgba(col, 0.2))
            c.restore()
          }
        }
        const box = wobbleStrokes(sketchBox(bx, by, bw, bh, bh * 0.34, 3), size * 0.012, seed + 1)
        inkStrokes(c, box, m.k(0, 0.6, E.io2), m.col('line', '#FFFFFF'), Math.max(1.5, size * 0.065), { crayon: true, under: LINE_UNDER, seed })
        chars(c, list.join(''), m.w / 2, y, { size, weight: 800, color: m.col('fill', '#FFFFFF'), shadow: SOFT_SHADOW, blur: size * 0.16, oy: size * 0.05 }, (i) => {
          const k = m.k(0.2 + i * 0.03, 0.3, E.out3)
          return k <= 0 ? null : { a: k, dy: (1 - k) * size * 0.25, color: hi[i] ? col : undefined }
        })
        const dk = m.s('corner', 'sparkle')
        const k1 = m.k(0.55, 0.3, E.out2)
        if (dk !== 'none' && k1 > 0)
          inkStrokes(c, wobbleStrokes(doodle(dk as DoodleKind, bx + size * 0.05, by - size * 0.12, size * 0.95), size * 0.015, seed + 2), k1, col, Math.max(1.5, size * 0.08), { crayon: true, under: LINE_UNDER, seed })
        const k2 = m.k(0.7, 0.3, E.out2)
        if (k2 > 0)
          inkStrokes(c, wobbleStrokes(doodle(dk === 'heart' ? 'sparkle' : 'heart', bx + bw - size * 0.05, by + bh + size * 0.08, size * 0.7), size * 0.015, seed + 4), k2, col, Math.max(1.5, size * 0.08), {
            crayon: true,
            under: LINE_UNDER,
            seed
          })
      }
    },
    [
      { at: 0.02, sfx: 'swipe-text', gain: -13 },
      { at: 0.6, sfx: 'sparkle', gain: -16 }
    ]
  ),

  // ── 胶带拼字标题 ───────────────────────────────────────────────────
  withSound(
    {
      id: 'eb1-tape-title',
      name: '胶带拼字标题（一字一片和纸胶带，依次贴上）',
      cat: 'eb1',
      sec: 3,
      build: 1.1,
      exit: 0.25,
      note: '标题每个字贴在一小片和纸胶带上（条纹 / 波点 / 格子 / 素色轮换，低饱和配色），一片片「啪」地贴上去，每片歪一点，字是手写体深色墨。vlog 段落标题、清单标题、「周末去露营」这种轻松的标题用；空格 = 空一格',
      params: [
        P.text('text', '标题（空格 = 空一格）', '周末去露营'),
        P.pick('set', '配色', 'candy', [
          ['candy', '奶糖色'],
          ['earth', '大地色'],
          ['sea', '海盐色'],
          ['berry', '莓果色']
        ]),
        P.pick('pos', '位置', 'top', POS),
        P.num('size', '字号', 8, 4, 16, 0.5),
        P.color('ink', '字色', INK),
        P.num('stagger', '逐片间隔', 0.09, 0.03, 0.3, 0.01, '秒', 'anim')
      ],
      draw(m) {
        const { c } = m
        const all = Array.from(m.s('text').trim().replace(/\s+/g, ' '))
        if (!all.length) return
        let size = sz(m, m.n('size', 8))
        const n = all.length
        const span = (s: number): number => n * s * 1.4 + (n - 1) * s * 0.14
        if (span(size) > m.w * 0.9) size *= (m.w * 0.9) / span(size)
        const pw = size * 1.4
        const ph = size * 1.3
        const gap = size * 0.14
        const y = posY(m, m.s('pos', 'top')) + (m.s('pos', 'top') === 'top' ? size * 0.4 : 0)
        const x0 = m.w / 2 - span(size) / 2 + pw / 2
        const cols = TAPE_SETS[m.s('set', 'candy')] ?? TAPE_SETS.candy
        const looks: TapeLook[] = ['stripe', 'dot', 'plain', 'grid']
        const st = m.n('stagger', 0.09)
        const ink = m.col('ink', INK)
        let order = 0
        for (let i = 0; i < n; i += 1) {
          const ch = all[i]
          if (!ch.trim()) continue
          const k = m.k(0.04 + order * st, 0.24, E.lin)
          order += 1
          if (k <= 0) continue
          const e = E.out3(k)
          const x = x0 + i * (pw + gap)
          const yy = y + (hash(i, 13) - 0.5) * size * 0.18 - (1 - e) * size * 0.25
          const s = lerp(1.35, 1, e)
          c.save()
          c.globalAlpha *= clamp(k * 3)
          c.translate(x, yy)
          c.rotate((hash(i, 11) - 0.5) * 0.26)
          c.scale(s, s)
          washi(c, 0, 0, pw, ph, 0, cols[i % cols.length], { look: looks[i % looks.length], shadow: size * 0.18, seed: i + 1, alpha: 0.94 })
          text(c, ch, 0, size * 0.03, { size: size * 0.86, weight: 700, fam: 'marker', color: ink })
          c.restore()
        }
      }
    },
    [
      { at: 0.04, sfx: 'tap', gain: -13 },
      { at: 0.22, sfx: 'tap', gain: -14, pitch: 2 },
      { at: 0.4, sfx: 'tap', gain: -14, pitch: 4 }
    ]
  )
]
