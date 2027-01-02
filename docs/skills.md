# 53 项内置技能

[首页](../README.md) · [查找技能](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=通用技能) · [技术说明](technical.md) · [预览资源表](../scripts/skill-previews.json)

按任务查找技能。在内置对话里选择技能，或用 MCP 的 `load_skill` 输入下表的技能标识。`list_styles` 可查询支撑该技能的风格。风格确定后，再按工作流给出素材和时间范围。

**[进入 38 个样片分组的 659 条可播放样片](https://jjgs9527.github.io/clip-master-9527-open/showcase.html)**　·　[按技能查具体示例](editing-skills.md)　·　[素材来源](media/SHOWCASE-SOURCES.md)

其中 [36 组剪辑技能共 657 种剪辑风格](style-counts.md)，另有 1 组行业技能（1 种样式）和 16 项工具技能。开发用注册表的 736 个分项包含 657 种剪辑风格、1 种行业样式和 78 个工具分项。另列的 7 个工具总览不计入风格。成片编排和单独使用的操作顺序见[剪辑指南](skill-film.md)。

## 剪辑、语音与交付

| 技能 | 调用标识 | 预览数 | 风格举例 |
| --- | --- | ---: | --- |
| 口播语音清理 | `koubo-cleanup` | 1 | 总览 |
| 结构重排与钩子前置 | `koubo-restructure` | 1 | 总览 |
| 字幕与卡拉OK | `koubo-captions` | 22 | 默认白字、描边白字、黑底条 |
| 画面设计 | `koubo-visual-edit` | 8 | 切素材、上下分屏、圆头像 |
| 包装 | `koubo-packaging` | 6 | 调色、人名条、贴纸 |
| 卡点与节奏打断 | `koubo-beatsync` | 6 | 硬切卡点、推镜冲击、三帧频闪 |
| 多文件夹并发多时间线 | `koubo-multi-timeline` | 1 | 总览 |
| 补素材 | `koubo-asset-gen` | 1 | 总览 |
| 自检与导出 | `koubo-verify-export` | 1 | 总览 |
| 一键成片 | `koubo-fullauto` | 1 | 总览 |
| 口播文案与分镜 | `koubo-copy` | 4 | 写稿、钩子、润色 |
| 封面设计 | `koubo-cover` | 6 | 大字报、拼图、抠图贴纸 |
| 发布前排雷 | `koubo-publish-check` | 1 | 总览 |
| 切镜语法 | `cut-language` | 7 | 访谈播客、历史访谈、数码评测 |
| 去掉旁人说话 | `other-speakers` | 1 | 去掉旁人说话 |

## 动画、图文和创作工具

| 技能 | 调用标识 | 预览数 | 风格举例 |
| --- | --- | ---: | --- |
| 自定义效果 | `koubo-custom-effect` | 4 | 自定义分屏、排版卡片、文字版式 |
| 艺术花字 | `koubo-art-text` | 25 | 毛笔、描红、马克笔 |
| 手绘动画 | `koubo-hand-anim` | 5 | 火柴人小剧场、内置角色、白板手绘 |
| 网感口播包装手法 | `koubo-wanggan` | 17 | 撕版缩图、先出字再露脸、第 N 招章节卡 |
| MG 动画视频 | `koubo-mg-video` | 16 | 扁平矢量、线条动画、等轴 2.5D |
| 病毒式图文片 | `koubo-reel-style` | 7 | 复古拼贴、深红抠像、纪录黑白 |
| 动态文字 | `koubo-kinetic-type` | 8 | 旋转词块、鱼眼词流、文字隧道 |
| 回忆录 | `koubo-memoir` | 6 | 3D 相册、拍立得叠放、胶片回放 |
| 角色主播 | `character-host` | 27 | 水果、全身角色、19 位二维头像 |
| 文章重制版 | `article-remake` | 4 | 深度长文、口播稿、资讯稿 |
| 题材化包装 | `genre-packaging` | 17 | 美妆、Vlog、财经 |
| GSmotion 剪辑风格 | `koubo-gsmotion` | 4 | [蓝纸片场](updates.md)、光迹实验室、真话印社、未来科技 |

## 专题、Vlog 与角色

| 技能 | 调用标识 | 预览数 | 风格举例 |
| --- | --- | ---: | --- |
| 历史人物传记 / 历史纪录片 | `history-doc` | 4 | 路线地图、时间轴、调查板 |
| 财经时政深度解说 | `finance-doc` | 5 | 双轴组合图、排名动态条形图、多序列折线图 |
| 升格慢动作vlog | `slowmo-vlog` | 4 | LOST IN TAIWAN、TAKE MY HAND、TOMORROW TONIGHT |
| vlog 剪辑 | `vlog-edit` | 3 | 普通 vlog、无口播字幕 vlog、电影感 vlog |
| 黑框眼镜球 | `glasses-ball` | 9 | 白色办公室口播、AI 剪辑大测评、小球课堂 |
| 室内设计 | `interior-design` | 1 | 刁钻的业主 |

## 片头、转场和画面编排

| 技能 | 调用标识 | 预览数 | 风格举例 |
| --- | --- | ---: | --- |
| 书本开场 | `koubo-book-intro` | 10 | 棕色皮革、藏青布面、复古旧书 |
| 片头 | `koubo-intro` | 141 | 经典旁轴、银黑徕卡风、单反对焦屏 |
| 麻将 | `koubo-mahjong` | 39 | 平移揭幕、竖向平移、蛇形走位 |
| 玻璃球 | `koubo-glass` | 64 | 玻璃环、星环、大小环 |
| 瓷器与金属展台 | `koubo-porcelain` | 33 | 前翻换装、后翻换装、侧翻换装 |
| 时钟剪辑 | `koubo-clock` | 57 | 经典扫盘、45° 扫盘、60° 扫盘 |
| 同词快切片头 | `koubo-match-cut-intro` | 9 | 经典混合、书页、屏幕 |
| 微信聊天剪辑 | `koubo-wechat-chat` | 2 | 微信浅色、深色模式 |
| 表情包剪辑 | `koubo-meme-edit` | 1 | [反应镜头](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#meme-edit/reaction) |
| 色彩分割遮罩卡点 | `koubo-color-split-beats` | 4 | 暗调黑白、素黑白、弹出 + 发光边 |
| 几何块遮罩卡点 | `koubo-shape-mask-beats` | 3 | 丰富（默认）、参考片原样、随机 |
| 万物生长 | `koubo-grow-beats` | 3 | 近处先长、远处先长、碎块六层 |
| 蒙版快切卡点片头 | `koubo-mask-cut-opener` | 3 | 丰富（默认）、参考片原样、随机 |
| 小窗卡点 | `koubo-pip-window-beats` | 5 | 默认连招、四窗弹出、套娃缩小 |
| 卡片式口播 | `koubo-talk-cards` | 46 | 口播、科普、时政 |
| 运动口播 | `koubo-motion-talk` | 24 | 知识科普、好物种草、财经快讯 |
| 细节展示口播·美妆类 | `koubo-detail-show` | 14 | 美妆彩妆、护肤、美发 / 美甲 |
| 细节展示口播·穿搭类 | `koubo-outfit-show` | 4 | 穿搭讲解、穿搭展示（无口播）、男士穿搭 |
| 电脑窗口 | `koubo-pc-window` | 40 | 活力橙、暗夜荧光、晴空蓝 |
| 抠像入场 | `koubo-matte-preroll` | 8 | 硬出现、白剪影先行、底边探出 |

## 调用示例

查看字幕技能的工作流，在 MCP 客户端中选择 `load_skill` 并传入以下参数。

```json
{ "name": "koubo-captions" }
```

查看可用字幕风格时，用 `list_styles` 传入 `{"skill":"koubo-captions"}`。选中默认白字时，用 `pick_style` 传入 `{"skill":"koubo-captions","style":"clean"}`。该操作记录选择，后续仍需执行实际的字幕编辑。
