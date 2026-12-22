/**
 * 3D合成的水果角色：每种水果的身体形状、五官摆在哪、各部件多大、默认颜色。
 * 几何体（characterModel.ts）和每一帧的摆放（character.ts）都按这里算，五官才正好贴在身体表面上。
 *
 * 坐标（毫米）：原点在脚底（身体最低点），Y 朝上，正脸朝 +Z。身体是绕 Y 轴转出来的（旋转体）：
 * 轮廓 profile 给出极角 t（0 = 头顶，π = 脚底）处离中轴多远 ρ、离身体中心多高 y。
 * 香蕉这种弯的：中轴再按高度往旁边挪 bend（整个身体横着错开，五官、手跟着中轴走）。
 * 西红柿的棱、香蕉的棱角只在几何体上加（侧面、背面），正脸还是圆的，五官照旧贴得上。
 * 纯数学，不碰 three.js。
 */

/** 内置模型的「文件名」（不是本机文件：models.ts 认 builtin: 开头的，直接按 characterModel.ts 生成） */
export const CHARACTER_MODEL_FILE = 'builtin:orange-character'

export const REACTION_BALLS = ['surprisedBall', 'angryBall', 'winkingBall', 'laughingBall'] as const
export type ReactionBall = (typeof REACTION_BALLS)[number]
export const isReactionBall = (value: string): value is ReactionBall => (REACTION_BALLS as readonly string[]).includes(value)
export const REACTION_LOOKS = {
  surprisedBall: { label: '绿色惊讶球', color: '#70d700', lookX: 78, eyeOpen: 100, smile: 0, mouthOpen: 72, blush: 0, yaw: 14, roll: 5 },
  angryBall: { label: '紫色生气球', color: '#7934bc', lookX: 0, eyeOpen: 87, smile: -85, mouthOpen: 0, blush: 0, yaw: -4, roll: -2 },
  winkingBall: { label: '黄色眨眼球', color: '#ffce00', lookX: 71, eyeOpen: 100, smile: 87, mouthOpen: 85, blush: 0, yaw: 10, roll: 7 },
  laughingBall: { label: '蓝色大笑球', color: '#0879d7', lookX: 0, eyeOpen: 0, smile: 100, mouthOpen: 100, blush: 100, yaw: -11, roll: -9 }
} as const
export const CHARACTER_FRUITS = ['orange', 'apple', 'strawberry', 'tomato', 'banana', 'dragonfruit', 'glassesBall', ...REACTION_BALLS] as const
export type CharacterFruit = (typeof CHARACTER_FRUITS)[number]

export const FRUIT_LABELS: Record<CharacterFruit, string> = {
  orange: '橘子',
  apple: '苹果',
  strawberry: '草莓',
  tomato: '西红柿',
  banana: '香蕉',
  dragonfruit: '火龙果',
  glassesBall: '黑框眼镜球',
  surprisedBall: REACTION_LOOKS.surprisedBall.label,
  angryBall: REACTION_LOOKS.angryBall.label,
  winkingBall: REACTION_LOOKS.winkingBall.label,
  laughingBall: REACTION_LOOKS.laughingBall.label
}

