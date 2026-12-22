/**
 * 分镜批量出图用哪个本地模型（三维动效 风格13「骰子人生」等一整片按分镜出图的功能）。
 *
 * 设置 → AI 剪辑 →「分镜出图模型」钉了就用钉的（本机还装着的话）；没钉 = 自动，按下面的优先级挑本机装了的第一个。
 * 优先级是在 12GB 显卡（RTX 4070 SUPER）上用同一组分镜提示词实测排的：画质、跟提示词、同一角色前后像不像、每张多久。
 * 顺序和理由见 STORY_IMAGE_RANKING 每一条的 why。
 */
import { installedModels } from '../../../shared/apiSettings'

export interface StoryImageCandidate {
  test: RegExp
  label: string
  /** 一张 1152×864 大约几秒（4070 SUPER 实测） */
  sec: string
  why: string
  /** 能商用（许可） */
  commercial: boolean
  /** 没装时怎么装（install_model 的 modelId） */
  pack: string
}

export const STORY_IMAGE_RANKING: StoryImageCandidate[] = [
  { test: /flux-?2.*klein.*9b(?!.*base)/i, label: 'FLUX.2 klein 9B（蒸馏）', sec: '≈12', why: '实测 4 张分镜里同一个主角前后最像、手和握手不出错、场景细节最足；Q4 量化 + Qwen3-8B 编码器能放进 12GB', commercial: false, pack: 'flux2-klein-9b' },
  { test: /z[_-]?image.*turbo/i, label: 'Z-Image Turbo', sec: '≈13', why: '写实感强、中文场景理解好，Apache 2.0 可商用；实测偶尔多画一个人', commercial: true, pack: 'z-image-turbo' },
  { test: /flux-?2.*klein.*4b(?!.*base)/i, label: 'FLUX.2 klein 4B（蒸馏）', sec: '≈7', why: '最快，Apache 2.0 可商用；实测多人场景会把主角画成两个', commercial: true, pack: 'flux2-klein-4b' },
  { test: /qwen.*image.*2\.1.*turbo/i, label: 'Qwen-Image 2.1 Turbo', sec: '≈18', why: '画面干净，但最慢，许可只许研究用途', commercial: false, pack: 'qwen-image-2.1-turbo' },
  { test: /ovis/i, label: 'Ovis-Image 7B', sec: '≈15', why: '能用，人物一致性一般', commercial: true, pack: 'ovis-image' }
]

export interface StoryImagePick {
  modelId: string | null
  label: string
  source: '设置里钉的' | '自动挑的' | '没有'
  installed: string[]
  note?: string
}

/** 现扫模型目录（刚装好的也能马上用上）。ready = 配套文件（VAE / 文本编码器）都齐了：缺件的出图一定失败，不能自动挑 */
export async function listImageModelsDetail(): Promise<Array<{ id: string; ready: boolean; missing: string[] }>> {
  const settings = await window.desktop.getApiSettings().catch(() => null)
  const listed = await window.desktop.listApiModels('sd').catch(() => null)
  return installedModels(listed?.models ?? settings?.providers.sd?.models ?? [], 'image').map((m) => {
    const missing = (m.requires ?? []).filter((r) => !r.present).map((r) => r.role)
    return { id: m.id, ready: missing.length === 0, missing }
  })
}
export async function listImageModels(): Promise<string[]> {
  return (await listImageModelsDetail()).map((m) => m.id)
}

export async function pickStoryImageModel(pinned: string): Promise<StoryImagePick> {
  const detail = await listImageModelsDetail()
  const installed = detail.map((m) => m.id)
  const ready = detail.filter((m) => m.ready).map((m) => m.id)
  const want = (pinned || '').trim()
  const notes: string[] = []
  if (want && ready.includes(want)) return { modelId: want, label: labelOf(want), source: '设置里钉的', installed }
  if (want) {
    const d = detail.find((m) => m.id === want)
    notes.push(d ? `设置里钉的分镜出图模型「${want}」缺配套文件（${d.missing.join('、')}），改成自动挑` : `设置里钉的分镜出图模型「${want}」本机找不到了，改成自动挑`)
  }
  // 排名靠前但配套没下完的（比如 klein 9B 还差文本编码器）跳过，并告诉调用方为什么没用它
  for (const c of STORY_IMAGE_RANKING) {
    const hitAny = detail.find((m) => c.test.test(m.id))
    if (hitAny && !hitAny.ready) notes.push(`${c.label} 缺配套文件（${hitAny.missing.join('、')}），先不用`)
    const hit = ready.find((id) => c.test.test(id))
    if (hit) return { modelId: hit, label: c.label, source: '自动挑的', installed, note: notes.join('；') || undefined }
  }
  if (ready.length) return { modelId: ready[0], label: ready[0], source: '自动挑的', installed, note: notes.join('；') || undefined }
  return { modelId: null, label: '', source: '没有', installed, note: notes.join('；') || undefined }
}

export function labelOf(id: string): string {
  return STORY_IMAGE_RANKING.find((c) => c.test.test(id))?.label ?? id
}
