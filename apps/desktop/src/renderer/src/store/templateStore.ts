import { create } from 'zustand'
import type { TemplateKind, TemplateSummary } from '../../../shared/templates'
import { uiFail } from '../lib/uiLog'

/**
 * 模板库列表（视频模板 / 封面模板）。数据在磁盘上（资产目录「模板」，见 main/templateLibrary.ts），
 * 这里只是列表缓存：工程窗口的两个模板页、封面窗口的「存为模板」共用，存 / 删 / 导入之后 refresh 一次。
 */
type TemplateListState = {
  video: TemplateSummary[]
  cover: TemplateSummary[]
  loaded: Record<TemplateKind, boolean>
  refresh: (kind: TemplateKind) => Promise<TemplateSummary[]>
}

export const useTemplates = create<TemplateListState>((set) => ({
  video: [],
  cover: [],
  loaded: { video: false, cover: false },
  refresh: async (kind) => {
    try {
      const list = await window.desktop.templatesList(kind)
      set((state) => ({ [kind]: list, loaded: { ...state.loaded, [kind]: true } }) as Partial<TemplateListState>)
      return list
    } catch (error) {
      uiFail('template', '读模板库失败', error, { kind })
      set((state) => ({ loaded: { ...state.loaded, [kind]: true } }))
      return []
    }
  }
}))
