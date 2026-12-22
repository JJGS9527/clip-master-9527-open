# 大字弹跳

黄字黑边的大字幕（抖音美好体、粗体、放大 1.25 倍），每句弹出入场；关键词放大 1.3 倍并变成红色。适合节奏快的知识口播、带货。

做法：

1. 调编排命令，`look` 传 `bold-pop`。用户指定了关键词颜色就传 `accentColor`；想少强调一点把 `keywordRatio` 调到 0.2。
2. 先 `dryRun:true` 看它要做的几步，确认片段选对了（不对就传 `clipId`）。
3. 去掉 dryRun 再跑一次。返回 `ok:false` 时按 message 处理（常见：片段还没转写 → 先 transcribe_media）。
4. capture_preview 看一眼字幕位置。字幕挡脸时用 style_subtitles 只改 `y`，不要换样式。

不要：用 style_subtitles 换成别的字幕样式、加 MG 花字去仿这个风格。
