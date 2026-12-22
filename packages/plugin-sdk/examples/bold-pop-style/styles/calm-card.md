# 白底卡片

深灰字放在白底卡片上（圆体），每句柔和淡入；关键词加蓝色下划线。适合访谈、课程、生活类慢节奏口播。

做法：

1. 调编排命令，`look` 传 `calm-card`。用户指定了关键词颜色就传 `accentColor`。
2. 先 `dryRun:true` 看一遍，再去掉 dryRun 落地。
3. capture_preview 核对卡片没有压住人物的脸；压住了用 style_subtitles 只改 `y`。

不要：给这个风格加弹跳 / 抖动类的入场，它要的是安静。
