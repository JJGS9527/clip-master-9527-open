/**
 * 发布窗口的「AI 写标题和话题」：按勾的平台各写一套（标题字数、话题个数、语气按平台来），返回 JSON。
 * 用 API 配置里的默认对话厂商（和编辑器里工具自己发请求的挑法一样，见 lib/modelPick.ts）。
 */
import { publishPlatform, type PublishCopy, type PublishPlatformId } from '../../../shared/autoPublish'
import { cleanPublishText, PUBLISH_TEXT_RULE } from '../../../shared/publishText'
import { pickModel } from '../lib/modelPick'

const PLATFORM_STYLE: Record<PublishPlatformId, string> = {
  douyin: '抖音：标题口语、有钩子（反常识 / 数字 / 冲突），话题选大流量的泛话题 + 1–2 个垂直话题',
  bilibili: 'B站：标题信息完整、可以带一点梗，简介写清楚视频讲了什么、可以分点；标签是关键词（不带 #）',
  youtube: 'YouTube：标题信息完整、利于搜索（中文为主，必要时括号里加英文关键词），说明第一句写清主题，话题放说明末尾',
  instagram: 'Instagram：说明第一句就是钩子，口语，话题可以中英混合',
  x: 'X：一条推文，280 字以内（中文按两倍算，正文控制在 100 字内），话题 1–3 个',
  kuaishou: '快手：作品描述接地气、口语，话题 2–4 个',
  wechat: '公众号视频：标题像文章标题，介绍 1–2 句（120 字以内），不要话题'
}

export async function writePublishCopy(input: {
  brief: string
  videoName: string
  platforms: PublishPlatformId[]
}): Promise<{ ok: true; common: PublishCopy; perPlatform: Partial<Record<PublishPlatformId, PublishCopy>> } | { ok: false; message: string }> {
  const settings = await window.desktop.getApiSettings().catch(() => null)
  const pick = pickModel(settings)
  if (!pick) return { ok: false, message: '没有可用的对话模型：先到主窗口「API配置」里启用一家并填好密钥' }
  const specs = input.platforms.map((id) => {
    const meta = publishPlatform(id)
    return `- ${id}（${meta.name}）：${meta.titleMax ? `标题 ≤ ${meta.titleMax} 字` : '没有标题框（标题会并进正文）'}；正文 ≤ ${meta.descMax} 字；话题最多 ${meta.tagMax} 个。${PLATFORM_STYLE[id]}`
  })
  const system =
    '你是短视频运营。按用户给的视频内容，给每个平台各写一套发布文案。只输出一个 JSON 对象，不要解释、不要代码块围栏。' +
    '格式：{"common":{"title":"","description":"","tags":["话题"]},"platforms":{"douyin":{"title":"","description":"","tags":[]},…}}。' +
    PUBLISH_TEXT_RULE +
    'tags 里不要带 #。不编造视频里没有的事实、数字和承诺；不用「震惊」「必看」这类夸张词；不蹭和内容无关的热点话题。'
  const user = [
    `视频文件名：${input.videoName}`,
    `视频内容 / 要点：${input.brief.trim() || '（用户没写，只能按文件名推断，写得保守一点）'}`,
    '要写的平台：',
    ...specs
  ].join('\n')
  const reply = await window.desktop.agentChat({
    providerId: pick.providerId,
    modelId: pick.modelId,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user }
    ],
    jsonOutput: true,
    thinking: false
  })
  if (!reply.ok) return { ok: false, message: `模型请求失败：${reply.message}` }
  const text = (reply.content ?? '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '')
  try {
    const raw = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as {
      common?: Partial<PublishCopy>
      platforms?: Record<string, Partial<PublishCopy>>
    }
    const norm = (c: Partial<PublishCopy> | undefined): PublishCopy => ({
      title: cleanPublishText(String(c?.title ?? '')),
      description: cleanPublishText(String(c?.description ?? '')),
      tags: Array.isArray(c?.tags) ? c.tags.map((tag) => cleanPublishText(String(tag).replace(/^#+/, ''))).filter(Boolean) : []
    })
    const perPlatform: Partial<Record<PublishPlatformId, PublishCopy>> = {}
    for (const id of input.platforms) if (raw.platforms?.[id]) perPlatform[id] = norm(raw.platforms[id])
    return { ok: true, common: norm(raw.common ?? raw.platforms?.[input.platforms[0]]), perPlatform }
  } catch {
    return { ok: false, message: '模型回的不是合法 JSON，再点一次试试' }
  }
}
