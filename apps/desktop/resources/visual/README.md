# 剪辑高手的共享绘图与人物取景

从对话工具调用 `make_visual_scene`。它生成独立图解片段，返回素材 ID、实际采用的引擎、降级说明和可重绘的 JSON。版式、用字、原声切点和字幕仍由相应的风格安排。也可以在时间线上单独使用生成的图解素材。

## 工作方式

1. 用 `{"mode":"catalog"}` 查看本机运行库及支持的图解组合。这里列的是环境信息，实际可用性以预览渲染为准。
2. 用 `preview` 检查首、中、尾帧，确认同一对象的位置、轴向、文字和单位。参数中的坐标以居中正方形图形区为基准，左上角为原点，向右、向下为正。整组图形用 cx、cy、scale、angle 调整。frame 从 0 开始。
3. 用 `render` 烘焙并导入。省略宽高和帧率时随当前工程。需要直接落轨时传入 `place:true` 和时间线秒数 `startSec`。已选风格有专门素材位时直接使用返回的 assetId，避免叠两次。
4. 逐镜审看 actual、notes 与 recipe。严格核验用 `strict:true`，失败会中止。普通模式只在同类型兼容引擎间切换，首帧以后失败会取消本次编码。图解须保留来源，禁止凭空填入数据。
5. 缓存中的绘图场景 JSON 保留 scene 和成片位置。再次绘制时将 scene 传回工具。Rive 重绘需要原 .riv 文件。替换生成素材后，保存并重开工程核对外部引用。

## 可以直接试的输入

```json
{
  "mode":"preview", "frame":35, "engine":"skia", "model":"geometry",
  "title":"从起点到终点", "seconds":4, "fps":30, "strict":true,
  "items":[
    {"type":"line","points":[[0.15,0.65],[0.5,0.32],[0.85,0.65]],"size":0.008,"color":"#23736F"},
    {"type":"disc","points":[[0.15,0.65]],"size":0.04,"path":[[0,0],[0.35,-0.33],[0.7,0]],"begin":0.1,"end":0.9}
  ]
}
```

图元支持 disc、box、line、polygon。to 与 points 顶点数要相同。path 是相对图元原点的平移向量数组，使用相同的时间间隔采样。begin、end 是片段总时长的比例。图形和文字可编辑参数见 src/shared/visualScene.ts。

| 引擎 | 实现与边界 |
| --- | --- |
| Skia | 独立 Python 进程内的 skia-python，用于轨道、几何图元和矢量绘制 |
| SVG | 使用浏览器逐帧光栅化受控 SVG 图元 |
| Python | Pillow 生成透明图层，单摆、路径和几何演示 |
| Manim | 用 Manim Camera 渲染数学对象，当前接口不执行任意 Python 或 TeX |
| Motion Canvas | 采用 core 的信号、插值与缓动计算时间线，Canvas 2D 合成。不加载外部项目 |
| WebGPU | 使用 WGSL 实例绘制粒子随机游走，运行时申请设备 |
| Three.js | 地轴、经纬网和自转示意，球体无真实地形 |
| Shader | 用 WebGL 2 / GLSL 绘制火山剖面与岩浆运动 |
| Rive | 本地 WASM 播放 .riv 中的线性动画，可指定画板和动画名。未接管状态机交互 |
| D3.js | 非负数据的柱形图，标签数量必须匹配。数据由稿件给出 |

## 人物取景

小窗按实际版式的起止时间，在本段 25%、50%、75% 各抽一帧。沿用原始人脸检测与筛选，对有效结果的 x、y、宽、高分别求算术平均值。平均脸心左右居中，按估计的头顶留白，默认约为窗高的 10%。圆窗和极窄窗保留安全余量。版式稳定时使用同一个取景框，不随人物左右移动，也不因经过 6 秒或出现文字而改变。三个采样点都未检出时回退到片段取景。多人画面仍需人工核对主体。

位置保存在 Clip.faceSpans，保留旧格式，带 body 的整身角色走自身取景。新效果优先调用 hostFraming.ts 的 paintSpeaker，像素化和带自定义变换的版式调用 solveHostCrop 与 drawHostCrop。仅需读取源人脸时用 clipFaceAt。使用源画面的实际可见矩形，保留遮罩、圆角和手动平移。留白用同源虚化补齐。说话人原片已经拍掉的部分无法还原。

## 开发复测

- 在口播剪辑目录执行 `python scripts/setup-visual-python.py`。使用 Windows x64 Python 3.11，依赖锁在 requirements-win311.txt。已有运行库只校验，缺失时安装到工作区的库目录。安装器额外资源见 apps/desktop/electron-builder.yml。
- 执行 `node scripts/check-visual-foundation.mjs` 复测取景几何、人体分支、路径时序、图元校验与引擎组合。
- 执行 `node tmp-audit/split-tracks/material-test.mjs` 核对人物轨、素材轨分配。
- 已生成专用回归工程时，可执行 `python scripts/review-visual-projects.py <验收目录>`，需要 ffprobe、OpenCV 和 NumPy。该脚本针对本批验收工程的文件名、片长和有声要求。
- 技能预览清单中的原有影片不等同于新引擎导出验证。独立分镜和版式还需使用横竖素材交叉检查入场、转场、停稳、退出及字幕避让。
