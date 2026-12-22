/**
 * search_tools 的打分。
 *
 * 以前整句当一个子串去匹配：「Blender 三维渲染 角色」「3D 模型 渲染 方块人」都是 0 条（2026-11-15，
 * 模型据此断定「这台机器没有接 Blender」，去 MG 里画方块人），单搜「blender」才搜到 make_icecube_talk。
 * 现在按空格 / 标点拆成几个词分别算分：命中的词越多越靠前，整句原样命中再加分；
 * 四个字以上的中文词再拆成两字一组兜底（「三维渲染」里的「渲染」），权重低一档。
 */
import type { AgentToolDef } from '../../../shared/agentChat'

/** 查询拆词：空格 / 标点分开；四字以上的中文词再拆成两字一组兜底 */
function queryTerms(query: string): { terms: string[]; pieces: string[] } {
  const terms = query.split(/[\s,，、/|;；。:：]+/).filter((t) => t.length >= 2 || /[a-z0-9]/.test(t))
  const pieces = terms.flatMap((t) => (/^[\u4e00-\u9fa5]{4,}$/.test(t) ? [...t].slice(0, -1).map((c, i) => c + t[i + 1]) : []))
  return { terms, pieces }
}

/**
 * 同一套打分给别的东西用（插件工具、技能）：strong 是名字一类（权重 4）、mid 是说明（2）、weak 是参数 / 场景词（1）。
 * 2026-12-03 排查：插件工具和技能原来整句当一个子串匹配，「风格探针 示例风格 套用」「剪辑 风格」都是 0 条，
 * 不常驻的插件工具 AI 只能靠搜索找到，等于找不到。
 */
export function rankByText<T>(
  items: readonly T[],
  rawQuery: string,
  text: (item: T) => { strong: string; mid: string; weak?: string },
  limit = 16
): T[] {
  const query = rawQuery.trim().toLowerCase()
  if (!query) return items.slice(0, limit)
  const { terms, pieces } = queryTerms(query)
  return items
    .map((item) => {
      const t = text(item)
      const strong = t.strong.toLowerCase()
      const mid = t.mid.toLowerCase()
      const weak = (t.weak ?? '').toLowerCase()
      const hit = (s: string): number => (strong.includes(s) ? 4 : 0) + (mid.includes(s) ? 2 : 0) + (weak.includes(s) ? 1 : 0)
      const byTerm = terms.length > 1 ? terms.reduce((sum, s) => sum + hit(s), 0) : 0
      const byPiece = pieces.reduce((sum, s) => sum + (hit(s) ? 0.5 : 0), 0)
      return { item, score: hit(query) * 2 + byTerm + byPiece }
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.item)
}

export function rankTools(tools: readonly AgentToolDef[], rawQuery: string, limit = 16): AgentToolDef[] {
  const query = rawQuery.trim().toLowerCase()
  if (!query) return tools.slice(0, limit)
  const terms = query.split(/[\s,，、/|;；。:：]+/).filter((t) => t.length >= 2 || /[a-z0-9]/.test(t))
  const pieces = terms.flatMap((t) => (/^[\u4e00-\u9fa5]{4,}$/.test(t) ? [...t].slice(0, -1).map((c, i) => c + t[i + 1]) : []))
  const score = (tool: AgentToolDef): number => {
    const name = tool.name.toLowerCase()
    const desc = tool.description.toLowerCase()
    // 参数名也算命中：搜「关键帧」应该能搜到带 points/ease 的工具
    const params = JSON.stringify(tool.parameters).toLowerCase()
    const hit = (t: string): number => (name.includes(t) ? 4 : 0) + (desc.includes(t) ? 2 : 0) + (params.includes(t) ? 1 : 0)
    const byTerm = terms.length > 1 ? terms.reduce((sum, t) => sum + hit(t), 0) : 0
    const byPiece = pieces.reduce((sum, t) => sum + (hit(t) ? 0.5 : 0), 0)
    return hit(query) * 2 + byTerm + byPiece
  }
  return tools
    .map((tool) => ({ tool, hit: score(tool) }))
    .filter((item) => item.hit > 0)
    .sort((a, b) => b.hit - a.hit)
    .slice(0, limit)
    .map((item) => item.tool)
}
