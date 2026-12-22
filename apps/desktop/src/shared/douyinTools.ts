/**
 * 实验功能「抖音助手」的 AI 工具说明（AI 剪辑的对话和抖音助手的对话共用；实现在 renderer/src/lib/douyinTools.ts）。
 * 全部走抖音官方接口（douyin-open-cli）。发布、发评论两步走：plan 出方案 → 用户同意后 confirm（主进程弹确认框，用户点了才执行）。
 */
import type { AgentToolDef } from './agentChat'

const VIS = { type: 'string', enum: ['public', 'self', 'friends'], description: '可见范围：public 所有人（默认）/ self 仅自己 / friends 好友' }

export const DOUYIN_TOOL_DEFS: AgentToolDef[] = [
  {
    name: 'douyin_status',
    description: '**抖音助手**：查抖音官方组件装没装、版本、抖音登录了哪个号，以及最近的抖音发布任务和评论清单的进度。做任何抖音操作之前先查一次。',
    parameters: { type: 'object', properties: {} }
  },
  {
    name: 'douyin_login',
    description:
      '**抖音助手**：扫码登录抖音（没装官方组件会先从抖音官方下载安装）。在抖音助手的对话里调：返回二维码，界面会把二维码和官方提示语显示给用户，等用户说扫好了再调一次（check:true）核对；' +
      '在 AI 剪辑的对话里调：会打开抖音助手窗口的账号页让用户在那里扫码。官方一次扫码有效约 1 天。',
    parameters: { type: 'object', properties: { check: { type: 'boolean', description: '用户说扫好了：检查一次扫码结果（不重新出二维码）' }, force: { type: 'boolean', description: '已登录也重新扫码（换号、缺权限时）' } } }
  },
  {
    name: 'douyin_my_videos',
    description: '**抖音助手**：查自己发过的抖音作品（标题、发布时间、点赞 / 评论 / 分享等数据、作品 ID）。做作品复盘、找要回复评论的作品时用。只能查自己的，查不了别人的主页。',
    parameters: {
      type: 'object',
      properties: {
        count: { type: 'number', description: '最多几条（1–30，默认 20）' },
        before: { type: 'number', description: '翻页：只要这个时间（毫秒时间戳，上一页返回的 nextBefore）之前发的' }
      }
    }
  },
  {
    name: 'douyin_video',
    description: '**抖音助手**：按作品 ID 查一条抖音作品的详情，text:true 时顺便读它的口播文稿 / 画面描述（约 1/5 的作品没有文稿）。作品 ID 只能来自查询结果或用户给的，不能猜。',
    parameters: { type: 'object', properties: { videoId: { type: 'string', description: '作品 ID（纯数字）' }, text: { type: 'boolean', description: '要不要读文稿（默认 true）' } }, required: ['videoId'] }
  },
  {
    name: 'douyin_comments',
    description: '**抖音助手**：查一条作品下的评论；给 commentId 时查这条评论下的回复。返回评论 ID、内容、昵称、点赞数。要回复评论前必须先用它查到真实的评论 ID。',
    parameters: {
      type: 'object',
      properties: {
        videoId: { type: 'string', description: '作品 ID' },
        commentId: { type: 'string', description: '查这条一级评论下的回复（可空）' },
        pageSize: { type: 'number', description: '每页几条（1–50，默认 20）' },
        pageToken: { type: 'string', description: '翻页：上一页返回的 nextPageToken' }
      },
      required: ['videoId']
    }
  },
  {
    name: 'douyin_search',
    description:
      '**抖音助手**：在抖音里搜（官方 V3 搜索）：type=all 综合 / video 视频 / image-text 图文 / users 用户。选题调研、找同题材爆款、看别人怎么讲时用。' +
      '视频结果常带文稿（text 字段），有就直接用，不用再 douyin_video 读一遍。每次只取需要的条数。',
    parameters: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: '关键词' },
        type: { type: 'string', enum: ['all', 'video', 'image-text', 'users'], description: '默认 video' },
        count: { type: 'number', description: '几条（1–20，默认 10）' },
        sort: { type: 'string', enum: ['relevance', 'likes', 'newest'], description: '排序：综合 / 点赞最多 / 最新（用户搜索不支持）' },
        publishTime: { type: 'number', enum: [0, 1, 7, 180], description: '发布时间：0 不限 / 1 一天内 / 7 七天内 / 180 半年内（综合、视频才有）' },
        duration: { type: 'string', enum: ['', '0', '1~5', '5~10000'], description: '时长（只有综合搜索有）：不限 / 一分钟内 / 一到五分钟 / 五分钟以上' },
        cursor: { type: 'string', description: '翻页：上一页返回的 nextCursor' },
        searchId: { type: 'string', description: '翻页：上一页返回的 searchId' }
      },
      required: ['keyword']
    }
  },
  {
    name: 'douyin_publish',
    description:
      '**抖音助手**：把一条视频发到抖音（官方接口；只发抖音，不发别的平台）。两步：\n' +
      '① step:"plan" 出方案（不上传）：给 videoPath（导出好的视频文件；AI 剪辑里先 export_video，用它返回的文件路径）、title、description、tags（不带 #），可选 coverPath、visibility、allowDownload、scheduleAt、uploadOnly。' +
      '返回方案（文件、大小、时长、发到哪个号、按「标题 / 简介 / #话题 / AI 声明」分行拼好的最终描述、可见范围、封面、是否重复）和 planId。**把方案原样给用户看**，问「确认按这个方案发吗？」；\n' +
      '② 用户同意后 step:"confirm" + planId：会弹确认框，用户点「确认」才进发布队列。笼统的「帮我发」不算同意你写的标题和话题。\n' +
      '进队列后用 douyin_publish_status 看进度。只说「投稿已提交」，作品列表里核对到了才说已发布；结果不确定时不要自己重发。',
    parameters: {
      type: 'object',
      properties: {
        step: { type: 'string', enum: ['plan', 'confirm'] },
        planId: { type: 'string', description: 'confirm 时：plan 返回的 planId' },
        videoPath: { type: 'string', description: '视频文件的完整路径（mp4 / mov / webm / mkv / m4v）' },
        coverPath: { type: 'string', description: '封面图路径（可空；竖屏用 3:4 或 9:16）' },
        coverSec: { type: 'number', description: '没有封面图时用第几秒的画面当封面（可空 = 平台默认）' },
        title: { type: 'string', description: '标题（一句，口语、有钩子，不编造视频里没有的事实）' },
        description: { type: 'string', description: '简介（一两句，可空）' },
        tags: { type: 'array', items: { type: 'string' }, description: '话题，不带 #，3–5 个' },
        visibility: VIS,
        allowDownload: { type: 'boolean', description: '允许别人下载（默认 true）' },
        scheduleAt: { type: 'string', description: '定时发布的本地时间「YYYY-MM-DD HH:mm」（可空 = 马上；软件要开着才会到点发）' },
        uploadOnly: { type: 'boolean', description: 'true = 只上传不投稿，传完等用户在抖音助手里点「发布」' }
      },
      required: ['step']
    }
  },
  {
    name: 'douyin_publish_status',
    description: '**抖音助手**：看抖音发布任务的进度（排队 / 上传中 / 已上传等发布 / 已提交 / 失败 / 要登录 / 结果不确定）。不给 jobId 就看最近 5 条。',
    parameters: { type: 'object', properties: { jobId: { type: 'string' } } }
  },
  {
    name: 'douyin_reply_comments',
    description:
      '**抖音助手**：回复抖音评论（或在作品下发评论）。两步：\n' +
      '① step:"plan"：items 每条 { videoId, commentId（回复哪条一级评论，空 = 发新评论）, replyToReplyId（回复楼中楼时填被回复的那条）, text, target（给用户看的「回 @昵称：原评论」）}。' +
      'ID 必须是 douyin_comments 查出来的。程序会查：一份最多 20 条、同一句话不能回给多条评论（要改写）、同一条评论不能回两次、每条不超过 100 字。把清单原样给用户看，问「确认发这些吗？」；\n' +
      '② 用户同意后 step:"confirm" + planId：弹确认框，用户点确认后一条一条发，每条间隔 15 秒左右；任何一条出错 / 限频 / 结果不确定，后面的就不发了。发完返回每条的结果。' +
      '\n规矩：用账号本人的口吻，不营销导流、不刷屏、不回骂；拿不准的评论（投诉、隐私、法律问题）不代回，告诉用户。',
    parameters: {
      type: 'object',
      properties: {
        step: { type: 'string', enum: ['plan', 'confirm'] },
        planId: { type: 'string' },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: { videoId: { type: 'string' }, commentId: { type: 'string' }, replyToReplyId: { type: 'string' }, text: { type: 'string' }, target: { type: 'string' } },
            required: ['videoId', 'text']
          }
        }
      },
      required: ['step']
    }
  }
]

