/**
 * 风格套件的画面排版：18 套，每套横屏（16:9 及更宽、3:4 / 4:5 / 1:1 也按横屏表等比放）和 9:16 竖屏各一张几何表。
 * 字幕位：9:16 在离底部约 1/3（subtitleLayout 的 PORTRAIT_CAPTION_*，中心 0.632），区域分上层 0.04–0.56、下层 0.71–0.95；
 * 其余画幅字幕在底部（中心约 0.905），区域下沿不过 0.845。铺满的主画面（shape full）字幕压在画面上。
 * 区域之间互不重叠（斜切的两扇窗按斜边分开）。
 */
export type KitRect = [number, number, number, number]
export type KitRole = 'host' | 'mat' | 'kw' | 'em' | 'mg' | 'decor' | 'title'
/** rect 圆角矩形 / circle 圆窗 / slantR 右边斜切 / slantL 左边斜切 / slantD 下边斜切 / slantU 上边斜切 / arch 拱门 / full 铺满 */
export type KitShape = 'rect' | 'circle' | 'slantR' | 'slantL' | 'slantD' | 'slantU' | 'arch' | 'full'
export type KitRegion = { role: KitRole; r: KitRect; shape?: KitShape; tilt?: number; vertical?: boolean }
export type KitLayout = { id: string; name: string; land: KitRegion[]; port: KitRegion[] }

const R = (role: KitRole, r: KitRect, extra: Omit<KitRegion, 'role' | 'r'> = {}): KitRegion => ({ role, r, ...extra })

