/**
 * 细节展示口播（fx-split-detail-show）：方案格式、编排表、几何。纯函数、不碰画布：
 * 画法（splitDetailShow.ts）、对话工具（apps/desktop/.../detailShowTools.ts）、自检脚本（tmp-audit/detail-show-*.cjs）共用这一份。
 *
 * 讲解里说到一个细节词（口红 / 眼影 / 外套 / 鞋 / 食材 / 果园…）时，对应素材用遮罩小窗叠到画面上；连着说的几个词算一组，
 * 一组用一种编排（arrangement）：顶部依次顶开、传送带、环绕人脸、散落、四角、侧边指示线、推移入场、
 * 主画面遮罩 + 素材拼在底层、主题底上全是遮罩窗、穿搭的大窗全身 + 单品格……
 *
 * 两类编排：
 * - detail（美妆类细节叠窗，也用于美食 / 测评 / 农业 / 家居…）：小窗躲开人脸；
 * - outfit（穿搭类全身展示，也用于探店环境 / 大件好物…）：一块大位置放全身（主画面靠边，或一个大遮罩窗），其余位置放单品。
 *
 * 人脸永远不被盖住：每组按这一段量到的人脸框（几次采样的并集）算出禁区（美妆类 = 脸外扩一圈；穿搭类 = 整个人那一竖条），
 * 小窗只放在禁区外面；地方不够时主画面平移让位（裁掉被推的那一侧），人脸始终留在画面里、不进字幕区。
 * 小窗之间的挪动都是在同一块矩形区域里直线插值，进场从不经过禁区的那一侧边缘进来，所以动画中途也不会压到脸。
 *
 * 编排的 id 会存进工程（方案里），只能往后加，不要改名。
 */

import { bodyFitBox, type SubjectBody } from './subjectFit'

export const DETAIL_SHOW_ID = 'fx-split-detail-show'

export type DsBoard = 'detail' | 'outfit'
export const DS_BOARDS: ReadonlyArray<readonly [DsBoard, string]> = [
  ['detail', '细节叠窗（美妆 / 美食 / 测评 / 农业…：小窗躲开人脸）'],
  ['outfit', '全身展示（穿搭 / 探店…：大位置放全身，其余放单品）']
]

/** 小窗形状 */
export type DsShape = 'rect' | 'round' | 'circle' | 'oval' | 'capsule' | 'arch' | 'hex' | 'heart'
export const DS_SHAPES: readonly DsShape[] = ['rect', 'round', 'circle', 'oval', 'capsule', 'arch', 'hex', 'heart']
export const DS_SHAPE_NAMES: Readonly<Record<DsShape, string>> = {
  rect: '矩形',
  round: '圆角矩形',
  circle: '圆形',
  oval: '椭圆',
  capsule: '胶囊',
  arch: '拱门',
  hex: '六边形',
  heart: '爱心'
}

/** 细节 / 单品对应的部位：竖排时按它排上下顺序、指示线指到那里 */
export type DsRole =
  | 'hair'
  | 'brows'
  | 'eyes'
  | 'lash'
  | 'nose'
  | 'cheek'
  | 'skin'
  | 'lips'
  | 'hand'
  | 'hat'
  | 'acc'
  | 'outer'
  | 'top'
  | 'dress'
  | 'bottom'
  | 'bag'
  | 'shoes'
export const DS_ROLES: readonly DsRole[] = ['hair', 'brows', 'eyes', 'lash', 'nose', 'cheek', 'skin', 'lips', 'hand', 'hat', 'acc', 'outer', 'top', 'dress', 'bottom', 'bag', 'shoes']
export const DS_ROLE_NAMES: Readonly<Record<DsRole, string>> = {
  hair: '头发',
  brows: '眉毛',
  eyes: '眼睛 / 眼妆',
  lash: '睫毛',
  nose: '鼻子',
  cheek: '脸颊 / 腮红',
  skin: '皮肤 / 底妆',
  lips: '嘴唇',
  hand: '手 / 指甲',
  hat: '帽子 / 发饰',
  acc: '项链 / 耳饰 / 配饰',
  outer: '外套',
  top: '上衣',
  dress: '连衣裙',
  bottom: '下装（裤 / 裙）',
  bag: '包',
  shoes: '鞋'
}
const ROLE_RANK: Readonly<Record<DsRole, number>> = {
  hair: 0,
  hat: 0,
  brows: 1,
  eyes: 2,
  lash: 2,
  nose: 3,
  cheek: 3,
  skin: 3,
  lips: 4,
  acc: 5,
  outer: 6,
  top: 7,
  dress: 8,
  bag: 9,
  hand: 9,
  bottom: 10,
  shoes: 12
}
const FACE_ROLES: ReadonlySet<DsRole> = new Set(['hair', 'brows', 'eyes', 'lash', 'nose', 'cheek', 'skin', 'lips'])

/**
 * 一个细节（时间相对效果条起点，秒）：t 出现；m 素材片段 id（mx = 素材比这一段短时接着放的片段）；
 * lb 小标签（细节词）；n 标签旁的小字（价格 / 色号）；fit 素材铺法；sl 部位；sh 这一个小窗的形状（不写 = 编排默认）
 */
export type DsItem = {
  t: number
  m?: string
  mx?: string[]
  lb?: string
  n?: string
  fit?: 'cover' | 'contain'
  sl?: DsRole
  sh?: DsShape
}

/**
 * 一组：t 主画面开始让位、e 这一组收起（秒）；ar 编排 id；i 这一组的细节（DsPlan.it 的下标，按出现排好）；
 * fb 这一组时间里人脸框的并集（源画面 0–1：x, y, w, h）、fc fb 是对着哪条主画面片段量的；
 * bm 大窗里放的素材片段（穿搭展示：全身照 / 全身视频；不写 = 主画面），bmx 接着放的片段
 */
export type DsGroup = {
  t: number
  e: number
  ar: string
  i: number[]
  fb?: [number, number, number, number]
  fc?: string
  bm?: string
  bmx?: string[]
}

/**
 * 方案：it 细节（按 t 排好）、g 组（按 t 排好，互不重叠）、h 主画面片段 id、cl 这一次放的片段 id（重做时删掉）、
 * sb 底部留给字幕的高度（画面高度的比例；没有字幕时很小）
 */
export type DsPlan = {
  v: 1
  it: DsItem[]
  g: DsGroup[]
  h?: string[]
  cl?: string[]
  sb?: number
}

// ── 编码 ─────────────────────────────────────────────────────────────

const r4 = (v: number): number => Math.round(v * 10000) / 10000
const fin = (v: unknown): number | null => {
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}
const idList = (v: unknown): string[] | undefined => {
  if (!Array.isArray(v)) return undefined
  const out = v.filter((x): x is string => typeof x === 'string' && x.length > 0)
  return out.length ? out : undefined
}
const shortText = (v: unknown, max: number): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined)
const faceBoxOf = (v: unknown): [number, number, number, number] | undefined => {
  if (!Array.isArray(v) || v.length !== 4) return undefined
  const n = v.map((x) => fin(x))
  if (n.some((x) => x === null)) return undefined
  const [x, y, w, h] = n as number[]
  if (w <= 0 || h <= 0 || w > 1.5 || h > 1.5 || x < -0.5 || y < -0.5 || x > 1.5 || y > 1.5) return undefined
  return [x, y, w, h]
}

export function encodeDetailShowPlan(plan: DsPlan): string {
  return JSON.stringify({
    v: 1,
    it: plan.it.map((s) => ({
      t: r4(s.t),
      ...(s.m ? { m: s.m } : {}),
      ...(s.mx?.length ? { mx: s.mx } : {}),
      ...(s.lb ? { lb: s.lb } : {}),
      ...(s.n ? { n: s.n } : {}),
      ...(s.fit ? { fit: s.fit } : {}),
      ...(s.sl ? { sl: s.sl } : {}),
      ...(s.sh ? { sh: s.sh } : {})
    })),
    g: plan.g.map((g) => ({
      t: r4(g.t),
      e: r4(g.e),
      ar: g.ar,
      i: g.i,
      ...(g.fb ? { fb: g.fb.map(r4) } : {}),
      ...(g.fc ? { fc: g.fc } : {}),
      ...(g.bm ? { bm: g.bm } : {}),
      ...(g.bmx?.length ? { bmx: g.bmx } : {})
    })),
    ...(plan.h?.length ? { h: plan.h } : {}),
    ...(plan.cl?.length ? { cl: plan.cl } : {}),
    ...(plan.sb !== undefined ? { sb: r4(plan.sb) } : {})
  })
}

/** 解码缓存：预览和导出可能同时在画两条不同的效果条，留两份；同一份字符串解出来的是同一个对象（几何缓存按它认） */
const planCache = new Map<string, DsPlan | null>()

export function decodeDetailShowPlan(raw: unknown): DsPlan | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  if (planCache.has(raw)) return planCache.get(raw) ?? null
  let out: DsPlan | null = null
  try {
    const p = JSON.parse(raw) as Record<string, unknown>
    if (p && Array.isArray(p.it) && Array.isArray(p.g)) {
      const items: DsItem[] = []
      for (const item of p.it) {
        const o = item && typeof item === 'object' ? (item as Record<string, unknown>) : null
        const t = o ? fin(o.t) : null
        if (!o || t === null) {
          items.push({ t: 0 })
          continue
        }
        const sl = DS_ROLES.find((x) => x === o.sl)
        const sh = DS_SHAPES.find((x) => x === o.sh)
        items.push({
          t: Math.max(0, t),
          ...(typeof o.m === 'string' && o.m ? { m: o.m } : {}),
          ...(idList(o.mx) ? { mx: idList(o.mx) } : {}),
          ...(shortText(o.lb, 16) ? { lb: shortText(o.lb, 16) } : {}),
          ...(shortText(o.n, 16) ? { n: shortText(o.n, 16) } : {}),
          ...(o.fit === 'contain' || o.fit === 'cover' ? { fit: o.fit } : {}),
          ...(sl ? { sl } : {}),
          ...(sh ? { sh } : {})
        })
      }
      const groups: DsGroup[] = []
      for (const item of p.g) {
        const o = item && typeof item === 'object' ? (item as Record<string, unknown>) : null
        if (!o) continue
        const t = fin(o.t)
        const e = fin(o.e)
        if (t === null || e === null || e <= t || typeof o.ar !== 'string') continue
        const idx = Array.isArray(o.i) ? o.i.map((x) => fin(x)).filter((x): x is number => x !== null && Number.isInteger(x) && x >= 0 && x < items.length) : []
        if (!idx.length) continue
        idx.sort((a, b) => (items[a] as DsItem).t - (items[b] as DsItem).t)
        const fb = faceBoxOf(o.fb)
        groups.push({
          t: Math.max(0, t),
          e,
          ar: o.ar,
          i: idx,
          ...(fb ? { fb } : {}),
          ...(typeof o.fc === 'string' && o.fc ? { fc: o.fc } : {}),
          ...(typeof o.bm === 'string' && o.bm ? { bm: o.bm } : {}),
          ...(idList(o.bmx) ? { bmx: idList(o.bmx) } : {})
        })
      }
      groups.sort((a, b) => a.t - b.t)
      const sb = fin(p.sb)
      out = {
        v: 1,
        it: items,
        g: groups,
        ...(idList(p.h) ? { h: idList(p.h) } : {}),
        ...(idList(p.cl) ? { cl: idList(p.cl) } : {}),
        ...(sb !== null ? { sb: Math.min(0.4, Math.max(0, sb)) } : {})
      }
    }
  } catch {
    out = null
  }
  if (planCache.size >= 2) {
    const first = planCache.keys().next().value
    if (first !== undefined) planCache.delete(first)
  }
  planCache.set(raw, out)
  return out
}

// ── 编排表 ───────────────────────────────────────────────────────────

/**
 * 主画面怎么处理：
 * - full 主画面整屏，小窗叠在空处；地方不够时主画面往旁边让一点（最多 shift，空出来的那条铺主题底）
 * - push 素材从 edge 那一侧推进来：主画面整体平移 band（裁掉被推出画面的那一侧），推出来的那一块放素材
 * - tiles 主画面变成遮罩窗口（win），素材拼满底层
 * - window 主画面变成遮罩窗口（win），主题背景上其余位置放素材遮罩窗
 */
export type DsHostMode = 'full' | 'push' | 'tiles' | 'window'
export type DsEdge = 't' | 'b' | 'l' | 'r'
/**
 * 小窗放哪：top / bottom 人脸（禁区）上方 / 下方一排；left / right 一侧竖排；side 左右哪边宽放哪边；sides 两侧；
 * ring 环绕禁区；arc 禁区上方一道弧；scatter 散落；corners 四角；band 推进来的那一块；slots 编排自带的格子；
 * callout 侧边 + 指示线；full 整个画面（拼底）
 */
export type DsZone = 'top' | 'bottom' | 'left' | 'right' | 'side' | 'sides' | 'ring' | 'arc' | 'scatter' | 'corners' | 'band' | 'slots' | 'callout' | 'full'
/**
 * 几个小窗怎么排、来了新的怎么动：
 * - push 新的放在锚点（anchor），旧的往 dir 那边一格格顶走（顶出画面就没了）
 * - alt 新的放在中间，原来中间那个交替顶到左 / 右
 * - fill 均分成几格，按顺序填；满了最早的让出来
 * - center 整排居中，来一个重新排一次
 * - grid 几列网格
 * - belt 传送带：一直在走，新的从起点进来，太挤就把前面的往前推
 * - swap 一次一个，新的换掉旧的
 * - deck 卡片叠放，新的盖在最上面
 * - place 每个一个固定位置（环绕 / 散落 / 四角 / 格子 / 指示线）
 * - tile 拼接（瓷砖一样铺满一块区域，来一个重新分一次）
 */
export type DsFlow = 'push' | 'alt' | 'fill' | 'center' | 'grid' | 'belt' | 'swap' | 'deck' | 'place' | 'tile'
/** 进场：drop 从上面落下 / rise 从下面升上来 / slide 从最近的边滑进来 / pop 弹出 / flip 翻牌 / iris 圆形展开 / swing 摆进来 / zoom 缩放淡入 / fade 淡入 / toss 甩进来（带旋转） */
export type DsEnter = 'drop' | 'rise' | 'slide' | 'pop' | 'flip' | 'iris' | 'swing' | 'zoom' | 'fade' | 'toss'
export const DS_ENTERS: ReadonlyArray<readonly [DsEnter, string]> = [
  ['drop', '从上面落下'],
  ['rise', '从下面升上来'],
  ['slide', '从边上滑进来'],
  ['pop', '弹出'],
  ['flip', '翻牌'],
  ['iris', '圆形展开'],
  ['swing', '摆进来'],
  ['zoom', '缩放淡入'],
  ['fade', '淡入'],
  ['toss', '甩进来（带旋转）']
]
/** 标签：badge 压在小窗下沿的胶囊；card 小窗下面一截白卡写字（拍立得 / 价签）；none 不要 */
export type DsLabel = 'badge' | 'card' | 'none'
/** 小窗边框：look 跟着样式；polaroid 拍立得；sticker 贴纸白边；film 胶片（带齿孔）；plain 不要边框 */
export type DsFrameKind = 'look' | 'polaroid' | 'sticker' | 'film' | 'plain'
export type DsFamily = 'row' | 'belt' | 'stack' | 'swap' | 'deck' | 'ring' | 'scatter' | 'corner' | 'callout' | 'push' | 'tiles' | 'board' | 'edge'
export const DS_FAMILIES: ReadonlyArray<readonly [DsFamily, string]> = [
  ['row', '一排（顶部 / 底部，依次顶开 / 排开）'],
  ['belt', '传送带'],
  ['stack', '侧边竖排'],
  ['swap', '单窗切换'],
  ['deck', '卡片叠放'],
  ['ring', '环绕人脸 / 头顶弧线'],
  ['scatter', '散落'],
  ['corner', '四角'],
  ['callout', '指示线（指到对应部位）'],
  ['push', '推移入场（主画面被推到一边）'],
  ['tiles', '主画面遮罩 + 素材拼底'],
  ['board', '全是遮罩窗（主题背景）'],
  ['edge', '主画面靠边，单品叠在另一侧']
]

export type DsFrac = { x: number; y: number; w: number; h: number }

export type DsArr = {
  id: string
  /** 编号：每一类各自从 1 编（美妆类 D1…，穿搭类 O1…） */
  no: number
  board: DsBoard
  name: string
  family: DsFamily
  /** 自动挑时优先的画幅：p 竖屏 / l 横屏 / any 都行 */
  orient: 'p' | 'l' | 'any'
  host: DsHostMode
  /** push：从哪一侧推进来、推进来多宽（这一轴的比例） */
  edge?: DsEdge
  band?: number
  /** tiles / window：主画面窗口（画面比例的框）、形状、取景（face 按人脸推近 / body 全身） */
  win?: { box: DsFrac; shape: DsShape; fit: 'face' | 'body'; align?: 'c' | 'br' | 'bl' | 'tr' | 'tl' }
  /** full：地方不够时主画面最多让多少（这一轴的比例） */
  shift: number
  /** full + 穿搭：把人往这个横向位置挪（画面宽的比例，靠边的感觉） */
  lean?: number
  zone: DsZone
  /** callout：放在哪一侧 */
  side: 'l' | 'r' | 'both' | 'auto'
  flow: DsFlow
  anchor: 'start' | 'center' | 'end'
  dir: 1 | -1
  cols: number
  enter: DsEnter
  shape: DsShape
  /** 小窗宽高比（圆 / 六边形 / 爱心按 1） */
  aspect: number
  /** 小窗大小：面积开方 = 短边 × size */
  size: number
  /** 同时最多几个 */
  cap: number
  /** 歪斜角度（度） */
  tilt: number
  /** 停住以后轻轻漂浮 */
  float: boolean
  frame: DsFrameKind
  label: DsLabel
  slots?: readonly DsFrac[]
  /** slots 的小窗：aspect 按宽高比放进格子 / fill 铺满格子 */
  slotFit: 'aspect' | 'fill'
  tiles: 'auto' | 'cols' | 'rows'
}

