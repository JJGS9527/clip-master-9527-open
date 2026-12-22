/**
 * 内置技能「去掉旁人说话」（other-speakers）：单人口播里混进了别人的声音时，找出来、标记或剪掉（工具 find_other_speakers，见 otherSpeakerTool.ts）。
 *
 * 只有用户要求时才用（用户 2026-12-10 定）：大部分单人口播不会录进别人的声音，平常的转写、粗剪、字幕都不跑它。
 * 正文里不要写反引号（整份是模板字符串），工具名用「」括起来。
 */
import type { AgentSkill } from './agentSkills'

export const OTHER_SPEAKER_SKILL: Omit<AgentSkill, 'source'> = {
  id: 'skill-other-speakers',
  slug: 'other-speakers',
  name: '去掉旁人说话：单人口播里混进了别人的声音（提词、导演喊、旁边的人插话），找出来剪掉或不出字幕',
  description:
    '单人口播视频里录进了别人的声音时用：听声音（声纹分出几个说话人）+ 看嘴（画面里的人嘴有没有在动）一起判断哪些话不是主讲人说的，' +
    '标在转写里（之后不出字幕、不进编排），可以直接从时间线上剪掉。用户说「有别人的声音 / 旁人说话 / 有人插话 / 别人在提词 / 后面有人说话 / 只要他说的」时用它；没提就不要用。',
  scenarios: [
    '旁人说话',
    '别人的声音',
    '别人说话',
    '其他人说话',
    '其他人的声音',
    '有人插话',
    '插话',
    '提词',
    '导演的声音',
    '镜头外',
    '画外音',
    '背景人声',
    '只要他说的',
    '只保留主讲人',
    '去掉别人',
    '多人说话',
    '说话人分离',
    'other speakers'
  ],
  tools: ['find_other_speakers', 'read_timeline', 'get_transcript', 'transcribe_media', 'apply_cut_ranges', 'add_subtitles_from_transcript', 'capture_preview', 'update_plan'],
  checkpoints: [
    '口播要先有转写（没有就「transcribe_media」）；要在粗剪、落字幕、风格编排之前查',
    '先 mode:"check" 查一遍，把查到的「段」（时间 + 说了什么）读给用户确认，再决定剪掉（cut）还是只不出字幕（keep）；用户一开始就说「剪掉」可以直接 cut',
    '剪完「read_timeline」看靠拢得对不对；已经落过字幕的，重新「add_subtitles_from_transcript」'
  ],
  body: `# 去掉旁人说话

> 一条单人口播：主讲人坐在镜头前讲，镜头外有人在念下一句让他跟读、偶尔插一句「再来一遍」。
> 不处理的话，这些话会被转写进来，出成字幕、被当成内容写进编排。
> 这个技能把它们找出来：声音分出几个人，再看画面里这个人嘴在不在动，嘴闭着的时候说的话就是别人说的。

## 什么时候用

只在用户提到视频里有别人的声音时用。大部分单人口播只有一个人说话，不要主动跑（要一两分钟）。

## 怎么做

1. 「read_timeline」找到口播片段；没有转写先「transcribe_media」。
2. 「find_other_speakers」mode:"check"：返回旁人说话几段、每段的时间和说了什么，也返回声音分出的几个说话人各自是不是主讲人。
   - 查完这些词已经标成旁人：之后落字幕、写风格编排、「get_transcript」都会跳过它们。
3. 把查到的段读给用户确认。然后：
   - 要剪掉：再调一次 mode:"cut"（或者用户一开始就说剪掉，直接 cut）；
   - 声音留着、只是不出字幕：mode:"keep"。
4. 已经落过字幕的，重新「add_subtitles_from_transcript」；要接着做风格包装就照常调对应的工具。

## 判断不准的时候

- 主讲人不看镜头、画面里经常没有人：method:"voice" 只听声音（说话时间最长的那个人算主讲人）。
- 没装说话人分离模型：工具会只按嘴判断，并提示去「设置 → 一键下载模型」装「旁人说话检测」那一档。
- 同一个人被分成了好几个：threshold 调低到 0.8；两个人被当成一个：调高到 0.95。
- 主讲人自己也说了被标成旁人的话（嘴被挡住、低头）：先 check 看段，用户说留着就不要 cut，「apply_cut_ranges」按段手动剪要剪的。`
}
