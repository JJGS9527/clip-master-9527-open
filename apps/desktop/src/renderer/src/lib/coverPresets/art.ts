/**
 * 封面预设的占位插画：换图格（底图、照片格）的默认图。
 *
 * 全是代码拼的 SVG（data URL，几 KB）：天空渐变、远山、水面、光斑、窗光、桌面、人物剪影、杯子花瓶书本……
 * 只负责让预设一眼看得出「照片放在哪、什么氛围」，用户在「模板填空」里换成自己的照片。
 * 坐标都是画面比例（0..1），人物 / 物件的大小按画面高算。
 */

const f = (v: number): string => String(Math.round(v * 10) / 10)

/** SVG → data URL（canvas 能直接画，不污染画布） */
export function svgUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** 同一个种子出同一串 0..1 的数 */
function rng(seed: number): () => number {
  let a = (Math.floor(seed * 7919) ^ 0x2545f491) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Stop = [number, string]

/** 均匀分布的色标 */
function evenStops(colors: string[]): Stop[] {
  return colors.map((c, i) => [colors.length === 1 ? 0 : i / (colors.length - 1), c])
}

function stopsXml(stops: Stop[]): string {
  return stops
    .map(([o, c]) => {
      // rgba(…) 拆成 stop-color + stop-opacity：老一点的 SVG 渲染不认 rgba 的透明度
      const m = /^rgba\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\)$/.exec(c)
      return m
        ? `<stop offset="${o}" stop-color="rgb(${m[1]},${m[2]},${m[3]})" stop-opacity="${m[4]}"/>`
        : `<stop offset="${o}" stop-color="${c}"/>`
    })
    .join('')
}

/** 线性渐变（x1,y1 → x2,y2 是物体包围盒的比例） */
function lg(id: string, stops: Stop[], x1 = 0, y1 = 0, x2 = 0, y2 = 1): string {
  return `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stopsXml(stops)}</linearGradient>`
}

function rg(id: string, stops: Stop[], cx = 0.5, cy = 0.5, r = 0.5): string {
  return `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stopsXml(stops)}</radialGradient>`
}

function blur(id: string, sd: number): string {
  return `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${sd}"/></filter>`
}

// ---------------------------------------------------------------------------
// 人物（局部坐标 100 × 100：脚底中心在 (50, 100)，头顶在 y ≈ 8）
// ---------------------------------------------------------------------------

export type FigureKind = 'bust' | 'bustMale' | 'profile' | 'hood' | 'sit' | 'sitBack' | 'stand'

/**
 * 人物占位：一律画成剪影（上浅下深的渐变 + 一圈轮廓光），一眼看得出「这里放人像」，又不会像没有五官的假人。
 * tone = [上, 下] 两个颜色，不给就是深灰
 */
export type Figure = {
  kind: FigureKind
  /** 底边中心（画面比例） */
  x: number
  y: number
  /** 人的高（画面高的比例） */
  h: number
  /** 朝左（profile 默认朝右） */
  flip?: boolean
  /** 剪影渐变：上、下 */
  tone?: [string, string]
  /** 纯色剪影（逆光） */
  silhouette?: string
  /** 轮廓光（暗场里勾一圈亮边） */
  rim?: string
}

const BUST = {
  hairBack: 'M28 46C26 22 37 10 50 10C63 10 74 22 72 46C71 60 74 72 78 88C66 92 34 92 22 88C26 72 29 60 28 46Z',
  body: 'M3 100C5 86 18 77 37 73C42 72 58 72 63 73C82 77 95 86 97 100Z',
  neck: 'M43.5 54L56.5 54L57.5 74C53 78 47 78 42.5 74Z',
  face: 'M50 21.5C58 21.5 63 28.5 63 38C63 48.5 57.5 55 50 55C42.5 55 37 48.5 37 38C37 28.5 42 21.5 50 21.5Z',
  fringe: 'M36.5 40C35 25 42 18.5 51 18.5C60 18.5 66 25 65 39C61.5 31 57 28 50.5 27.5C44 29 39.5 33 36.5 40Z',
  strands: 'M36.5 34C34.5 48 33 62 29.5 80L36 80C37 64 37.5 50 38.5 38ZM63.5 34C65.5 48 67 62 70.5 80L64 80C63 64 62.5 50 61.5 38Z'
}

const BUST_MALE = {
  body: 'M2 100C4 85 17 76 36 72C42 71 58 71 64 72C83 76 96 85 98 100Z',
  neck: 'M42.5 52L57.5 52L58.5 74C53.5 78 46.5 78 41.5 74Z',
  face: 'M50 19C58.5 19 63.5 26 63.5 36C63.5 47.5 57.5 55 50 55C42.5 55 36.5 47.5 36.5 36C36.5 26 41.5 19 50 19Z M36.8 36.5C33.5 35.5 33 42 37 43.5Z M63.2 36.5C66.5 35.5 67 42 63 43.5Z',
  hair: 'M35.6 36.5C34 21 41 12 51 12C61 12 67.5 21 64.6 36.5C63.8 31 62 27.5 58.5 25.5C53 27.5 45 27.5 40.5 24.5C37.8 28 36.3 32 35.6 36.5Z'
}

const PROFILE = {
  hair: 'M47 13C34 11 24 20 24 34C24 44 27 52 31 58C33 62 33 66 31 70L47 70C44 62 43 54 44 46Z',
  bun: 'M33 7.5A7.5 7.5 0 1 1 32.9 7.5Z',
  face: 'M45 15C56 13 63.5 20 64.5 29C65 32 66 34.5 68.5 38.5C69.5 40.5 68 41.5 66 41.8C66.6 43.2 66.2 44.6 64.8 45.3C65.6 46.8 65 48.5 63 49C63.2 52 61.5 55 57.5 56.2C54 57.2 51 57.5 49 59.5L47.5 70L37 70L39 58C35 52 33.5 45 34 37C35 25 38.5 16.5 45 15Z',
  body: 'M16 100C18 86 27 76 38 70C42 68 50 67 55 69C67 73 79 80 87 90C89 93 90 97 90 100Z'
}

/** 半身像身子底边往下的延长（局部 y 100 以下，从身子底边的宽度往下慢慢放宽，像外套的下摆） */
const TORSO = {
  bust: 'M3 99.5H97C99 180 103 280 106 400H-6C-3 280 1 180 3 99.5Z',
  bustMale: 'M2 99.5H98C100 180 104 280 107 400H-7C-4 280 0 180 2 99.5Z',
  profile: 'M16 99.5H90C95 170 100 270 104 400H2C6 270 11 170 16 99.5Z'
}

/** 戴兜帽、盘腿坐着的背影（兜帽 → 宽肩 → 手肘 → 两边膝盖，底下最宽） */
const HOOD =
  'M41 31C38 26 38 14 46 9C49 7.5 51 7.5 54 9C62 14 62 26 59 31C66 33 71 37 73 44C75 51 75 58 76 64C80 68 88 76 93 84C95 88 94 94 88 95.5L12 95.5C6 94 5 88 7 84C12 76 20 68 24 64C25 58 25 51 27 44C29 37 34 33 41 31Z'
/** 坐着的背影（不戴帽：头和肩分开） */
const SIT =
  'M50 7C56.5 7 61 12 61 19C61 25 57.5 29.5 53.5 30.5L54 33C63 34.5 70 40 73 48C76 56 76.5 63 75.5 70C82 73.5 88.5 79.5 91 87C92.5 92 89.5 95.5 83.5 95.5L16.5 95.5C10.5 95.5 7.5 92 9 87C11.5 79.5 18 73.5 24.5 70C23.5 63 24 56 27 48C30 40 37 34.5 46 33L46.5 30.5C42.5 29.5 39 25 39 19C39 12 43.5 7 50 7Z'
/** 坐着的背影（长发、窄肩，比 SIT 秀气）：头 → 披肩发 → 肩 → 腰 → 坐着的胯 */
const SIT_BACK =
  'M50 6C57 6 62 11.5 62 19C62 22 61 25 60 27C63 30 64 33 66 35C71 36 75 40 76 46C77 56 75 68 74 78C78 84 80 92 80 100L20 100C20 92 22 84 26 78C25 68 23 56 24 46C25 40 29 36 34 35C36 33 37 30 40 27C39 25 38 22 38 19C38 11.5 43 6 50 6Z'
const STAND =
  'M50 4C56.5 4 60 9 60 15C60 19 58.5 22 57 23.5C62 25 65 29 65.5 35L66.5 50C66.8 54 66 56 64.5 57L68 96L32 96L35.5 57C34 56 33.2 54 33.5 50L34.5 35C35 29 38 25 43 23.5C41.5 22 40 19 40 15C40 9 43.5 4 50 4ZM41 13C38 23 37 35 39 47C40 53 42 57 44 59L47 41C46 31 46 21 48 15Z'

let figSeq = 0

function figure(g: Figure, W: number, H: number): { defs: string; body: string } {
  figSeq += 1
  const id = `fg${figSeq}`
  const sc = (g.h * H) / 100
  const tx = g.x * W - 50 * sc
  const ty = g.y * H - 100 * sc
  const flip = g.flip ? ` translate(100 0) scale(-1 1)` : ''
  const transform = `translate(${f(tx)} ${f(ty)}) scale(${Math.round(sc * 1000) / 1000})${flip}`
  // 几块轮廓各画一遍（同一种填充）：拼在一起时绕向不一致也不会挖出洞。
  // 半身像的身子往下一直延到画外（TORSO）：人放得比画面底边高时，下面接着是身子，不会露出一道底边
  const parts =
    g.kind === 'bust'
      ? [BUST.hairBack, BUST.body, TORSO.bust, BUST.neck, BUST.face, BUST.fringe, BUST.strands]
      : g.kind === 'bustMale'
        ? [BUST_MALE.body, TORSO.bustMale, BUST_MALE.neck, BUST_MALE.face, BUST_MALE.hair]
        : g.kind === 'profile'
          ? [PROFILE.body, TORSO.profile, PROFILE.hair, PROFILE.bun, PROFILE.face]
          : [g.kind === 'hood' ? HOOD : g.kind === 'sit' ? SIT : g.kind === 'sitBack' ? SIT_BACK : STAND]
  const [top, bottom] = g.tone ?? [g.silhouette ?? '#3a3d44', g.silhouette ?? '#15161a']
  // 渐变按整个人的范围铺（userSpaceOnUse），不是每一块各铺一遍
  let defs = `<linearGradient id="${id}t" gradientUnits="userSpaceOnUse" x1="0" y1="8" x2="12" y2="100">${stopsXml([
    [0, top],
    [1, bottom]
  ])}</linearGradient>`
  let inner = parts.map((d) => `<path d="${d}" fill="url(#${id}t)"/>`).join('')
  if (g.rim) {
    // 轮廓光：同一个剪影描一圈亮边（模糊一点），压在剪影下面，只露出外沿
    defs += blur(`${id}r`, 0.9)
    inner = `<g fill="none" stroke="${g.rim}" stroke-width="1.8" filter="url(#${id}r)">${parts.map((d) => `<path d="${d}"/>`).join('')}</g>${inner}`
  }
  return { defs, body: `<g transform="${transform}">${inner}</g>` }
}