export function isCharacterFruit(value: unknown): value is CharacterFruit {
  return typeof value === 'string' && (CHARACTER_FRUITS as readonly string[]).includes(value)
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** 底下压平：低于 floor 的往上收（软过渡宽 k），站得稳 */
function flatten(y: number, floor: number, k: number): number {
  return (y + floor + Math.sqrt((y - floor) * (y - floor) + k * k)) / 2
}

export type FruitColors = {
  body: string
  hand: string
  /** 叶子 / 草莓的萼片和果柄 */
  leaf: string
  blush: string
  /** 害羞时脸颊上的斜线 */
  hatch: string
  /** 生气的青筋 */
  vein: string
  mouth: string
  /** 生气时果皮往这个颜色偏 */
  angry: string
  /** 星星眼、爱心眼的颜色（和果皮撞色的换一个：黄香蕉上的星星用橙的、粉火龙果上的爱心用深红的）；不写用金黄 / 玫红 */
  starEye?: string
  heartEye?: string
}

export type FruitSpec = {
  /** 极角 t → [ρ, y]（毫米，以身体中心为原点） */
  profile: (t: number) => [number, number]
  /**
   * 五官（x = 离中线多远，y = 离身体中心多高，毫米）。forehead = 额头上放青筋、黑线、汗珠的高度
   * （草莓顶上披着萼片，要放低一些）
   */
  face: { eyeX: number; eyeY: number; browX: number; browY: number; mouthY: number; cheekX: number; cheekY: number; handY: number; forehead: number }
  colors: FruitColors
  /** 果皮粗糙度 0..1（苹果亮、橘子哑） */
  roughness: number
  /** 中轴往旁边（+X）弯多少毫米（yc = 离身体中心多高）；不弯的不写 */
  bend?: (yc: number) => number
}

const ORANGE_R = 300
const ORANGE_RY = 258

const roundBall: FruitSpec = {
    profile: (t) => [300 * Math.sin(t), 300 * Math.cos(t)],
    face: { eyeX: 113, eyeY: -6, browX: 106, browY: 119, mouthY: -117, cheekX: 165, cheekY: -88, handY: -60, forehead: 174 },
    colors: {
      body: '#d40002',
      hand: '#ff3434',
      leaf: '#3fa34d',
      blush: '#ffb5bb',
      hatch: '#8b0015',
      vein: '#61111e',
      mouth: '#080304',
      angry: '#b00003',
      heartEye: '#ff74a0'
    },
    roughness: 0.22
}
function reactionSpec(id: ReactionBall): FruitSpec {
  const body = REACTION_LOOKS[id].color
  const colors = { ...roundBall.colors, body, hand: body }
  if (id === 'winkingBall') colors.starEye = '#e6530a'
  return { ...roundBall, colors, face: { ...roundBall.face, eyeX: 105, eyeY: 47, browY: 148, mouthY: -82 } }
}
export const FRUIT_SPECS: Record<CharacterFruit, FruitSpec> = {
  glassesBall: roundBall,
  surprisedBall: reactionSpec('surprisedBall'),
  angryBall: reactionSpec('angryBall'),
  winkingBall: reactionSpec('winkingBall'),
  laughingBall: reactionSpec('laughingBall'),
  orange: {
    // 扁一点的球，顶上果蒂处一个小凹窝、底下压平
    profile: (t) => {
      const u = Math.cos(t)
      const top = smoothstep(0.88, 1, u)
      const y = flatten(ORANGE_RY * u - 12 * top * top, -0.9 * ORANGE_RY, 0.06 * ORANGE_RY)
      return [ORANGE_R * Math.sin(t), y]
    },
    face: { eyeX: 80, eyeY: 38, browX: 82, browY: 104, mouthY: -48, cheekX: 132, cheekY: -20, handY: -60, forehead: 160 },
    colors: {
      body: '#ff8a1c',
      hand: '#ffa53d',
      leaf: '#3fa34d',
      blush: '#ff5c74',
      hatch: '#e23d57',
      vein: '#e3262e',
      mouth: '#3d1410',
      angry: '#e8361c',
      starEye: '#fff7b0'
    },
    roughness: 0.4
  },
  apple: {
    // 上宽下窄，顶上一个深深的果柄窝（肩膀鼓起来），底下一个浅窝再压平
    profile: (t) => {
      const u = Math.cos(t)
      const s = Math.sin(t)
      const rho = 300 * s * (1 + 0.07 * u) * (1 - 0.1 * smoothstep(0, 1, -u))
      let y = 262 * u - 70 * Math.exp(-((s / 0.24) ** 2)) * smoothstep(0, 0.5, u) + 22 * Math.exp(-((s / 0.25) ** 2)) * smoothstep(0, 0.5, -u)
      y = flatten(y, -0.86 * 262, 0.07 * 262)
      return [rho, y]
    },
    face: { eyeX: 82, eyeY: 30, browX: 84, browY: 96, mouthY: -52, cheekX: 136, cheekY: -26, handY: -62, forehead: 152 },
    colors: {
      body: '#e5333b',
      hand: '#f2585d',
      leaf: '#4fae3c',
      blush: '#ff9aab',
      hatch: '#ffd6dc',
      vein: '#7a0d14',
      mouth: '#2b0a0a',
      angry: '#a3101a',
      heartEye: '#ffb4d5'
    },
    roughness: 0.26
  },
  tomato: {
    // 扁圆，顶上一个浅窝（萼片趴在里面），底下压平；侧面的棱瓣在几何体上加
    profile: (t) => {
      const u = Math.cos(t)
      const s = Math.sin(t)
      const rho = 310 * s * (1 + 0.03 * u)
      const y = flatten(245 * u - 26 * Math.exp(-((s / 0.3) ** 2)) * smoothstep(0, 0.5, u), -0.88 * 245, 0.07 * 245)
      return [rho, y]
    },
    face: { eyeX: 82, eyeY: 26, browX: 84, browY: 92, mouthY: -56, cheekX: 138, cheekY: -30, handY: -60, forehead: 142 },
    colors: {
      body: '#f2392b',
      hand: '#ff5a4a',
      leaf: '#3e9b3a',
      blush: '#ffa09a',
      hatch: '#ffd6d0',
      vein: '#7a120b',
      mouth: '#2b0a08',
      angry: '#a8140c',
      heartEye: '#ffb4d5'
    },
    roughness: 0.2
  },
  banana: {
    // 又高又细，上头收成一截细脖子（接果柄），下头圆钝；整根往一边弯（两头都往 +X 翘，脸那一段最靠左）
    profile: (t) => {
      const u = Math.cos(t)
      const s = Math.sin(t)
      const neck = 1 - 0.55 * smoothstep(0.55, 0.98, u)
      const tail = 1 - 0.3 * smoothstep(0.55, 1, -u)
      const rho = 150 * Math.pow(s, 0.7) * neck * tail
      return [rho, flatten(340 * u, -0.93 * 340, 0.05 * 340)]
    },
    bend: (yc) => 0.0012 * (yc - 40) ** 2,
    face: { eyeX: 56, eyeY: 70, browX: 58, browY: 134, mouthY: 10, cheekX: 92, cheekY: 38, handY: -60, forehead: 196 },
    colors: {
      body: '#ffd64a',
      hand: '#ffe27a',
      leaf: '#7d8f2b',
      blush: '#ff8a7a',
      hatch: '#e2574f',
      vein: '#d6332a',
      mouth: '#3a2208',
      angry: '#ff8a2a',
      starEye: '#ff7a14'
    },
    roughness: 0.45
  },
  dragonfruit: {
    // 椭圆的蛋形，顶上微微尖；一身粉色的鳞片（绿尖）在几何体上加，正脸那一块不长
    profile: (t) => {
      const u = Math.cos(t)
      const s = Math.sin(t)
      const rho = 268 * s * (1 - 0.07 * u)
      const y = 300 * u * (1 + 0.04 * Math.tanh(4 * u)) + 16 * Math.exp(-((s / 0.22) ** 2)) * smoothstep(0, 0.5, u)
      return [rho, flatten(y, -0.9 * 288, 0.06 * 288)]
    },
    face: { eyeX: 78, eyeY: 30, browX: 80, browY: 96, mouthY: -56, cheekX: 126, cheekY: -28, handY: -70, forehead: 150 },
    colors: {
      body: '#e9307f',
      hand: '#f45d9f',
      leaf: '#86c440',
      blush: '#ffb0cf',
      hatch: '#ffe0ee',
      vein: '#6d0b35',
      mouth: '#2b0a16',
      angry: '#b0103e',
      heartEye: '#b8001f'
    },
    roughness: 0.38
  },
  strawberry: {
    // 上面宽、顶上平，往下收成一个圆钝的尖；底下压出一小块平的站得住
    profile: (t) => {
      const u = Math.cos(t)
      const s = Math.sin(t)
      const k = 0.82 + 0.43 * smoothstep(0.25, -0.6, u)
      const taper = 1 - 0.52 * Math.pow(smoothstep(0.1, -1, u), 1.3)
      const rho = 285 * s * (1 + 0.04 * u) * taper
      let y = 250 * u * k - 16 * Math.exp(-((s / 0.3) ** 2)) * smoothstep(0, 0.5, u)
      y = flatten(y, -0.97 * 250 * 1.25, 0.05 * 250)
      return [rho, y]
    },
    face: { eyeX: 78, eyeY: 22, browX: 80, browY: 86, mouthY: -58, cheekX: 128, cheekY: -32, handY: -70, forehead: 112 },
    colors: {
      body: '#f0353f',
      hand: '#ff5a63',
      leaf: '#3aa84a',
      blush: '#ff9aa6',
      hatch: '#ffd6dc',
      vein: '#7a0d14',
      mouth: '#2b0a0a',
      angry: '#a3101a',
      heartEye: '#ffb4d5'
    },
    roughness: 0.36
  }
}

/** 草莓籽的颜色 */
export const STRAWBERRY_SEED_COLOR = '#ffe39a'

/**
 * 各部件的尺寸（毫米；几何体按这些建，摆放也按这些算）。
 * 眼睛、腮红、舌头是半轴长；管子（眉毛、闭着的嘴、笑眯眯的眼…）是中心线 + 管半径，前后压扁成 tubeFlatten
 */
export const CHARACTER_PARTS = {
  eye: [28, 42, 11],
  glint: 10,
  glintDepth: 0.35,
  eyeArc: { radius: 24, drop: 0.55, tube: 4.6, from: 20, to: 160 },
  brow: { half: 17, arch: 3, tube: 5.2 },
  mouthLine: { half: 22, sag: [0, 5, 10, 15], tube: 3.6 },
  mouthO: [17, 22],
  mouthD: { half: 28, depth: 30 },
  mouthSlab: { depth: 2, bevel: 1.7 },
  mouthWave: { half: 24, amp: 4.5, tube: 3.6 },
  tongue: [13, 8, 3],
  cheek: [27, 16, 3],
  hand: 62,
  stem: { bottom: 13, top: 9, height: 34 },
  leaf: { length: 160, width: 50 },
  spiral: { from: 3, to: 25, turns: 2.6, tube: 3.6 },
  chevron: { w: 14, h: 15, tube: 4.6 },
  /** 爱心、星星：半宽 */
  heart: 31,
  star: { outer: 32, inner: 14 },
  tear: { radius: 8, length: 18 },
  zee: 20,
  vein: { size: 22, tube: 4.2 },
  /**
   * 眼皮：比眼睛大一圈的半个椭球（grow 倍 + pad 毫米，前后按 depth 倍），绕横轴转下来盖住眼睛；
   * ring = 眼皮边上那道深色的线多粗（单位球里的半径）
   */
  lid: { grow: 1.12, pad: 2, depth: 1.25, ring: 0.075 },
  /** 震惊 / 惊恐的眼白（半轴）和它外面那圈黑边（管半径） */
  eyeWhite: [31, 39, 9],
  eyeRim: 3.4,
  /** 咬着牙的嘴（暴怒、嫌弃）：圆角方块的半宽、半高、圆角；牙（白的，也拿来画坏笑露出的上牙）比嘴小一圈 */
  mouthBox: { half: 30, height: 15, corner: 9 },
  teeth: { half: 26, height: 10.5, corner: 6 },
  // ── Q 版表情（参考图那一批）用的 ──
  /** 粗一点的眼白黑边（呆住、放空、瞪眼、斜眼） */
  eyeRimBold: 5,
  /** × 眼：两道粗线的半长、管半径 */
  cross: { half: 17, tube: 5.4 },
  /** 眯眼笑的粗月牙 ◠：半宽、拱高、正中多厚 */
  crescent: { radius: 27, height: 19, thick: 12 },
  /** 猫猫嘴 ω：半宽、两个弯多深 */
  mouthCat: { half: 21, amp: 8, tube: 3.6 },
  /** 小虎牙（三角）：半宽、多长 */
  fang: { half: 5, height: 9 },
  /** 竖条眼：半宽、半高、圆角 */
  barEye: { half: 11, height: 35, corner: 3.5 },
  /** 卖萌大眼上沿的睫毛线（沿着眼睛上边的一道粗管） */
  lash: { tube: 4.2 },
  // ── 第一批参考图那几种用的 ──
  /** 惬意：眯成一道线的眼（半宽、正中往下兜多少、管半径），眼尾带一笔睫毛 */
  eyeSlit: { half: 31, sag: 5, tube: 4.4 },
  /**
   * 嘿嘿的咧嘴笑（嘴角往上翘的一条带子，里面一排咬着的牙）、怒瞪的龇牙（嘴角往下）：形状见 bandEdges；
   * line = 牙比嘴的轮廓往里收多少（露出来的深色边），gap = 牙缝线的管半径
   */
  grin: { half: 48, top: -2, bottom: -20, corner: 13, cap: 3, line: 2.6, gap: 1.3 },
  snarl: { half: 40, top: 8, bottom: -12, corner: -12, cap: 3, line: 2.6, gap: 1.3 },
  /** 尬笑 / 咬牙忍：扁扁平平的一条（两头圆），里面一排咬紧的牙 */
  grimace: { half: 44, top: 9, bottom: -9, corner: 0, cap: 7, line: 2.6, gap: 1.3 },
  /** 吓呆 / 慌张张大的嘴：上边窄、下半截宽、底下圆（最宽处半宽、上沿多高、下沿多低） */
  mouthGasp: { half: 27, top: 16, bottom: 21 },
  // ── 第三批（表情合集参考图）用的 ──
  /** 飞吻的嘴「3」：往 +X 鼓两个包（半宽、半高、管半径） */
  mouthKiss: { w: 9, h: 13, tube: 3.6 },
  /** 疑惑头顶的问号：上面那个弯的半径、管半径、底下那个点的半径 */
  question: { radius: 14, tube: 4.6, dot: 5.4 },
  tubeFlatten: 0.6
} as const

/** 张开的 D 形嘴（笑）上下各多高：形状建好后居中，上沿平、下沿圆 */
export const MOUTH_D_HALF = CHARACTER_PARTS.mouthD.depth / 2

/** 一条弯弯的带子形状的嘴（咧嘴笑、龇牙）：正中上沿 top、下沿 bottom，两头在 corner 那个高度收拢（留 cap 高的圆头） */
export type MouthBand = { half: number; top: number; bottom: number; corner: number; cap: number; line: number; gap: number }

/** 带子在 u（-1 左头 … 1 右头）这里的上沿、下沿多高（毫米） */
export function bandEdges(band: MouthBand, u: number): [number, number] {
  const k = u * u
  return [band.top + (band.corner + band.cap - band.top) * k, band.bottom + (band.corner - band.cap - band.bottom) * k]
}

// ── 轮廓查表（按水果建一次） ──

export type FruitShape = {
  fruit: CharacterFruit
  /** 身体中心离脚底多高 */
  C: number
  /** 中轴上头顶那一点（果柄窝底）离脚底多高 */
  topY: number
  /** 身体最高处（苹果的肩膀、草莓顶上一圈）离脚底多高 */
  rimY: number
  /** 身体最宽处离中轴多远 */
  maxRho: number
  /**
   * 正脸表面上的一点：x（离这个高度的中轴多远，左右）、y（离脚底的高度）→ 表面上沿法线抬 lift 毫米的位置
   * （角色坐标，弯的中轴已经算进去）、让部件 +Z 朝外的旋转（度，YXZ）、法线
   */
  surface: (x: number, y: number, lift: number) => { position: [number, number, number]; rotation: [number, number, number]; normal: [number, number, number] }
  /** 某个高度（离脚底）身体离中轴多远 */
  widthAt: (y: number) => number
  /** 某个高度（离脚底）中轴往 +X 挪了多少（不弯的水果是 0） */
  bendAt: (y: number) => number
  /** 中轴在这个高度的斜率（dx / dy） */
  slopeAt: (y: number) => number
  /** 顶上那一片（中轴到最宽处）离中轴 r 远的地方表面多高（离脚底）：萼片、叶子贴着长 */
  topSurfaceY: (r: number) => number
  /** 极角 t 处的轮廓（离脚底的高度）和往外的法线（ρ、y 两个分量） */
  sample: (t: number) => { rho: number; y: number; nRho: number; nY: number }
}

const SAMPLES = 721
const shapes = new Map<CharacterFruit, FruitShape>()

export function fruitShape(fruit: CharacterFruit): FruitShape {
  const hit = shapes.get(fruit)
  if (hit) return hit
  const spec = FRUIT_SPECS[fruit]
  const rhos = new Float64Array(SAMPLES)
  const ys = new Float64Array(SAMPLES)
  let minY = Infinity
  let rim = 0
  let widest = 0
  for (let i = 0; i < SAMPLES; i += 1) {
    const [rho, y] = spec.profile((Math.PI * i) / (SAMPLES - 1))
    rhos[i] = rho
    ys[i] = y
    minY = Math.min(minY, y)
    if (y > (ys[rim] ?? -Infinity)) rim = i
    if (rho > (rhos[widest] ?? -Infinity)) widest = i
  }
  const C = -minY
  // 正脸能贴五官的那一段：从最高处往下、高度一直往下走的那一截（避开苹果顶上的窝、底下的窝）
  let end = rim
  while (end + 1 < SAMPLES && (ys[end + 1] as number) <= (ys[end] as number) + 1e-9) end += 1
  const at = (arr: Float64Array, i: number): number => arr[Math.min(SAMPLES - 1, Math.max(0, i))] as number
  /** 高度 yc（以中心为原点）落在 [rim, end] 的第几段、段里多远 */
  const locate = (yc: number): { j: number; f: number } => {
    const hi = at(ys, rim)
    const lo = at(ys, end)
    const y = Math.min(hi, Math.max(lo, yc))
    let a = rim
    let b = end
    while (b - a > 1) {
      const m = (a + b) >> 1
      if (at(ys, m) >= y) a = m
      else b = m
    }
    const ya = at(ys, a)
    const yb = at(ys, b)
    return { j: a, f: Math.abs(ya - yb) > 1e-9 ? (ya - y) / (ya - yb) : 0 }
  }
  const normalAt = (j: number): [number, number] => {
    const dRho = at(rhos, j + 1) - at(rhos, j - 1)
    const dY = at(ys, j + 1) - at(ys, j - 1)
    const len = Math.hypot(dRho, dY) || 1
    return [-dY / len, dRho / len]
  }
  const widthAt = (y: number): number => {
    const { j, f } = locate(y - C)
    return at(rhos, j) + (at(rhos, j + 1) - at(rhos, j)) * f
  }
  const bend = spec.bend
  const bendAt = (y: number): number => (bend ? bend(y - C) : 0)
  const slopeAt = (y: number): number => (bend ? (bend(y - C + 0.5) - bend(y - C - 0.5)) : 0)
  const shape: FruitShape = {
    fruit,
    C,
    topY: at(ys, 0) + C,
    rimY: at(ys, rim) + C,
    maxRho: at(rhos, widest),
    widthAt,
    bendAt,
    slopeAt,
    surface: (x, y, lift) => {
      const { j, f } = locate(y - C)
      const rho = at(rhos, j) + (at(rhos, j + 1) - at(rhos, j)) * f
      const [n0r, n0y] = normalAt(j)
      const [n1r, n1y] = normalAt(j + 1)
      const nr = n0r + (n1r - n0r) * f
      const ny = n0y + (n1y - n0y) * f
      const xs = Math.max(-rho * 0.98, Math.min(rho * 0.98, x))
      const z = Math.sqrt(Math.max(1, rho * rho - xs * xs))
      const r = Math.max(1e-6, rho)
      // 弯的中轴 = 横着错开（x += bend(y)）：法线按这个错切变换（n.y 减掉 斜率·n.x）
      const k = slopeAt(y)
      let n: [number, number, number] = [(nr * xs) / r, ny - (k * nr * xs) / r, (nr * z) / r]
      const len = Math.hypot(n[0], n[1], n[2]) || 1
      n = [n[0] / len, n[1] / len, n[2] / len]
      const DEG = 180 / Math.PI
      return {
        position: [xs + bendAt(y) + n[0] * lift, y + n[1] * lift, z + n[2] * lift],
        rotation: [-Math.asin(Math.max(-1, Math.min(1, n[1]))) * DEG, Math.atan2(n[0], n[2]) * DEG, 0],
        normal: n
      }
    },
    topSurfaceY: (r) => {
      // 中轴到最宽处 ρ 一直变大：二分找到 ρ = r 的那一点
      let a = 0
      let b = widest
      if (r >= at(rhos, widest)) return at(ys, widest) + C
      while (b - a > 1) {
        const m = (a + b) >> 1
        if (at(rhos, m) <= r) a = m
        else b = m
      }
      const ra = at(rhos, a)
      const rb = at(rhos, b)
      const f = rb - ra > 1e-9 ? (r - ra) / (rb - ra) : 0
      return at(ys, a) + (at(ys, b) - at(ys, a)) * f + C
    },
    sample: (t) => {
      const [rho, y] = spec.profile(t)
      const dt = 1e-3
      const [r1, y1] = spec.profile(Math.min(Math.PI, t + dt))
      const [r0, y0] = spec.profile(Math.max(0, t - dt))
      const dRho = r1 - r0
      const dY = y1 - y0
      const len = Math.hypot(dRho, dY) || 1
      return { rho, y: y + C, nRho: -dY / len, nY: dRho / len }
    }
  }
  shapes.set(fruit, shape)
  return shape
}
