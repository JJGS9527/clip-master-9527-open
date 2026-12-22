---
name: subtitle-looks
description: 给口播视频套一种字幕风格（大字弹跳 / 白底卡片）：落字幕、改样式、强调关键词。用户说「套个字幕风格」「做成大字弹跳」「白底卡片字幕」时用。
allowed-tools: command:apply-look get_transcript read_timeline capture_preview add_subtitles_from_transcript style_subtitles emphasize_keywords
metadata:
  title: 口播字幕风格
  scenarios: 字幕风格 大字弹跳 白底卡片 口播字幕
---
# 口播字幕风格

1. read_timeline 看当前时间线：有没有口播 / 配音片段、有没有字幕。
2. 用户在「效果预览」里点过「用这个风格」时，先 load_skill 读对应的风格配方（ref 是 style-bold-pop 或 style-calm-card），按配方做。
   没选风格就问用户要哪一种，不要自己定。
3. 风格本身交给编排命令（工具名见 load_skill 返回的 tools 里 plugin_ 开头那个）：先 dryRun:true 看一遍，再真正跑。
4. capture_preview 抓两三帧核对：字幕没挡脸、关键词强调看得出来。
5. 用户要的关键词和配色照做（命令的 accentColor、keywordRatio 参数）。

挑关键词的规矩见引用 keywords。