const F = (x: number, y: number, w: number, h: number): DsFrac => ({ x, y, w, h })

type Def = Partial<Omit<DsArr, 'no' | 'board'>> & { id: string; name: string; family: DsFamily }

function build(board: DsBoard, list: Def[]): DsArr[] {
  return list.map((d, i) => ({
    orient: 'any',
    host: 'full',
    shift: board === 'outfit' ? 0.32 : 0.14,
    zone: 'top',
    side: 'auto',
    flow: 'center',
    anchor: 'center',
    dir: 1,
    cols: 1,
    enter: 'pop',
    shape: 'round',
    aspect: 1,
    size: board === 'outfit' ? 0.28 : 0.25,
    cap: 4,
    tilt: 0,
    float: false,
    frame: 'look',
    label: 'badge',
    slotFit: 'aspect',
    tiles: 'auto',
    ...d,
    board,
    no: i + 1
  }))
}

const BODY = 'body' as const

/** 美妆类细节叠窗（美妆 / 护肤 / 美食 / 测评 / 农业 / 家居 / 母婴 / 宠物 / 珠宝…） */
export const DS_DETAIL_ARRS: readonly DsArr[] = build('detail', [
  // ── 叠在主画面上：顶部 ──
  { id: 'top-push-left', name: '顶部·新的居中，旧的往左顶', family: 'row', zone: 'top', flow: 'push', dir: -1, enter: 'drop', shape: 'circle', size: 0.25, cap: 5 },
  { id: 'top-push-right', name: '顶部·新的居中，旧的往右顶', family: 'row', zone: 'top', flow: 'push', dir: 1, enter: 'drop', shape: 'round', aspect: 0.8, size: 0.25, cap: 5 },
  { id: 'top-alt', name: '顶部·新的居中，旧的左右交替顶开', family: 'row', zone: 'top', flow: 'alt', enter: 'drop', shape: 'circle', size: 0.24, cap: 5 },
  { id: 'top-alt-card', name: '顶部·圆角卡片居中，左右交替顶开', family: 'row', zone: 'top', flow: 'alt', enter: 'pop', shape: 'round', aspect: 0.78, size: 0.25, cap: 5 },
  { id: 'top-belt-ltr', name: '顶部传送带·从左往右', family: 'belt', zone: 'top', flow: 'belt', dir: 1, enter: 'slide', shape: 'round', size: 0.24, cap: 6 },
  { id: 'top-belt-rtl', name: '顶部传送带·从右往左', family: 'belt', zone: 'top', flow: 'belt', dir: -1, enter: 'slide', shape: 'circle', size: 0.24, cap: 6 },
  { id: 'top-row', name: '顶部依次排开·整排居中', family: 'row', zone: 'top', flow: 'center', enter: 'drop', shape: 'capsule', aspect: 0.66, size: 0.25, cap: 4 },
  { id: 'top-polaroid', name: '顶部拍立得依次落下（轻微歪斜）', family: 'row', zone: 'top', flow: 'fill', enter: 'toss', shape: 'rect', aspect: 0.86, size: 0.25, cap: 3, tilt: 6, frame: 'polaroid', label: 'card' },
  { id: 'top-hex', name: '顶部蜂窝六边形依次排开', family: 'row', zone: 'top', flow: 'center', enter: 'pop', shape: 'hex', size: 0.25, cap: 4 },
  { id: 'top-heart', name: '顶部爱心窗依次弹出', family: 'row', zone: 'top', flow: 'center', enter: 'pop', shape: 'heart', size: 0.25, cap: 4, frame: 'sticker' },
  { id: 'top-swap-flip', name: '顶部单窗·翻牌换下一个', family: 'swap', zone: 'top', flow: 'swap', enter: 'flip', shape: 'round', aspect: 1.25, size: 0.3, cap: 1 },
  { id: 'top-deck', name: '顶部卡片叠放·新的盖上去', family: 'deck', zone: 'top', flow: 'deck', enter: 'toss', shape: 'round', aspect: 0.8, size: 0.27, cap: 4, tilt: 7 },
  // ── 叠在主画面上：底部 ──
  { id: 'bottom-push-left', name: '底部·新的居中，旧的往左顶', family: 'row', zone: 'bottom', flow: 'push', dir: -1, enter: 'rise', shape: 'circle', size: 0.24, cap: 5 },
  { id: 'bottom-alt', name: '底部·新的居中，左右交替顶开', family: 'row', zone: 'bottom', flow: 'alt', enter: 'rise', shape: 'round', aspect: 0.8, size: 0.24, cap: 5 },
  { id: 'bottom-belt-rtl', name: '底部传送带·从右往左', family: 'belt', zone: 'bottom', flow: 'belt', dir: -1, enter: 'slide', shape: 'round', aspect: 1.3, size: 0.24, cap: 6 },
  { id: 'bottom-belt-ltr', name: '底部传送带·从左往右', family: 'belt', zone: 'bottom', flow: 'belt', dir: 1, enter: 'slide', shape: 'circle', size: 0.23, cap: 6 },
  { id: 'bottom-row', name: '底部依次排开·整排居中', family: 'row', zone: 'bottom', flow: 'center', enter: 'rise', shape: 'round', size: 0.24, cap: 4 },
  { id: 'bottom-swap-slide', name: '底部单窗·滑动换下一个', family: 'swap', zone: 'bottom', flow: 'swap', enter: 'slide', shape: 'round', aspect: 1.33, size: 0.3, cap: 1 },
  { id: 'bottom-deck', name: '下巴下方卡片叠放', family: 'deck', zone: 'bottom', flow: 'deck', enter: 'toss', shape: 'round', aspect: 1, size: 0.25, cap: 4, tilt: 7 },
  // ── 叠在主画面上：两侧 ──
  { id: 'left-stack', name: '左侧竖排·新的在最上，旧的往下推', family: 'stack', zone: 'left', flow: 'push', anchor: 'start', dir: 1, enter: 'slide', shape: 'circle', size: 0.24, cap: 4 },
  { id: 'right-stack', name: '右侧竖排·新的在最上，旧的往下推', family: 'stack', zone: 'right', flow: 'push', anchor: 'start', dir: 1, enter: 'slide', shape: 'round', aspect: 0.85, size: 0.24, cap: 4 },
  { id: 'sides-alt', name: '两侧交替·左一个右一个', family: 'stack', zone: 'sides', flow: 'fill', enter: 'slide', shape: 'round', aspect: 0.85, size: 0.24, cap: 6, shift: 0 },
  { id: 'left-belt-up', name: '左侧竖向传送带·往上走', family: 'belt', zone: 'left', flow: 'belt', dir: -1, enter: 'slide', shape: 'round', size: 0.23, cap: 5 },
  { id: 'right-belt-down', name: '右侧竖向传送带·往下走', family: 'belt', zone: 'right', flow: 'belt', dir: 1, enter: 'slide', shape: 'circle', size: 0.23, cap: 5 },
  // ── 叠在主画面上：环绕 / 散落 / 四角 / 指示线 ──
  { id: 'ring-around', name: '环绕人脸·依次点亮', family: 'ring', zone: 'ring', flow: 'place', enter: 'pop', shape: 'circle', size: 0.22, cap: 6, shift: 0 },
  { id: 'ring-float', name: '环绕人脸·轻轻漂浮', family: 'ring', zone: 'ring', flow: 'place', enter: 'zoom', shape: 'round', size: 0.22, cap: 6, float: true, shift: 0 },
  { id: 'arc-top', name: '头顶一道弧线依次排开', family: 'ring', zone: 'arc', flow: 'place', enter: 'drop', shape: 'circle', size: 0.22, cap: 5, shift: 0 },
  { id: 'scatter-polaroid', name: '散落拍立得（避开人脸）', family: 'scatter', zone: 'scatter', flow: 'place', enter: 'toss', shape: 'rect', aspect: 0.86, size: 0.25, cap: 6, tilt: 10, frame: 'polaroid', label: 'card', shift: 0 },
  { id: 'scatter-bubble', name: '散落圆形气泡（避开人脸，轻轻漂浮）', family: 'scatter', zone: 'scatter', flow: 'place', enter: 'pop', shape: 'circle', size: 0.22, cap: 6, float: true, shift: 0 },
  { id: 'scatter-sticker', name: '散落贴纸（白边，歪着贴上去）', family: 'scatter', zone: 'scatter', flow: 'place', enter: 'swing', shape: 'round', size: 0.22, cap: 6, tilt: 8, frame: 'sticker', shift: 0 },
  { id: 'corners', name: '四角依次弹出', family: 'corner', zone: 'corners', flow: 'place', enter: 'pop', shape: 'round', aspect: 0.85, size: 0.24, cap: 4, shift: 0 },
  { id: 'callout-face', name: '侧边小窗 + 指示线指到脸上对应部位（口红→嘴唇）', family: 'callout', zone: 'callout', flow: 'place', enter: 'slide', shape: 'circle', size: 0.22, cap: 4, shift: 0.16 },
  // ── 推移入场：素材从一侧推进来，主画面被推到另一边 ──
  { id: 'push-down-row', name: '从上推入·主画面下移，顶部一排', family: 'push', host: 'push', edge: 't', band: 0.3, zone: 'band', flow: 'center', enter: 'drop', shape: 'round', aspect: 0.8, size: 0.26, cap: 4 },
  { id: 'push-down-alt', name: '从上推入·新的居中左右顶开', family: 'push', host: 'push', edge: 't', band: 0.3, zone: 'band', flow: 'alt', enter: 'drop', shape: 'circle', size: 0.25, cap: 5 },
  { id: 'push-down-belt', name: '从上推入一条传送带', family: 'push', host: 'push', edge: 't', band: 0.28, zone: 'band', flow: 'belt', dir: -1, enter: 'slide', shape: 'round', size: 0.25, cap: 6 },
  { id: 'push-down-tiles', name: '从上推入·素材在推出来的那一块里拼接', family: 'push', host: 'push', edge: 't', band: 0.34, zone: 'band', flow: 'tile', enter: 'slide', shape: 'rect', cap: 4, frame: 'plain' },
  { id: 'push-up-row', name: '从下推入·主画面上移，底部一排', family: 'push', host: 'push', edge: 'b', band: 0.5, zone: 'band', flow: 'center', enter: 'rise', shape: 'round', size: 0.25, cap: 4 },
  { id: 'push-left-col', name: '从左推入·主画面右移，左侧竖排', family: 'push', host: 'push', edge: 'l', band: 0.38, zone: 'band', flow: 'push', anchor: 'start', dir: 1, enter: 'slide', shape: 'round', aspect: 0.9, size: 0.25, cap: 4 },
  { id: 'push-right-col', name: '从右推入·主画面左移，右侧竖排', family: 'push', host: 'push', edge: 'r', band: 0.38, zone: 'band', flow: 'push', anchor: 'start', dir: 1, enter: 'slide', shape: 'circle', size: 0.25, cap: 4 },
  { id: 'push-left-deck', name: '从左推入·卡片叠放', family: 'push', host: 'push', edge: 'l', band: 0.42, zone: 'band', flow: 'deck', enter: 'toss', shape: 'round', aspect: 0.8, size: 0.3, cap: 4, tilt: 7 },
  { id: 'push-right-swap', name: '从右推入·一张大图依次切换', family: 'push', host: 'push', edge: 'r', band: 0.42, zone: 'band', flow: 'swap', enter: 'slide', shape: 'round', aspect: 0.75, size: 0.36, cap: 1 },
  { id: 'push-down-swap', name: '从上推入·一张大图翻牌切换', family: 'push', host: 'push', edge: 't', band: 0.34, zone: 'band', flow: 'swap', enter: 'flip', shape: 'round', aspect: 1.5, size: 0.36, cap: 1 },
  // ── 主画面遮罩 + 素材拼在底层 ──
  { id: 'tiles-circle-center', name: '主画面圆窗居中·素材拼满底层', family: 'tiles', host: 'tiles', win: { box: F(0.14, 0.27, 0.72, 0.4), shape: 'circle', fit: 'face' }, zone: 'full', flow: 'tile', enter: 'slide', shape: 'rect', cap: 6, frame: 'plain' },
  { id: 'tiles-circle-bottom', name: '主画面圆窗在下方·素材拼满底层', family: 'tiles', host: 'tiles', win: { box: F(0.15, 0.46, 0.7, 0.36), shape: 'circle', fit: 'face' }, zone: 'full', flow: 'tile', enter: 'slide', shape: 'rect', cap: 6, frame: 'plain' },
  { id: 'tiles-arch-bottom', name: '拱门主画面在下·素材拼满底层', family: 'tiles', host: 'tiles', win: { box: F(0.17, 0.42, 0.66, 0.58), shape: 'arch', fit: 'face' }, zone: 'full', flow: 'tile', enter: 'slide', shape: 'rect', cap: 6, frame: 'plain' },
  { id: 'tiles-round-top', name: '上方圆角主画面·素材拼满底层', family: 'tiles', host: 'tiles', win: { box: F(0.06, 0.04, 0.88, 0.46), shape: 'round', fit: 'face' }, zone: 'full', flow: 'tile', enter: 'slide', shape: 'rect', cap: 6, frame: 'plain' },
  { id: 'tiles-capsule-right', name: '右侧胶囊竖窗主画面·素材横着拼底', family: 'tiles', host: 'tiles', win: { box: F(0.55, 0.08, 0.39, 0.76), shape: 'capsule', fit: 'face' }, zone: 'full', flow: 'tile', enter: 'slide', shape: 'rect', cap: 5, frame: 'plain', tiles: 'rows' },
  { id: 'tiles-oval-center', name: '椭圆主画面居中·素材拼满底层', family: 'tiles', host: 'tiles', win: { box: F(0.15, 0.22, 0.7, 0.48), shape: 'oval', fit: 'face' }, zone: 'full', flow: 'tile', enter: 'slide', shape: 'rect', cap: 6, frame: 'plain' },
  { id: 'tiles-corner-circle', name: '右下角圆窗主画面·素材整屏拼接', family: 'tiles', host: 'tiles', win: { box: F(0.5, 0.55, 0.46, 0.28), shape: 'circle', fit: 'face', align: 'br' }, zone: 'full', flow: 'tile', enter: 'slide', shape: 'rect', cap: 6, frame: 'plain', tiles: 'cols' },
  // ── 全是遮罩窗：主题背景上主画面窗 + 素材窗 ──
  { id: 'win-top-row', name: '上方大圆角主画面·下方素材依次排开', family: 'board', host: 'window', win: { box: F(0.05, 0.04, 0.9, 0.5), shape: 'round', fit: 'face' }, zone: 'bottom', flow: 'center', enter: 'rise', shape: 'round', aspect: 0.85, size: 0.26, cap: 3 },
  { id: 'win-bottom-row', name: '下方大圆角主画面·上方素材左右顶开', family: 'board', host: 'window', win: { box: F(0.05, 0.36, 0.9, 0.5), shape: 'round', fit: 'face' }, zone: 'top', flow: 'alt', enter: 'drop', shape: 'circle', size: 0.26, cap: 5 },
  { id: 'win-center-ring', name: '中间圆形主画面·素材环绕', family: 'board', host: 'window', win: { box: F(0.22, 0.3, 0.56, 0.32), shape: 'circle', fit: 'face' }, zone: 'ring', flow: 'place', enter: 'pop', shape: 'circle', size: 0.22, cap: 6 },
  { id: 'win-left-col', name: '左侧竖窗主画面·右侧竖排', family: 'board', host: 'window', win: { box: F(0.04, 0.05, 0.56, 0.78), shape: 'round', fit: 'face' }, zone: 'right', flow: 'fill', enter: 'slide', shape: 'round', size: 0.29, cap: 3 },
  { id: 'win-right-col', name: '右侧竖窗主画面·左侧竖排', family: 'board', host: 'window', win: { box: F(0.4, 0.05, 0.56, 0.78), shape: 'round', fit: 'face' }, zone: 'left', flow: 'fill', enter: 'slide', shape: 'circle', size: 0.29, cap: 3 },
  { id: 'win-arch-scatter', name: '拱门主画面·素材散落在主题背景上', family: 'board', host: 'window', win: { box: F(0.2, 0.3, 0.6, 0.48), shape: 'arch', fit: 'face' }, zone: 'scatter', flow: 'place', enter: 'toss', shape: 'rect', aspect: 0.86, size: 0.24, cap: 6, tilt: 9, frame: 'polaroid', label: 'card' },
  { id: 'win-circle-belt', name: '下方圆窗主画面·上方传送带', family: 'board', host: 'window', win: { box: F(0.12, 0.38, 0.76, 0.44), shape: 'circle', fit: 'face' }, zone: 'top', flow: 'belt', dir: -1, enter: 'slide', shape: 'round', size: 0.26, cap: 6 },
  { id: 'win-quad', name: '田字格·主画面占左上一格', family: 'board', host: 'window', win: { box: F(0.03, 0.03, 0.455, 0.44), shape: 'rect', fit: 'face' }, zone: 'slots', flow: 'place', slots: [F(0.515, 0.03, 0.455, 0.44), F(0.03, 0.5, 0.455, 0.44), F(0.515, 0.5, 0.455, 0.44)], slotFit: 'fill', enter: 'iris', shape: 'rect', cap: 3 },
  { id: 'win-magazine', name: '杂志拼贴·主画面大图 + 斜放拍立得', family: 'board', host: 'window', win: { box: F(0.05, 0.04, 0.6, 0.55), shape: 'round', fit: 'face' }, zone: 'slots', flow: 'place', slots: [F(0.67, 0.06, 0.29, 0.2), F(0.66, 0.31, 0.3, 0.2), F(0.07, 0.62, 0.4, 0.19), F(0.53, 0.61, 0.41, 0.2)], enter: 'toss', shape: 'rect', aspect: 0.86, tilt: 8, frame: 'polaroid', label: 'card', cap: 4 },
  { id: 'win-filmstrip', name: '主画面窗 + 底部胶片条传送带', family: 'board', host: 'window', win: { box: F(0.04, 0.04, 0.92, 0.54), shape: 'round', fit: 'face' }, zone: 'bottom', flow: 'belt', dir: -1, enter: 'slide', shape: 'rect', aspect: 1.25, size: 0.25, cap: 6, frame: 'film' }
])

