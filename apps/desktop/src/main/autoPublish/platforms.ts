/**
 * 各平台的发布脚本：在平台的创作者后台网页上，按真人的顺序一步步点、一步步填。
 *
 * 选择器按「CSS 候选 + 按钮上的字」两路找（见 driver.ts 的 Query），平台改版只要按钮上的字还在多半照样能点到。
 * 跑在电脑上的 Edge / Chrome 里（发布专用资料夹，见 browser.ts）。
 * 这些脚本是按各平台网页版公开的界面写的，**没法在每个平台的真实账号上逐一跑通验证**：
 * 第一次用某个平台时先把任务的「填完自动点发布」关掉，看它填得对不对；哪一步卡住了，任务里会写停在哪一步，日志目录里有截图。
 *
 * 封面是「尽量换」：封面那一步失败不算整个任务失败（视频照发，用平台默认封面），任务说明里会写出来。
 */
import type { PublishCopy, PublishPlatformId, PublishPlatformMeta } from '../../shared/autoPublish'
import { PublishNeedsLogin, PublishNeedsUser, type PageDriver, type Query } from './driver'

export type PublishContext = {
  d: PageDriver
  meta: PublishPlatformMeta
  video: string
  cover: string | null
  copy: PublishCopy
  autoSubmit: boolean
  /** 记一条不致命的提醒（封面没换上、标题被截断…），最后拼进任务说明 */
  note: (message: string) => void
}

type PlatformScript = {
  /** 打开上传页之后判断是不是没登录 */
  loggedOut: (d: PageDriver) => Promise<boolean>
  /** 跑完返回一句结果；autoSubmit=false 时停在发布前 */
  run: (ctx: PublishContext) => Promise<string>
}

/** 上传一个大视频最多等多久 */
const UPLOAD_TIMEOUT = 40 * 60_000
/** 点了发布之后等成功提示多久 */
const SUBMIT_TIMEOUT = 3 * 60_000

const BLOCKER_TEXT = '验证码|安全验证|滑块|拖动.{0,6}(完成|拼图)|人机验证|captcha|unusual activity|verify it.s you|确认是你本人'

/** 页面上出现了要人处理的验证：停下，窗口留给用户 */
export async function checkBlockers(d: PageDriver): Promise<void> {
  if (await d.hasText(BLOCKER_TEXT)) throw new PublishNeedsUser('页面要求验证（验证码 / 滑块 / 身份确认）：请在发布窗口里手动完成，然后重新运行这个任务')
}

/** 正文：简介 + 空一格；hash 风格的话题由 typeTags 逐个打（触发平台的话题联想） */
async function typeBody(d: PageDriver, ctx: PublishContext): Promise<void> {
  if (ctx.copy.description) await d.type(ctx.copy.description)
  if (ctx.copy.tags.length && ctx.meta.tagStyle === 'hash') {
    await d.type(ctx.copy.description ? ' ' : '')
    await d.typeTags(ctx.copy.tags, 'hash')
  }
}

/** 封面：点开封面设置 → 上传图片 → 确定。失败只记提醒 */
async function tryCover(ctx: PublishContext, open: Query[], input: Query, confirm: Query): Promise<void> {
  const { d } = ctx
  if (!ctx.cover) {
    if (ctx.meta.cover) ctx.note('这次没有合适比例的封面，用平台默认封面')
    return
  }
  try {
    d.step('换封面')
    for (const query of open) {
      if (await d.find(query)) {
        await d.click('封面设置', query, 8000)
        break
      }
    }
    await d.setFiles('封面图', input, [ctx.cover], 15_000)
    await d.pause(2500)
    await d.clickIf(confirm)
    await d.pause(1500)
  } catch (error) {
    ctx.note(`封面没自动换上（${error instanceof Error ? error.message : String(error)}），用的是平台默认封面，可以在平台上再改`)
    // 弹窗可能还开着：按一下 Esc 关掉，别挡住后面的发布按钮
    await d.key('Escape').catch(() => undefined)
  }
}

