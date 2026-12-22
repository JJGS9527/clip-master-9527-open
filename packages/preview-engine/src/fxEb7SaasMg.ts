/**
 * 三维动效 风格6「SaaS 产品宣传片」的三维 MG 模板（不是画布零件）：动效窗口「SaaS 网页动效 · 3D 产品镜头」和
 * 视频效果窗口「三维动效 · SaaS 网页动效」里各列一份，编排工具 的 plan 里写 scene: "mg-<key>"。
 *
 * 真正的画面是 resources/mg/examples/<example>.html（three.js + 景深 / 运动模糊 / 辉光，MGKit.saas3d），要离屏渲染成视频。
 * 这里的 draw / painter 只画面板上的预览（预览图是成片抽的 8 帧横条，桌面端 registerSaasMgSprites 登记进来）；
 * 双击 / 拖到时间线时桌面端拦下来（store 的 externalInsert），渲染 MG 场景、把成片当普通视频片段放上去。
 */
import type { MotionAssetDef } from './motion'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { timeOf } from './fxWgKit'
import { notifyMotionImagesChanged } from './motionImages'

export type SaasMgTemplate = {
  /** plan 里写 mg-<key>；动效 id eb7p-mg-<key>，视频效果 id fx-eb7p-mg-<key> */
  key: string
  /** resources/mg/examples 里的示例名 */
  example: string
  cn: string
  /** 原始时长（秒）。编排工具 会按这一段的长度整体变速（0.5–2 倍），超出范围的部分截掉 / 停在最后 */
  sec: number
  note: string
  /** 能改的参数（和 examples/index.json 里这个示例的 params 一致） */
  params: string[]
}

export const SAAS_MG_TEMPLATES: ReadonlyArray<SaasMgTemplate> = [
  {
    key: 'phone-macro',
    example: 'saas3d-phone-macro',
    cn: '暗场手机微距',
    sec: 16.5,
    note: '手机贴着机身拍，浅景深；屏幕 UI 一层层浮起来，收尾标语 + 标识',
    params: ['lines', 'tagline', 'brand', 'finish', 'screens', 'tabbar', 'tabbarBase', 'layers']
  },
  {
    key: 'laptop-dolly',
    example: 'saas3d-laptop-dolly',
    cn: '笔记本推轨',
    sec: 14,
    note: '贴着键盘推向屏幕、拉焦到时间线片段，侧面掠过、预览浮起，正面拉远 + 倒影 + 标题',
    params: ['lines', 'title', 'subtitle', 'finish', 'screen', 'preview', 'clip']
  },
  {
    key: 'keynote-type',
    example: 'saas-keynote-type',
    cn: '发布会大字',
    sec: 21.5,
    note: '留白大字逐词浮现、滚轮词、图标胶囊、图片满屏、缩略图墙、现已上线（浅色 / 深色）',
    params: ['theme', 'kicker', 'name', 'lines', 'roller', 'chip', 'photo', 'grid', 'end']
  },
  {
    key: 'liquid-glass',
    example: 'saas3d-liquid-glass',
    cn: '液态玻璃',
    sec: 14,
    note: '折射玻璃滑块、彩色花瓣绽开成应用图标、磨砂玻璃卡片合成一块',
    params: ['slide', 'icon', 'cards', 'petals', 'appLabel', 'tagline', 'brand']
  },
  {
    key: 'launch-x',
    example: 'saas3d-launch-x',
    cn: '极简黑场发布',
    sec: 20,
    note: '黑场小字、主屏图标更新、虚线圆换词、手机滚动截图、标识',
    params: ['intro', 'words', 'screens', 'appRect', 'brand', 'finish']
  }
]

const BY_KEY = new Map(SAAS_MG_TEMPLATES.map((t) => [t.key, t]))

/** eb7p-mg-<key> / fx-eb7p-mg-<key> / mg-<key> / <key> / 示例名 → 模板 */
export function saasMgTemplate(id: string): SaasMgTemplate | undefined {
  const s = String(id || '').trim().toLowerCase()
  const key = s.replace(/^fx-eb7p-mg-|^eb7p-mg-|^mg-/, '')
  return BY_KEY.get(key) ?? SAAS_MG_TEMPLATES.find((t) => t.example === s)
}

// ── 预览图：成片抽 8 帧的横条 ─────────────────────────────────────────

const SPRITE_FRAMES = 8
const sprites = new Map<string, HTMLImageElement>()

/** 桌面端登记预览图（key → 图片地址），加载完通知面板补画 */
export function registerSaasMgSprites(urls: Record<string, string>): void {
  if (typeof Image === 'undefined') return
  for (const [key, url] of Object.entries(urls)) {
    if (!url || sprites.has(key)) continue
    const img = new Image()
    img.onload = () => notifyMotionImagesChanged()
    img.src = url
    sprites.set(key, img)
  }
}