/** 穿搭类全身展示（穿搭 / 探店 / 家居大件…） */
export const DS_OUTFIT_ARRS: readonly DsArr[] = build('outfit', [
  // ── 主画面靠边（整屏、往一侧挪，裁掉被推出去的那一侧），单品叠在另一侧 ──
  { id: 'edge-l-col3', name: '主画面靠左·右侧三格竖排（上衣 / 下装 / 鞋）', family: 'edge', zone: 'right', lean: 0.36, flow: 'fill', enter: 'slide', shape: 'round', aspect: 0.9, size: 0.27, cap: 3 },
  { id: 'edge-r-col3', name: '主画面靠右·左侧三格竖排', family: 'edge', zone: 'left', lean: 0.64, flow: 'fill', enter: 'slide', shape: 'round', aspect: 0.9, size: 0.27, cap: 3 },
  { id: 'edge-l-col4', name: '主画面靠左·右侧四格小窗', family: 'edge', zone: 'right', lean: 0.36, flow: 'fill', enter: 'slide', shape: 'round', size: 0.23, cap: 4 },
  { id: 'edge-r-col4', name: '主画面靠右·左侧四格小窗', family: 'edge', zone: 'left', lean: 0.64, flow: 'fill', enter: 'slide', shape: 'round', size: 0.23, cap: 4 },
  { id: 'edge-l-circles', name: '主画面靠左·右侧圆形单品依次排下', family: 'edge', zone: 'right', lean: 0.36, flow: 'fill', enter: 'pop', shape: 'circle', size: 0.25, cap: 3 },
  { id: 'edge-r-circles', name: '主画面靠右·左侧圆形单品依次排下', family: 'edge', zone: 'left', lean: 0.64, flow: 'fill', enter: 'pop', shape: 'circle', size: 0.25, cap: 3 },
  { id: 'edge-l-grid', name: '主画面靠左·右侧两列网格', family: 'edge', zone: 'right', lean: 0.32, flow: 'grid', cols: 2, enter: 'pop', shape: 'round', size: 0.21, cap: 6 },
  { id: 'edge-r-grid', name: '主画面靠右·左侧两列网格', family: 'edge', zone: 'left', lean: 0.68, flow: 'grid', cols: 2, enter: 'pop', shape: 'round', size: 0.21, cap: 6 },
  { id: 'edge-l-callout', name: '主画面靠左·右侧单品 + 指示线连到身上', family: 'callout', zone: 'callout', side: 'r', lean: 0.36, flow: 'place', enter: 'slide', shape: 'circle', size: 0.22, cap: 4 },
  { id: 'edge-r-callout', name: '主画面靠右·左侧单品 + 指示线连到身上', family: 'callout', zone: 'callout', side: 'l', lean: 0.64, flow: 'place', enter: 'slide', shape: 'round', size: 0.22, cap: 4 },
  { id: 'edge-l-stack', name: '主画面靠左·右侧新的在最上、旧的往下推', family: 'stack', zone: 'right', lean: 0.36, flow: 'push', anchor: 'start', dir: 1, enter: 'slide', shape: 'round', aspect: 0.9, size: 0.26, cap: 3 },
  { id: 'edge-r-stack', name: '主画面靠右·左侧新的在最上、旧的往下推', family: 'stack', zone: 'left', lean: 0.64, flow: 'push', anchor: 'start', dir: 1, enter: 'slide', shape: 'circle', size: 0.25, cap: 3 },
  { id: 'edge-l-belt', name: '主画面靠左·右侧竖向传送带往上走', family: 'belt', zone: 'right', lean: 0.36, flow: 'belt', dir: -1, enter: 'slide', shape: 'round', size: 0.25, cap: 4 },
  { id: 'edge-r-belt', name: '主画面靠右·左侧竖向传送带往下走', family: 'belt', zone: 'left', lean: 0.64, flow: 'belt', dir: 1, enter: 'slide', shape: 'round', size: 0.25, cap: 4 },
  { id: 'edge-l-swap', name: '主画面靠左·右侧一个大窗依次翻牌', family: 'swap', zone: 'right', lean: 0.34, flow: 'swap', enter: 'flip', shape: 'round', aspect: 0.72, size: 0.36, cap: 1 },
  { id: 'edge-r-swap', name: '主画面靠右·左侧一个大窗依次滑入', family: 'swap', zone: 'left', lean: 0.66, flow: 'swap', enter: 'slide', shape: 'round', aspect: 0.72, size: 0.36, cap: 1 },
  { id: 'edge-l-deck', name: '主画面靠左·右侧卡片叠放', family: 'deck', zone: 'right', lean: 0.34, flow: 'deck', enter: 'toss', shape: 'round', aspect: 0.8, size: 0.3, cap: 4, tilt: 7 },
  { id: 'edge-r-polaroid', name: '主画面靠右·左侧拍立得斜放依次落下', family: 'edge', zone: 'left', lean: 0.64, flow: 'fill', enter: 'toss', shape: 'rect', aspect: 0.86, size: 0.25, cap: 3, tilt: 6, frame: 'polaroid', label: 'card' },
  { id: 'edge-l-tags', name: '主画面靠左·右侧价签卡（单品 + 名字 + 价格）', family: 'edge', zone: 'right', lean: 0.36, flow: 'fill', enter: 'slide', shape: 'round', aspect: 0.95, size: 0.26, cap: 3, label: 'card' },
  { id: 'edge-r-tags', name: '主画面靠右·左侧价签卡', family: 'edge', zone: 'left', lean: 0.64, flow: 'fill', enter: 'slide', shape: 'round', aspect: 0.95, size: 0.26, cap: 3, label: 'card' },
  { id: 'center-sides', name: '主画面居中·两侧单品交替', family: 'edge', zone: 'sides', flow: 'fill', shift: 0, enter: 'slide', shape: 'round', aspect: 0.85, size: 0.22, cap: 6 },
  { id: 'center-sides-callout', name: '主画面居中·两侧单品 + 指示线', family: 'callout', zone: 'callout', side: 'both', shift: 0, flow: 'place', enter: 'slide', shape: 'circle', size: 0.22, cap: 6 },
  { id: 'center-scatter', name: '主画面居中·两侧散落拍立得', family: 'scatter', zone: 'scatter', flow: 'place', shift: 0, enter: 'toss', shape: 'rect', aspect: 0.86, size: 0.24, cap: 6, tilt: 8, frame: 'polaroid', label: 'card' },
  { id: 'center-sides-circles', name: '主画面居中·两侧圆形单品', family: 'edge', zone: 'sides', flow: 'fill', shift: 0, enter: 'pop', shape: 'circle', size: 0.22, cap: 6 },
  // ── 主画面遮罩 + 单品拼在底层 ──
  { id: 'tiles-arch-body', name: '拱门全身主画面居中·单品拼满底层', family: 'tiles', host: 'tiles', win: { box: F(0.22, 0.06, 0.56, 0.86), shape: 'arch', fit: BODY }, zone: 'full', flow: 'tile', enter: 'slide', shape: 'rect', cap: 6, frame: 'plain', tiles: 'cols' },
  { id: 'tiles-capsule-body', name: '胶囊全身主画面靠左·单品拼满底层', family: 'tiles', host: 'tiles', win: { box: F(0.05, 0.05, 0.44, 0.88), shape: 'capsule', fit: BODY }, zone: 'full', flow: 'tile', enter: 'slide', shape: 'rect', cap: 6, frame: 'plain', tiles: 'rows' },
  // ── 全是遮罩：大窗放全身，小窗放单品（主题背景） ──
  { id: 'board-l-col3', name: '左侧大窗全身·右侧三格', family: 'board', host: 'window', win: { box: F(0.03, 0.03, 0.6, 0.94), shape: 'round', fit: BODY }, zone: 'right', flow: 'fill', enter: 'slide', shape: 'round', aspect: 0.9, size: 0.29, cap: 3 },
  { id: 'board-r-col3', name: '右侧大窗全身·左侧三格', family: 'board', host: 'window', win: { box: F(0.37, 0.03, 0.6, 0.94), shape: 'round', fit: BODY }, zone: 'left', flow: 'fill', enter: 'slide', shape: 'round', aspect: 0.9, size: 0.29, cap: 3 },
  { id: 'board-l-col2', name: '左侧大窗全身·右侧两个大格', family: 'board', host: 'window', win: { box: F(0.03, 0.03, 0.56, 0.94), shape: 'round', fit: BODY }, zone: 'right', flow: 'fill', enter: 'slide', shape: 'round', aspect: 0.78, size: 0.36, cap: 2 },
  { id: 'board-r-col4', name: '右侧大窗全身·左侧四格', family: 'board', host: 'window', win: { box: F(0.41, 0.03, 0.56, 0.94), shape: 'round', fit: BODY }, zone: 'left', flow: 'fill', enter: 'slide', shape: 'round', size: 0.25, cap: 4 },
  { id: 'board-l-grid', name: '左侧大窗全身·右侧两列网格', family: 'board', host: 'window', win: { box: F(0.03, 0.03, 0.44, 0.94), shape: 'round', fit: BODY }, zone: 'right', flow: 'grid', cols: 2, enter: 'pop', shape: 'round', size: 0.21, cap: 6 },
  { id: 'board-r-grid', name: '右侧大窗全身·左侧两列网格', family: 'board', host: 'window', win: { box: F(0.53, 0.03, 0.44, 0.94), shape: 'round', fit: BODY }, zone: 'left', flow: 'grid', cols: 2, enter: 'pop', shape: 'round', size: 0.21, cap: 6 },
  { id: 'board-c-sides', name: '中间大窗全身·左右各两格', family: 'board', host: 'window', win: { box: F(0.3, 0.03, 0.4, 0.94), shape: 'round', fit: BODY }, zone: 'sides', flow: 'fill', enter: 'slide', shape: 'round', size: 0.22, cap: 4 },
  { id: 'board-c-sides3', name: '中间大窗全身·左右各三格', family: 'board', host: 'window', win: { box: F(0.3, 0.03, 0.4, 0.94), shape: 'round', fit: BODY }, zone: 'sides', flow: 'fill', enter: 'pop', shape: 'round', size: 0.21, cap: 6 },
  { id: 'board-arch-l', name: '左侧拱门大窗·右侧圆形单品', family: 'board', host: 'window', win: { box: F(0.03, 0.03, 0.6, 0.94), shape: 'arch', fit: BODY }, zone: 'right', flow: 'fill', enter: 'pop', shape: 'circle', size: 0.28, cap: 3 },
  { id: 'board-arch-c', name: '中间拱门大窗·两侧圆形单品', family: 'board', host: 'window', win: { box: F(0.3, 0.04, 0.4, 0.92), shape: 'arch', fit: BODY }, zone: 'sides', flow: 'fill', enter: 'pop', shape: 'circle', size: 0.21, cap: 6 },
  { id: 'board-capsule-l', name: '左侧胶囊大窗·右侧胶囊小窗', family: 'board', host: 'window', win: { box: F(0.04, 0.03, 0.54, 0.94), shape: 'capsule', fit: BODY }, zone: 'right', flow: 'fill', enter: 'slide', shape: 'capsule', aspect: 0.7, size: 0.28, cap: 3 },
  { id: 'board-oval-ring', name: '中间椭圆全身·单品环绕', family: 'board', host: 'window', win: { box: F(0.31, 0.1, 0.38, 0.78), shape: 'oval', fit: BODY }, zone: 'ring', flow: 'place', enter: 'pop', shape: 'circle', size: 0.21, cap: 6 },
  { id: 'board-l-callout', name: '左侧大窗全身·右侧单品 + 指示线', family: 'callout', host: 'window', win: { box: F(0.03, 0.03, 0.6, 0.94), shape: 'round', fit: BODY }, zone: 'callout', side: 'r', flow: 'place', enter: 'slide', shape: 'circle', size: 0.23, cap: 4 },
  { id: 'board-r-callout', name: '右侧大窗全身·左侧单品 + 指示线', family: 'callout', host: 'window', win: { box: F(0.37, 0.03, 0.6, 0.94), shape: 'round', fit: BODY }, zone: 'callout', side: 'l', flow: 'place', enter: 'slide', shape: 'round', size: 0.23, cap: 4 },
  { id: 'board-magazine-l', name: '杂志排版·左侧大图 + 斜放单品卡', family: 'board', host: 'window', win: { box: F(0.04, 0.04, 0.57, 0.8), shape: 'rect', fit: BODY }, zone: 'slots', flow: 'place', slots: [F(0.63, 0.05, 0.33, 0.24), F(0.62, 0.31, 0.35, 0.24), F(0.63, 0.57, 0.33, 0.24)], enter: 'toss', shape: 'rect', aspect: 0.86, tilt: 7, frame: 'polaroid', label: 'card', cap: 3 },
  { id: 'board-magazine-r', name: '杂志排版·右侧大图 + 斜放单品卡', family: 'board', host: 'window', win: { box: F(0.39, 0.04, 0.57, 0.8), shape: 'rect', fit: BODY }, zone: 'slots', flow: 'place', slots: [F(0.04, 0.05, 0.33, 0.24), F(0.03, 0.31, 0.35, 0.24), F(0.04, 0.57, 0.33, 0.24)], enter: 'toss', shape: 'rect', aspect: 0.86, tilt: 7, frame: 'polaroid', label: 'card', cap: 3 },
  { id: 'board-l-belt', name: '左侧大窗全身·右侧竖向传送带', family: 'board', host: 'window', win: { box: F(0.03, 0.03, 0.6, 0.94), shape: 'round', fit: BODY }, zone: 'right', flow: 'belt', dir: -1, enter: 'slide', shape: 'round', size: 0.27, cap: 4 },
  { id: 'board-l-stack', name: '左侧大窗全身·右侧新的在上、旧的往下推', family: 'board', host: 'window', win: { box: F(0.03, 0.03, 0.6, 0.94), shape: 'round', fit: BODY }, zone: 'right', flow: 'push', anchor: 'start', dir: 1, enter: 'slide', shape: 'round', size: 0.27, cap: 3 },
  { id: 'board-l-swap', name: '左侧大窗全身·右侧一个大格依次翻牌', family: 'board', host: 'window', win: { box: F(0.03, 0.03, 0.58, 0.94), shape: 'round', fit: BODY }, zone: 'right', flow: 'swap', enter: 'flip', shape: 'round', aspect: 0.7, size: 0.38, cap: 1 },
  { id: 'board-l-deck', name: '左侧大窗全身·右侧卡片叠放', family: 'board', host: 'window', win: { box: F(0.03, 0.03, 0.58, 0.94), shape: 'round', fit: BODY }, zone: 'right', flow: 'deck', enter: 'toss', shape: 'round', aspect: 0.8, size: 0.32, cap: 4, tilt: 7 },
  { id: 'board-l-scatter', name: '左侧大窗全身·右侧拍立得散落', family: 'board', host: 'window', win: { box: F(0.03, 0.03, 0.56, 0.94), shape: 'round', fit: BODY }, zone: 'scatter', flow: 'place', enter: 'toss', shape: 'rect', aspect: 0.86, size: 0.25, cap: 5, tilt: 9, frame: 'polaroid', label: 'card' },
  { id: 'board-split-half', name: '左半全身·右半单品无缝拼接', family: 'board', host: 'window', win: { box: F(0, 0, 0.56, 1), shape: 'rect', fit: BODY }, zone: 'right', flow: 'tile', enter: 'slide', shape: 'rect', cap: 4, frame: 'plain', tiles: 'rows' },
  { id: 'board-mosaic', name: '拼贴马赛克·大格全身 + 小格单品', family: 'board', host: 'window', win: { box: F(0, 0, 0.62, 0.68), shape: 'rect', fit: BODY }, zone: 'slots', flow: 'place', slots: [F(0.632, 0, 0.368, 0.335), F(0.632, 0.345, 0.368, 0.335), F(0, 0.69, 0.4, 0.31), F(0.41, 0.69, 0.59, 0.31)], slotFit: 'fill', enter: 'iris', shape: 'rect', cap: 4, frame: 'plain' },
  { id: 'board-hex', name: '左侧大窗全身·右侧蜂窝单品', family: 'board', host: 'window', win: { box: F(0.03, 0.03, 0.58, 0.94), shape: 'round', fit: BODY }, zone: 'right', flow: 'fill', enter: 'pop', shape: 'hex', size: 0.27, cap: 3 },
  { id: 'board-arch-col', name: '左侧大窗全身·右侧拱门小窗竖排', family: 'board', host: 'window', win: { box: F(0.03, 0.03, 0.58, 0.94), shape: 'round', fit: BODY }, zone: 'right', flow: 'fill', enter: 'rise', shape: 'arch', aspect: 0.75, size: 0.28, cap: 3 },
  { id: 'board-top-row', name: '上方大窗·下方单品一排', family: 'board', host: 'window', win: { box: F(0.04, 0.03, 0.92, 0.6), shape: 'round', fit: BODY }, zone: 'bottom', flow: 'center', enter: 'rise', shape: 'round', size: 0.25, cap: 3 },
  { id: 'board-heart', name: '左侧大窗全身·右侧爱心小窗', family: 'board', host: 'window', win: { box: F(0.03, 0.03, 0.58, 0.94), shape: 'round', fit: BODY }, zone: 'right', flow: 'fill', enter: 'pop', shape: 'heart', size: 0.27, cap: 3, frame: 'sticker' },
  { id: 'board-filmstrip', name: '上方大窗·底部胶片条传送带', family: 'board', host: 'window', win: { box: F(0.04, 0.03, 0.92, 0.6), shape: 'round', fit: BODY }, zone: 'bottom', flow: 'belt', dir: -1, enter: 'slide', shape: 'rect', aspect: 0.82, size: 0.24, cap: 6, frame: 'film' },
  { id: 'board-corners', name: '中间大窗全身·四角圆形单品', family: 'board', host: 'window', win: { box: F(0.2, 0.21, 0.6, 0.44), shape: 'round', fit: BODY }, zone: 'corners', flow: 'place', enter: 'pop', shape: 'circle', size: 0.24, cap: 4 },
  { id: 'board-price-tags', name: '左侧大窗全身·右侧价签卡', family: 'board', host: 'window', win: { box: F(0.03, 0.03, 0.58, 0.94), shape: 'round', fit: BODY }, zone: 'right', flow: 'fill', enter: 'slide', shape: 'round', aspect: 0.9, size: 0.28, cap: 3, label: 'card' },
  { id: 'board-r-circles', name: '右侧圆角大窗·左侧圆形单品依次排下', family: 'board', host: 'window', win: { box: F(0.38, 0.03, 0.59, 0.94), shape: 'round', fit: BODY }, zone: 'left', flow: 'fill', enter: 'pop', shape: 'circle', size: 0.28, cap: 3 }
])

