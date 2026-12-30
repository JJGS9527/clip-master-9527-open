# 659 条剪辑技能样片的素材来源

[按技能看样片](https://jjgs9527.github.io/clip-master-9527-open/showcase.html)　·　[样片编号与视频散列](showcase-index.csv)　·　[下载清单与原件散列](showcase-sources.csv)　·　[介绍片素材](SOURCES.md)

## 从一条样片找到原片

在播放器展开「技能标识与素材」，点击作者名即可打开对应素材页。也可以按样片编号查 `showcase-index.csv` 的 Pexels ID，再按 ID 查 `showcase-sources.csv` 中的作者、原作页、下载时间、原始尺寸与 SHA-256。视频和封面在 `docs/media/skills/` 下。桌面便携版按技能的完整标识和样式编号命名。

以[技能 1 的切素材](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/broll)为例，前景是 [8999389](https://www.pexels.com/video/woman-looking-at-the-camera-while-putting-lipstick-8999389/) 的竖屏构图，约 1.5 秒后切到 [8479081](https://www.pexels.com/video/woman-putting-on-lipstick-8479081/) 的上妆特写，再回到原镜头。原片对照使用同一条、同一播放位置的主镜头，保留竖屏取景。页面中“原片”指剪辑前的主镜头，已经缩放并静音。

## 实拍、截图和动效

- **蓝纸片场**　v0.1.5 新增的教程节选来自作者使用 1.0.2 风格包制作的《蓝纸片场·剪辑课》，原片 00:39.800 至 00:45.133。保留项目合成旁白和原创分层图形，转为 768 × 432、24 fps。封面取自 00:44.670。[风格程序与插画源码](../../scripts/gsmotion/styles/bluepaper/README.md)。
- **实拍**　为这次展示另外下载 93 条 Pexels 视频。样片索引列出实际使用的镜头和派生静帧，选片时下载但未进入样片的文件也在下载清单中标为备选。素材按 [Pexels 许可](https://www.pexels.com/license/) 使用。演示做了选段、裁切、变速、抠像、调色、图形和文字叠加。仓库不提供整批原始视频。作者与出镜人没有为软件代言。
- **合成**　编辑器时间线、MG 动画引擎、原生特效和三维场景共同生成示例。图表、对话和数值用于演示构图，不能作为研究数据。测评版式中的“日常剪法”和“电影剪法”来自两条 Vlog 样片，无模型排名或实测费用。
- **地图和三维**　使用编辑器内置的 [NASA 地球贴图及出处](../../apps/desktop/resources/mg/assets/earth/README.txt)、图形、字体与纹理。室内设计使用 [kb_interior](../../apps/desktop/resources/interior/kb_interior) 的户型示例与 [资产逐项说明](../../apps/desktop/resources/interior/kb_interior/sources.json)，包括项目绘制的素材和 [Poly Haven](https://polyhaven.com/license) 资源。示意图不用于实际施工。
- **数字角色**　水果、绘本人物、方块人与眼镜球由项目的角色资源演出。眼镜球表情和口型用 Blender 渲染，表情包示例的三段表演为本次另制。个别样片截取角色功能随附的动画和示范分轨。可观看的渲染视频不代表包内附带对应的全部模型、音源和角色工程。
- **其他来源**　图标、字体与第三方库的署名及各自许可见 [NOTICE](../../NOTICE.md)。项目作者提供四张原始二维码与社交主页地址。

## 配音、音乐和音效

- **19 位二维主播**　角色使用软件自带的序列图。各段台词为本次独立编写，使用 [Kokoro v1.1-zh](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh) 在本地合成配音。音色编号见样片索引。口型由软件读取配音与逐字时间生成，未使用实拍底片。
- **清亮女声**　通过剪辑高手的本地配音接口合成，使用 `VoxCPM2` 和软件内置的[参考音色](../../apps/desktop/resources/mg/voices/README.md)。角色对白与讲解使用独立音轨。说话人分离演示中插话由 [Kokoro v1.1-zh](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh) 的音色 96 合成。所有演示对白均为示例，不代表画面中人物的真实讲话。
- **卡点配乐**　[Funkorama](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100474) by Kevin MacLeod (incompetech.com)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。从下载的录音中选段、分析鼓点，按各段节奏变速，调整音量并淡入淡出。用于技能 3、22 至 26。
- **五球口技**　[Producer Space · Vocal Percussion FX](https://archive.org/details/producer-space-cc0-sample-library)，[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。将单音裁切、调音、滤波并编排成五个声部。其余小球短片含项目合成的拨弦、打击乐、拟音与角色对白。
- **无声样片**　67 条带声音。其余样片专门比较布局、运动和画面处理，已静音，避免把实拍人物的原声当作示例讲解。

## 播放与核验

网页样片为 H.264 MP4，分辨率 768 × 432、432 × 768 或 1280 × 720，封面为 WebP。素材下载和验收时间以 UTC+8 记录。公开版的 659 条样片合计约 69 分 57 秒，逐条解码核对过 101,870 个视频帧。视频、封面和原始素材分别使用独立的散列列，`npm run stage:previews` 会校验全部 1,318 个视频和封面文件后再复制到本地预览目录。