async function waitUploaded(d: PageDriver, pattern: string): Promise<void> {
  d.step('等视频上传完')
  await d.waitFor('视频上传完成', async () => (await d.hasText(pattern)) || null, UPLOAD_TIMEOUT)
}

async function submit(ctx: PublishContext, button: Query, success: string): Promise<string> {
  const { d } = ctx
  if (!ctx.autoSubmit) return '已经上传并填好，停在发布按钮前（这个任务设成了不自动点发布）：在发布窗口里看一眼，没问题就自己点发布'
  await checkBlockers(d)
  await d.click('发布', button, 30_000)
  d.step('等发布结果')
  try {
    await d.waitFor('发布成功的提示', async () => (await d.hasText(success)) || null, SUBMIT_TIMEOUT)
    return '已发布'
  } catch {
    await checkBlockers(d)
    ctx.note('点了发布，但没等到「发布成功」的提示：请到平台的作品管理里确认一下')
    return '已点发布（没等到成功提示）'
  }
}

const urlHas = async (d: PageDriver, pattern: RegExp): Promise<boolean> => pattern.test(await d.url())

const SCRIPTS: Record<PublishPlatformId, PlatformScript> = {
  douyin: {
    loggedOut: async (d) => (await urlHas(d, /login|passport/i)) || ((await d.hasText('扫码登录|验证码登录|密码登录')) && !(await d.hasText('发布视频|上传视频'))),
    run: async (ctx) => {
      const { d } = ctx
      await d.setFiles('视频', { css: ['input[type="file"][accept*="video"]', 'input[type="file"]'] }, [ctx.video], 30_000)
      await checkBlockers(d)
      // 选完视频会跳到发布页：等标题框出来
      await d.fill('作品标题', { css: ['input[placeholder*="标题"]', 'input[placeholder*="作品"]'] }, ctx.copy.title, 120_000)
      await d.click('作品简介', { css: ['.zone-container[contenteditable="true"]', '[data-placeholder*="简介"]', '[contenteditable="true"]'] })
      await typeBody(d, ctx)
      await tryCover(
        ctx,
        [{ text: '^(选择封面|设置封面|编辑封面|修改封面)$' }],
        { css: ['input[type="file"][accept*="image"]'] },
        { text: '^(完成|确定|保存)$' }
      )
      await waitUploaded(d, '重新上传|更换视频|上传成功|预览视频')
      return submit(ctx, { css: ['button'], text: '^发布$' }, '发布成功|作品管理|已发布')
    }
  },
  bilibili: {
    loggedOut: async (d) => (await urlHas(d, /passport\.bilibili/i)) || (await d.hasText('扫码登录|请先登录')),
    run: async (ctx) => {
      const { d } = ctx
      await d.setFiles('视频', { css: ['input[type="file"][accept*="mp4"]', 'input[type="file"]'] }, [ctx.video], 30_000)
      await checkBlockers(d)
      await d.fill('标题', { css: ['input[placeholder*="标题"]', '.video-title input'] }, ctx.copy.title, 120_000)
      if (ctx.copy.tags.length) {
        await d.click('标签', { css: ['input[placeholder*="回车"]', '.tag-input-wrp input', 'input[placeholder*="标签"]'] })
        await d.typeTags(ctx.copy.tags, 'field')
      }
      if (ctx.copy.description) {
        await d.click('简介', { css: ['.ql-editor', '.desc-container [contenteditable="true"]', 'textarea[placeholder*="简介"]', '[contenteditable="true"]'] })
        await d.type(ctx.copy.description)
      }
      await tryCover(
        ctx,
        [{ text: '^(更改封面|更换封面|上传封面|封面设置)$' }],
        { css: ['input[type="file"][accept*="image"]'] },
        { text: '^(完成|确定|确认)$' }
      )
      await waitUploaded(d, '上传完成|已经上传|Upload complete')
      return submit(ctx, { text: '^(立即投稿|投稿)$' }, '稿件投递成功|投稿成功|已投稿')
    }
  },
  kuaishou: {
    loggedOut: async (d) => (await urlHas(d, /passport|login/i)) || ((await d.hasText('立即登录|扫码登录')) && !(await d.hasText('上传视频'))),
    run: async (ctx) => {
      const { d } = ctx
      await d.setFiles('视频', { css: ['input[type="file"][accept*="video"]', 'input[type="file"]'] }, [ctx.video], 30_000)
      await checkBlockers(d)
      await d.click('作品描述', { css: ['#work-description-edit', '[contenteditable="true"]', 'textarea[placeholder*="描述"]'] }, 120_000)
      // 快手没有单独的标题：标题放在描述最前面
      if (ctx.copy.title) await d.type(`${ctx.copy.title} `)
      await typeBody(d, ctx)
      await tryCover(
        ctx,
        [{ text: '^(封面设置|编辑封面|设置封面|上传封面)$' }],
        { css: ['input[type="file"][accept*="image"]'] },
        { text: '^(确认|确定|完成)$' }
      )
      await waitUploaded(d, '上传成功|重新上传|上传完成')
      return submit(ctx, { css: ['button', 'div[class*="button"]'], text: '^发布$' }, '发布成功|作品管理')
    }
  },
  youtube: {
    loggedOut: async (d) => urlHas(d, /accounts\.google\.com/i),
    run: async (ctx) => {
      const { d } = ctx
      await d.click('创建', { css: ['#create-icon', 'ytcp-button#create-icon'] }, 30_000)
      await d.click('上传视频', { text: '^(上传视频|Upload videos)$' })
      await d.setFiles('视频', { css: ['input[type="file"][name="Filedata"]', 'input[type="file"]'] }, [ctx.video], 30_000)
      await checkBlockers(d)
      await d.fill('标题', { css: ['#title-textarea #textbox', 'ytcp-social-suggestions-textbox #textbox'] }, ctx.copy.title, 120_000)
      await d.click('说明', { css: ['#description-textarea #textbox'] })
      await typeBody(d, ctx)
      if (ctx.cover) {
        try {
          await d.setFiles('缩略图', { css: ['input#file-loader', 'input[type="file"][accept*="image"]'] }, [ctx.cover], 8000)
        } catch (error) {
          ctx.note(`缩略图没传上（频道要验证过手机号才能传自定义缩略图）：${error instanceof Error ? error.message : String(error)}`)
        }
      }
      await d.click('不是面向儿童的内容', { css: ['tp-yt-paper-radio-button[name="VIDEO_MADE_FOR_KIDS_NOT_MFK"]', '[name="VIDEO_MADE_FOR_KIDS_NOT_MFK"]'] })
      for (let i = 0; i < 3; i += 1) await d.click('下一步', { css: ['#next-button'] })
      await d.click('公开', { css: ['tp-yt-paper-radio-button[name="PUBLIC"]', '[name="PUBLIC"]'] })
      if (!ctx.autoSubmit) return submit(ctx, { css: ['#done-button'] }, '')
      d.step('等上传完（「发布」按钮能点）')
      await d.waitFor(
        '上传完成',
        () => d.eval<boolean>(`(() => { const b = document.querySelector('#done-button'); return !!b && !b.hasAttribute('disabled') && b.getAttribute('aria-disabled') !== 'true' })()`),
        UPLOAD_TIMEOUT
      )
      return submit(ctx, { css: ['#done-button'] }, '视频已发布|Video published|已发布|Published')
    }
  },
  instagram: {
    loggedOut: async (d) => (await urlHas(d, /accounts\/login/i)) || ((await d.hasText('Log in|登录')) && !(await d.find({ css: ['svg[aria-label="New post"]', 'svg[aria-label="新帖子"]', 'svg[aria-label="Create"]', 'svg[aria-label="创建"]'] }))),
    run: async (ctx) => {
      const { d } = ctx
      await d.clickIf({ text: '^(以后再说|Not now|稍后)$' })
      await d.click('新建', { css: ['svg[aria-label="New post"]', 'svg[aria-label="新帖子"]', 'svg[aria-label="Create"]', 'svg[aria-label="创建"]'] }, 30_000)
      await d.clickIf({ text: '^(帖子|Post)$' })
      await d.setFiles('视频', { css: ['input[type="file"][accept*="video"]', 'input[type="file"]'] }, [ctx.video], 30_000)
      await checkBlockers(d)
      await d.clickIf({ text: '^(确定|OK)$' })
      await d.click('下一步', { text: '^(下一步|Next)$' }, 60_000)
      await d.click('下一步', { text: '^(下一步|Next)$' }, 60_000)
      await d.click('说明', { css: ['div[aria-label*="说明"][contenteditable="true"]', 'div[aria-label*="caption" i][contenteditable="true"]', '[contenteditable="true"]'] })
      await typeBody(d, ctx)
      if (ctx.cover) ctx.note('Instagram 网页版不能单独传封面，用的是视频首帧')
      return submit(ctx, { text: '^(分享|Share)$' }, '已分享|has been shared|shared|分享成功')
    }
  },
  x: {
    loggedOut: async (d) => urlHas(d, /\/login|\/i\/flow/i),
    run: async (ctx) => {
      const { d } = ctx
      await d.setFiles('视频', { css: ['input[data-testid="fileInput"]', 'input[type="file"]'] }, [ctx.video], 30_000)
      await checkBlockers(d)
      await d.click('发帖框', { css: ['[data-testid="tweetTextarea_0"]', '[role="textbox"]'] }, 30_000)
      await typeBody(d, ctx)
      if (!ctx.autoSubmit) return submit(ctx, { css: ['[data-testid="tweetButton"]'] }, '')
      d.step('等视频上传完（「发帖」按钮能点）')
      await d.waitFor(
        '上传完成',
        () =>
          d.eval<boolean>(
            `(() => { const b = document.querySelector('[data-testid="tweetButton"], [data-testid="tweetButtonInline"]'); return !!b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' })()`
          ),
        UPLOAD_TIMEOUT
      )
      return submit(ctx, { css: ['[data-testid="tweetButton"]', '[data-testid="tweetButtonInline"]'] }, 'Your post was sent|已发送|帖子已发送')
    }
  },
  wechat: {
    loggedOut: async (d) => !/token=\d+/.test(await d.url()) || (await d.hasText('使用账号登录|微信扫一扫|扫码登录')),
    run: async (ctx) => {
      const { d } = ctx
      const token = /token=(\d+)/.exec(await d.url())?.[1]
      if (!token) throw new PublishNeedsLogin('公众号没登录（或登录过期了）')
      // 素材库 → 视频 → 上传（公众号的会话 token 在网址里，每次登录都不一样）
      await d.goto(`https://mp.weixin.qq.com/cgi-bin/appmsg?t=media/videomsg_edit&action=video_edit&type=15&lang=zh_CN&token=${token}`, 3000)
      await d.setFiles('视频', { css: ['input[type="file"][accept*="video"]', 'input[type="file"]'] }, [ctx.video], 30_000)
      await checkBlockers(d)
      await d.fill('标题', { css: ['input[placeholder*="标题"]', 'input[name="title"]'] }, ctx.copy.title, 120_000)
      if (ctx.copy.description) {
        await d.click('介绍', { css: ['textarea[placeholder*="介绍"]', 'textarea'] })
        await d.type(ctx.copy.description)
      }
      await tryCover(ctx, [{ text: '^(选择封面|更换封面|上传封面)$' }], { css: ['input[type="file"][accept*="image"]'] }, { text: '^(完成|确定)$' })
      await waitUploaded(d, '上传成功|上传完成|重新上传')
      if (!ctx.autoSubmit) return submit(ctx, { text: '^保存$' }, '')
      await d.click('保存', { text: '^(保存|确定)$' }, 30_000)
      throw new PublishNeedsUser('视频已存进公众号素材库。群发 / 发表要管理员微信扫码确认，这一步请在窗口里自己点')
    }
  }
}

export function platformScript(id: PublishPlatformId): PlatformScript {
  return SCRIPTS[id]
}