export const DS_ARRS: readonly DsArr[] = [...DS_DETAIL_ARRS, ...DS_OUTFIT_ARRS]
const ARR_BY_ID = new Map(DS_ARRS.map((a) => [a.id, a]))

/** 编排：id 都认；编号要带类别（D12 / O12，或给 board 再写 12） */
export function dsArr(ref: string | number | undefined, board?: DsBoard): DsArr | undefined {
  if (ref === undefined || ref === null) return undefined
  const s = String(ref).trim()
  const hit = ARR_BY_ID.get(s)
  if (hit) return hit
  const m = /^([DdOo])?\s*#?\s*(\d{1,3})$/.exec(s)
  if (!m) return undefined
  const b: DsBoard | undefined = m[1] ? (m[1].toLowerCase() === 'o' ? 'outfit' : 'detail') : board
  if (!b) return undefined
  const list = b === 'outfit' ? DS_OUTFIT_ARRS : DS_DETAIL_ARRS
  return list[Number(m[2]) - 1]
}
export const dsArrCode = (a: DsArr): string => `${a.board === 'outfit' ? 'O' : 'D'}${a.no}`

// ── 几何 ─────────────────────────────────────────────────────────────

export type DsRect = { x: number; y: number; w: number; h: number }
export type DsCorner = { rx: number; ry: number }
/** 窗口：外框 + 四角椭圆半径（矩形 / 圆角 / 圆 / 椭圆 / 胶囊 / 拱门都用这一种表示，切换时逐项插值）；六边形 / 爱心按 shape 另画 */
export type DsGeom = DsRect & { r: [DsCorner, DsCorner, DsCorner, DsCorner]; shape: DsShape }
/** 源画面 0–1 的框 */
export type DsBox = { x: number; y: number; w: number; h: number; body?: SubjectBody }

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const clamp01 = (v: number): number => clamp(v, 0, 1)
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const rx1 = (r: DsRect): number => r.x + r.w
const ry1 = (r: DsRect): number => r.y + r.h
const shiftRect = (r: DsRect, dx: number, dy: number): DsRect => ({ x: r.x + dx, y: r.y + dy, w: r.w, h: r.h })
const growRect = (r: DsRect, d: number): DsRect => ({ x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d })
export const dsHit = (a: DsRect, b: DsRect, pad = 0): boolean => a.x < rx1(b) + pad && b.x < rx1(a) + pad && a.y < ry1(b) + pad && b.y < ry1(a) + pad
const within = (a: DsRect, b: DsRect, tol = 0.5): boolean => a.x >= b.x - tol && a.y >= b.y - tol && rx1(a) <= rx1(b) + tol && ry1(a) <= ry1(b) + tol
/** 0..1 的伪随机（同样的输入永远一样：散落的位置不会每帧跳） */
const hash01 = (a: number, b = 0, c = 0): number => {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453
  return s - Math.floor(s)
}
export const easeInOut = (t: number): number => {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
const easeOutCubic = (t: number): number => 1 - (1 - clamp01(t)) ** 3
const easeOutBack = (t: number): number => {
  const c1 = 1.5
  const p = clamp01(t) - 1
  return 1 + (c1 + 1) * p * p * p + c1 * p * p
}

/** 形状放进框：圆 / 六边形 / 爱心按 align 取正方形（边长 = 框的短边）；其余铺满框 */
export function dsShapeGeom(slot: DsRect, shape: DsShape, S: number, roundK = 1, align: 'c' | 'br' | 'bl' | 'tr' | 'tl' = 'c'): DsGeom {
  const c = (rx: number, ry = rx): DsCorner => ({ rx, ry })
  if (shape === 'circle' || shape === 'hex' || shape === 'heart') {
    const d = Math.min(slot.w, slot.h)
    const x = align.includes('l') ? slot.x : align.includes('r') ? slot.x + slot.w - d : slot.x + (slot.w - d) / 2
    const y = align.includes('t') ? slot.y : align.includes('b') ? slot.y + slot.h - d : slot.y + (slot.h - d) / 2
    const k = shape === 'circle' ? c(d / 2) : c(0)
    return { x, y, w: d, h: d, r: [k, k, k, k], shape }
  }
  if (shape === 'oval') {
    const k = c(slot.w / 2, slot.h / 2)
    return { ...slot, r: [k, k, k, k], shape }
  }
  if (shape === 'capsule') {
    const k = c(Math.min(slot.w, slot.h) / 2)
    return { ...slot, r: [k, k, k, k], shape }
  }
  const small = Math.max(0, Math.min(S * 0.03 * roundK, slot.w / 4, slot.h / 4))
  if (shape === 'arch') {
    const top = c(slot.w / 2, Math.min(slot.w / 2, slot.h / 2))
    const sc = c(small)
    return { ...slot, r: [top, top, sc, sc], shape }
  }
  const k = shape === 'round' ? c(small) : c(0)
  return { ...slot, r: [k, k, k, k], shape }
}

const frameGeom = (W: number, H: number): DsGeom => {
  const z = { rx: 0, ry: 0 }
  return { x: 0, y: 0, w: W, h: H, r: [z, z, z, z], shape: 'rect' }
}

export function dsLerpGeom(a: DsGeom, b: DsGeom, t: number): DsGeom {
  const c = (i: number): DsCorner => ({ rx: Math.max(0, lerp(a.r[i].rx, b.r[i].rx, t)), ry: Math.max(0, lerp(a.r[i].ry, b.r[i].ry, t)) })
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: Math.max(1, lerp(a.w, b.w, t)), h: Math.max(1, lerp(a.h, b.h, t)), r: [c(0), c(1), c(2), c(3)], shape: t < 0.5 ? a.shape : b.shape }
}
const lerpRect = (a: DsRect, b: DsRect, t: number): DsRect => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) })

/** 源画面铺满画面（cover）放在哪 */
export function dsCoverBox(W: number, H: number, sw: number, sh: number): DsRect {
  const k = Math.max(W / Math.max(1, sw), H / Math.max(1, sh))
  const w = sw * k
  const h = sh * k
  return { x: (W - w) / 2, y: (H - h) / 2, w, h }
}

/** 没量到人脸时的默认人脸框（竖拍 / 横拍各一套，和运动口播一致） */
export function dsDefaultFace(sw: number, sh: number): DsBox {
  return sh >= sw ? { x: 0.33, y: 0.24, w: 0.34, h: 0.2 } : { x: 0.41, y: 0.16, w: 0.18, h: 0.34 }
}

const mapBox = (b: DsBox, img: DsRect): DsRect => ({ x: img.x + b.x * img.w, y: img.y + b.y * img.h, w: b.w * img.w, h: b.h * img.h })

/**
 * 主画面在窗口里怎么取景（返回源画面画在哪，调用方按窗口 clip）：
 * - face：按人脸推近（脸放在窗口水平正中、46% 高处；圆 / 椭圆里脸高约 40%），不小于铺满，最多推近到铺满的 2.6 倍
 * - body：全身（头顶留一点空，往下尽量看到脚），人放在窗口水平正中
 */
export function dsPersonBox(sw: number, sh: number, g: DsRect, face: DsBox, fit: 'face' | 'body', round: boolean, zoom = 1): DsRect {
  const srcW = Math.max(1, sw)
  const srcH = Math.max(1, sh)
  // 不是真人的角色（角色主播的水果）：整只装进窗口，不按真人脸的比例推近（见 subjectFit.ts）
  if (face.body) return bodyFitBox(srcW, srcH, g, face.body, false, zoom, round)
  const cover = Math.max(g.w / srcW, g.h / srcH)
  let s: number
  let anchorY: number
  let faceY: number
  if (fit === 'body') {
    const top = Math.max(0, face.y - face.h * 0.7)
    s = Math.max(cover, g.h / Math.max(0.2, (1 - top) * srcH)) * zoom
    s = Math.max(s, cover)
    anchorY = g.y + g.h * 0.03
    faceY = top
  } else {
    const frac = round ? 0.4 : g.h > g.w * 1.35 ? 0.3 : 0.34
    const want = (frac * Math.min(g.h, g.w * 1.25)) / Math.max(1, face.h * srcH)
    s = clamp(want, cover, cover * 2.6)
    const room = Math.max(0.05, Math.min(face.x + face.w / 2, 1 - face.x - face.w / 2))
    s = Math.max(s, Math.min(g.w / (2 * room * srcW), s * 1.2))
    s = Math.max(cover, s * zoom)
    anchorY = g.y + g.h * 0.46
    faceY = face.y + face.h / 2
  }
  const w = srcW * s
  const h = srcH * s
  const fx = (face.x + face.w / 2) * w
  const x = clamp(g.x + g.w / 2 - fx, g.x + g.w - w, g.x)
  const y = clamp(anchorY - faceY * h, g.y + g.h - h, g.y)
  return { x, y, w, h }
}

/** 美妆类的禁区：脸往外扩一圈（额头多留、下巴少留） */
const faceKeep = (f: DsRect): DsRect => ({ x: f.x - f.w * 0.2, y: f.y - f.h * 0.32, w: f.w * 1.4, h: f.h * 1.46 })
/** 穿搭类的禁区：整个人那一竖条（从头顶到画面底） */
function personKeep(f: DsRect, img: DsRect, W: number, H: number): DsRect {
  const cx = f.x + f.w / 2
  const half = Math.max(f.w * 1.75, W * 0.09)
  const y0 = f.y - f.h * 0.35
  const y1 = Math.min(H, Math.max(f.y + f.h * 1.6, ry1(img)))
  return { x: cx - half, y: y0, w: 2 * half, h: Math.max(f.h, y1 - y0) }
}

export type DsCtx = {
  W: number
  H: number
  /** 主画面源画面尺寸（像素） */
  sw: number
  sh: number
  /** 底部留给字幕的高度（画面高度的比例） */
  sb: number
  /** 小窗大小倍数（效果条上可调） */
  sizeK: number
  labels: boolean
  roundK?: number
  /** 主画面窗口里推近（1 = 按人脸自动取景） */
  zoom?: number
}

export type DsPanel = { rect: DsRect; edge: DsEdge }
/** 主画面这一刻：clip 遮罩（整屏时就是画面）、img 源画面画在哪、framed 窗口描边投影的程度、panel 推进来 / 让出来的那一块（铺主题底） */
export type DsHostView = { clip: DsGeom; img: DsRect; framed: number; panel?: DsPanel; win: boolean }

export type DsLane = { axis: 'x' | 'y'; a0: number; a1: number; c: number; t: number; side: DsEdge }

export type DsGroupGeom = {
  arr: DsArr
  W: number
  H: number
  S: number
  gap: number
  /** 小窗的安全区（去掉边距和底部字幕区） */
  A: DsRect
  /** 人脸（像素，主画面让过位之后） */
  face: DsRect
  /** 禁区（像素）：小窗不进来 */
  keep: DsRect
  host: DsHostView
  /** 小窗放的区域 */
  region: DsRect
  lanes: DsLane[]
  /** 小窗大小（像素）、标签往下伸出去多少 */
  w: number
  h: number
  foot: number
  scale: number
  /** 地方太小（小窗缩到一半以下 / 放不下） */
  cramped: boolean
  faceSrc: DsBox
  /** 这一组一共几个 */
  n: number
  sb: number
  /** 小窗短边的下限（像素）：散落 / 环绕找位置时不会缩到比它小 */
  minSide: number
}

/** 小窗短边的下限（画面短边的比例）：竖屏 1080 宽约 216 px，再小手机上就看不清窗里是什么了 */
export const DS_MIN_SIDE = 0.2

/** 人脸最多还能往哪边挪多少（像素）：不出画面、不进字幕区 */
function faceRoom(f: DsRect, W: number, H: number, sb: number, S: number): { up: number; down: number; left: number; right: number } {
  const m = S * 0.02
  const top = f.y - f.h * 0.25
  const bot = f.y + f.h * 1.08
  const l = f.x - f.w * 0.08
  const r = f.x + f.w * 1.08
  const y1 = H * (1 - sb) - S * 0.01
  return { down: Math.max(0, y1 - bot), up: Math.max(0, top - m), right: Math.max(0, W - m - r), left: Math.max(0, l - m) }
}

const hLane = (R: DsRect, side: DsEdge): DsLane => ({ axis: 'x', a0: R.x, a1: rx1(R), c: R.y + R.h / 2, t: R.h, side })
const vLane = (R: DsRect, side: DsEdge): DsLane => ({ axis: 'y', a0: R.y, a1: ry1(R), c: R.x + R.w / 2, t: R.w, side })

/** 整屏主画面时小窗放哪一侧（主画面往反方向让） */
function zoneSide(arr: DsArr, k: DsRect, A: DsRect): DsEdge | null {
  switch (arr.zone) {
    case 'top':
      return 't'
    case 'bottom':
      return 'b'
    case 'left':
      return 'l'
    case 'right':
      return 'r'
    case 'side':
    case 'callout': {
      if (arr.zone === 'callout' && arr.side === 'l') return 'l'
      if (arr.zone === 'callout' && arr.side === 'r') return 'r'
      if (arr.zone === 'callout' && arr.side === 'both') return null
      return k.x - A.x > rx1(A) - rx1(k) ? 'l' : 'r'
    }
    default:
      return null
  }
}

const isSquare = (s: DsShape): boolean => s === 'circle' || s === 'hex' || s === 'heart'

/**
 * 一组的几何：主画面怎么让位、禁区、小窗区域、小窗大小。n = 这一组一共几个细节（决定均分 / 居中排几格）。
 * faceSrc 不给 = 默认人脸框。
 */
