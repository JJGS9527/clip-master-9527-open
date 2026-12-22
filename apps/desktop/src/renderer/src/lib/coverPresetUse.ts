/**
 * 内置封面预设（lib/coverPresets）接到界面上：出配方、出卡片缩略图、套用到当前封面。
 *
 * 预设的字号是按「这行字该有多宽」现量现算的（kit.ts 的 fitW），字体没加载就量，量到的是回退字体的宽。
 * 所以出配方之前先把预设用到的每个字体点名加载一遍（document.fonts.ready 只等已经开始加载的，
 * 毛笔字、西文标题字这些没人用过的字体不会自己加载）。
 */
import { fontString, fontsReady } from '@kb/preview-engine'
import { revealCoverTab } from '../layout/flexLayout'
import { useEditor } from '../store'
import { useCover } from '../store/coverStore'
import { COVER_ASPECTS, renderCoverSpec, type CoverSpec } from './coverDraw'
import { buildCoverPreset, type CoverPresetDef, type CoverPresetRatio } from './coverPresets'
import { uiAction, uiWarn } from './uiLog'

const loadedFonts = new Set<string>()

/** 配方里文字用到的字体都加载好 */
async function ensureFonts(spec: CoverSpec): Promise<void> {
  const want = new Set<string>()
  for (const layer of spec.layers) {
    if (layer.kind !== 'text') continue
    const font = fontString({ family: layer.font, size: 40, weight: layer.weight, italic: layer.italic })
    if (!loadedFonts.has(font)) want.add(font)
  }
  await Promise.all(
    [...want].map(async (font) => {
      try {
        await document.fonts.load(font, '中Aa1')
        loadedFonts.add(font)
      } catch {
        // 字体加载失败就用回退字体画，不挡套用
      }
    })
  )
}

/** 出一份配方（字体就绪后再量字宽） */
export async function buildCoverPresetReady(def: CoverPresetDef, ratio: CoverPresetRatio): Promise<CoverSpec> {
  await fontsReady()
  const draft = buildCoverPreset(def, ratio)
  const before = loadedFonts.size
  await ensureFonts(draft)
  // 这一次才把字体加载进来的：字宽变了，重新出一遍
  return loadedFonts.size === before ? draft : buildCoverPreset(def, ratio)
}

/** 卡片缩略图的宽（像素，按 2 倍屏出图） */
const THUMB_W = 240

const thumbs = new Map<string, Promise<string | null>>()
let queue: Promise<unknown> = Promise.resolve()

/**
 * 卡片缩略图（JPEG data URL）：一张一张排队画（几十张同时画会卡界面），画过的这次会话里一直缓存着
 */
export function coverPresetThumb(def: CoverPresetDef, ratio: CoverPresetRatio): Promise<string | null> {
  const aspect = ratio
  const key = `${def.id}|${aspect}`
  let job = thumbs.get(key)
  if (!job) {
    job = queue.then(async () => {
      try {
        const spec = await buildCoverPresetReady(def, ratio)
        const ar = COVER_ASPECTS.find((item) => item.id === spec.aspect)?.ratio ?? 9 / 16
        // 横的卡片占两格宽，按两倍宽出图
        const width = ar > 1 ? THUMB_W * 2 : THUMB_W
        const out = await renderCoverSpec(spec, width, Math.round(width / ar), { mime: 'image/jpeg', quality: 0.86 })
        return out ? `data:${out.mime};base64,${out.data}` : null
      } catch (error) {
        uiWarn('cover', '封面预设缩略图没画出来', { id: def.id, aspect, detail: error instanceof Error ? error.message : String(error) })
        return null
      }
    })
    // 画完一张让出一下主线程再画下一张
    queue = job.then(() => new Promise((resolve) => setTimeout(resolve, 0)))
    thumbs.set(key, job)
  }
  return job
}

/**
 * 套用内置封面预设：换掉当前封面（可撤销）、切到封面页签、打开「模板填空」。
 * 预设的比例和工程画面一样时记成「自动（跟随项目）」：导出按工程的分辨率出图，而不是固定的长边 1080
 */
export async function applyCoverPreset(def: CoverPresetDef, ratio: CoverPresetRatio): Promise<string> {
  const built = await buildCoverPresetReady(def, ratio)
  const project = useEditor.getState().project
  const want = COVER_ASPECTS.find((item) => item.id === built.aspect)?.ratio
  const same = Boolean(want) && Math.abs(project.width / Math.max(1, project.height) - (want ?? 0)) < 0.01
  const spec: CoverSpec = structuredClone({
    ...built,
    aspect: same ? 'auto' : built.aspect,
    // 记下从哪款预设套来的：AI 做封面时按这款填空（见 coverTools 的 get_cover「模板」）
    origin: { kind: 'preset' as const, id: def.id, name: def.name, style: def.style, ratio }
  })
  const cover = useCover.getState()
  cover.loadSpec(spec)
  cover.setTemplateFill({ name: def.name })
  revealCoverTab()
  uiAction('cover', '套用内置封面预设', { id: def.id, name: def.name, aspect: built.aspect, 跟随项目: same, 图层: spec.layers.length })
  return `已套用封面预设「${def.name}」（${ratio}）：右侧「模板填空」里换成自己的照片、改字（不满意可以撤销）`
}