export const KIT_LAYOUTS: readonly KitLayout[] = [
  {
    id: 'side-r', name: '侧栏讲解·人在右',
    land: [R('host', [0.46, 0.07, 0.95, 0.83]), R('kw', [0.05, 0.12, 0.42, 0.33]), R('em', [0.05, 0.37, 0.42, 0.68]), R('decor', [0.05, 0.71, 0.2, 0.83])],
    port: [R('host', [0.06, 0.04, 0.94, 0.56]), R('kw', [0.06, 0.71, 0.94, 0.79]), R('em', [0.06, 0.81, 0.94, 0.94])]
  },
  {
    id: 'side-l', name: '侧栏讲解·人在左',
    land: [R('host', [0.05, 0.07, 0.54, 0.83]), R('kw', [0.58, 0.12, 0.95, 0.33]), R('em', [0.58, 0.37, 0.95, 0.68]), R('decor', [0.8, 0.71, 0.95, 0.83])],
    port: [R('host', [0.06, 0.04, 0.94, 0.56]), R('kw', [0.06, 0.71, 0.4, 0.94]), R('em', [0.43, 0.71, 0.94, 0.94])]
  },
  {
    id: 'center', name: '居中大窗·顶签',
    land: [R('host', [0.17, 0.15, 0.83, 0.83]), R('kw', [0.17, 0.035, 0.6, 0.125]), R('em', [0.63, 0.035, 0.83, 0.125]), R('decor', [0.86, 0.15, 0.97, 0.36]), R('decor', [0.03, 0.62, 0.14, 0.83])],
    port: [R('kw', [0.06, 0.03, 0.7, 0.09]), R('host', [0.05, 0.1, 0.95, 0.56]), R('em', [0.06, 0.71, 0.94, 0.86]), R('decor', [0.06, 0.875, 0.3, 0.95])]
  },
  {
    id: 'full', name: '全幅口播·角标',
    land: [R('host', [0, 0, 1, 1], { shape: 'full' }), R('kw', [0.045, 0.06, 0.42, 0.17]), R('em', [0.045, 0.6, 0.46, 0.8])],
    port: [R('host', [0, 0, 1, 1], { shape: 'full' }), R('kw', [0.06, 0.05, 0.72, 0.11]), R('em', [0.06, 0.72, 0.94, 0.86])]
  },
  {
    id: 'mat-main', name: '素材主窗·真人小窗',
    land: [R('mat', [0.05, 0.07, 0.68, 0.83]), R('kw', [0.71, 0.07, 0.95, 0.24]), R('em', [0.71, 0.27, 0.95, 0.44]), R('host', [0.71, 0.47, 0.95, 0.83])],
    port: [R('mat', [0.05, 0.04, 0.95, 0.56]), R('host', [0.06, 0.71, 0.4, 0.94]), R('kw', [0.44, 0.71, 0.94, 0.8]), R('em', [0.44, 0.82, 0.94, 0.94])]
  },
  {
    id: 'pair', name: '双窗并置',
    land: [R('kw', [0.05, 0.04, 0.62, 0.13]), R('host', [0.05, 0.16, 0.49, 0.83]), R('mat', [0.51, 0.16, 0.95, 0.83])],
    port: [R('mat', [0.05, 0.04, 0.95, 0.295]), R('host', [0.05, 0.31, 0.95, 0.56]), R('kw', [0.06, 0.71, 0.94, 0.8]), R('em', [0.06, 0.82, 0.94, 0.94])]
  },
  {
    id: 'triptych', name: '三联画',
    land: [R('mat', [0.03, 0.22, 0.3, 0.72], { tilt: -3 }), R('host', [0.33, 0.07, 0.67, 0.83]), R('mat', [0.7, 0.22, 0.97, 0.72], { tilt: 3 }), R('kw', [0.03, 0.05, 0.3, 0.17]), R('em', [0.7, 0.745, 0.97, 0.835])],
    port: [R('mat', [0.02, 0.16, 0.19, 0.44], { tilt: -3 }), R('host', [0.21, 0.04, 0.79, 0.56]), R('mat', [0.81, 0.16, 0.98, 0.44], { tilt: 3 }), R('kw', [0.06, 0.71, 0.94, 0.8]), R('em', [0.06, 0.82, 0.94, 0.94])]
  },
  {
    id: 'quad', name: '四宫格',
    land: [R('host', [0.05, 0.07, 0.495, 0.445]), R('mat', [0.505, 0.07, 0.95, 0.445]), R('mat', [0.05, 0.455, 0.495, 0.83]), R('em', [0.505, 0.455, 0.95, 0.83])],
    port: [R('host', [0.05, 0.04, 0.495, 0.295]), R('mat', [0.505, 0.04, 0.95, 0.295]), R('mat', [0.05, 0.305, 0.495, 0.56]), R('kw', [0.505, 0.305, 0.95, 0.56]), R('em', [0.06, 0.71, 0.94, 0.93])]
  },
  {
    id: 'slant', name: '斜切分屏',
    land: [R('kw', [0.04, 0.035, 0.55, 0.135]), R('host', [0.04, 0.16, 0.56, 0.83], { shape: 'slantR' }), R('mat', [0.515, 0.16, 0.96, 0.83], { shape: 'slantL' })],
    port: [R('host', [0.04, 0.04, 0.96, 0.33], { shape: 'slantD' }), R('mat', [0.04, 0.29, 0.96, 0.56], { shape: 'slantU' }), R('kw', [0.06, 0.71, 0.94, 0.8]), R('em', [0.06, 0.82, 0.94, 0.94])]
  },
  {
    id: 'pip', name: '素材铺满·画中画',
    land: [R('mat', [0, 0, 1, 1], { shape: 'full' }), R('host', [0.74, 0.47, 0.955, 0.83], { shape: 'circle' }), R('kw', [0.045, 0.06, 0.45, 0.17]), R('em', [0.045, 0.62, 0.5, 0.82])],
    port: [R('mat', [0, 0, 1, 1], { shape: 'full' }), R('kw', [0.06, 0.05, 0.72, 0.11]), R('host', [0.6, 0.36, 0.95, 0.556], { shape: 'circle' }), R('em', [0.06, 0.72, 0.94, 0.86])]
  },
  {
    id: 'circle', name: '圆窗真人·卡片列',
    land: [R('host', [0.05, 0.1, 0.43, 0.8], { shape: 'circle' }), R('kw', [0.48, 0.07, 0.86, 0.19]), R('em', [0.48, 0.23, 0.95, 0.68]), R('decor', [0.48, 0.71, 0.66, 0.83])],
    port: [R('host', [0.12, 0.04, 0.88, 0.47], { shape: 'circle' }), R('kw', [0.06, 0.485, 0.94, 0.555]), R('em', [0.06, 0.71, 0.94, 0.94])]
  },
  {
    id: 'masthead', name: '杂志刊头',
    land: [R('title', [0.05, 0.04, 0.95, 0.24]), R('em', [0.05, 0.28, 0.38, 0.83]), R('host', [0.41, 0.28, 0.95, 0.83])],
    port: [R('title', [0.05, 0.03, 0.95, 0.15]), R('host', [0.05, 0.165, 0.95, 0.56]), R('em', [0.06, 0.71, 0.94, 0.94])]
  },
  {
    id: 'filmstrip', name: '胶片条',
    land: [R('host', [0.2, 0.05, 0.74, 0.56]), R('kw', [0.77, 0.07, 0.95, 0.54], { vertical: true }), R('mat', [0.05, 0.6, 0.335, 0.83]), R('mat', [0.357, 0.6, 0.643, 0.83]), R('mat', [0.665, 0.6, 0.95, 0.83])],
    port: [R('host', [0.05, 0.04, 0.95, 0.4]), R('mat', [0.05, 0.42, 0.33, 0.56]), R('mat', [0.36, 0.42, 0.64, 0.56]), R('mat', [0.67, 0.42, 0.95, 0.56]), R('kw', [0.06, 0.71, 0.94, 0.8]), R('em', [0.06, 0.82, 0.94, 0.94])]
  },
  {
    id: 'ell', name: 'L 形包围',
    land: [R('host', [0.05, 0.07, 0.66, 0.6]), R('kw', [0.69, 0.07, 0.95, 0.6], { vertical: true }), R('em', [0.05, 0.64, 0.95, 0.83])],
    port: [R('host', [0.05, 0.04, 0.68, 0.56]), R('kw', [0.71, 0.04, 0.95, 0.56], { vertical: true }), R('em', [0.06, 0.71, 0.94, 0.94])]
  },
  {
    id: 'chapter', name: '章节页',
    land: [R('title', [0.06, 0.16, 0.6, 0.66]), R('host', [0.65, 0.22, 0.95, 0.83], { shape: 'arch' }), R('decor', [0.06, 0.7, 0.24, 0.83]), R('kw', [0.27, 0.72, 0.6, 0.82])],
    port: [R('title', [0.06, 0.05, 0.94, 0.3]), R('host', [0.2, 0.32, 0.8, 0.56], { shape: 'arch' }), R('em', [0.06, 0.71, 0.94, 0.86]), R('decor', [0.06, 0.87, 0.3, 0.95])]
  },
  {
    id: 'timeline', name: '时间轴讲解',
    land: [R('host', [0.05, 0.07, 0.42, 0.83]), R('kw', [0.46, 0.07, 0.95, 0.17]), R('mg', [0.46, 0.21, 0.95, 0.83])],
    port: [R('host', [0.05, 0.04, 0.95, 0.56]), R('mg', [0.05, 0.71, 0.95, 0.95])]
  },
  {
    id: 'dashboard', name: '数据看板',
    land: [R('host', [0.05, 0.07, 0.33, 0.45]), R('kw', [0.05, 0.49, 0.33, 0.83]), R('mg', [0.36, 0.07, 0.95, 0.83])],
    port: [R('mg', [0.05, 0.04, 0.95, 0.56]), R('host', [0.06, 0.71, 0.4, 0.94]), R('kw', [0.44, 0.71, 0.94, 0.94])]
  },
  {
    // 三维动效 风格19 纸绘主播：主播（真人或角色）居中，左边 MG / 素材，右边关键词和重点句，字幕在主播下方；9:16 上方 MG、中间主播、下方关键词
    id: 'host-center', name: '主播居中·左演示右关键词',
    land: [R('mg', [0.035, 0.12, 0.315, 0.74]), R('host', [0.335, 0.06, 0.665, 0.835]), R('kw', [0.685, 0.12, 0.965, 0.36]), R('em', [0.685, 0.4, 0.965, 0.74])],
    port: [R('mg', [0.06, 0.035, 0.94, 0.3]), R('host', [0.18, 0.315, 0.82, 0.56]), R('kw', [0.06, 0.71, 0.94, 0.8]), R('em', [0.06, 0.82, 0.94, 0.94])]
  },
  {
    id: 'columns', name: '竖排双柱',
    land: [R('kw', [0.05, 0.07, 0.19, 0.83], { vertical: true }), R('host', [0.22, 0.07, 0.78, 0.83]), R('em', [0.81, 0.07, 0.95, 0.83], { vertical: true })],
    port: [R('kw', [0.03, 0.04, 0.15, 0.56], { vertical: true }), R('host', [0.17, 0.04, 0.83, 0.56]), R('em', [0.85, 0.04, 0.97, 0.56], { vertical: true }), R('decor', [0.06, 0.71, 0.3, 0.93]), R('decor', [0.7, 0.71, 0.94, 0.93])]
  }
]