export function dsGroupGeom(arr: DsArr, c: DsCtx, faceSrc: DsBox | undefined, n: number): DsGroupGeom {
  const W = Math.max(16, c.W)
  const H = Math.max(16, c.H)
  const S = Math.max(1, Math.min(W, H))
  const gap = S * 0.022
  const m = S * 0.035
  const sb = clamp(c.sb, 0, 0.4)
  const topM = Math.max(m, H * 0.035)
  const A: DsRect = { x: m, y: topM, w: W - 2 * m, h: Math.max(10, H * (1 - sb) - topM - S * 0.012) }
  const fs = faceSrc && faceSrc.w > 0 && faceSrc.h > 0 ? faceSrc : dsDefaultFace(c.sw, c.sh)
  const img0 = dsCoverBox(W, H, c.sw, c.sh)
  const asp = isSquare(arr.shape) ? 1 : arr.aspect
  const base = arr.size * S * clamp(c.sizeK, 0.5, 1.6)
  const w0 = base * Math.sqrt(asp)
  const h0 = base / Math.sqrt(asp)
  const foot = c.labels && arr.label === 'badge' ? S * 0.026 : 0
  const outfit = arr.board === 'outfit'
  const keepOf = (f: DsRect, img: DsRect): DsRect => (outfit ? personKeep(f, img, W, H) : faceKeep(f))
  const N = Math.max(1, n)
  let host: DsHostView
  let face: DsRect
  let keep: DsRect
  if (arr.host === 'full' || arr.host === 'push') {
    const f0 = mapBox(fs, img0)
    const k0 = keepOf(f0, img0)
    const room = faceRoom(f0, W, H, sb, S)
    let dx = 0
    let dy = 0
    let panel: DsPanel | undefined
    if (arr.host === 'push') {
      const e = arr.edge ?? 't'
      const B = (arr.band ?? 0.3) * (e === 't' || e === 'b' ? H : W)
      if (e === 't') dy = Math.min(B, room.down)
      else if (e === 'b') dy = -Math.min(B, room.up)
      else if (e === 'l') dx = Math.min(B, room.right)
      else dx = -Math.min(B, room.left)
      const k = shiftRect(k0, dx, dy)
      const P = Math.max(0, e === 't' ? Math.min(B, k.y - gap) : e === 'b' ? Math.min(B, H - ry1(k) - gap) : e === 'l' ? Math.min(B, k.x - gap) : Math.min(B, W - rx1(k) - gap))
      const rect: DsRect = e === 't' ? { x: 0, y: 0, w: W, h: P } : e === 'b' ? { x: 0, y: H - P, w: W, h: P } : e === 'l' ? { x: 0, y: 0, w: P, h: H } : { x: W - P, y: 0, w: P, h: H }
      panel = { edge: e, rect }
    } else {
      const side = zoneSide(arr, k0, A)
      if (side) {
        const across = arr.flow === 'grid' ? arr.cols * w0 + (arr.cols - 1) * gap : w0
        const crossNeed = side === 't' || side === 'b' ? h0 + foot : across + (arr.zone === 'callout' ? S * 0.07 : 0)
        const avail = side === 't' ? k0.y - gap - A.y : side === 'b' ? ry1(A) - ry1(k0) - gap : side === 'l' ? k0.x - gap - A.x : rx1(A) - rx1(k0) - gap
        let need = Math.max(0, crossNeed - avail)
        if (arr.lean !== undefined && (side === 'l' || side === 'r')) {
          const cx = f0.x + f0.w / 2
          need = Math.max(need, side === 'r' ? cx - arr.lean * W : arr.lean * W - cx)
        }
        const axisLen = side === 't' || side === 'b' ? H : W
        /**
         * 小窗在下面（bottom）时不让位：主画面往上挪，空出来的那条在画面最底下、字幕区下面，
         * 小窗进不去（那里留给字幕），只剩一条什么都没有的色带，看着像画面出错。
         * 地方不够就让小窗缩小；缩到一半还放不下，这个编排算挤，自动挑时不挑（点名的改成在人脸外散落）。
         * 上 / 左 / 右让出来的那条正好在小窗那一侧，小窗压在它上面，像一条底板，照旧让。
         */
        const lim = side === 't' ? room.down : side === 'b' ? 0 : side === 'l' ? room.right : room.left
        const d = clamp(need, 0, Math.min(arr.shift * axisLen, lim))
        if (side === 't') dy = d
        else if (side === 'b') dy = -d
        else if (side === 'l') dx = d
        else dx = -d
        if (d > 1) {
          const rect: DsRect = side === 't' ? { x: 0, y: 0, w: W, h: d } : side === 'b' ? { x: 0, y: H - d, w: W, h: d } : side === 'l' ? { x: 0, y: 0, w: d, h: H } : { x: W - d, y: 0, w: d, h: H }
          panel = { edge: side, rect }
        }
      }
    }
    const img = shiftRect(img0, dx, dy)
    face = shiftRect(f0, dx, dy)
    keep = keepOf(face, img)
    host = { clip: frameGeom(W, H), img, framed: 0, win: false, ...(panel && Math.min(panel.rect.w, panel.rect.h) > 1 ? { panel } : {}) }
  } else {
    const win = arr.win ?? { box: F(0.2, 0.25, 0.6, 0.45), shape: 'round' as DsShape, fit: 'face' as const }
    const box: DsRect = { x: win.box.x * W, y: win.box.y * H, w: win.box.w * W, h: win.box.h * H }
    const g = dsShapeGeom(box, win.shape, S, c.roundK ?? 1, win.align ?? 'c')
    const img = dsPersonBox(c.sw, c.sh, g, fs, win.fit, win.shape === 'circle' || win.shape === 'oval', c.zoom ?? 1)
    face = mapBox(fs, img)
    keep = arr.host === 'window' ? growRect(g, gap + S * 0.012) : { x: g.x, y: g.y, w: g.w, h: g.h }
    host = { clip: g, img, framed: 1, win: true }
  }

  // ── 小窗区域 ──
  const topR: DsRect = { x: A.x, y: A.y, w: A.w, h: keep.y - gap - A.y }
  const botR: DsRect = { x: A.x, y: ry1(keep) + gap, w: A.w, h: ry1(A) - (ry1(keep) + gap) }
  const leftR: DsRect = { x: A.x, y: A.y, w: keep.x - gap - A.x, h: A.h }
  const rightR: DsRect = { x: rx1(keep) + gap, y: A.y, w: rx1(A) - (rx1(keep) + gap), h: A.h }
  let region: DsRect = A
  const lanes: DsLane[] = []
  const tileBleed = arr.flow === 'tile' && arr.host === 'window'
  const hb = host.clip
  switch (arr.zone) {
    case 'top':
      region = tileBleed ? { x: 0, y: 0, w: W, h: hb.y - S * 0.008 } : topR
      lanes.push(hLane(region, 't'))
      break
    case 'bottom':
      region = tileBleed ? { x: 0, y: ry1(hb) + S * 0.008, w: W, h: H - ry1(hb) - S * 0.008 } : botR
      lanes.push(hLane(region, 'b'))
      break
    case 'left':
      region = tileBleed ? { x: 0, y: 0, w: hb.x - S * 0.008, h: H } : leftR
      lanes.push(vLane(region, 'l'))
      break
    case 'right':
      region = tileBleed ? { x: rx1(hb) + S * 0.008, y: 0, w: W - rx1(hb) - S * 0.008, h: H } : rightR
      lanes.push(vLane(region, 'r'))
      break
    case 'side': {
      const useLeft = leftR.w > rightR.w
      region = useLeft ? leftR : rightR
      lanes.push(vLane(region, useLeft ? 'l' : 'r'))
      break
    }
    case 'sides':
      lanes.push(vLane(leftR, 'l'), vLane(rightR, 'r'))
      region = A
      break
    case 'callout': {
      const lineRoom = S * 0.06
      const L: DsRect = { ...leftR, w: leftR.w - lineRoom }
      const R: DsRect = { ...rightR, x: rightR.x + lineRoom, w: rightR.w - lineRoom }
      const pick = arr.side === 'both' ? 'both' : arr.side === 'l' ? 'l' : arr.side === 'r' ? 'r' : leftR.w > rightR.w ? 'l' : 'r'
      if (pick === 'l' || pick === 'both') lanes.push(vLane(L, 'l'))
      if (pick === 'r' || pick === 'both') lanes.push(vLane(R, 'r'))
      region = lanes.length === 1 ? (pick === 'l' ? L : R) : A
      break
    }
    case 'band': {
      const p = host.panel?.rect ?? { x: 0, y: 0, w: W, h: 0 }
      const e = host.panel?.edge ?? arr.edge ?? 't'
      if (arr.flow === 'tile') {
        const g2 = S * 0.01
        region = { x: p.x + g2, y: p.y + g2, w: Math.max(1, p.w - 2 * g2), h: Math.max(1, p.h - 2 * g2) }
        lanes.push(e === 't' || e === 'b' ? hLane(region, e) : vLane(region, e))
      } else if (e === 't') {
        region = { x: A.x, y: A.y, w: A.w, h: p.h - gap - A.y }
        lanes.push(hLane(region, 't'))
      } else if (e === 'b') {
        region = { x: A.x, y: p.y + gap, w: A.w, h: ry1(A) - (p.y + gap) }
        lanes.push(hLane(region, 'b'))
      } else if (e === 'l') {
        region = { x: A.x, y: A.y, w: p.w - gap - A.x, h: A.h }
        lanes.push(vLane(region, 'l'))
      } else {
        region = { x: p.x + gap, y: A.y, w: rx1(A) - (p.x + gap), h: A.h }
        lanes.push(vLane(region, 'r'))
      }
      break
    }
    case 'full':
      region = { x: 0, y: 0, w: W, h: H }
      break
    default:
      region = A
  }

  // ── 小窗大小 ──
  let scale = 1
  let cramped = false
  const cnt = Math.min(arr.cap, N)
  if (lanes.length && arr.flow !== 'tile') {
    for (const lane of lanes) {
      const L = lane.a1 - lane.a0
      if (lane.t <= S * 0.06 || L <= S * 0.06) {
        cramped = true
        scale = Math.min(scale, 0.3)
        continue
      }
      // 标签（foot）不跟着缩：横排时竖向要放下 h·s + foot，竖排时每格要放下 h·s + foot
      if (lane.axis === 'x') scale = Math.min(scale, (lane.t - foot) / h0)
      else scale = Math.min(scale, (lane.t - (arr.flow === 'grid' ? (arr.cols - 1) * gap : 0)) / (arr.flow === 'grid' ? arr.cols * w0 : w0))
      const per = arr.flow === 'grid' ? Math.ceil(cnt / arr.cols) : arr.flow === 'fill' || arr.flow === 'center' || (arr.flow === 'place' && arr.zone === 'callout') ? Math.ceil(cnt / lanes.length) : 1
      if (lane.axis === 'x') scale = Math.min(scale, (L - (per - 1) * gap) / (per * w0))
      else scale = Math.min(scale, (L - (per - 1) * gap - per * foot) / (per * h0))
    }
    if (arr.flow === 'deck') scale *= 0.88
    else if (arr.tilt > 0) scale *= 0.92
  }
  if (arr.flow === 'tile' && Math.min(region.w, region.h) < S * 0.12) cramped = true
  scale = Math.min(1, scale)
  // 小窗的短边不到下限（竖屏 1080 宽约 216 px）就算挤：再小手机上看不清里面是什么，自动挑时不挑
  const minSide = DS_MIN_SIDE * S * Math.min(1, clamp(c.sizeK, 0.5, 1.6))
  if (scale < 0.55 || (arr.flow !== 'tile' && arr.zone !== 'slots' && Math.min(w0, h0) * scale < minSide - 0.5)) cramped = true
  /**
   * 这一侧实在放不下（点名了一个和这张脸不配的编排）：改成在禁区外散落摆放 —— 宁可换个摆法也不压脸。
   * 自动挑编排时 cramped 的不会被挑中，只有点名才会走到这里（结果里会提醒）。
   */
  const laneFlow = (arr.flow !== 'place' && arr.flow !== 'tile' && arr.zone !== 'slots') || arr.zone === 'callout'
  const fallback = (laneFlow && (scale < 0.5 || !lanes.length)) || (arr.flow === 'tile' && cramped)
  const used: DsArr = fallback ? { ...arr, zone: 'scatter', flow: 'place', tilt: 0 } : arr
  const k = fallback ? 1 : scale
  const G: DsGroupGeom = { arr: used, W, H, S, gap, A, face, keep, host, region: fallback ? A : region, lanes: fallback ? [] : lanes, w: w0 * k, h: h0 * k, foot, scale, cramped, faceSrc: fs, n: N, sb, minSide }
  if (used.flow === 'place' && used.zone !== 'slots' && used.zone !== 'callout') {
    // 散落 / 环绕 / 四角：每个都要放得下、而且不比下限小
    const probe = placeAll(G, Array.from({ length: cnt }, (_, i) => ({ t: i })))
    if (probe.some((p) => p.gone || Math.min(p.w, p.h) < minSide - 0.5)) G.cramped = true
  }
  return G
}

// ── 每个小窗的目标位置 ───────────────────────────────────────────────

/** 一个小窗停稳时在哪（中心、大小、旋转）；on = false 表示被顶出去 / 换掉了（正在退场）；from = 从哪一侧进场（不经过禁区）；line = 指示线 */
export type DsTarget = { cx: number; cy: number; w: number; h: number; rot: number; on: boolean; from: DsEdge | 'c'; line?: [number, number, number, number]; gone?: boolean }

const unitRect = (t: Pick<DsTarget, 'cx' | 'cy' | 'w' | 'h'>, foot: number): DsRect => ({ x: t.cx - t.w / 2, y: t.cy - t.h / 2, w: t.w, h: t.h + foot })
/** 旋转后的外接框 */
function rotBox(r: DsRect, deg: number): DsRect {
  if (!deg) return r
  const a = (Math.abs(deg) * Math.PI) / 180
  const w = Math.abs(r.w * Math.cos(a)) + Math.abs(r.h * Math.sin(a))
  const h = Math.abs(r.w * Math.sin(a)) + Math.abs(r.h * Math.cos(a))
  return { x: r.x + r.w / 2 - w / 2, y: r.y + r.h / 2 - h / 2, w, h }
}

/** 从哪一侧进场：优先 prefer，其次最近的边；这一侧到小窗之间扫过的那一条不能碰到禁区 */
function entryEdge(G: DsGroupGeom, box: DsRect, prefer: DsEdge | null): DsEdge | 'c' {
  const { W, H } = G
  const sweep = (e: DsEdge): DsRect =>
    e === 't' ? { x: box.x, y: -box.h, w: box.w, h: ry1(box) + box.h } : e === 'b' ? { x: box.x, y: box.y, w: box.w, h: H + box.h - box.y } : e === 'l' ? { x: -box.w, y: box.y, w: rx1(box) + box.w, h: box.h } : { x: box.x, y: box.y, w: W + box.w - box.x, h: box.h }
  const keep = G.arr.host === 'window' || G.arr.host === 'tiles' ? G.keep : growRect(G.keep, -G.gap * 0.2)
  const dist: Array<[DsEdge, number]> = [
    ['t', box.y],
    ['b', H - ry1(box)],
    ['l', box.x],
    ['r', W - rx1(box)]
  ]
  dist.sort((a, b) => a[1] - b[1])
  const order: DsEdge[] = prefer ? [prefer, ...dist.map((d) => d[0]).filter((e) => e !== prefer)] : dist.map((d) => d[0])
  for (const e of order) if (!dsHit(sweep(e), keep)) return e
  return 'c'
}

const roleRank = (it: DsItem | undefined): number => (it?.sl ? ROLE_RANK[it.sl] : 50)

/** 竖排（穿搭）按部位排上下：上衣在上、鞋在下；没写部位的按出现顺序排在后面 */
function orderVisible(G: DsGroupGeom, items: DsItem[], visible: number[]): number[] {
  const useRole = visible.some((i) => items[i]?.sl) && (G.lanes[0]?.axis === 'y' || G.arr.flow === 'grid')
  if (!useRole) return visible
  return [...visible].sort((a, b) => roleRank(items[a]) - roleRank(items[b]) || a - b)
}

const preferEdge = (G: DsGroupGeom): DsEdge | null => {
  const e = G.arr.enter
  if (e === 'drop') return 't'
  if (e === 'rise') return 'b'
  const lane = G.lanes[0]
  if (G.arr.zone === 'band') return G.host.panel?.edge ?? lane?.side ?? null
  return lane ? lane.side : null
}

/**
 * 部位在画面上的点（指示线指到这里）：脸上的部位指到靠这一侧的那个部位上（口红 → 嘴角、眼影 → 这一侧的眼睛），
 * 线很细、端点是个小圆点，不挡脸；没写部位的停在禁区边上；衣服的部位落在身上。
 */
