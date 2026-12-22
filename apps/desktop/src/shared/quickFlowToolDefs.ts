/**
 * 快捷工作流 / 文章重制版新加的三个 AI 工具的说明（实现在 renderer/src/lib/quickFlow/quickFlowTools.ts）：
 * - tidy_transcript：长转写稿分段校对（程序切块、逐块交给模型，带一张全篇统一的专名表），出校对稿 + 改动清单 + 待核；
 * - save_article：把写好的文章存成文件（新文章 .md / .docx、口播稿 .txt、校对稿、改动清单、参考资料），出处自动写上；
 * - finish_flow_step：快捷工作流里的一步做完，把结果交回给工作流（定稿文字、一句话总结、成没成）。
 */
import type { AgentToolDef } from './agentChat'

export const QUICK_FLOW_TOOL_NAMES = ['tidy_transcript', 'save_article', 'finish_flow_step'] as const

export const QUICK_FLOW_TOOL_DEFS: AgentToolDef[] = [
  {
    name: 'tidy_transcript',
    description:
      '**把转写稿整理成干净的「校对稿」**（文章重制版的第二步；视频转文章、视频翻新都先做这一步）：程序按段切块，逐块交给模型校对 —— ' +
      '改同音错字、专有名词、数字写法，补标点，去掉口头禅和重复，分段并加小标题；**不改观点、不加内容**；拿不准的人名、术语、数字不猜，标「待核」。' +
      '第一块定下的人名、术语写法后面照用（全篇统一）。上万字的长稿也不会漏段、不会后半截变短。' +
      '返回校对稿全文、改动清单（原文 → 改成 → 为什么）、待核清单；save_article 不传 proofread 时自动用这一份。',
    parameters: {
      type: 'object',
      properties: {
        assetId: { type: 'string', description: '转写过的素材 id（视频 / 音频）。和 text 二选一' },
        text: { type: 'string', description: '直接给转写原文（例如 read_video 读回来的字幕全文）' },
        glossary: { type: 'string', description: '已知的正确写法，一行一个（人名、产品名、术语），可空' },
        title: { type: 'string', description: '视频标题（帮模型判断专名），可空' }
      }
    }
  },
  {
    name: 'save_article',
    description:
      '**把写好的文章存成文件**（文章重制版最后一步）：放进工程目录下「文章\\<日期>-<标题>\\」，' +
      '新文章.md、新文章.docx（标题、导语、小标题、正文，宋体 / 黑体排好）、口播稿.txt（给了 script 才有）、校对稿.md、改动清单.md、参考资料.md。' +
      'source.own 不是 true 时，文末和参考资料里**自动注明原视频出处**（标题、作者、链接）。返回文件夹和每个文件的路径。' +
      '正文用 Markdown：## 小标题、**加粗**、- 列表、> 引用；不要在正文里写出处编号以外的链接。',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: '定下的标题' },
        titles: { type: 'array', items: { type: 'string' }, description: '标题候选（3 个：直接说结论 / 提问 / 带数字），第一个就是 title' },
        lead: { type: 'string', description: '导语（一段，开头就给信息）' },
        body: { type: 'string', description: '正文（Markdown）' },
        script: { type: 'string', description: '口播稿（去掉出处编号、能直接配音的版本）。文体是口播稿、或后面要配音时给' },
        proofread: { type: 'string', description: '校对稿（不给就用这次对话里 tidy_transcript 的结果）' },
        changes: { type: 'string', description: '改动清单（不给就用 tidy_transcript 的结果）' },
        references: { type: 'array', items: { type: 'string' }, description: '核对用到的出处，一条一个（标题 + 链接）' },
        source: {
          type: 'object',
          description: '原视频：{ title, author, url, own }。own = true 表示是用户自己的视频（不写出处）',
          properties: { title: { type: 'string' }, author: { type: 'string' }, url: { type: 'string' }, own: { type: 'boolean' } }
        },
        genre: { type: 'string', description: '文体：longform 深度长文 / script 口播稿 / news 资讯稿 / digest 精华摘要' },
        docx: { type: 'boolean', description: '要不要出 .docx（默认 true）' }
      },
      required: ['title', 'body']
    }
  },
  {
    name: 'finish_flow_step',
    description:
      '**快捷工作流专用**：消息开头写着「【快捷工作流】」时，这一步做完**必须**调它，把结果交回给工作流（工作流靠它往下走）。' +
      'ok = 做成了没有；summary = 一句话说做了什么（给用户看）；text = 这一步要交的文字（文稿节点交定稿全文；别的节点不用给）。' +
      '做不成（素材不够、风格跑不通）就 ok:false 并在 summary 里写原因，不要硬凑。',
    parameters: {
      type: 'object',
      properties: {
        ok: { type: 'boolean', description: '做成了没有' },
        summary: { type: 'string', description: '一句话总结（给用户看）' },
        text: { type: 'string', description: '要交回的文字（文稿节点：定稿全文，纯文字，不要出处编号）' }
      },
      required: ['ok', 'summary']
    }
  }
]