// ---------------------------------------------------------------------------
// 物件（局部坐标 100 × 100：底边中心在 (50, 100)）
// ---------------------------------------------------------------------------

export type ThingKind =
  | 'cup'
  | 'mug'
  | 'vase'
  | 'jar'
  | 'books'
  | 'plant'
  | 'camera'
  | 'box'
  | 'pencils'
  | 'car'
  | 'plate'
  | 'glass'
  | 'gift'
  | 'cake'
  | 'bowl'
  | 'watch'
  | 'teddy'
  | 'openBook'
  | 'pavilion'
  | 'stemVase'
  | 'phone'
  | 'tent'
  | 'campfire'
  | 'palm'
  | 'cat'
  | 'dog'
  | 'carton'
  | 'monitor'
  // 美妆 / 穿搭的单品（抠图物件的占位：口红、软管、按压瓶、精华、眼影盘、气垫、睫毛膏、香水、面霜，鞋包衣裤、手柄、耳机）
  | 'lipstick'
  | 'tube'
  | 'pump'
  | 'dropper'
  | 'palette'
  | 'compact'
  | 'mascara'
  | 'perfume'
  | 'creamJar'
  | 'sneaker'
  | 'handbag'
  | 'controller'
  | 'tee'
  | 'jeans'
  | 'headphones'

export type Thing = {
  kind: ThingKind
  x: number
  y: number
  h: number
  color?: string
  color2?: string
  accent?: string
  /** 画在人物前面（人手里端着的杯子） */
  front?: boolean
}