function partPoint(G: DsGroupGeom, role: DsRole | undefined, side: DsEdge, fallbackY: number): [number, number] {
  const f = G.face
  const K = G.keep
  const sx = side === 'r' ? 1 : -1
  const clip = G.host.clip
  const clampIn = (x: number, y: number): [number, number] => [clamp(x, clip.x + G.S * 0.02, rx1(clip) - G.S * 0.02), clamp(y, Math.max(clip.y, 0) + G.S * 0.02, Math.min(ry1(clip), G.H) - G.S * 0.02)]
  if (role && FACE_ROLES.has(role)) {
    // 人脸框（眉毛到下巴）里各部位的大致位置：[离中线多远（脸宽的比例），从上往下（脸高的比例）]
    const at: Partial<Record<DsRole, [number, number]>> = { brows: [0.2, 0.28], eyes: [0.18, 0.43], lash: [0.2, 0.42], nose: [0.06, 0.62], cheek: [0.3, 0.66], skin: [0.24, 0.55], lips: [0.13, 0.8] }
    const p = at[role]
    if (!p) return clampIn(side === 'r' ? rx1(K) : K.x, f.y + f.h * 0.02)
    return clampIn(f.x + f.w / 2 + sx * f.w * p[0], f.y + f.h * p[1])
  }
  if (!role) {
    if (G.arr.board === 'detail') return clampIn(side === 'r' ? Math.min(rx1(K), f.x + f.w * 1.12) : Math.max(K.x, f.x - f.w * 0.12), clamp(fallbackY, f.y, ry1(f)))
    return clampIn(f.x + f.w / 2 + sx * f.w * 0.9, fallbackY)
  }
  if (role === 'hand') return clampIn(f.x + f.w / 2 + sx * f.w * 0.7, f.y + f.h * 1.9)
  const ky: Partial<Record<DsRole, [number, number]>> = {
    hat: [-0.15, 0.3],
    acc: [1.45, 0.25],
    outer: [2.6, 1.05],
    top: [2.8, 0.8],
    dress: [3.8, 0.85],
    bag: [4.2, 1.35],
    bottom: [5.2, 0.55],
    shoes: [7.5, 0.45]
  }
  const [k, ox] = ky[role] ?? [3, 0.8]
  const yMax = Math.min(ry1(G.host.img), G.H * (1 - G.sb)) - G.S * 0.04
  return clampIn(f.x + f.w / 2 + sx * f.w * ox, Math.min(f.y + f.h * k, yMax))
}

/** 散落 / 环绕 / 四角：每个小窗一个固定位置（只看它前面那几个，所以来了新的旧的不动） */
function placeAll(G: DsGroupGeom, items: DsItem[]): DsTarget[] {
  const { A, S, gap, foot, arr } = G
  const K = G.keep
  const out: DsTarget[] = []
  // 只避开同时还在场的那几个（满了以后最早的让出位置，新的可以放进去）
  const boxes: Array<DsRect | null> = []
  let cur = 0
  const live = (): DsRect[] => boxes.slice(Math.max(0, cur - arr.cap + 1), cur).filter((b): b is DsRect => Boolean(b))
  const prefer = preferEdge(G)
  const fits = (b: DsRect): boolean => within(b, A, 0.5) && !dsHit(b, K, 0) && !live().some((o) => dsHit(b, o, gap * 0.5))
  const push = (cx: number, cy: number, w: number, h: number, rot: number): void => {
    const b = rotBox(unitRect({ cx, cy, w, h }, foot), rot)
    boxes[cur] = b
    out.push({ cx, cy, w, h, rot, on: true, from: entryEdge(G, b, prefer) })
  }
  // 找位置时可以缩小，但不缩到下限以下（再小看不清）：一个都放不下就不放
  const sizes = (list: number[]): number[] => {
    const ok = list.filter((s) => Math.min(G.w, G.h) * s >= G.minSide - 0.5)
    return ok.length ? ok : list.slice(0, 1)
  }
  const scatterOne = (i: number, scales: number[]): boolean => {
    const step = S * 0.034
    for (const s of sizes(scales)) {
      const w = G.w * s
      const h = G.h * s
      const rot = arr.tilt ? arr.tilt * (hash01(i * 7 + 3) * 2 - 1) : 0
      const ub = rotBox({ x: 0, y: 0, w, h: h + foot }, rot)
      let best: { cx: number; cy: number; score: number } | null = null
      for (let gy = 0; ; gy += 1) {
        const cyU = A.y + ub.h / 2 + gy * step
        if (cyU + ub.h / 2 > ry1(A)) break
        for (let gx = 0; ; gx += 1) {
          const cx = A.x + ub.w / 2 + gx * step
          if (cx + ub.w / 2 > rx1(A)) break
          const b: DsRect = { x: cx - ub.w / 2, y: cyU - ub.h / 2, w: ub.w, h: ub.h }
          if (!fits(b)) continue
          const others = live()
          const near = others.length ? Math.min(...others.map((o) => Math.hypot(o.x + o.w / 2 - cx, o.y + o.h / 2 - cyU))) / S : 0.45
          const score = Math.min(near, 0.6) + 0.55 * hash01(i + 1, gx, gy)
          if (!best || score > best.score) best = { cx, cy: cyU - foot / 2, score }
        }
      }
      if (best) {
        push(best.cx, best.cy, w, h, rot)
        return true
      }
    }
    return false
  }
  const ringOne = (i: number, angles: number[]): boolean => {
    const cx0 = K.x + K.w / 2
    const cy0 = K.y + K.h / 2
    for (const s of sizes([1, 0.86, 0.74, 0.62])) {
      const w = G.w * s
      const h = G.h * s
      const uh = h + foot
      for (const ang of angles) {
        const ca = Math.cos((ang * Math.PI) / 180)
        const sa = Math.sin((ang * Math.PI) / 180)
        let ax = K.w / 2 + gap + w / 2
        let ay = K.h / 2 + gap + uh / 2
        let b: DsRect | null = null
        for (let step = 0; step < 14; step += 1) {
          const c: DsRect = { x: cx0 + ca * ax - w / 2, y: cy0 + sa * ay - uh / 2, w, h: uh }
          if (!dsHit(c, K, gap * 0.6)) {
            b = c
            break
          }
          ax += S * 0.025
          ay += S * 0.025
        }
        if (!b) continue
        const rb = rotBox(b, arr.tilt ? arr.tilt * (hash01(i + 5) * 2 - 1) : 0)
        if (!fits(rb)) continue
        push(b.x + w / 2, b.y + h / 2, w, h, arr.tilt ? arr.tilt * (hash01(i + 5) * 2 - 1) : 0)
        return true
      }
    }
    return false
  }
  const RING = [-90, -38, -142, 0, 180, 38, 142, 90, -64, -116, -14, -166, 18, 162, 64, 116]
  const ARC = [-90, -62, -118, -36, -144, -12, -168]
  const gone = (): void => {
    boxes[cur] = null
    out.push({ cx: A.x + G.w / 2, cy: A.y + G.h / 2, w: G.w * 0.5, h: G.h * 0.5, rot: 0, on: false, from: 'c', gone: true })
  }
  for (let i = 0; i < items.length; i += 1) {
    cur = i
    if (arr.zone === 'ring') {
      if (!ringOne(i, RING) && !scatterOne(i, [1, 0.8, 0.62])) gone()
    } else if (arr.zone === 'arc') {
      if (!ringOne(i, ARC) && !scatterOne(i, [0.86, 0.7])) gone()
    } else if (arr.zone === 'corners') {
      const corner = (k: number, s: number): DsRect[] => {
        const w = G.w * s
        const uh = G.h * s + foot
        const left = k % 2 === 0
        const top = k < 2
        const list: DsRect[] = []
        for (let st = 0; st < 10; st += 1) {
          const d = st * S * 0.04
          const x = left ? A.x : rx1(A) - w
          const y = top ? A.y + d : ry1(A) - uh - d
          list.push({ x, y, w, h: uh })
          const x2 = left ? A.x + d : rx1(A) - w - d
          list.push({ x: x2, y: top ? A.y : ry1(A) - uh, w, h: uh })
        }
        return list
      }
      const ORDER = [0, 1, 2, 3]
      let done = false
      for (const s of sizes([1, 0.85, 0.72, 0.6])) {
        if (done) break
        for (let off = 0; off < 4 && !done; off += 1) {
          const k = ORDER[(i + off) % 4] as number
          for (const b of corner(k, s)) {
            if (!fits(b)) continue
            push(b.x + b.w / 2, b.y + (b.h - foot) / 2, b.w, b.h - foot, 0)
            done = true
            break
          }
        }
      }
      if (!done && !scatterOne(i, [0.8, 0.62])) gone()
    } else if (!scatterOne(i, [1, 0.86, 0.74, 0.62])) gone()
  }
  return out
}

/** 编排自带的格子 */
function slotTargets(G: DsGroupGeom, items: DsItem[], n: number): DsTarget[] {
  const { W, H, arr, foot } = G
  const slots = arr.slots ?? []
  const L = Math.max(1, slots.length)
  const out: DsTarget[] = []
  for (let i = 0; i < n; i += 1) {
    const s = slots[i % L] ?? F(0.1, 0.1, 0.3, 0.2)
    const r: DsRect = { x: s.x * W, y: s.y * H, w: s.w * W, h: s.h * H }
    let w = r.w
    let h = r.h - foot
    if (arr.slotFit === 'aspect') {
      const asp = isSquare(items[i]?.sh ?? arr.shape) ? 1 : arr.aspect
      const k = Math.min(r.w / asp, r.h - foot)
      w = k * asp
      h = k
      const tiltK = arr.tilt ? 0.9 : 1
      w *= tiltK
      h *= tiltK
    }
    const rot = arr.tilt ? arr.tilt * (hash01(i * 3 + 1) * 2 - 1) : 0
    const cx = r.x + r.w / 2
    const cy = r.y + (r.h - foot) / 2
    const b = rotBox(unitRect({ cx, cy, w, h }, foot), rot)
    out.push({ cx, cy, w, h, rot, on: i + L >= n, from: entryEdge(G, b, preferEdge(G)) })
  }
  return out
}

/** 拼接：把区域分成 k 块（每行块数尽量匀、每块尽量接近方形） */
export function dsTileRects(R: DsRect, k: number, mode: 'auto' | 'cols' | 'rows', gap: number): DsRect[] {
  if (k <= 0) return []
  let rows: number[]
  if (mode === 'cols') rows = [k]
  else if (mode === 'rows') rows = Array.from({ length: k }, () => 1)
  else {
    let best: { rows: number[]; score: number } | null = null
    for (let r = 1; r <= k; r += 1) {
      const per = Math.floor(k / r)
      const extra = k % r
      const list = Array.from({ length: r }, (_, i) => per + (i < extra ? 1 : 0))
      const score = list.reduce((acc, c) => acc + Math.abs(Math.log((R.w / c / (R.h / r)) / 0.95)), 0) / r
      if (!best || score < best.score - 1e-6) best = { rows: list, score }
    }
    rows = best?.rows ?? [k]
  }
  const out: DsRect[] = []
  const rh = (R.h - gap * (rows.length - 1)) / rows.length
  rows.forEach((cnt, ri) => {
    const cw = (R.w - gap * (cnt - 1)) / cnt
    for (let ci = 0; ci < cnt; ci += 1) out.push({ x: R.x + ci * (cw + gap), y: R.y + ri * (rh + gap), w: cw, h: rh })
  })
  return out
}

/**
 * 前 n 个细节到了时，每个小窗停在哪（传送带不在这里算，见 dsFrameAt）。items = 这一组的细节（按出现排好）。
 * 结果对同一组、同一个 n 是固定的（缓存在 G 上）。
 */
export function dsTargets(G: DsGroupGeom, items: DsItem[], n: number): DsTarget[] {
  const cache = targetCache.get(G) ?? new Map<number, DsTarget[]>()
  targetCache.set(G, cache)
  const hit = cache.get(n)
  if (hit) return hit
  const out = computeTargets(G, items, n)
  cache.set(n, out)
  return out
}
const targetCache = new WeakMap<DsGroupGeom, Map<number, DsTarget[]>>()
const placeCache = new WeakMap<DsGroupGeom, DsTarget[]>()

function computeTargets(G: DsGroupGeom, items: DsItem[], n: number): DsTarget[] {
  const { arr, gap, foot } = G
  const out: DsTarget[] = []
  if (n <= 0) return out
  const prefer = preferEdge(G)
  const mk = (cx: number, cy: number, on: boolean, rot = 0, w = G.w, h = G.h): DsTarget => {
    const b = rotBox(unitRect({ cx, cy, w, h }, foot), rot)
    return { cx, cy, w, h, rot, on, from: entryEdge(G, b, prefer) }
  }
  if (arr.flow === 'tile') {
    const cells = Math.min(arr.cap, n)
    const rects = dsTileRects(G.region, cells, arr.tiles, G.S * 0.008)
    for (let i = 0; i < n; i += 1) {
      const k = i - (n - cells)
      if (k < 0) {
        const prev = dsTargets(G, items, i + cells)[i] as DsTarget
        out.push({ ...prev, on: false })
        continue
      }
      const r = rects[k] as DsRect
      out.push({ cx: r.x + r.w / 2, cy: r.y + r.h / 2, w: r.w, h: r.h, rot: 0, on: true, from: 'c' })
    }
    return out
  }
  if (arr.zone === 'slots') return slotTargets(G, items, n)
  if (arr.flow === 'place' && arr.zone !== 'callout') {
    let all = placeCache.get(G)
    if (!all || all.length < n) {
      all = placeAll(G, items.slice(0, Math.max(n, G.n)))
      placeCache.set(G, all)
    }
    const cap = arr.cap
    return all.slice(0, n).map((t, i) => ({ ...t, on: t.on && i + cap >= n }))
  }
  const lane = G.lanes[0]
  if (!lane) return Array.from({ length: n }, () => mk(G.W / 2, G.A.y + G.h / 2, false))
  const ms = (l: DsLane): number => (l.axis === 'x' ? G.w : G.h + foot)
  const at = (l: DsLane, pos: number, on: boolean, rot = 0): DsTarget => (l.axis === 'x' ? mk(pos, l.c - foot / 2, on, rot) : mk(l.c, pos - foot / 2, on, rot))
  const onLane = (l: DsLane, pos: number): boolean => pos - ms(l) / 2 >= l.a0 - 1 && pos + ms(l) / 2 <= l.a1 + 1
  const pitch = ms(lane) + gap
  const mid = (lane.a0 + lane.a1) / 2
  switch (arr.flow) {
    case 'push': {
      const A0 = arr.anchor === 'start' ? lane.a0 + ms(lane) / 2 : arr.anchor === 'end' ? lane.a1 - ms(lane) / 2 : mid
      for (let i = 0; i < n; i += 1) {
        const pos = A0 + arr.dir * (n - 1 - i) * pitch
        out.push(at(lane, pos, onLane(lane, pos)))
      }
      return out
    }
    case 'alt': {
      for (let i = 0; i < n; i += 1) {
        if (i === n - 1) {
          out.push(at(lane, mid, true))
          continue
        }
        const side = i % 2 === 0 ? -1 : 1
        let rank = 0
        for (let j = i + 1; j < n - 1; j += 1) if ((j % 2 === 0 ? -1 : 1) === side) rank += 1
        const pos = mid + side * (rank + 1) * pitch
        out.push(at(lane, pos, onLane(lane, pos)))
      }
      return out
    }
    case 'swap': {
      for (let i = 0; i < n; i += 1) out.push(at(lane, mid, i === n - 1))
      return out
    }
    case 'deck': {
      for (let i = 0; i < n; i += 1) {
        const d = n - 1 - i
        const rot = (arr.tilt || 6) * (i % 2 ? 1 : -1) * (0.55 + 0.45 * hash01(i + 11))
        const pos = mid + arr.dir * d * ms(lane) * 0.12
        const t = at(lane, pos, d < 4, rot)
        const cross = d * G.S * 0.012
        out.push(lane.axis === 'x' ? { ...t, cy: t.cy - cross } : { ...t, cx: t.cx + (lane.side === 'l' ? cross : -cross) })
      }
      return out
    }
    case 'center': {
      const m = Math.min(n, arr.cap)
      const visible = Array.from({ length: m }, (_, k) => n - m + k)
      const order = orderVisible(G, items, visible)
      for (let i = 0; i < n - m; i += 1) out.push({ ...(dsTargets(G, items, i + m)[i] as DsTarget), on: false })
      const placed = new Map<number, DsTarget>()
      order.forEach((i, k) => placed.set(i, at(lane, mid + (k - (m - 1) / 2) * pitch, true)))
      for (const i of visible) out.push(placed.get(i) as DsTarget)
      return out
    }
    case 'grid': {
      const C = Math.max(1, arr.cols)
      const rowsN = Math.ceil(Math.min(arr.cap, G.n) / C)
      const R = G.region
      const vis = Math.min(arr.cap, n)
      const visible = Array.from({ length: vis }, (_, k) => n - vis + k)
      const order = orderVisible(G, items, visible)
      for (let i = 0; i < n - vis; i += 1) out.push({ ...(dsTargets(G, items, i + vis)[i] as DsTarget), on: false })
      const placed = new Map<number, DsTarget>()
      // 网格收紧成一块、在这一列里居中（不按整列高度均分，免得上下两排隔得老远）
      const cw = Math.min(R.w / C, G.w + gap * 1.4)
      const ch = Math.min(R.h / Math.max(1, rowsN), G.h + foot + gap * 1.6)
      const gx = R.x + (R.w - cw * C) / 2
      const gy = R.y + (R.h - ch * Math.max(1, rowsN)) / 2
      order.forEach((i, k) => {
        const row = Math.floor(k / C)
        const col = k % C
        placed.set(i, mk(gx + (col + 0.5) * cw, gy + (row + 0.5) * ch - foot / 2, true))
      })
      for (const i of visible) out.push(placed.get(i) as DsTarget)
      return out
    }
    case 'place': {
      // callout：侧边竖排，按部位对齐到身上那一点，互相顶开
      const cap = arr.cap
      const vis = Math.min(cap, n)
      const visible = Array.from({ length: vis }, (_, k) => n - vis + k)
      for (let i = 0; i < n - vis; i += 1) out.push({ ...(dsTargets(G, items, i + vis)[i] as DsTarget), on: false })
      // 两侧时每个小窗固定在一侧（按它自己是第几个），换批时不会从人前面横穿过去
      const perLane: number[][] = G.lanes.map(() => [])
      for (const i of visible) (perLane[G.lanes.length > 1 ? i % 2 : 0] as number[]).push(i)
      const placed = new Map<number, DsTarget>()
      G.lanes.forEach((l, li) => {
        const list = perLane[li] as number[]
        if (!list.length) return
        const uh = G.h + foot
        const L = l.a1 - l.a0
        const want = list.map((i, k) => {
          const fallback = l.a0 + ((k + 0.5) * L) / list.length
          const p = partPoint(G, items[i]?.sl, l.side, fallback)
          return { i, y: items[i]?.sl ? p[1] : fallback, p }
        })
        want.sort((a, b) => a.y - b.y || a.i - b.i)
        // 尽量对齐到各自的部位，互相顶开：往下顶一遍、底下顶到头再往上顶一遍、最后从上往下再理一遍（不出这一列）
        const lo = l.a0 + uh / 2
        const hi = l.a1 - uh / 2
        const pitch = uh + gap
        const ys = want.map((w) => clamp(w.y, lo, hi))
        for (let k = 1; k < ys.length; k += 1) ys[k] = Math.max(ys[k] as number, (ys[k - 1] as number) + pitch)
        ys[ys.length - 1] = Math.min(ys[ys.length - 1] as number, hi)
        for (let k = ys.length - 2; k >= 0; k -= 1) ys[k] = Math.min(ys[k] as number, (ys[k + 1] as number) - pitch)
        ys[0] = Math.max(ys[0] as number, lo)
        for (let k = 1; k < ys.length; k += 1) ys[k] = Math.max(ys[k] as number, (ys[k - 1] as number) + pitch)
        want.forEach((w, k) => {
          const t = at(l, ys[k] as number, true)
          const inner = l.side === 'r' ? t.cx - t.w / 2 : t.cx + t.w / 2
          const p = partPoint(G, items[w.i]?.sl, l.side, t.cy)
          placed.set(w.i, { ...t, line: [inner, t.cy, p[0], p[1]] })
        })
      })
      for (const i of visible) out.push(placed.get(i) as DsTarget)
      return out
    }
    default: {
      // fill：均分成几格（两侧 = 左右交替），满了最早的让出来
      const cells = Math.min(arr.cap, Math.max(1, G.n))
      const vis = Math.min(cells, n)
      const visible = Array.from({ length: vis }, (_, k) => n - vis + k)
      const order = orderVisible(G, items, visible)
      for (let i = 0; i < n - vis; i += 1) out.push({ ...(dsTargets(G, items, i + vis)[i] as DsTarget), on: false })
      const lanesN = G.lanes.length
      const per = Math.ceil(cells / lanesN)
      const placed = new Map<number, DsTarget>()
      // 两侧时每个小窗固定在一侧（按它自己是第几个），满了换批时不会从人前面横穿过去
      const seen = G.lanes.map(() => 0)
      order.forEach((i, k) => {
        const li = lanesN > 1 ? i % lanesN : 0
        const slot = lanesN > 1 ? (seen[li] as number) : k
        seen[li] = (seen[li] as number) + 1
        const l = G.lanes[li] as DsLane
        const cell = (l.a1 - l.a0) / per
        const rot = arr.tilt ? arr.tilt * (hash01(i * 5 + 2) * 2 - 1) : 0
        placed.set(i, at(l, l.a0 + (slot + 0.5) * cell, true, rot))
      })
      for (const i of visible) out.push(placed.get(i) as DsTarget)
      return out
    }
  }
}