export const KIT_LAYOUT_IDS = KIT_LAYOUTS.map((l) => l.id)
export function kitLayout(id: string | number): KitLayout {
  if (typeof id === 'number') return KIT_LAYOUTS[((Math.trunc(id) % KIT_LAYOUTS.length) + KIT_LAYOUTS.length) % KIT_LAYOUTS.length] as KitLayout
  return KIT_LAYOUTS.find((l) => l.id === id) ?? (KIT_LAYOUTS[0] as KitLayout)
}
/** 9:16 才用竖屏表（字幕在离底部 1/3）；其余画幅用横屏表 */
export const kitPortrait = (aspect: number): boolean => aspect < 0.67

/**
 * 按画幅取一套排版的区域：
 * - 9:16（< 0.67）：竖屏表，字幕在离底部约 1/3；
 * - 3:4、4:5、1:1、5:4（0.67–1.25）：从竖屏表的上下结构换算，上层 0.04–0.56 拉到 0.04–0.60，下层 0.71–0.95 收到 0.635–0.845，
 *   字幕回到底部（中心约 0.905）；横屏表放进这些方一点的画幅里窗口会被挤成细长条，所以不用横屏表；
 * - 4:3 及更宽（≥ 1.25）：横屏表。
 */
export function kitRegions(layout: KitLayout, aspect: number): KitRegion[] {
  return fitWindows(pickRegions(layout, aspect), aspect)
}
/** 真人 / 素材窗压得太扁（宽高比超过 2.4，例：21:9 的格子、1:1 的上下并置）就收窄居中；斜切的一对不动 */
function fitWindows(regs: KitRegion[], aspect: number): KitRegion[] {
  return regs.map((rg) => {
    if ((rg.role !== 'host' && rg.role !== 'mat') || rg.shape === 'full' || /^slant/.test(rg.shape ?? '')) return rg
    const w = rg.r[2] - rg.r[0], h = rg.r[3] - rg.r[1]
    if ((w * aspect) / h <= 2.4) return rg
    const nw = (h * 2.4) / aspect, cx = (rg.r[0] + rg.r[2]) / 2
    return { ...rg, r: [cx - nw / 2, rg.r[1], cx + nw / 2, rg.r[3]] as KitRect }
  })
}
function pickRegions(layout: KitLayout, aspect: number): KitRegion[] {
  if (aspect < 0.67) return layout.port
  if (aspect >= 1.25) return layout.land
  const map = (y: number): number => (y <= 0.565 ? 0.04 + ((y - 0.04) * (0.6 - 0.04)) / (0.56 - 0.04) : 0.635 + ((Math.min(0.95, y) - 0.71) * (0.845 - 0.635)) / (0.95 - 0.71))
  return layout.port.map((rg) => {
    if (rg.shape === 'full') return rg
    const y0 = rg.r[1] >= 0.69 ? Math.max(0.635, map(rg.r[1])) : map(rg.r[1])
    const y1 = rg.r[3] >= 0.69 ? Math.max(y0 + 0.02, map(rg.r[3])) : map(rg.r[3])
    return { ...rg, r: [rg.r[0], y0, rg.r[2], y1] as KitRect }
  })
}