/** AI 剪辑对话专用：把整件抖音的事交给抖音助手（它在自己窗口的对话里做完，把结果传回来） */
export const ASK_DOUYIN_ASSISTANT_DEF: AgentToolDef = {
  name: 'ask_douyin_assistant',
  description:
    '**转交给抖音助手**：一整件抖音运营的事（例如「把刚导出的视频发抖音，配好标题话题」「复盘我最近的作品给几个选题」「把这条视频下的评论挑出要回的起草回复」），' +
    '交给抖音助手窗口里的 AI 去做（会打开抖音助手窗口），做完把结果传回来。要写清楚：文件路径、要求、用户已经定了什么。' +
    '只是查一两样东西用 douyin_* 工具直接查就行。发布和发评论在抖音助手那边也要用户确认。',
  parameters: { type: 'object', properties: { task: { type: 'string', description: '要抖音助手做的事（写完整）' } }, required: ['task'] }
}

/** 抖音助手对话专用：把剪辑的事交给 AI 剪辑 */
export const ASK_AI_EDITOR_DEF: AgentToolDef = {
  name: 'ask_ai_editor',
  description:
    '**转交给 AI 剪辑**：要改视频、剪辑、配字幕、换风格、做封面这类剪辑的事，交给主窗口的 AI 剪辑去做（在它的对话里做完，结果传回来）。' +
    '要写清楚：改哪条时间线、改成什么样、做完要不要导出。只是读时间线、读字幕、查素材、导出当前工程，用能直接调的那几个剪辑工具。',
  parameters: { type: 'object', properties: { task: { type: 'string', description: '要 AI 剪辑做的事（写完整）' } }, required: ['task'] }
}

export const DOUYIN_TOOL_NAMES: ReadonlySet<string> = new Set([...DOUYIN_TOOL_DEFS.map((t) => t.name), ASK_DOUYIN_ASSISTANT_DEF.name])