// ── 时间：这一刻主画面在哪、每个小窗在哪 ───────────────────────────────

const EPS = 1e-3

/** 一个小窗这一刻的样子（画法直接用）：geom 停稳的位置；dx / dy / scale / rot / flip / iris / alpha 是进出场叠上去的变换 */
export type DsWinState = {
  /** DsPlan.it 的下标 */
  item: number
  group: number
  /** 组内第几个 */
  k: number
  geom: DsGeom
  /** 度 */
  rot: number
  alpha: number
  scale: number
  dx: number
  dy: number
  /** 横向缩放（翻牌）：1 = 正面 */
  flip: number
  /** 圆形展开进度：1 = 完全展开 */
  iris: number
  /** 进场进度 0..1 */
  enter: number
  line?: [number, number, number, number]
  lineA: number
  /** 漂浮的竖向位移（像素） */
  bob: number
  tile: boolean
  /** 垫在主画面下面（主画面遮罩 + 素材拼底）：先画它再画主画面 */
  under: boolean
  frame: DsFrameKind
  label: DsLabel
  /** 出现了多久（秒，素材推近用） */
  age: number
}

export type DsFrame = {
  host: DsHostView
  wins: DsWinState[]
  /** 主题底露出来了（主画面不再整屏 / 有推进来的那一块 / 有拼底） */
  themed: boolean
  /** 当前组（没有 = -1） */
  group: number
  geom: DsGroupGeom | null
  /** 主画面正在挪 */
  moving: boolean
}

export type DsOpts = DsCtx & { trans?: number; float?: boolean }

const restView = (o: DsCtx): DsHostView => ({ clip: frameGeom(o.W, o.H), img: dsCoverBox(o.W, o.H, o.sw, o.sh), framed: 0, win: false })

function collapsePanel(p: DsPanel, W: number, H: number): DsRect {
  const r = p.rect
  if (p.edge === 't') return { x: r.x, y: 0, w: r.w, h: 0 }
  if (p.edge === 'b') return { x: r.x, y: H, w: r.w, h: 0 }
  if (p.edge === 'l') return { x: 0, y: r.y, w: 0, h: r.h }
  return { x: W, y: r.y, w: 0, h: r.h }
}

export function dsLerpView(a: DsHostView, b: DsHostView, t: number, W: number, H: number): DsHostView {
  if (t <= 0) return a
  if (t >= 1) return b
  const pa = a.panel
  const pb = b.panel
  let panel: DsPanel | undefined
  if (pa && pb && pa.edge === pb.edge) panel = { edge: pb.edge, rect: lerpRect(pa.rect, pb.rect, t) }
  else if (pb && !pa) panel = { edge: pb.edge, rect: lerpRect(collapsePanel(pb, W, H), pb.rect, t) }
  else if (pa && !pb) panel = { edge: pa.edge, rect: lerpRect(pa.rect, collapsePanel(pa, W, H), t) }
  else if (pa && pb) panel = t < 0.5 ? { edge: pa.edge, rect: lerpRect(pa.rect, collapsePanel(pa, W, H), t * 2) } : { edge: pb.edge, rect: lerpRect(collapsePanel(pb, W, H), pb.rect, t * 2 - 1) }
  return { clip: dsLerpGeom(a.clip, b.clip, t), img: lerpRect(a.img, b.img, t), framed: lerp(a.framed, b.framed, t), win: t < 0.5 ? a.win : b.win, ...(panel ? { panel } : {}) }
}

const geomCache = new WeakMap<DsPlan, Map<string, DsGroupGeom>>()

/** 方案里第 gi 组的几何（按方案对象 + 画幅 + 参数缓存）；face = 这一组用的人脸框（不给 = 默认） */
export function dsGroupGeomOf(plan: DsPlan, gi: number, o: DsCtx, face?: DsBox): DsGroupGeom | null {
  const g = plan.g[gi]
  if (!g) return null
  const arr = dsArr(g.ar) ?? (DS_DETAIL_ARRS[0] as DsArr)
  const fk = face ? `${r4(face.x)},${r4(face.y)},${r4(face.w)},${r4(face.h)}` : '-'
  const key = `${gi}|${o.W}x${o.H}|${o.sw}x${o.sh}|${r4(o.sb)}|${r4(o.sizeK)}|${o.labels ? 1 : 0}|${o.roundK ?? 1}|${o.zoom ?? 1}|${fk}`
  let m = geomCache.get(plan)
  if (!m) {
    m = new Map()
    geomCache.set(plan, m)
  }
  let G = m.get(key)
  if (!G) {
    G = dsGroupGeom(arr, o, face, g.i.length)
    if (m.size > 96) m.clear()
    m.set(key, G)
  }
  return G
}

function lerpTarget(a: DsTarget, b: DsTarget, t: number): DsTarget {
  if (t <= 0) return a
  if (t >= 1) return b
  const line: [number, number, number, number] | undefined =
    a.line && b.line ? [lerp(a.line[0], b.line[0], t), lerp(a.line[1], b.line[1], t), lerp(a.line[2], b.line[2], t), lerp(a.line[3], b.line[3], t)] : t < 0.5 ? a.line : b.line
  return { cx: lerp(a.cx, b.cx, t), cy: lerp(a.cy, b.cy, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t), rot: lerp(a.rot, b.rot, t), on: b.on, from: b.from, ...(line ? { line } : {}) }
}

type Fx = { dx: number; dy: number; scale: number; alpha: number; rot: number; flip: number; iris: number }

/** 进场的变换：从 from 那一侧进来（不经过禁区）/ 弹出 / 翻牌 / 展开 / 摆进来 / 缩放 / 淡入 */
function enterFx(kind: DsEnter, p: number, t: DsTarget, G: DsGroupGeom): Fx {
  const e = easeOutCubic(p)
  const fx: Fx = { dx: 0, dy: 0, scale: 1, alpha: 1, rot: 0, flip: 1, iris: 1 }
  if (p >= 1) return fx
  const from = t.from
  const travel = (k: number): void => {
    if (from === 'c') {
      fx.scale = 0.3 + 0.7 * easeOutBack(p)
      fx.alpha = clamp01(p * 4)
      return
    }
    const D = from === 't' ? t.cy + t.h / 2 + G.foot : from === 'b' ? G.H - (t.cy - t.h / 2) : from === 'l' ? t.cx + t.w / 2 : G.W - (t.cx - t.w / 2)
    const off = D * k * (1 - e)
    if (from === 't') fx.dy = -off
    else if (from === 'b') fx.dy = off
    else if (from === 'l') fx.dx = -off
    else fx.dx = off
    fx.alpha = clamp01(p * 3)
  }
  switch (kind) {
    case 'drop':
    case 'rise':
    case 'slide':
      travel(0.55)
      break
    case 'toss':
      travel(0.7)
      fx.rot = (1 - e) * (from === 'l' || from === 't' ? -14 : 14)
      fx.scale = lerp(0.8, 1, e)
      break
    case 'pop':
      fx.scale = 0.25 + 0.75 * easeOutBack(p)
      fx.alpha = clamp01(p * 4)
      break
    case 'flip':
      fx.flip = Math.max(0.02, e)
      fx.alpha = clamp01(p * 6)
      break
    case 'iris':
      fx.iris = e
      break
    case 'swing':
      fx.rot = (1 - easeOutBack(p)) * -12
      fx.scale = lerp(0.84, 1, e)
      fx.alpha = clamp01(p * 3)
      break
    case 'zoom':
      fx.scale = lerp(1.18, 1, e)
      fx.alpha = e
      break
    default:
      fx.alpha = e
  }
  return fx
}

const ENTER_SEC = 0.42
const EXIT_SEC = 0.32

/** 这一组的小窗什么时候退完（之后主画面才往回挪；下一组最好不早于这个时刻开始） */
export const dsExitEnd = (g: Pick<DsGroup, 'e' | 'i'>): number => g.e + EXIT_SEC + 0.05 * Math.max(0, g.i.length - 1)

function winState(G: DsGroupGeom, gk: number, k: number, itemIdx: number, item: DsItem, t: DsTarget, fx: Fx, extra: { alpha: number; scale: number; bob: number; age: number; enter: number; lineA: number; tile: boolean }): DsWinState {
  const arr = G.arr
  const shape = extra.tile ? 'rect' : item.sh ?? arr.shape
  const geom = dsShapeGeom({ x: t.cx - t.w / 2, y: t.cy - t.h / 2, w: t.w, h: t.h }, shape, G.S)
  return {
    item: itemIdx,
    group: gk,
    k,
    geom,
    rot: t.rot + fx.rot,
    alpha: clamp01(fx.alpha * extra.alpha),
    scale: Math.max(0.01, fx.scale * extra.scale),
    dx: fx.dx,
    dy: fx.dy,
    flip: fx.flip,
    iris: fx.iris,
    enter: extra.enter,
    ...(t.line ? { line: t.line } : {}),
    lineA: extra.lineA,
    bob: extra.bob,
    tile: extra.tile,
    under: extra.tile && arr.host === 'tiles',
    frame: extra.tile ? 'plain' : arr.frame,
    label: arr.label,
    age: extra.age
  }
}

function collectWins(out: DsWinState[], plan: DsPlan, gk: number, G: DsGroupGeom, time: number, T: number, float: boolean): void {
  const g = plan.g[gk] as DsGroup
  const items = g.i.map((i) => plan.it[i] as DsItem)
  let n = 0
  for (const it of items) if (it.t <= time + EPS) n += 1
  if (!n) return
  const arr = G.arr
  const exitX = (k: number): number => clamp01((time - g.e - k * 0.05) / EXIT_SEC)
  const enterDur = clamp(T * 0.85, 0.3, ENTER_SEC + 0.18)
  const tile = arr.flow === 'tile'
  if (arr.flow === 'belt') {
    const lane = G.lanes[0]
    if (!lane) return
    const ms = lane.axis === 'x' ? G.w : G.h + G.foot
    const pitch = ms + G.gap
    const v = G.S * 0.13
    const s0 = arr.dir > 0 ? lane.a0 + ms / 2 : lane.a1 - ms / 2
    const pos: number[] = []
    for (let i = n - 1; i >= 0; i -= 1) {
      const age = time - (items[i] as DsItem).t
      const e = easeOutCubic(clamp01(age / enterDur))
      const own = s0 + arr.dir * (v * age - (1 - e) * pitch)
      pos[i] = i === n - 1 ? own : arr.dir > 0 ? Math.max(own, (pos[i + 1] as number) + pitch) : Math.min(own, (pos[i + 1] as number) - pitch)
    }
    for (let i = 0; i < n; i += 1) {
      const p = pos[i] as number
      const beyond = arr.dir > 0 ? p + ms / 2 - lane.a1 : lane.a0 - (p - ms / 2)
      const before = arr.dir > 0 ? lane.a0 - (p - ms / 2) : p + ms / 2 - lane.a1
      const a = clamp01(1 - beyond / (ms * 0.9)) * clamp01(1 - before / ms)
      const x = exitX(i)
      if (a <= 0.01 || x >= 1) continue
      const t: DsTarget = lane.axis === 'x' ? { cx: p, cy: lane.c - G.foot / 2, w: G.w, h: G.h, rot: 0, on: true, from: 'c' } : { cx: lane.c, cy: p - G.foot / 2, w: G.w, h: G.h, rot: 0, on: true, from: 'c' }
      const item = items[i] as DsItem
      out.push(winState(G, gk, i, g.i[i] as number, item, t, { dx: 0, dy: 0, scale: 1, alpha: 1, rot: 0, flip: 1, iris: 1 }, { alpha: a * (1 - x), scale: 1 - 0.18 * x, bob: 0, age: time - item.t, enter: 1, lineA: 0, tile: false }))
    }
    return
  }
  for (let i = 0; i < n; i += 1) {
    const item = items[i] as DsItem
    const age = time - item.t
    let P = dsTargets(G, items, i + 1)[i] as DsTarget
    if (P.gone) continue
    if (tile) {
      const R = G.region
      const vertical = arr.tiles === 'rows' || (arr.tiles === 'auto' && R.h > R.w * 1.6)
      const start: DsTarget = vertical ? { ...P, cy: ry1(R), h: 0 } : { ...P, cx: rx1(R), w: 0 }
      P = lerpTarget(start, P, easeInOut(clamp01(age / T)))
    }
    let offAt = P.on ? -1 : item.t
    for (let m = i + 2; m <= n; m += 1) {
      const tm = (items[m - 1] as DsItem).t
      const Q = dsTargets(G, items, m)[i] as DsTarget
      if (!Q.on && offAt < 0) offAt = tm
      P = lerpTarget(P, Q, easeInOut(clamp01((time - tm) / T)))
    }
    let alpha = 1
    let scale = 1
    let flipOut = 1
    let swapDx = 0
    let swapDy = 0
    if (offAt >= 0) {
      const lanesMove = arr.flow === 'push' || arr.flow === 'alt'
      const x = clamp01((time - offAt - (lanesMove ? T * 0.45 : 0)) / (lanesMove ? T * 0.55 : EXIT_SEC))
      if (x >= 1) continue
      alpha *= 1 - x
      if (arr.flow === 'swap') {
        if (arr.enter === 'flip') flipOut = Math.max(0.02, 1 - x)
        else {
          const off = (arr.enter === 'slide' ? G.S * 0.12 : 0) * easeOutCubic(x)
          if (P.from === 't') swapDy = -off
          else if (P.from === 'b') swapDy = off
          else if (P.from === 'l') swapDx = -off
          else if (P.from === 'r') swapDx = off
        }
      } else if (!lanesMove) scale *= 1 - 0.2 * x
      if (lanesMove) {
        const r = unitRect(P, 0)
        const inside = Math.max(0, Math.min(rx1(r), G.W) - Math.max(r.x, 0)) * Math.max(0, Math.min(ry1(r), G.H) - Math.max(r.y, 0))
        alpha *= clamp01(inside / Math.max(1, r.w * r.h) * 1.2)
      }
    }
    const x = exitX(i)
    if (x >= 1) continue
    alpha *= 1 - x
    scale *= 1 - 0.18 * x
    // 单窗切换：新的翻进来要等旧的翻过去一半
    const delay = arr.flow === 'swap' && i > 0 && arr.enter === 'flip' ? EXIT_SEC * 0.7 : 0
    const p = clamp01((age - delay) / enterDur)
    if (p <= 0 && delay > 0) continue
    const fx = tile ? { dx: 0, dy: 0, scale: 1, alpha: clamp01(age / (T * 0.6)), rot: 0, flip: 1, iris: 1 } : enterFx(arr.enter, p, P, G)
    fx.flip *= flipOut
    fx.dx += swapDx
    fx.dy += swapDy
    const settled = p >= 1 && offAt < 0
    const bob = float && arr.float && settled ? Math.sin((time * 2 * Math.PI) / 3.2 + i * 1.7) * G.S * 0.006 : 0
    out.push(winState(G, gk, i, g.i[i] as number, item, P, fx, { alpha, scale, bob, age, enter: p, lineA: clamp01((age - enterDur * 0.6) / 0.3) * (1 - x) * (offAt >= 0 ? 0 : 1), tile }))
  }
}