function thing(t: Thing, W: number, H: number): { defs: string; body: string } {
  figSeq += 1
  const id = `th${figSeq}`
  const sc = (t.h * H) / 100
  const transform = `translate(${f(t.x * W - 50 * sc)} ${f(t.y * H - 100 * sc)}) scale(${Math.round(sc * 1000) / 1000})`
  const c = t.color ?? '#f4f1ec'
  const c2 = t.color2 ?? '#c9c1b6'
  const a = t.accent ?? '#9a5a2a'
  let defs = lg(`${id}a`, [[0, c], [1, c2]], 0, 0, 1, 0.4)
  let inner = ''
  switch (t.kind) {
    case 'cup':
      defs += lg(`${id}t`, [[0, a], [1, '#5a2a10']])
      inner =
        `<ellipse cx="50" cy="94" rx="46" ry="6" fill="${c2}" opacity="0.9"/>` +
        `<path d="M14 40C14 72 28 92 50 92C72 92 86 72 86 40Z" fill="url(#${id}a)"/>` +
        `<path d="M85 48C100 46 104 66 88 72" fill="none" stroke="${c}" stroke-width="6"/>` +
        `<ellipse cx="50" cy="40" rx="36" ry="7" fill="${c}"/><ellipse cx="50" cy="42" rx="31" ry="5" fill="url(#${id}t)"/>`
      break
    case 'mug':
      inner =
        `<path d="M22 22H78V86C78 94 72 98 64 98H36C28 98 22 94 22 86Z" fill="url(#${id}a)"/>` +
        `<path d="M78 36C96 36 96 70 78 70" fill="none" stroke="${c}" stroke-width="7"/><ellipse cx="50" cy="22" rx="28" ry="4" fill="${c2}"/>`
      break
    case 'vase': {
      // 透明玻璃瓶（淡瓶身 + 一道高光 + 水面）插一大把满天星：细茎 + 一簇簇小花
      const r = rng(t.h * 100 + 3)
      const bloom = t.accent ?? '#fbf6ec'
      let stems = ''
      let blooms = ''
      for (let i = 0; i < 16; i += 1) {
        const tx = 50 + (r() - 0.5) * 96
        const ty = 2 + r() * 36
        stems += `<path d="M50 72Q${f(50 + (tx - 50) * 0.2)} ${f((72 + ty) / 2)} ${f(tx)} ${f(ty + 3)}" stroke="#8b9a63" stroke-width="0.7" fill="none"/>`
        for (let j = 0; j < 8; j += 1) {
          blooms += `<circle cx="${f(tx + (r() - 0.5) * 11)}" cy="${f(ty + (r() - 0.5) * 8)}" r="${f(1.1 + r() * 1.7)}" fill="${bloom}" opacity="${f(0.75 + r() * 0.25)}"/>`
        }
      }
      inner =
        `<g>${stems}</g><g>${blooms}</g>` +
        `<path d="M42 58H58V63C58 66 70 70 70 83C70 93 61 98.5 50 98.5C39 98.5 30 93 30 83C30 70 42 66 42 63Z" fill="${c}" fill-opacity="0.32" stroke="${c2}" stroke-opacity="0.7" stroke-width="0.8"/>` +
        `<path d="M33 80C40 77 60 77 67 80" stroke="${c2}" stroke-opacity="0.6" stroke-width="0.7" fill="none"/>` +
        `<path d="M36 72C33 78 33 88 37 93" stroke="#ffffff" stroke-opacity="0.7" stroke-width="1.6" fill="none" stroke-linecap="round"/>`
      break
    }
    case 'jar': {
      // 陶瓷花瓶（不透明，有明暗）插几枝干花：细茎 + 一簇簇小花（accent 是花色）
      const r = rng(t.h * 100 + 7)
      const bloom = t.accent ?? '#c9a578'
      let stems = ''
      let blooms = ''
      for (let i = 0; i < 12; i += 1) {
        const tx = 50 + (r() - 0.5) * 100
        const ty = 2 + r() * 40
        stems += `<path d="M50 70Q${f(50 + (tx - 50) * 0.15)} ${f((70 + ty) / 2)} ${f(tx)} ${f(ty + 3)}" stroke="#9b7a52" stroke-width="0.6" fill="none"/>`
        for (let j = 0; j < 9; j += 1) {
          blooms += `<circle cx="${f(tx + (r() - 0.5) * 12)}" cy="${f(ty + (r() - 0.5) * 9)}" r="${f(0.8 + r() * 1.3)}" fill="${bloom}" opacity="${f(0.7 + r() * 0.3)}"/>`
        }
      }
      defs += lg(`${id}j`, [[0, c2], [0.45, c], [1, c2]], 0, 0, 1, 0)
      inner =
        `<g>${stems}</g><g>${blooms}</g>` +
        `<path d="M44 66H56V70C56 73 66 77 66 87C66 95 60 100 50 100C40 100 34 95 34 87C34 77 44 73 44 70Z" fill="url(#${id}j)"/>`
      break
    }
    case 'books': {
      // 给了 accent 就只用 color / color2 / accent 三个颜色轮着来（暖色书架），不给是一摞蓝色书
      const covers = t.accent
        ? [c, c2, a, c2, c]
        : [t.color ?? '#2f5d8a', t.color2 ?? '#3d7bb0', '#25476b', '#4b86b8', '#1f3d5c']
      for (let i = 0; i < 5; i += 1) {
        const y = 100 - (i + 1) * 15
        const dx = (i % 2 ? -4 : 3) + (i === 4 ? 2 : 0)
        inner += `<rect x="${f(8 + dx)}" y="${f(y)}" width="84" height="13" rx="1.5" fill="${covers[i]}"/><rect x="${f(12 + dx)}" y="${f(y + 3)}" width="76" height="7" fill="#f3ead8"/>`
      }
      break
    }
    case 'pencils':
      inner =
        `<path d="M30 40H70V98H30Z" fill="url(#${id}a)"/>` +
        ['#c0392b', '#2c3e50', '#d4a017', '#1f6f8b']
          .map((col, i) => `<path d="M${36 + i * 8} 40L${34 + i * 8} 4L${32 + i * 8} 40Z" fill="${col}"/>`)
          .join('')
      break
    case 'plant':
      inner =
        `<path d="M30 70H70L64 98H36Z" fill="url(#${id}a)"/>` +
        [
          [-35, 30, 20],
          [20, 62, 18],
          [-10, 44, 24],
          [40, 70, 14],
          [-55, 22, 14]
        ]
          .map(([rot, cx, len]) => `<ellipse cx="${cx}" cy="${48 - (len as number) * 0.5}" rx="6" ry="${len}" transform="rotate(${rot} 50 70)" fill="#5f8a4a"/>`)
          .join('')
      break
    case 'camera':
      inner =
        `<g fill="${c}"><circle cx="34" cy="22" r="14"/><circle cx="62" cy="20" r="12"/><rect x="18" y="34" width="56" height="34" rx="3"/>` +
        `<path d="M74 42L96 34V68L74 60Z"/><path d="M44 68L28 100M46 68L46 100M48 68L66 100" stroke="${c}" stroke-width="3.5"/></g>` +
        `<circle cx="34" cy="22" r="6" fill="${c2}"/><circle cx="62" cy="20" r="5" fill="${c2}"/><circle cx="40" cy="51" r="9" fill="${c2}"/>`
      break
    case 'car':
      // 侧面的小汽车：车身渐变 + 两块车窗 + 两个轮子
      inner =
        `<path d="M6 70C6 60 14 56 24 54L34 38C37 33 42 31 48 31L70 31C76 31 80 34 83 39L90 52C96 54 98 60 98 68L98 76L6 76Z" fill="url(#${id}a)"/>` +
        `<path d="M38 52L45 38L60 38L60 52ZM64 52L64 38L74 38L81 52Z" fill="${a}" opacity="0.85"/>` +
        `<circle cx="26" cy="78" r="11" fill="#1e1e22"/><circle cx="26" cy="78" r="5" fill="#9aa0a8"/>` +
        `<circle cx="78" cy="78" r="11" fill="#1e1e22"/><circle cx="78" cy="78" r="5" fill="#9aa0a8"/>`
      break
    case 'plate': {
      // 斜着俯拍的一盘菜：白瓷盘（椭圆 + 一圈盘沿）上堆几团菜，accent / color2 两种颜色
      const r = rng(t.h * 100 + 11)
      let food = ''
      for (let i = 0; i < 10; i += 1) {
        const fx = 50 + (r() - 0.5) * 46
        const fy = 64 + (r() - 0.5) * 20
        food += `<ellipse cx="${f(fx)}" cy="${f(fy)}" rx="${f(7 + r() * 7)}" ry="${f(5 + r() * 5)}" fill="${i % 3 === 0 ? c2 : a}"/>`
      }
      inner = `<ellipse cx="50" cy="66" rx="49" ry="31" fill="#f6f4f0"/><ellipse cx="50" cy="66" rx="39" ry="23" fill="#e9e5de"/>${food}`
      break
    }
    case 'glass':
      // 一杯饮料：半透明杯身 + 一截有颜色的饮料（color → color2）+ 一道高光
      inner =
        `<path d="M26 6H74L68 98H32Z" fill="#ffffff" fill-opacity="0.35" stroke="#ffffff" stroke-opacity="0.85" stroke-width="1.4"/>` +
        `<path d="M28.6 24H71.4L68 98H32Z" fill="url(#${id}a)"/>` +
        `<path d="M36 28L39 90" stroke="#ffffff" stroke-opacity="0.6" stroke-width="3" stroke-linecap="round"/>`
      break
    case 'gift':
      // 礼物盒：盒身 + 盒盖（color → color2）+ 一竖丝带和顶上的蝴蝶结（accent）
      defs += lg(`${id}g`, [[0, c], [1, c2]])
      inner =
        `<rect x="12" y="44" width="76" height="54" rx="3" fill="url(#${id}a)"/>` +
        `<rect x="7" y="32" width="86" height="16" rx="3" fill="url(#${id}g)"/>` +
        `<rect x="44" y="32" width="12" height="66" fill="${a}"/>` +
        `<path d="M50 32C40 14 22 16 26 26C29 33 42 32 50 32ZM50 32C60 14 78 16 74 26C71 33 58 32 50 32Z" fill="${a}"/>`
      break
    case 'cake': {
      // 奶油蛋糕：圆柱蛋糕身（color → color2）+ 奶油顶 + 一圈奶油花 + 顶上几颗水果（accent）
      const r = rng(t.h * 100 + 13)
      let piping = ''
      for (let i = 0; i < 9; i += 1) piping += `<circle cx="${f(14 + i * 9)}" cy="${f(47 + Math.sin(i * 1.3) * 1.5)}" r="5" fill="#fffaf4"/>`
      let fruit = ''
      for (let i = 0; i < 7; i += 1) fruit += `<circle cx="${f(30 + r() * 40)}" cy="${f(31 + r() * 9)}" r="${f(4.5 + r() * 3.5)}" fill="${i % 3 === 2 ? '#f0a020' : a}"/>`
      inner =
        `<path d="M10 40V86C10 94 28 100 50 100C72 100 90 94 90 86V40Z" fill="url(#${id}a)"/>` +
        `<ellipse cx="50" cy="40" rx="40" ry="12" fill="#fffaf4"/>${piping}${fruit}`
      break
    }
    case 'box':
      defs += lg(`${id}b`, [[0, '#f5f6f8'], [1, '#c9ccd2']])
      inner =
        `<rect x="6" y="40" width="88" height="58" rx="10" fill="url(#${id}a)"/><rect x="6" y="34" width="88" height="14" rx="7" fill="url(#${id}b)"/>` +
        `<rect x="16" y="72" width="10" height="4" rx="2" fill="#30343b"/><rect x="34" y="72" width="22" height="3" rx="1.5" fill="#30343b"/>`
      break
    case 'bowl': {
      // 斜着俯拍的一大碗菜：粗陶碗（color → color2）里堆成小山的一块块红亮的菜（accent / 亮一点的高光），撒葱花、芝麻
      const r = rng(t.h * 100 + 17)
      let food = ''
      for (let i = 0; i < 54; i += 1) {
        const ang = r() * Math.PI * 2
        const d = Math.sqrt(r())
        const fx = 50 + Math.cos(ang) * d * 40
        const fy = 40 + Math.sin(ang) * d * 14 - (1 - d * d) * 9
        const rx = 4 + r() * 4
        food +=
          `<ellipse cx="${f(fx)}" cy="${f(fy)}" rx="${f(rx)}" ry="${f(rx * 0.72)}" fill="${a}"/>` +
          `<ellipse cx="${f(fx - rx * 0.25)}" cy="${f(fy - rx * 0.3)}" rx="${f(rx * 0.45)}" ry="${f(rx * 0.22)}" fill="#ffffff" opacity="0.28"/>`
      }
      let garnish = ''
      for (let i = 0; i < 22; i += 1) {
        const ang = r() * Math.PI * 2
        const d = Math.sqrt(r()) * 0.8
        const gx = 50 + Math.cos(ang) * d * 36
        const gy = 38 + Math.sin(ang) * d * 12 - (1 - d * d) * 10
        garnish += i % 3 ? `<rect x="${f(gx)}" y="${f(gy)}" width="2.6" height="1.6" rx="0.6" fill="#8cc63f"/>` : `<ellipse cx="${f(gx)}" cy="${f(gy)}" rx="1.2" ry="0.7" fill="#f4ead2"/>`
      }
      defs += lg(`${id}w`, [[0, c2], [0.5, c], [1, c2]], 0, 0, 1, 0)
      inner =
        `<path d="M1 40C1 70 22 96 38 99H62C78 96 99 70 99 40Z" fill="url(#${id}w)"/>` +
        `<ellipse cx="50" cy="40" rx="49" ry="20" fill="${c}"/><ellipse cx="50" cy="41" rx="45" ry="17" fill="#2a0d06"/>` +
        `${food}${garnish}`
      break
    }
    case 'watch':
      // 竖着放的机械表：上下两截表带（color2）、金色表壳（color）、深色表盘（accent）+ 刻度和指针
      defs += lg(`${id}g`, [[0, '#fff1c4'], [0.35, c], [1, '#6a4a14']], 0, 0, 1, 1)
      inner =
        `<path d="M33 0H67L64 28H36Z" fill="${c2}"/><path d="M36 76H64L67 100H33Z" fill="${c2}"/>` +
        [6, 13, 20, 82, 89, 96].map((y) => `<rect x="35" y="${y}" width="30" height="1.2" fill="${c}" opacity="0.55"/>`).join('') +
        `<rect x="79" y="47" width="7" height="10" rx="2" fill="url(#${id}g)"/>` +
        `<circle cx="50" cy="52" r="31" fill="url(#${id}g)"/><circle cx="50" cy="52" r="26" fill="${a}"/>` +
        Array.from({ length: 12 }, (_, i) => {
          const ang = (i / 12) * Math.PI * 2
          const big = i % 3 === 0
          return `<rect x="${f(50 + Math.sin(ang) * 21 - 1)}" y="${f(52 - Math.cos(ang) * 21 - (big ? 2.5 : 1.5))}" width="2" height="${big ? 5 : 3}" fill="${c}" transform="rotate(${i * 30} ${f(50 + Math.sin(ang) * 21)} ${f(52 - Math.cos(ang) * 21)})"/>`
        }).join('') +
        `<path d="M50 52L50 34M50 52L63 58" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/><circle cx="50" cy="52" r="2.4" fill="${c}"/>`
      break
    case 'teddy':
      // 坐着的小熊玩偶：圆脑袋 + 两只耳朵 + 圆肚子，浅色口鼻（accent）
      defs += rg(`${id}f`, [[0, c], [1, c2]], 0.45, 0.4, 0.7)
      inner =
        `<ellipse cx="22" cy="90" rx="13" ry="9" fill="url(#${id}f)"/><ellipse cx="78" cy="90" rx="13" ry="9" fill="url(#${id}f)"/>` +
        `<ellipse cx="50" cy="72" rx="29" ry="25" fill="url(#${id}f)"/><ellipse cx="50" cy="76" rx="15" ry="14" fill="${a}" opacity="0.6"/>` +
        `<ellipse cx="22" cy="66" rx="9" ry="15" transform="rotate(25 22 66)" fill="url(#${id}f)"/><ellipse cx="78" cy="66" rx="9" ry="15" transform="rotate(-25 78 66)" fill="url(#${id}f)"/>` +
        `<circle cx="30" cy="16" r="9" fill="url(#${id}f)"/><circle cx="70" cy="16" r="9" fill="url(#${id}f)"/>` +
        `<circle cx="30" cy="16" r="4.5" fill="${a}"/><circle cx="70" cy="16" r="4.5" fill="${a}"/>` +
        `<circle cx="50" cy="34" r="23" fill="url(#${id}f)"/><ellipse cx="50" cy="42" rx="10" ry="7.5" fill="${a}"/>` +
        `<ellipse cx="50" cy="39" rx="3.4" ry="2.4" fill="#2a1a10"/><circle cx="41" cy="30" r="2.2" fill="#1a100a"/><circle cx="59" cy="30" r="2.2" fill="#1a100a"/>`
      break
    case 'openBook': {
      // 摊开的书（略俯视）：左右两页往中缝弯下去，底下几层书页的厚度（color2），页面上几行字
      let lines = ''
      for (let i = 0; i < 9; i += 1) {
        const y = 38 + i * 5.5
        lines += `<path d="M8 ${f(y - 2 + i * 0.1)}Q28 ${f(y - 5)} 45 ${f(y + 1)}M55 ${f(y + 1)}Q72 ${f(y - 5)} 92 ${f(y - 2 + i * 0.1)}" stroke="#8a8072" stroke-width="0.7" fill="none" opacity="0.55"/>`
      }
      inner =
        `<path d="M50 40C38 30 18 28 0 34L2 96C20 90 38 90 50 100C62 90 80 90 98 96L100 34C82 28 62 30 50 40Z" fill="${c2}"/>` +
        `<path d="M50 34C38 24 18 22 2 28L4 90C22 84 38 84 50 94Z" fill="${c}"/>` +
        `<path d="M50 34C62 24 82 22 98 28L96 90C78 84 62 84 50 94Z" fill="${c}"/>` +
        `<path d="M50 34V94" stroke="${c2}" stroke-width="1.2"/>${lines}`
      break
    }
    case 'pavilion':
      // 飞檐楼阁：两层翘角屋顶（color）、木身和柱子（color2）、窗里透出的暖光（accent）、底下台基
      inner =
        `<path d="M50 0V14" stroke="${c}" stroke-width="1.6"/>` +
        `<path d="M8 32Q26 30 36 14H64Q74 30 92 32Q80 33 50 33Q20 33 8 32Z" fill="${c}"/>` +
        `<rect x="32" y="33" width="36" height="16" fill="${c2}"/><rect x="38" y="36" width="8" height="10" fill="${a}" opacity="0.9"/><rect x="54" y="36" width="8" height="10" fill="${a}" opacity="0.9"/>` +
        `<path d="M0 58Q20 56 30 48H70Q80 56 100 58Q84 60 50 60Q16 60 0 58Z" fill="${c}"/>` +
        [22, 38, 62, 78].map((x) => `<rect x="${x - 2}" y="60" width="4" height="30" fill="${c2}"/>`).join('') +
        `<rect x="26" y="66" width="48" height="20" fill="${a}" opacity="0.55"/>` +
        `<rect x="10" y="90" width="80" height="10" fill="${c2}"/><rect x="4" y="96" width="92" height="4" fill="${c}"/>`
      break
    case 'stemVase': {
      // 哑光陶瓶（color → color2）插一枝光秃秃的细枝，枝头几颗小芽（accent 是枝条的颜色）
      const r = rng(t.h * 100 + 19)
      let twigs = ''
      const tips: Array<[number, number]> = []
      for (let i = 0; i < 7; i += 1) {
        const tx = 50 + (r() - 0.5) * 90
        const ty = 2 + r() * 34
        const mx = 50 + (tx - 50) * 0.35 + (r() - 0.5) * 8
        twigs += `<path d="M50 62Q${f(mx)} ${f((62 + ty) / 2)} ${f(tx)} ${f(ty)}" stroke="${a}" stroke-width="${f(1.4 - i * 0.1)}" fill="none" stroke-linecap="round"/>`
        tips.push([tx, ty], [mx + (tx - mx) * 0.6, (62 + ty) / 2 - 4])
      }
      const buds = tips.map(([x, y]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(0.9 + r() * 0.8)}" fill="${a}"/>`).join('')
      defs += lg(`${id}v`, [[0, c2], [0.4, c], [1, c2]], 0, 0, 1, 0)
      inner = `${twigs}${buds}<path d="M44 58H56V64C56 68 72 72 72 86C72 95 63 100 50 100C37 100 28 95 28 86C28 72 44 68 44 64Z" fill="url(#${id}v)"/>`
      break
    }
    case 'phone':
      // 竖着放的手机（背面）：机身（color → color2 金属渐变）、左上三摄镜头模组、侧边按键、一道高光（accent 是镜头圈）
      defs += lg(`${id}p`, [[0, c], [0.5, c2], [1, c]], 0, 0, 1, 1)
      inner =
        `<rect x="22" y="1" width="56" height="99" rx="9" fill="url(#${id}p)"/>` +
        `<rect x="22.8" y="1.8" width="54.4" height="97.4" rx="8.4" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="0.8"/>` +
        `<rect x="77.5" y="22" width="1.8" height="10" rx="0.9" fill="${c2}"/><rect x="77.5" y="36" width="1.8" height="16" rx="0.9" fill="${c2}"/>` +
        `<rect x="27" y="6" width="25" height="27" rx="7" fill="#000000" fill-opacity="0.22"/>` +
        [[34, 13], [45, 13], [34, 26]]
          .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.8" fill="${a}"/><circle cx="${x}" cy="${y}" r="3.2" fill="#0c0c10"/><circle cx="${(x ?? 0) - 1}" cy="${(y ?? 0) - 1}" r="0.9" fill="#ffffff" opacity="0.6"/>`)
          .join('') +
        `<circle cx="45" cy="26" r="1.8" fill="#f6e6b0"/>` +
        `<g clip-path="url(#${id}c)"><path d="M62 4L36 99" stroke="#ffffff" stroke-opacity="0.12" stroke-width="10"/></g>`
      defs += `<clipPath id="${id}c"><rect x="22" y="1" width="56" height="99" rx="9"/></clipPath>`
      break
    case 'tent':
      // 人字帐篷：帐身（color → color2）、背光的一面压暗、门帘里透出暖光（accent），两根拉绳
      inner =
        `<path d="M50 4L0 100M50 4L100 100" stroke="${c2}" stroke-width="0.8" opacity="0.7"/>` +
        `<path d="M50 6L94 100H6Z" fill="url(#${id}a)"/>` +
        `<path d="M50 6L94 100H62Z" fill="#000000" opacity="0.22"/>` +
        `<path d="M50 38L66 100H34Z" fill="${a}"/>` +
        `<path d="M50 38L58 100H50Z" fill="#ffffff" opacity="0.25"/>` +
        `<path d="M50 6V38" stroke="${c2}" stroke-width="1.4"/>`
      break
    case 'campfire': {
      // 篝火：两根交叉的木头、外焰（color）内焰（accent）、地上一圈暖光
      defs += rg(`${id}g`, [[0, 'rgba(255,170,60,0.7)'], [1, 'rgba(255,170,60,0)']])
      inner =
        `<ellipse cx="50" cy="90" rx="50" ry="14" fill="url(#${id}g)"/>` +
        `<rect x="12" y="82" width="76" height="9" rx="4.5" fill="${c2}" transform="rotate(-14 50 86)"/>` +
        `<rect x="12" y="82" width="76" height="9" rx="4.5" fill="${c2}" transform="rotate(14 50 86)"/>` +
        `<path d="M50 14C64 36 76 50 72 68C70 80 62 88 50 88C38 88 30 80 28 68C24 52 40 42 42 26C46 34 48 38 50 14Z" fill="${c}"/>` +
        `<path d="M50 42C58 54 63 62 61 72C59 81 55 86 50 86C45 86 41 81 39 72C37 62 45 56 50 42Z" fill="${a}"/>`
      break
    }
    case 'palm': {
      // 椰子树：往右弯的树干（color2，一节节的纹）、顶上一丛椰叶（color）、两颗椰子
      const top: [number, number] = [64, 18]
      const leaf = (deg: number, len: number): string => {
        const r0 = (deg * Math.PI) / 180
        const tx = top[0] + Math.cos(r0) * len
        const ty = top[1] + Math.sin(r0) * len
        const mx = top[0] + Math.cos(r0) * len * 0.5
        const my = top[1] + Math.sin(r0) * len * 0.5 - len * 0.18
        const w = len * 0.16
        return `<path d="M${top[0]} ${top[1]}Q${f(mx - Math.sin(r0) * w)} ${f(my + Math.cos(r0) * w)} ${f(tx)} ${f(ty)}Q${f(mx + Math.sin(r0) * w)} ${f(my - Math.cos(r0) * w)} ${top[0]} ${top[1]}Z" fill="${c}"/>`
      }
      let rings = ''
      for (let i = 1; i < 9; i += 1) rings += `<path d="M${f(46 + i * 1.6)} ${f(100 - i * 10)}h7" stroke="#000000" stroke-opacity="0.18" stroke-width="1"/>`
      inner =
        `<path d="M46 100C44 70 50 40 62 18L67 20C57 44 54 70 56 100Z" fill="${c2}"/>${rings}` +
        [-170, -135, -100, -60, -25, 10, 40, 160].map((d, i) => leaf(d, i % 2 ? 34 : 40)).join('') +
        `<circle cx="61" cy="23" r="3.6" fill="${a}"/><circle cx="67" cy="24" r="3.4" fill="${a}"/>`
      break
    }
    case 'cat':
      // 坐着的猫：一笔连起来的头和身子（两只尖耳朵），尾巴绕到前面，两只眼睛（accent）
      inner =
        `<path d="M30 100C24 80 28 60 38 52L36 40C34 30 36 20 38 12L48 26H56L66 12C68 20 70 30 68 40L66 52C76 60 80 80 74 100Z" fill="url(#${id}a)"/>` +
        `<path d="M72 98C90 96 98 84 92 70" stroke="${c2}" stroke-width="7" fill="none" stroke-linecap="round"/>` +
        `<ellipse cx="45" cy="38" rx="2.6" ry="3.4" fill="${a}"/><ellipse cx="59" cy="38" rx="2.6" ry="3.4" fill="${a}"/>` +
        `<path d="M50 44L52 46L54 44Z" fill="#e88a9a"/>` +
        `<path d="M40 46H30M40 48L31 51M64 46H74M64 48L73 51" stroke="#ffffff" stroke-opacity="0.6" stroke-width="0.6"/>`
      break
    case 'dog':
      // 坐着的狗（柴犬）：竖耳朵的头、浅色口鼻（accent）、黑鼻头、卷起来的尾巴
      inner =
        `<path d="M74 86C92 82 94 64 82 60" stroke="${c}" stroke-width="7" fill="none" stroke-linecap="round"/>` +
        `<path d="M26 100C22 80 28 62 40 56H64C76 62 82 80 78 100Z" fill="url(#${id}a)"/>` +
        `<ellipse cx="52" cy="80" rx="12" ry="16" fill="${a}" opacity="0.8"/>` +
        `<path d="M32 36L34 12L48 26H56L70 12L72 36C74 48 66 60 52 60C38 60 30 48 32 36Z" fill="url(#${id}a)"/>` +
        `<ellipse cx="52" cy="48" rx="11" ry="8" fill="${a}"/>` +
        `<ellipse cx="52" cy="44" rx="3.4" ry="2.4" fill="#1a1a1a"/>` +
        `<circle cx="43" cy="36" r="2.2" fill="#1a1a1a"/><circle cx="61" cy="36" r="2.2" fill="#1a1a1a"/>`
      break
    case 'carton':
      // 纸箱：箱身（color → color2）、两片翻开的盖子、一道胶带（accent）、一张白标签
      inner =
        `<path d="M8 40L2 26H46L50 40Z" fill="${c2}"/><path d="M92 40L98 26H54L50 40Z" fill="${c2}"/>` +
        `<rect x="8" y="40" width="84" height="60" fill="url(#${id}a)"/>` +
        `<rect x="8" y="40" width="84" height="5" fill="#000000" opacity="0.12"/>` +
        `<rect x="44" y="40" width="12" height="60" fill="${a}" opacity="0.75"/>` +
        `<rect x="16" y="62" width="22" height="14" fill="#ffffff" opacity="0.85"/>` +
        `<path d="M19 67H34M19 71H30" stroke="#8a7a6a" stroke-width="1"/>`
      break
    case 'monitor':
      // 显示器：黑色边框（color）、屏幕（accent → 深一点）、支架和底座（color2）
      defs += lg(`${id}s`, [[0, a], [1, '#1a2a4a']], 0, 0, 1, 1)
      inner =
        `<rect x="2" y="4" width="96" height="62" rx="3" fill="${c}"/>` +
        `<rect x="5" y="7" width="90" height="54" rx="1.2" fill="url(#${id}s)"/>` +
        `<rect x="10" y="12" width="30" height="20" rx="1" fill="#ffffff" opacity="0.25"/>` +
        `<rect x="44" y="12" width="46" height="4" rx="1" fill="#ffffff" opacity="0.25"/>` +
        `<rect x="44" y="20" width="36" height="3" rx="1" fill="#ffffff" opacity="0.18"/>` +
        `<rect x="45" y="66" width="10" height="24" fill="${c2}"/><rect x="28" y="90" width="44" height="7" rx="3.5" fill="${c2}"/>`
      break
    // —— 美妆单品：都是立着放的正面（画在 100 × 100 里、底边贴 y = 100），h 按单品自己的高算 ——
    case 'lipstick':
      // 旋出来的口红：斜切的膏体（accent）、金属管（color → color2 横向反光）、深色底座
      defs += lg(`${id}m`, [[0, c2], [0.45, c], [1, c2]], 0, 0, 1, 0)
      inner =
        `<path d="M39 46V28C39 24 41 22 44 20L61 10V46Z" fill="${a}"/>` +
        `<path d="M43 44V28L49 24V44Z" fill="#ffffff" opacity="0.22"/>` +
        `<rect x="36" y="44" width="28" height="22" rx="1.5" fill="url(#${id}m)"/>` +
        `<rect x="34" y="64" width="32" height="36" rx="2" fill="#1e1b1e"/><rect x="34" y="64" width="32" height="3" fill="url(#${id}m)"/>` +
        `<path d="M38 70V96" stroke="#ffffff" stroke-opacity="0.18" stroke-width="2.4" stroke-linecap="round"/>`
      break
    case 'tube':
      // 立着的软管（洗面奶 / 防晒）：封口压扁的一头在上、管身（color → color2）、一道标签色带（accent）、底下的盖子
      inner =
        `<path d="M30 8H70L66 82H34Z" fill="url(#${id}a)"/>` +
        `<rect x="29" y="3" width="42" height="7" rx="1" fill="${c2}"/>` +
        [32, 38, 44, 50, 56, 62, 68].map((x) => `<path d="M${x} 4V9" stroke="#000000" stroke-opacity="0.12" stroke-width="0.8"/>`).join('') +
        `<path d="M31.6 36H68.4L67.6 52H32.4Z" fill="${a}"/>` +
        `<path d="M36 14L38 76" stroke="#ffffff" stroke-opacity="0.35" stroke-width="2.6" stroke-linecap="round"/>` +
        `<rect x="35" y="80" width="30" height="20" rx="3" fill="${c2}"/>`
      break
    case 'pump':
      // 按压瓶（乳液 / 身体乳）：按压头往右伸出出口、瓶颈、圆角瓶身（color → color2）、一大块标签（accent）
      inner =
        `<rect x="40" y="4" width="20" height="9" rx="2" fill="${c2}"/><rect x="56" y="5.5" width="18" height="4.5" rx="2.2" fill="${c2}"/>` +
        `<rect x="46.5" y="12" width="7" height="12" fill="${c2}"/><rect x="41" y="22" width="18" height="10" rx="2" fill="${c2}"/>` +
        `<rect x="27" y="30" width="46" height="70" rx="9" fill="url(#${id}a)"/>` +
        `<rect x="31" y="50" width="38" height="32" rx="2" fill="${a}" opacity="0.92"/>` +
        `<path d="M36 58H64M39 64H61M42 70H58" stroke="#ffffff" stroke-opacity="0.75" stroke-width="1.2"/>` +
        `<path d="M32 40V92" stroke="#ffffff" stroke-opacity="0.35" stroke-width="3" stroke-linecap="round"/>`
      break
    case 'dropper':
      // 精华滴管瓶：橡胶头（accent）、金色瓶颈、玻璃瓶身（color → color2）、白标签上几行字
      defs += lg(`${id}d`, [[0, '#b08440'], [0.45, '#f6e2a8'], [1, '#9a7034']], 0, 0, 1, 0)
      inner =
        `<rect x="43" y="0" width="14" height="24" rx="7" fill="${a}"/>` +
        `<rect x="39" y="20" width="22" height="17" rx="1.5" fill="url(#${id}d)"/>` +
        `<path d="M38 36H62V40C62 42 72 44 72 50V96C72 98.5 70 100 67 100H33C30 100 28 98.5 28 96V50C28 44 38 42 38 40Z" fill="url(#${id}a)"/>` +
        `<rect x="33" y="58" width="34" height="28" fill="#ffffff" opacity="0.88"/>` +
        `<path d="M38 65H62M41 71H59M43 77H57" stroke="${c2}" stroke-width="1.1"/>` +
        `<path d="M33 50V92" stroke="#ffffff" stroke-opacity="0.45" stroke-width="2.4" stroke-linecap="round"/>`
      break
    case 'palette': {
      // 眼影盘（俯视）：盒身（color → color2）、一圈内框、3 × 3 的色块（accent 是中间那格，其余一组裸色）
      const shades = ['#f2e0d4', '#dcae98', '#b47c68', '#e8c6b2', a, '#8c4c42', '#caa08c', '#6c3c36', '#3a2c2c']
      let pans = ''
      shades.forEach((col, i) => {
        const x = 11 + (i % 3) * 27
        const y = 24 + Math.floor(i / 3) * 24
        pans += `<rect x="${x}" y="${y}" width="24" height="21" rx="3" fill="${col}"/><rect x="${x + 3}" y="${y + 3}" width="9" height="4" rx="2" fill="#ffffff" opacity="0.25"/>`
      })
      inner = `<rect x="2" y="16" width="96" height="84" rx="6" fill="url(#${id}a)"/><rect x="7" y="20.5" width="86" height="75" rx="3" fill="${c2}" opacity="0.6"/>${pans}`
      break
    }
    case 'compact':
      // 气垫 / 粉饼（略俯视）：圆盒的厚度（color2）、盒面（color → color2）、里面一块粉（accent）、一道镜面高光
      inner =
        `<ellipse cx="50" cy="73" rx="48" ry="27" fill="${c2}"/>` +
        `<ellipse cx="50" cy="66" rx="48" ry="27" fill="url(#${id}a)"/>` +
        `<ellipse cx="50" cy="66" rx="38" ry="20" fill="${a}"/>` +
        `<ellipse cx="38" cy="58" rx="16" ry="5" fill="#ffffff" opacity="0.32"/>`
      break
    case 'mascara':
      // 睫毛膏：细长的盖子（color → color2）、一圈金属环、瓶身（color2）
      inner =
        `<rect x="43" y="2" width="14" height="44" rx="6" fill="url(#${id}a)"/>` +
        `<rect x="42.5" y="44" width="15" height="4" fill="#d8c49a"/>` +
        `<rect x="42" y="48" width="16" height="52" rx="3" fill="${c2}"/>` +
        `<path d="M46.5 8V40M46.5 54V94" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1.6" stroke-linecap="round"/>`
      break
    case 'perfume':
      // 香水瓶：方盖（color2）、金色瓶颈、方形玻璃瓶身（color 半透明）里一截香水（accent）、一道高光
      inner =
        `<rect x="37" y="4" width="26" height="22" rx="2" fill="${c2}"/><rect x="44" y="25" width="12" height="11" fill="#d8b878"/>` +
        `<rect x="17" y="35" width="66" height="65" rx="8" fill="${c}" fill-opacity="0.6" stroke="#ffffff" stroke-opacity="0.75" stroke-width="1.2"/>` +
        `<rect x="22" y="48" width="56" height="47" rx="5" fill="${a}" opacity="0.85"/>` +
        `<path d="M26 44V92" stroke="#ffffff" stroke-opacity="0.5" stroke-width="3" stroke-linecap="round"/>`
      break
    case 'creamJar':
      // 面霜罐：矮胖的罐身（color → color2）+ 盖子（accent），盖顶一圈高光
      inner =
        `<path d="M8 58H92V90C92 96 84 100 74 100H26C16 100 8 96 8 90Z" fill="url(#${id}a)"/>` +
        `<rect x="6" y="34" width="88" height="27" rx="6" fill="${a}"/><ellipse cx="50" cy="35" rx="44" ry="6" fill="${a}"/>` +
        `<ellipse cx="50" cy="34" rx="40" ry="4" fill="#ffffff" opacity="0.28"/>` +
        `<path d="M14 64V90" stroke="#ffffff" stroke-opacity="0.35" stroke-width="3" stroke-linecap="round"/>`
      break
    // —— 穿搭单品 ——
    case 'sneaker':
      // 侧面的运动鞋（鞋头朝右）：鞋面（color → color2）、鞋底（accent）、鞋带、一道侧边条
      inner =
        `<path d="M4 88C4 72 8 58 12 52C18 54 26 56 32 54L40 46C50 58 62 66 76 72C88 76 97 80 98 88V90H4Z" fill="url(#${id}a)"/>` +
        `<path d="M2 86H98V94C98 98 95 100 90 100H8C4 100 2 98 2 94Z" fill="${a}"/>` +
        `<path d="M40 46L47 53M45.5 51L53 58M51.5 56L59 62" stroke="${c2}" stroke-width="2" stroke-linecap="round"/>` +
        `<path d="M22 76C40 68 62 72 84 82" stroke="${c2}" stroke-width="3" fill="none"/>`
      break
    case 'handbag':
      // 手提包：提手（color2）、梯形包身（color → color2）、翻盖压暗 + 金扣（accent）
      inner =
        `<path d="M30 42C30 16 70 16 70 42" stroke="${c2}" stroke-width="5" fill="none"/>` +
        `<path d="M10 40H90L96 100H4Z" fill="url(#${id}a)"/>` +
        `<path d="M10 40H90L87 64H13Z" fill="#000000" opacity="0.14"/>` +
        `<rect x="44" y="58" width="12" height="9" rx="2" fill="${a}"/>`
      break
    case 'controller':
      // 游戏手柄：机身（color → color2）、十字键和四个按键（accent）、两个摇杆
      inner =
        `<path d="M22 40H78C92 40 100 60 98 84C97 96 88 100 80 94L68 80H32L20 94C12 100 3 96 2 84C0 60 8 40 22 40Z" fill="url(#${id}a)"/>` +
        `<path d="M20 56H26V50H32V56H38V62H32V68H26V62H20Z" fill="${a}"/>` +
        [[72, 50], [80, 58], [64, 58], [72, 66]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4" fill="${a}"/>`).join('') +
        `<circle cx="38" cy="75" r="6" fill="${c2}"/><circle cx="62" cy="75" r="6" fill="${c2}"/>`
      break
    case 'tee':
      // 平铺的 T 恤：衣身（color → color2）、领口一圈（accent）
      inner =
        `<path d="M34 8L6 22L14 44L26 40V100H74V40L86 44L94 22L66 8C62 16 38 16 34 8Z" fill="url(#${id}a)"/>` +
        `<path d="M34 8C38 16 62 16 66 8" stroke="${a}" stroke-width="3" fill="none"/>`
      break
    case 'jeans':
      // 平铺的牛仔裤：裤身（color → color2）、腰头（color2）、虚线缝线（accent）
      inner =
        `<path d="M24 0H76L80 100H56L50 30L44 100H20Z" fill="url(#${id}a)"/>` +
        `<rect x="24" y="0" width="52" height="8" fill="${c2}"/>` +
        `<path d="M50 8V30M30 12C34 20 40 22 46 20M70 12C66 20 60 22 54 20M22 50H44M56 50H78" stroke="${a}" stroke-width="1" fill="none" stroke-dasharray="2 1.5"/>`
      break
    case 'headphones':
      // 头戴耳机：头梁（color）、两个耳罩（color2）、耳罩上的圆标（accent）
      inner =
        `<path d="M14 70C14 26 30 6 50 6C70 6 86 26 86 70" stroke="${c}" stroke-width="8" fill="none"/>` +
        `<rect x="4" y="56" width="22" height="40" rx="10" fill="${c2}"/><rect x="74" y="56" width="22" height="40" rx="10" fill="${c2}"/>` +
        `<circle cx="15" cy="76" r="5" fill="${a}"/><circle cx="85" cy="76" r="5" fill="${a}"/>`
      break
  }
  return { defs, body: `<g transform="${transform}">${inner}</g>` }
}

// ---------------------------------------------------------------------------
// 场景
// ---------------------------------------------------------------------------

export type Bokeh = {
  colors: string[]
  n: number
  seed: number
  /** 半径范围（画面宽的比例） */
  r?: [number, number]
  x?: [number, number]
  y?: [number, number]
  /** 模糊（像素） */
  blur?: number
  opacity?: number
}

/** 一簇簇五瓣小花（樱花、桃花） */
export type Blossoms = {
  n: number
  seed: number
  x?: [number, number]
  y?: [number, number]
  /** 花的半径（画面宽的比例） */
  r?: [number, number]
  colors?: string[]
  /** 花心 */
  core?: string
  /** 花心半径（花半径的比例，默认 0.17） */
  coreR?: number
  /** 花瓣数（默认 5 = 樱花；十几瓣的细瓣 = 雏菊） */
  petals?: number
  /** 花瓣宽（花半径的比例，默认 0.38） */
  petalW?: number
  /** 模糊（像素）：景深外的花糊一点 */
  blur?: number
  opacity?: number
  /** 画在人物前面（前景的花枝） */
  front?: boolean
}

/** 光轨：一束斜着的亮线（动感背景） */
export type Streaks = {
  n: number
  seed: number
  colors: string[]
  /** 方向（度）：0 = 往右，负数往右上 */
  angle: number
  /** 长度范围（画面宽的比例） */
  len: [number, number]
  /** 粗细范围（画面宽的比例） */
  w?: [number, number]
  x?: [number, number]
  y?: [number, number]
  /** 发光（像素） */
  glow?: number
}

/**
 * 地平线上一排楼的剪影：y = 楼脚、h = 最高的楼多高（画面比例）。
 * lit = 亮着的窗户颜色（夜景），litRate = 亮着的比例（默认 0.3）
 */
export type Skyline = { y: number; h: number; color: string; seed?: number; x?: [number, number]; lit?: string[]; litRate?: number }

/** 树影：一枝枝带叶子的细枝（窗外的树投在墙上、桌上），整组糊开。size = 一枝多长（画面宽的比例） */
export type Foliage = {
  n: number
  seed: number
  color: string
  x?: [number, number]
  y?: [number, number]
  size?: number
  /** 枝条大致的朝向（度）：0 = 往右，90 = 往下 */
  angle?: number
  blur?: number
  opacity?: number
}

/** 一排树干（树林）：远的细、淡、糊，近的粗；从画面顶上长到 y（树根，画面比例）。crown = 树冠的颜色（顶上一团团糊开的叶子） */
export type Trees = {
  n: number
  seed: number
  color: string
  /** 树干粗细范围（画面宽的比例） */
  w: [number, number]
  x?: [number, number]
  y: number
  blur?: number
  crown?: string
  opacity?: number
}

/** 一条往远处收窄的小路：近处（画面底边）中心 x、宽 w，远处（y）中心 x2、宽 w2，都是画面比例 */
export type Road = { x: number; w: number; y: number; x2?: number; w2: number; color: string; color2?: string }

/** 一根枝条：顺着这几个点（画面比例）画一笔，w = 粗细（画面宽的比例） */
export type Branch = { points: Array<[number, number]>; w: number; color: string }

/** 雨丝：一根根斜着的细线（画在最前面） */
export type Rain = {
  n: number
  seed: number
  color: string
  /** 方向（度）：90 = 竖直往下，大于 90 往左斜 */
  angle?: number
  /** 长度范围（画面高的比例） */
  len?: [number, number]
  /** 粗细（画面宽的比例） */
  w?: number
}

export type Scene = {
  /** 天空 / 墙面：从上到下的几个颜色；空数组 = 透明底（抠图人像的占位） */
  sky: string[]
  /** 天空渐变方向：v 竖（默认）/ h 横 / d 斜（左上 → 右下） */
  dir?: 'v' | 'h' | 'd'
  /** 柔光团（窗光、背景光、天边的一抹霞光）：r 按画面宽算，sy = 竖向压扁（0.2 = 一道横着的光带） */
  glow?: Array<{ x: number; y: number; r: number; color: string; sy?: number }>
  sun?: { x: number; y: number; r: number; color: string; halo?: string }
  clouds?: { color: string; y: number; n?: number; seed?: number; opacity?: number; spread?: number }
  /** 一层层远山：y = 山脚（画面比例），amp = 起伏；jag 大 = 嶙峋（折线），小 = 平缓（圆滑）；haze = 山脚的一层雾 */
  mountains?: Array<{ y: number; amp: number; color: string; color2?: string; seed: number; jag?: number; n?: number; haze?: string; dip?: [number, number] }>
  /** 近处的山头 / 礁石（人坐在上面）：顶点 (x, y)，w = 山顶那一段的宽（画面宽的比例） */
  hills?: Array<{ x: number; y: number; w: number; color: string; color2?: string; seed?: number; drop?: number }>
  water?: { y: number; top: string; bottom: string; shine?: string; sunX?: number }
  ground?: { y: number; top: string; bottom: string }
  /** 光斑 / 虚化的花叶：一组或几组 */
  bokeh?: Bokeh | Bokeh[]
  /** 窗光斜条 */
  rays?: { color: string; n?: number; seed?: number; angle?: number }
  branches?: Branch[]
  blossoms?: Blossoms | Blossoms[]
  streaks?: Streaks | Streaks[]
  skyline?: Skyline | Skyline[]
  foliage?: Foliage | Foliage[]
  road?: Road
  trees?: Trees | Trees[]
  figures?: Figure[]
  things?: Thing[]
  rain?: Rain
  /** 四角压暗 0..1 */
  vignette?: number
}

function blossomsXml(fl: Blossoms, id: string, W: number, H: number): { defs: string; body: string } {
  const r = rng(fl.seed)
  const [x0, x1] = fl.x ?? [0, 1]
  const [y0, y1] = fl.y ?? [0, 1]
  const [r0, r1] = fl.r ?? [0.02, 0.04]
  const colors = fl.colors ?? ['#f7c9d4', '#f2b4c4', '#fbe1e7']
  const core = fl.core ?? '#e3879d'
  // 一朵花（半径 10）定义一次，每朵用 <use> 摆位置、转角度、缩放、换颜色：几十朵花的插画也只有几 KB
  const n = Math.max(3, Math.round(fl.petals ?? 5))
  const pw = (fl.petalW ?? 0.38) * 10
  let petals = ''
  for (let k = 0; k < n; k += 1) petals += `<ellipse cx="0" cy="-5.2" rx="${f(pw)}" ry="5.4" transform="rotate(${f((k * 360) / n)})"/>`
  const defs = `<g id="${id}f">${petals}<circle r="${f((fl.coreR ?? 0.17) * 10)}" fill="${core}"/></g>${fl.blur ? blur(id, fl.blur) : ''}`
  const items: string[] = []
  for (let i = 0; i < fl.n; i += 1) {
    const cx = (x0 + (x1 - x0) * r()) * W
    const cy = (y0 + (y1 - y0) * r()) * H
    const rr = (r0 + (r1 - r0) * r()) * W
    const col = colors[Math.floor(r() * colors.length)] ?? colors[0]
    const rot = r() * 72
    const op = (fl.opacity ?? 0.95) * (0.65 + 0.35 * r())
    items.push(`<use href="#${id}f" transform="translate(${f(cx)} ${f(cy)}) rotate(${f(rot)}) scale(${Math.round(rr * 10) / 100})" fill="${col}" opacity="${f(op)}"/>`)
  }
  return { defs, body: `<g${fl.blur ? ` filter="url(#${id})"` : ''}>${items.join('')}</g>` }
}

/** 一张场景占位图（data URL）。W × H 是插画的像素尺寸（比例要和换图格一致） */
export function scene(s: Scene, W = 1080, H = 1920): string {
  figSeq = 0
  const defs: string[] = []
  const body: string[] = []
  const dir = s.dir ?? 'v'
  // sky 给空数组 = 透明底（抠好图的人像占位：放在设计好的底色 / 大字上面）
  if (s.sky.length) {
    defs.push(lg('sky', evenStops(s.sky), 0, 0, dir === 'h' ? 1 : dir === 'd' ? 1 : 0, dir === 'h' ? 0 : 1))
    body.push(`<rect width="${W}" height="${H}" fill="url(#sky)"/>`)
  }
  for (const [i, g] of (s.glow ?? []).entries()) {
    defs.push(rg(`gl${i}`, [[0, g.color], [1, 'rgba(255,255,255,0)']]))
    body.push(`<ellipse cx="${f(g.x * W)}" cy="${f(g.y * H)}" rx="${f(g.r * W)}" ry="${f(g.r * W * (g.sy ?? 1))}" fill="url(#gl${i})"/>`)
  }
  if (s.rays) {
    const r = rng(s.rays.seed ?? 5)
    defs.push(blur('rayb', W * 0.012))
    const n = s.rays.n ?? 4
    const ang = s.rays.angle ?? 28
    const items: string[] = []
    for (let i = 0; i < n; i += 1) {
      const x = W * (0.1 + (i / n) * 0.9 + r() * 0.05)
      const w = W * (0.04 + r() * 0.06)
      items.push(`<rect x="${f(x)}" y="${f(-H * 0.2)}" width="${f(w)}" height="${f(H * 1.4)}" transform="rotate(${ang} ${f(x)} 0)"/>`)
    }
    body.push(`<g fill="${s.rays.color}" filter="url(#rayb)">${items.join('')}</g>`)
  }
  const foliages = s.foliage ? (Array.isArray(s.foliage) ? s.foliage : [s.foliage]) : []
  for (const [fi, fo] of foliages.entries()) {
    // 树影：每枝一笔弯弯的细枝，两边交替长叶子（梭形），整组糊开
    const r = rng(fo.seed)
    const [x0, x1] = fo.x ?? [0, 1]
    const [y0, y1] = fo.y ?? [0, 1]
    const L = (fo.size ?? 0.35) * W
    let d = ''
    let stems = ''
    for (let i = 0; i < fo.n; i += 1) {
      const sx = (x0 + (x1 - x0) * r()) * W
      const sy = (y0 + (y1 - y0) * r()) * H
      const ang = (((fo.angle ?? 120) + (r() - 0.5) * 70) * Math.PI) / 180
      const bend = (r() - 0.5) * 0.8
      const ex = sx + Math.cos(ang) * L
      const ey = sy + Math.sin(ang) * L
      const cx = (sx + ex) / 2 - Math.sin(ang) * L * bend * 0.3
      const cy = (sy + ey) / 2 + Math.cos(ang) * L * bend * 0.3
      stems += `M${f(sx)} ${f(sy)}Q${f(cx)} ${f(cy)} ${f(ex)} ${f(ey)}`
      const leaves = 6 + Math.floor(r() * 5)
      for (let k = 1; k <= leaves; k += 1) {
        const t = k / (leaves + 1)
        const px = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cx + t * t * ex
        const py = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * cy + t * t * ey
        const side = k % 2 ? 1 : -1
        const la = ang + side * (0.7 + r() * 0.5)
        const ll = L * (0.16 + r() * 0.08) * (1 - t * 0.35)
        const lw = ll * 0.32
        const mx = px + Math.cos(la) * ll * 0.5
        const my = py + Math.sin(la) * ll * 0.5
        const tx = px + Math.cos(la) * ll
        const ty = py + Math.sin(la) * ll
        d +=
          `M${f(px)} ${f(py)}Q${f(mx - Math.sin(la) * lw)} ${f(my + Math.cos(la) * lw)} ${f(tx)} ${f(ty)}` +
          `Q${f(mx + Math.sin(la) * lw)} ${f(my - Math.cos(la) * lw)} ${f(px)} ${f(py)}Z`
      }
    }
    defs.push(blur(`fo${fi}`, fo.blur ?? W * 0.006))
    body.push(
      `<g filter="url(#fo${fi})" opacity="${fo.opacity ?? 1}"><path d="${stems}" fill="none" stroke="${fo.color}" stroke-width="${f(W * 0.004)}"/><path d="${d}" fill="${fo.color}"/></g>`
    )
  }
  if (s.sun) {
    const { x, y, r, color, halo } = s.sun
    if (halo) {
      defs.push(rg('halo', [[0, halo], [1, 'rgba(255,255,255,0)']]))
      body.push(`<circle cx="${f(x * W)}" cy="${f(y * H)}" r="${f(r * W * 6)}" fill="url(#halo)"/>`)
    }
    body.push(`<circle cx="${f(x * W)}" cy="${f(y * H)}" r="${f(r * W)}" fill="${color}"/>`)
  }
  if (s.clouds) {
    const c = s.clouds
    const r = rng(c.seed ?? 11)
    // 两层：底下一层大团的（糊得厉害），上面一层细长的云丝
    defs.push(blur('cl', W * 0.035), blur('cl2', W * 0.012))
    const big: string[] = []
    const wisps: string[] = []
    for (let i = 0; i < (c.n ?? 9); i += 1) {
      const cx = r() * W
      const cy = (c.y + (r() - 0.5) * (c.spread ?? 0.12)) * H
      big.push(`<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(W * (0.2 + r() * 0.25))}" ry="${f(W * (0.04 + r() * 0.05))}"/>`)
      const wx = r() * W
      const wy = (c.y + (r() - 0.5) * (c.spread ?? 0.12) * 1.3) * H
      wisps.push(
        `<ellipse cx="${f(wx)}" cy="${f(wy)}" rx="${f(W * (0.15 + r() * 0.2))}" ry="${f(W * (0.006 + r() * 0.01))}" transform="rotate(${f((r() - 0.5) * 8)} ${f(wx)} ${f(wy)})"/>`
      )
    }
    body.push(`<g fill="${c.color}" opacity="${c.opacity ?? 0.6}" filter="url(#cl)">${big.join('')}</g>`)
    body.push(`<g fill="${c.color}" opacity="${(c.opacity ?? 0.6) * 0.8}" filter="url(#cl2)">${wisps.join('')}</g>`)
  }
  for (const [i, m] of (s.mountains ?? []).entries()) {
    const r = rng(m.seed)
    const n = m.n ?? 7
    const jag = m.jag ?? 0.3
    // 几个主峰（高低不一），峰与峰之间是山谷；嶙峋的（jag ≥ 0.5）山坡上再加几个折点，平缓的用二次曲线连。
    // dip = [x, 宽]：那一段压低（给太阳留个山口）
    const peaks: Array<[number, number]> = []
    for (let k = 0; k <= n; k += 1) {
      const x = (k / n) * W * 1.3 - W * 0.15 + (r() - 0.5) * (W / n) * 0.5
      const near = m.dip ? Math.min(1, Math.abs(x / W - m.dip[0]) / m.dip[1]) : 1
      const y = (m.y - m.amp * (0.15 + 0.85 * r()) * (0.15 + 0.85 * near * near)) * H
      peaks.push([x, y])
    }
    let d = `M${f(-W * 0.2)} ${f(H)}L${f(peaks[0]?.[0] ?? 0)} ${f(peaks[0]?.[1] ?? 0)}`
    for (let k = 1; k < peaks.length; k += 1) {
      const [x0, y0] = peaks[k - 1] as [number, number]
      const [x1, y1] = peaks[k] as [number, number]
      const valley = Math.max(y0, y1) + m.amp * H * (0.15 + 0.35 * r())
      const vx = x0 + (x1 - x0) * (0.35 + 0.3 * r())
      if (jag >= 0.5) {
        for (const t of [0.35, 0.7]) d += `L${f(x0 + (vx - x0) * t)} ${f(y0 + (valley - y0) * t - 0.15 * m.amp * H * r())}`
        d += `L${f(vx)} ${f(valley)}`
        for (const t of [0.4, 0.75]) d += `L${f(vx + (x1 - vx) * t)} ${f(valley + (y1 - valley) * t - 0.12 * m.amp * H * r())}`
        d += `L${f(x1)} ${f(y1)}`
      } else {
        const sag = jag * m.amp * H * 0.2
        d += `Q${f((x0 + vx) / 2)} ${f((y0 + valley) / 2 + sag)} ${f(vx)} ${f(valley)}`
        d += `Q${f((vx + x1) / 2)} ${f((valley + y1) / 2 + sag)} ${f(x1)} ${f(y1)}`
      }
    }
    d += `L${f(W * 1.2)} ${f(H)}Z`
    defs.push(lg(`mt${i}`, [[0, m.color], [1, m.color2 ?? m.color]]))
    body.push(`<path d="${d}" fill="url(#mt${i})"/>`)
    if (m.haze) {
      // 山脚的雾：几团压扁、糊开的椭圆，别是一条齐边的灰带
      const hr = rng(m.seed + 100)
      defs.push(blur(`hzb${i}`, H * m.amp * 0.12))
      const puffs: string[] = []
      for (let k = 0; k < 6; k += 1) {
        puffs.push(
          `<ellipse cx="${f(hr() * W)}" cy="${f((m.y - m.amp * (0.05 + 0.25 * hr())) * H)}" rx="${f(W * (0.25 + 0.3 * hr()))}" ry="${f(H * m.amp * (0.2 + 0.25 * hr()))}"/>`
        )
      }
      body.push(`<g fill="${m.haze}" filter="url(#hzb${i})">${puffs.join('')}</g>`)
    }
  }
  for (const k of s.skyline ? (Array.isArray(s.skyline) ? s.skyline : [s.skyline]) : []) {
    // 一栋栋楼（宽窄、高矮随机），偶尔一根细高的塔
    const r = rng(k.seed ?? 21)
    const [x0, x1] = k.x ?? [0, 1]
    const base = k.y * H
    let d = ''
    const towers: Array<[number, number, number]> = []
    for (let x = x0 * W; x < x1 * W;) {
      const tower = r() < 0.12
      const w = tower ? W * 0.007 : W * (0.015 + r() * 0.035)
      const h = (tower ? 1.1 + r() * 0.3 : 0.2 + r() * 0.8) * k.h * H
      d += `M${f(x)} ${f(base)}V${f(base - h)}H${f(x + w)}V${f(base)}Z`
      if (!tower) towers.push([x, w, h])
      x += w + (r() < 0.3 ? W * 0.004 : 0)
    }
    body.push(`<path d="${d}" fill="${k.color}"/>`)
    if (k.lit?.length) {
      // 夜景的窗户：每栋楼一格格小窗，按 litRate 亮几格（另起一串随机数，楼的形状不变）
      const wr = rng((k.seed ?? 21) + 500)
      const cell = Math.max(3, W * 0.009)
      const byColor = k.lit.map(() => '')
      for (const [bx, bw, bh] of towers) {
        const cols = Math.floor((bw - cell * 0.6) / cell)
        const rows = Math.floor((bh - cell) / (cell * 1.3))
        for (let row = 0; row < rows; row += 1) {
          for (let col = 0; col < cols; col += 1) {
            if (wr() > (k.litRate ?? 0.3)) continue
            const ci = Math.floor(wr() * k.lit.length)
            byColor[ci] += `M${f(bx + cell * 0.6 + col * cell)} ${f(base - bh + cell + row * cell * 1.3)}h${f(cell * 0.5)}v${f(cell * 0.6)}h${f(-cell * 0.5)}Z`
          }
        }
      }
      k.lit.forEach((color, i) => {
        if (byColor[i]) body.push(`<path d="${byColor[i]}" fill="${color}"/>`)
      })
    }
  }
  if (s.water) {
    const w = s.water
    defs.push(lg('wt', [[0, w.top], [1, w.bottom]]))
    body.push(`<rect y="${f(w.y * H)}" width="${W}" height="${f(H - w.y * H)}" fill="url(#wt)"/>`)
    if (w.shine) {
      const r = rng(17)
      defs.push(blur('sh', W * 0.004))
      const cx = (w.sunX ?? 0.5) * W
      const lines: string[] = []
      for (let i = 0; i < 14; i += 1) {
        const y = w.y * H + (i + 1) * H * 0.012
        const half = W * (0.03 + 0.12 * r()) * (1 - i / 18)
        lines.push(`<rect x="${f(cx - half)}" y="${f(y)}" width="${f(half * 2)}" height="${f(H * 0.003)}" rx="2"/>`)
      }
      body.push(`<g fill="${w.shine}" filter="url(#sh)">${lines.join('')}</g>`)
    }
  }
  for (const [i, h] of (s.hills ?? []).entries()) {
    // 一座近处的山头 / 礁石 / 岸边：顶在 (x, y)，往两边坡下去，坡上几处折角
    const r = rng(h.seed ?? i + 41)
    const top = h.y * H
    const cx = h.x * W
    const half = (h.w * W) / 2
    const steps = 14
    const pts: Array<[number, number]> = []
    for (let k = 0; k <= steps; k += 1) {
      const t = k / steps
      const x = cx - half * 2.2 + half * 4.4 * t
      // 山顶那一段是平的（人坐在上面），出了山顶才往下坡
      const off = Math.max(0, Math.abs(t - 0.5) * 2 - 0.22) / 0.78
      const fall = Math.pow(off, 1.25)
      pts.push([x, top + (H - top) * (h.drop ?? 0.75) * fall + (off > 0 ? (r() - 0.5) * H * 0.02 : (r() - 0.5) * H * 0.004)])
    }
    const d = `M${f(cx - half * 2.2)} ${f(H)}${pts.map(([x, y]) => `L${f(x)} ${f(y)}`).join('')}L${f(cx + half * 2.2)} ${f(H)}Z`
    defs.push(lg(`hl${i}`, [[0, h.color], [1, h.color2 ?? h.color]]))
    body.push(`<path d="${d}" fill="url(#hl${i})"/>`)
  }
  if (s.ground) {
    defs.push(lg('gd', [[0, s.ground.top], [1, s.ground.bottom]]))
    body.push(`<rect y="${f(s.ground.y * H)}" width="${W}" height="${f(H - s.ground.y * H)}" fill="url(#gd)"/>`)
  }
  if (s.road) {
    // 往远处收窄的小路：两条边是弯弯的 S 形，近处颜色 color、远处 color2
    const rd = s.road
    const nx = rd.x * W
    const fx = (rd.x2 ?? rd.x) * W
    const top = rd.y * H
    const nw = (rd.w * W) / 2
    const fw = (rd.w2 * W) / 2
    const mid = (top + H) / 2
    const sway = (fx - nx) * 0.6
    defs.push(lg('rd', [[0, rd.color2 ?? rd.color], [1, rd.color]]))
    body.push(
      `<path d="M${f(nx - nw)} ${f(H)}C${f(nx - nw * 0.6 + sway)} ${f(mid)} ${f(fx - fw - sway * 0.3)} ${f(top + (mid - top) * 0.4)} ${f(fx - fw)} ${f(top)}` +
      `L${f(fx + fw)} ${f(top)}C${f(fx + fw - sway * 0.3)} ${f(top + (mid - top) * 0.4)} ${f(nx + nw * 0.6 + sway)} ${f(mid)} ${f(nx + nw)} ${f(H)}Z" fill="url(#rd)"/>`
    )
  }
  const treeList = s.trees ? (Array.isArray(s.trees) ? s.trees : [s.trees]) : []
  for (const [ti, tr] of treeList.entries()) {
    // 树干：上细下粗、略歪，偶尔一根斜出去的枝；crown 给了就在顶上糊一团团树冠
    const r = rng(tr.seed)
    const [x0, x1] = tr.x ?? [0, 1]
    const foot = tr.y * H
    let d = ''
    let crowns = ''
    for (let i = 0; i < tr.n; i += 1) {
      const x = (x0 + (x1 - x0) * r()) * W
      const w = (tr.w[0] + (tr.w[1] - tr.w[0]) * r()) * W
      const lean = (r() - 0.5) * w * 3
      const topY = -H * 0.05
      d += `M${f(x - w / 2)} ${f(foot)}L${f(x - w * 0.3 + lean)} ${f(topY)}L${f(x + w * 0.3 + lean)} ${f(topY)}L${f(x + w / 2)} ${f(foot)}Z`
      if (r() < 0.6) {
        const by = foot - (foot - topY) * (0.45 + r() * 0.35)
        const side = r() < 0.5 ? -1 : 1
        const bx = x + lean * ((foot - by) / (foot - topY))
        const len = w * (1.5 + r() * 2.5)
        d += `M${f(bx)} ${f(by)}L${f(bx + side * len)} ${f(by - len * 0.9)}L${f(bx + side * len + w * 0.25)} ${f(by - len * 0.9 + w * 0.2)}L${f(bx + side * w * 0.3)} ${f(by + w * 0.8)}Z`
      }
      if (tr.crown) {
        for (let k = 0; k < 3; k += 1) {
          crowns += `<ellipse cx="${f(x + lean + (r() - 0.5) * w * 14)}" cy="${f(H * (0.02 + r() * 0.22))}" rx="${f(w * (5 + r() * 6))}" ry="${f(w * (3 + r() * 4))}"/>`
        }
      }
    }
    if (tr.blur) defs.push(blur(`tr${ti}`, tr.blur))
    const filter = tr.blur ? ` filter="url(#tr${ti})"` : ''
    body.push(
      `<g${filter} opacity="${tr.opacity ?? 1}">${crowns ? `<g fill="${tr.crown}">${crowns}</g>` : ''}<path d="${d}" fill="${tr.color}"/></g>`
    )
  }
  const bokehs = s.bokeh ? (Array.isArray(s.bokeh) ? s.bokeh : [s.bokeh]) : []
  for (const [bi, b] of bokehs.entries()) {
    const r = rng(b.seed)
    defs.push(blur(`bk${bi}`, b.blur ?? W * 0.008))
    const [r0, r1] = b.r ?? [0.01, 0.05]
    const [y0, y1] = b.y ?? [0, 1]
    const [x0, x1] = b.x ?? [0, 1]
    const items: string[] = []
    for (let i = 0; i < b.n; i += 1) {
      const col = b.colors[Math.floor(r() * b.colors.length)] ?? '#fff'
      items.push(
        `<circle cx="${f((x0 + (x1 - x0) * r()) * W)}" cy="${f((y0 + (y1 - y0) * r()) * H)}" r="${f((r0 + (r1 - r0) * r()) * W)}" fill="${col}" opacity="${f((b.opacity ?? 0.7) * (0.4 + 0.6 * r()))}"/>`
      )
    }
    body.push(`<g filter="url(#bk${bi})">${items.join('')}</g>`)
  }
  const streakList = s.streaks ? (Array.isArray(s.streaks) ? s.streaks : [s.streaks]) : []
  for (const [si, st] of streakList.entries()) {
    const r = rng(st.seed)
    const a = (st.angle * Math.PI) / 180
    const [x0, x1] = st.x ?? [0, 1]
    const [y0, y1] = st.y ?? [0, 1]
    const [w0, w1] = st.w ?? [0.002, 0.008]
    if (st.glow) defs.push(blur(`stg${si}`, st.glow))
    const lines: string[] = []
    for (let i = 0; i < st.n; i += 1) {
      const x = (x0 + (x1 - x0) * r()) * W
      const y = (y0 + (y1 - y0) * r()) * H
      const l = (st.len[0] + (st.len[1] - st.len[0]) * r()) * W
      const col = st.colors[Math.floor(r() * st.colors.length)] ?? '#fff'
      lines.push(
        `<path d="M${f(x)} ${f(y)}L${f(x + Math.cos(a) * l)} ${f(y + Math.sin(a) * l)}" stroke="${col}" stroke-width="${f((w0 + (w1 - w0) * r()) * W)}" opacity="${f(0.45 + 0.55 * r())}"/>`
      )
    }
    const g = `<g fill="none" stroke-linecap="round">${lines.join('')}</g>`
    // 发光：同一束线先糊一遍垫在下面
    if (st.glow) body.push(`<g filter="url(#stg${si})">${g}</g>`)
    body.push(g)
  }
  for (const br of s.branches ?? []) {
    // 顺着几个点的一笔：中间各点当控制点、两点的中点当落点，画出来是圆滑的弯
    const pts = br.points.map(([x, y]): [number, number] => [x * W, y * H])
    let d = `M${f(pts[0]?.[0] ?? 0)} ${f(pts[0]?.[1] ?? 0)}`
    for (let k = 1; k < pts.length - 1; k += 1) {
      const [x, y] = pts[k] as [number, number]
      const [nx, ny] = pts[k + 1] as [number, number]
      d += `Q${f(x)} ${f(y)} ${f((x + nx) / 2)} ${f((y + ny) / 2)}`
    }
    const last = pts[pts.length - 1]
    if (last && pts.length > 1) d += `L${f(last[0])} ${f(last[1])}`
    body.push(`<path d="${d}" fill="none" stroke="${br.color}" stroke-width="${f(br.w * W)}" stroke-linecap="round"/>`)
  }
  const flowers = s.blossoms ? (Array.isArray(s.blossoms) ? s.blossoms : [s.blossoms]) : []
  const front: string[] = []
  for (const [i, fl] of flowers.entries()) {
    const part = blossomsXml(fl, `bl${i}`, W, H)
    defs.push(part.defs)
    if (fl.front) front.push(part.body)
    else body.push(part.body)
  }
  for (const t of (s.things ?? []).filter((item) => !item.front)) {
    const part = thing(t, W, H)
    defs.push(part.defs)
    body.push(part.body)
  }
  for (const g of s.figures ?? []) {
    const part = figure(g, W, H)
    defs.push(part.defs)
    body.push(part.body)
  }
  for (const t of (s.things ?? []).filter((item) => item.front)) {
    const part = thing(t, W, H)
    defs.push(part.defs)
    body.push(part.body)
  }
  body.push(...front)
  if (s.rain) {
    const rn = s.rain
    const r = rng(rn.seed)
    const a = ((rn.angle ?? 100) * Math.PI) / 180
    const [l0, l1] = rn.len ?? [0.02, 0.06]
    const lines: string[] = []
    for (let i = 0; i < rn.n; i += 1) {
      const x = r() * W * 1.1 - W * 0.05
      const y = r() * H
      const l = (l0 + (l1 - l0) * r()) * H
      lines.push(`<path d="M${f(x)} ${f(y)}L${f(x + Math.cos(a) * l)} ${f(y + Math.sin(a) * l)}" opacity="${f(0.35 + 0.65 * r())}"/>`)
    }
    body.push(`<g stroke="${rn.color}" stroke-width="${f((rn.w ?? 0.0018) * W)}" stroke-linecap="round">${lines.join('')}</g>`)
  }
  if (s.vignette) {
    defs.push(rg('vg', [[0.55, 'rgba(0,0,0,0)'], [1, `rgba(0,0,0,${s.vignette})`]], 0.5, 0.5, 0.75))
    body.push(`<rect width="${W}" height="${H}" fill="url(#vg)"/>`)
  }
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs>${body.join('')}</svg>`
  )
}

/** 纸纹 / 颗粒（装饰图，叠在底色上用正片叠底 / 柔光）：feTurbulence 噪点 */
export function grain(W: number, H: number, opt: { base?: string; freq?: number; alpha?: number; seed?: number } = {}): string {
  const alpha = opt.alpha ?? 0.35
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<filter id="n"><feTurbulence type="fractalNoise" baseFrequency="${opt.freq ?? 0.8}" numOctaves="3" seed="${opt.seed ?? 3}" stitchTiles="stitch"/>` +
    `<feColorMatrix values="0 0 0 0 0.35  0 0 0 0 0.25  0 0 0 0 0.15  0 0 0 ${alpha} 0"/></filter>` +
    `${opt.base ? `<rect width="${W}" height="${H}" fill="${opt.base}"/>` : ''}<rect width="${W}" height="${H}" filter="url(#n)"/></svg>`
  )
}