function placeholder(ctx: CanvasRenderingContext2D, t: SaasMgTemplate, w: number, h: number): void {
  const g = ctx.createLinearGradient(0, 0, w, h)
  g.addColorStop(0, '#0b1024')
  g.addColorStop(1, '#05060a')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  const s = Math.min(w, h)
  ctx.fillStyle = 'rgba(160,180,255,0.85)'
  ctx.font = `600 ${Math.round(s * 0.09)}px "HarmonyOS Sans SC", "Noto Sans SC", sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('3D', w / 2, h * 0.4)
  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  ctx.font = `600 ${Math.round(s * 0.11)}px "HarmonyOS Sans SC", "Noto Sans SC", sans-serif`
  ctx.fillText(t.cn, w / 2, h * 0.6)
}

/** 预览画面：p 0..1 在 8 帧之间交叉淡化，cover 铺满 */
function drawSprite(ctx: CanvasRenderingContext2D, t: SaasMgTemplate, p: number, w: number, h: number): void {
  const img = sprites.get(t.key)
  if (!img || !img.complete || !img.naturalWidth) {
    placeholder(ctx, t, w, h)
    return
  }
  const fw = img.naturalWidth / SPRITE_FRAMES
  const fh = img.naturalHeight
  const x = Math.min(SPRITE_FRAMES - 1.0001, Math.max(0, p) * (SPRITE_FRAMES - 1))
  const i = Math.floor(x)
  const f = x - i
  const scale = Math.max(w / fw, h / fh)
  const dw = fw * scale
  const dh = fh * scale
  const dx = (w - dw) / 2
  const dy = (h - dh) / 2
  ctx.save()
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, i * fw, 0, fw, fh, dx, dy, dw, dh)
  if (f > 0.5 && i + 1 < SPRITE_FRAMES) {
    ctx.globalAlpha = (f - 0.5) * 2
    ctx.drawImage(img, (i + 1) * fw, 0, fw, fh, dx, dy, dw, dh)
  }
  ctx.restore()
}

// ── 动效窗口：eb7p-mg-<key> ───────────────────────────────────────

export const SAAS_MG_MOTIONS: MotionAssetDef[] = SAAS_MG_TEMPLATES.map((t) => ({
  id: `eb7p-mg-${t.key}`,
  name: `3D 镜头·${t.cn}`,
  category: 'saas-3d',
  durationFrames: Math.round(t.sec * 30),
  animated: true,
  ownParams: [],
  // 参数不在这里：放上时间线时按模板默认渲染成视频，选中那段视频在属性面板「3D 产品镜头」里改字 / 外观 / 时长再重新渲染（桌面端 SaasMgSceneSection）
  note: `${t.note}（三维 MG 模板：放上时间线时渲染成视频，按画幅自动横竖屏；约 ${t.sec} 秒。放上去后选中这段视频，在属性面板里改文字 / 外观 / 时长，点「重新渲染」）`,
  draw: (ctx, p, w, h) => drawSprite(ctx, t, p, w, h)
}))

// ── 视频效果窗口：fx-eb7p-mg-<key> ────────────────────────────────

export const SAAS_MG_EFFECT_ASSETS: Eb3EffectDef[] = SAAS_MG_TEMPLATES.map((t) => ({
  id: `fx-eb7p-mg-${t.key}`,
  name: `三维动效·SaaS·3D 产品镜头·${t.cn}（${t.note}；放上去后在属性面板改字 / 外观 / 时长，点「重新渲染」）`,
  category: 'eb3',
  durationFrames: Math.round(t.sec * 30),
  // 同上：参数在渲染出的那段视频上（属性面板「3D 产品镜头」），这里的条目只是入口
  params: []
}))

const paintMg: Eb3Painter = (work, ctx, _box, item) => {
  const t = saasMgTemplate(item.id)
  if (!t) return
  const D = Math.max(0.2, item.duration ?? t.sec)
  drawSprite(ctx, t, Math.min(1, Math.max(0, timeOf(item) / D)), work.width, work.height)
}
export const SAAS_MG_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(SAAS_MG_EFFECT_ASSETS.map((d) => [d.id, paintMg]))

/** 缩略图（面板静帧）：取第 3 帧左右（主体都已入场） */
export function paintSaasMgThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  if (!/^(fx-)?eb7p-mg-/.test(id)) return false
  const t = saasMgTemplate(id)
  if (!t) return false
  drawSprite(ctx, t, 2 / (SPRITE_FRAMES - 1), width, height)
  return true
}