/**
 * 这一刻的画面（画法和自检都用它）：主画面的遮罩 / 位置 / 推进来的那一块，每个小窗的位置和进出场变换。
 * faces[gi] = 第 gi 组用的人脸框（工具量的 fb 对得上主画面就用它，否则用片段的人脸框；不给 = 默认）。
 */
export function dsFrameAt(plan: DsPlan, time: number, o: DsOpts, faces?: ReadonlyArray<DsBox | undefined>): DsFrame {
  const { W, H } = o
  const T = clamp(o.trans ?? 0.5, 0.2, 1.2)
  const rest = restView(o)
  const groups = plan.g
  let gi = -1
  for (let i = 0; i < groups.length; i += 1) {
    if ((groups[i] as DsGroup).t <= time + EPS) gi = i
    else break
  }
  const geomOf = (i: number): DsGroupGeom | null => dsGroupGeomOf(plan, i, o, faces?.[i])
  let host = rest
  let moving = false
  let geom: DsGroupGeom | null = null
  if (gi >= 0) {
    const g = groups[gi] as DsGroup
    const G = geomOf(gi)
    if (G) {
      geom = G
      const prev = gi > 0 ? (groups[gi - 1] as DsGroup) : undefined
      const from = prev && g.t - prev.e < T * 0.95 ? geomOf(gi - 1)?.host ?? rest : rest
      const pin = clamp01((time - g.t) / T)
      let v = dsLerpView(from, G.host, easeInOut(pin), W, H)
      moving = pin < 1
      // 小窗先退场，主画面再回去（不然主画面往回挪的时候会钻到还没退完的小窗下面）
      const outStart = dsExitEnd(g)
      if (time >= outStart) {
        const next = groups[gi + 1]
        if (!next || next.t - outStart >= T * 0.95) {
          const pout = clamp01((time - outStart) / T)
          v = dsLerpView(v, rest, easeInOut(pout), W, H)
          moving = pout < 1
        }
      }
      host = v
    }
  }
  const wins: DsWinState[] = []
  for (const k of [gi - 1, gi]) {
    if (k < 0) continue
    const g = groups[k] as DsGroup
    if (time > dsExitEnd(g) + 0.05) continue
    const G = geomOf(k)
    if (G) collectWins(wins, plan, k, G, time, T, o.float !== false)
  }
  const fullClip = host.clip.x <= 0.5 && host.clip.y <= 0.5 && host.clip.w >= W - 1 && host.clip.h >= H - 1 && host.clip.r.every((c) => c.rx < 0.5)
  const fullImg = host.img.x <= 0.5 && host.img.y <= 0.5 && rx1(host.img) >= W - 0.5 && ry1(host.img) >= H - 0.5
  return { host, wins, themed: !fullClip || !fullImg || Boolean(host.panel) || host.framed > 0.01 || wins.some((w) => w.tile), group: gi, geom, moving }
}

/** 一个小窗这一刻实际画出来的外接框（含进出场位移 / 缩放 / 旋转 / 漂浮 / 下沿标签）：自检用 */
export function dsWinBox(w: DsWinState, foot = 0): DsRect {
  const g = w.geom
  const sx = w.scale * Math.abs(w.flip)
  const sy = w.scale
  const cx = g.x + g.w / 2 + w.dx
  const cy = g.y + g.h / 2 + w.dy + w.bob
  const base: DsRect = { x: cx - (g.w * sx) / 2, y: cy - (g.h * sy) / 2, w: g.w * sx, h: g.h * sy + foot * sy }
  return rotBox(base, w.rot)
}

// ── 自动挑编排 ───────────────────────────────────────────────────────

export type DsPickHint = {
  /** 这一组几个细节 */
  n: number
  /** 点名的编排（认不出就自动挑） */
  want?: string
  /** 这一组的人脸框（源画面 0–1） */
  face?: DsBox
}

const DETAIL_FAMILY_ORDER: readonly DsFamily[] = ['row', 'push', 'ring', 'tiles', 'board', 'scatter', 'belt', 'callout', 'stack', 'swap', 'deck', 'corner']
const OUTFIT_FAMILY_ORDER: readonly DsFamily[] = ['edge', 'board', 'callout', 'tiles', 'stack', 'belt', 'swap', 'deck', 'scatter']

/** replaced = 点名的编排放不下（小窗会小于下限），换成了 id；wantSide = 点名那个的小窗短边（像素） */
export type DsPick = { id: string; cramped: boolean; picked: 'want' | 'auto'; replaced?: string; wantSide?: number }

/**
 * 每组挑一个编排：点名的照用；其余从模板优先的（prefer）开始、按分组轮着挑：
 * 合这个画幅、地方够（这一组的人脸框下不挤）、相邻两组换一类、最近用过的不重复；
 * 一个细节的组少用传送带，细节多的组少用固定格子的编排。families = 只用这几类。
 */
export function dsPickArrangements(hints: DsPickHint[], c: DsCtx, board: DsBoard, o: { families?: readonly DsFamily[]; prefer?: readonly string[]; strictWant?: boolean } = {}): DsPick[] {
  const ratio = c.W / Math.max(1, c.H)
  const orient: 'p' | 'l' | 'sq' = ratio < 0.8 ? 'p' : ratio > 1.25 ? 'l' : 'sq'
  const fam = o.families?.length ? new Set(o.families) : null
  const list = (board === 'outfit' ? DS_OUTFIT_ARRS : DS_DETAIL_ARRS).filter((a) => !fam || fam.has(a.family))
  const order = board === 'outfit' ? OUTFIT_FAMILY_ORDER : DETAIL_FAMILY_ORDER
  const preferred = (o.prefer ?? []).map((id) => dsArr(id, board)).filter((a): a is DsArr => Boolean(a) && list.includes(a as DsArr))
  const out: DsPick[] = []
  const recent: string[] = []
  const families: DsFamily[] = []
  let lastFamily = ''
  hints.forEach((hint, gi) => {
    let replaced: { id: string; side: number } | null = null
    if (hint.want) {
      const a = dsArr(hint.want, board)
      const G = a ? dsGroupGeom(a, c, hint.face, hint.n) : null
      // strictWant：点名的放不下（小窗会小于下限 / 压脸只能改散落）就自动换一个放得下的，并告诉调用方换了
      if (a && G && G.cramped && o.strictWant) replaced = { id: a.id, side: Math.round(Math.min(G.w, G.h)) }
      else if (a && G) {
        out.push({ id: a.id, cramped: G.cramped, picked: 'want' })
        recent.push(a.id)
        lastFamily = a.family
        families.push(a.family)
        return
      }
    }
    // 候选：模板优先的（从上次用到的位置往后轮）→ 其余按分组交错
    const rot = gi % Math.max(1, preferred.length)
    const pref = [...preferred.slice(rot), ...preferred.slice(0, rot)]
    const groups = order.map((f) => list.filter((a) => a.family === f && !pref.includes(a)))
    const rest: DsArr[] = []
    for (let i = 0; rest.length < list.length - pref.length; i += 1) {
      let added = false
      for (const g of groups) {
        const a = g[(i + gi) % Math.max(1, g.length)]
        if (i < g.length && a && !rest.includes(a)) {
          rest.push(a)
          added = true
        }
      }
      if (!added && i > list.length) break
    }
    const cands = [...pref, ...rest]
    const okOrient = (a: DsArr): boolean => a.orient === 'any' || orient === 'sq' || a.orient === orient
    const soft = (a: DsArr, strict: boolean): boolean => {
      if (!strict) return true
      if (a.family === lastFamily || (cands.length > 12 && families.slice(-2).includes(a.family))) return false
      if (recent.slice(-3).includes(a.id)) return false
      if (hint.n === 1 && a.flow === 'belt') return false
      if (hint.n > a.cap && (a.flow === 'fill' || a.flow === 'center' || a.flow === 'grid' || a.zone === 'slots')) return false
      if (hint.n >= 3 && a.flow === 'swap') return false
      return true
    }
    let chosen: { a: DsArr; cramped: boolean } | null = null
    for (const strict of [true, false]) {
      for (const a of cands) {
        if (!okOrient(a) || !soft(a, strict)) continue
        const G = dsGroupGeom(a, c, hint.face, hint.n)
        if (G.cramped) continue
        chosen = { a, cramped: false }
        break
      }
      if (chosen) break
    }
    if (!chosen) {
      const a = cands.find(okOrient) ?? cands[0] ?? (list[0] as DsArr)
      chosen = { a, cramped: true }
    }
    out.push({ id: chosen.a.id, cramped: chosen.cramped, picked: 'auto', ...(replaced ? { replaced: replaced.id, wantSide: replaced.side } : {}) })
    recent.push(chosen.a.id)
    lastFamily = chosen.a.family
    families.push(chosen.a.family)
  })
  return out
}

// ── 自检 ─────────────────────────────────────────────────────────────

export type DsIssue = { arr: string; scene: string; what: string; hard: boolean }

/** 自检用的几种人脸（源画面 0–1）：美妆类按近景口播，穿搭类按全身 */
export const DS_TEST_FACES: Readonly<Record<DsBoard, ReadonlyArray<readonly [string, DsBox]>>> = {
  detail: [
    ['近景居中', { x: 0.3, y: 0.27, w: 0.48, h: 0.33 }],
    ['中景', { x: 0.38, y: 0.2, w: 0.24, h: 0.16 }],
    ['脸偏左', { x: 0.16, y: 0.24, w: 0.32, h: 0.2 }],
    ['脸偏右', { x: 0.52, y: 0.24, w: 0.32, h: 0.2 }],
    ['脸很高', { x: 0.36, y: 0.08, w: 0.28, h: 0.17 }],
    ['脸偏低（桌面 / 半身）', { x: 0.39, y: 0.36, w: 0.22, h: 0.14 }]
  ],
  outfit: [
    ['全身居中', { x: 0.45, y: 0.1, w: 0.1, h: 0.07 }],
    ['全身偏左', { x: 0.28, y: 0.12, w: 0.1, h: 0.07 }],
    ['半身', { x: 0.4, y: 0.14, w: 0.2, h: 0.12 }]
  ]
}

/**
 * 每个编排在 W×H、几种人脸、几种个数下逐帧跑一遍：
 * 小窗（含进出场动画、漂浮、标签）任何一帧都不压到人脸；人脸不出画面、不进字幕区；停稳后小窗不出画面、互相不重叠（叠放 / 拼贴除外）；
 * 默认人脸下地方够（不够只提示）。sb = 字幕区高度。
 */
export function dsIssues(W: number, H: number, sb = 0.17, sw = 1080, sh = 1920): DsIssue[] {
  const out: DsIssue[] = []
  for (const arr of DS_ARRS) {
    const faces = DS_TEST_FACES[arr.board]
    faces.forEach(([scene, face], fi) => {
      for (const n of [1, 3, Math.min(7, arr.cap + 1)]) {
        const c: DsOpts = { W, H, sw, sh, sb, sizeK: 1, labels: true, trans: 0.5, float: true }
        const items: DsItem[] = Array.from({ length: n }, (_, k) => ({ t: 1 + k * 0.7, m: `m${k}`, lb: '口红', ...(arr.board === 'outfit' ? { sl: (['top', 'bottom', 'shoes', 'bag', 'outer', 'hat', 'acc'] as DsRole[])[k % 7] } : { sl: (['lips', 'eyes', 'cheek', 'brows'] as DsRole[])[k % 4] }) }))
        const plan: DsPlan = { v: 1, it: items, g: [{ t: 0.5, e: 1 + n * 0.7 + 2, ar: arr.id, i: items.map((_, k) => k) }], sb }
        const G = dsGroupGeom(arr, c, face, n)
        if (fi === 0 && n === 3 && G.cramped) out.push({ arr: `${dsArrCode(arr)} ${arr.id}`, scene, what: `地方太挤（小窗缩到 ${Math.round(G.scale * 100)}%）`, hard: false })
        const end = (plan.g[0] as DsGroup).e + 1
        let faceHit = ''
        let faceOut = ''
        for (let t = 0.4; t <= end; t += 0.04) {
          const f = dsFrameAt(plan, t, c, [face])
          const fp = mapBox(face, f.host.img)
          const hostWin = f.host.win ? { x: f.host.clip.x, y: f.host.clip.y, w: f.host.clip.w, h: f.host.clip.h } : null
          // 只看停稳的帧：挪动中是两个停稳状态之间直线插值，脸的位置也在两者之间
          if (!faceOut && !f.moving && (fp.y + fp.h > H * (1 - sb) + 2 || fp.y < -1 || fp.x < -1 || fp.x + fp.w > W + 1) && !hostWin) {
            const f0 = mapBox(face, dsCoverBox(W, H, sw, sh))
            const worse = fp.y + fp.h > Math.max(H * (1 - sb), f0.y + f0.h) + 2 || fp.x < Math.min(0, f0.x) - 1 || fp.x + fp.w > Math.max(W, f0.x + f0.w) + 1 || fp.y < Math.min(0, f0.y) - 1
            if (worse) faceOut = `${t.toFixed(2)}s 人脸被挪出画面 / 进了字幕区`
          }
          for (const w of f.wins) {
            if (w.alpha < 0.03 || w.tile) continue
            const b = dsWinBox(w, w.label === 'badge' ? G.foot : 0)
            const target = hostWin ?? fp
            if (dsHit(b, target, -1)) {
              faceHit = `${t.toFixed(2)}s 第 ${w.k + 1} 个小窗压到${hostWin ? '主画面窗口' : '人脸'}（n=${n}）`
              break
            }
          }
          if (faceHit) break
        }
        if (faceHit) out.push({ arr: `${dsArrCode(arr)} ${arr.id}`, scene, what: faceHit, hard: true })
        if (faceOut) out.push({ arr: `${dsArrCode(arr)} ${arr.id}`, scene, what: faceOut, hard: true })
        // 停稳那一刻：不出画面、互不重叠
        const settle = dsFrameAt(plan, 1 + (n - 1) * 0.7 + 1.2, c, [face])
        const boxes = settle.wins.filter((w) => w.alpha > 0.95 && !w.tile).map((w) => ({ w, b: dsWinBox(w, w.label === 'badge' ? G.foot : 0) }))
        for (const { w, b } of boxes) {
          if (b.x < -2 || b.y < -2 || rx1(b) > W + 2 || ry1(b) > H + 2) {
            out.push({ arr: `${dsArrCode(arr)} ${arr.id}`, scene, what: `停稳后第 ${w.k + 1} 个小窗出了画面（n=${n}）`, hard: !G.cramped })
            break
          }
        }
        if (arr.flow !== 'deck') {
          let overlap = ''
          for (let a = 0; a < boxes.length && !overlap; a += 1) {
            for (let b = a + 1; b < boxes.length; b += 1) {
              const A1 = (boxes[a] as { b: DsRect }).b
              const B1 = (boxes[b] as { b: DsRect }).b
              const ix = Math.max(0, Math.min(rx1(A1), rx1(B1)) - Math.max(A1.x, B1.x))
              const iy = Math.max(0, Math.min(ry1(A1), ry1(B1)) - Math.max(A1.y, B1.y))
              if (ix * iy > 0.04 * Math.min(A1.w * A1.h, B1.w * B1.h)) {
                overlap = `停稳后小窗互相重叠（n=${n}）`
                break
              }
            }
          }
          if (overlap) out.push({ arr: `${dsArrCode(arr)} ${arr.id}`, scene, what: overlap, hard: !G.cramped })
        }
      }
    })
  }
  return out
}
