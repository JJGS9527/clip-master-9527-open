import { OPEN_APP_VERSION } from '../../../shared/versionLabel'
import { useEffect, useRef, useState } from 'react'
import { MaximizeButton, useMaximized } from './MaximizeButton'


const SECTIONS = [
  { id: 'about', label: '关于本软件' },
  { id: 'features', label: '主要功能' },
  { id: 'privacy', label: '权限与隐私' },
  { id: 'credits', label: '开源组件与致谢' }
]

/** 主要功能：按「从拿到素材到出成片」的顺序列，每条都是软件里真有的能力 */
const FEATURES: Array<{ title: string; desc: string }> = [
  {
    title: 'AI 剪辑助手（对话式成片）',
    desc:
      '把素材丢进来、说一句想要什么，AI 自己看素材、写稿、粗剪、配音、配乐、加包装，边做边汇报。' +
      '结构性的改动（删减、重排、整片调色）默认先出方案等你点头，花钱和不可逆的操作必须你确认。'
  },
  {
    title: '原生 MCP 服务',
    desc: '在设置中开启本机 MCP 服务。支持 MCP 的 Codex、豆包电脑版、WorkBuddy、Claude Code 等客户端可连接编辑器，读取工程、安排镜头、调整字幕并检查预览。可用功能取决于客户端版本和授权。'
  },
  {
    title: '转写与按文字剪辑',
    desc:
      '本地 Whisper 做词级转写（不出网、不花钱），再按文字剪：口播、访谈、Vlog、课程里说错、重复和拖长的停顿剪掉，' +
      '正常换气、强调和思考停顿留着。也可以只用「机剪气口」——纯波形找静默，不依赖 AI，很快。'
  },
  {
    title: 'MG 动效场景',
    desc:
      '自研的确定性动效引擎：图表、地图、三维地球、产品展示、歌词、分镜式短片，逐帧渲染保证每次结果一样。' +
      'AI 能直接写场景，也有大量示例和组件可以照着改。'
  },
  {
    title: '动效设计与手绘动画',
    desc: '自制动效、贴纸、转场、文字效果；手绘动画支持矢量化与「沸腾」笔触；三维翻书、匹配剪辑等成套版式。'
  },
  {
    title: '配音与配乐',
    desc:
      '本地引擎配音（可音色克隆），也支持接云端厂商。配乐默认走钢琴卷帘编曲：AI 逐音写和弦贝斯鼓旋律，' +
      '用内置音色离线渲染，免费可商用，而且你能打开接着改。'
  },
  {
    title: '抠像、分割与画面处理',
    desc: '人像抠像、SAM 交互式分割与跟踪、贴纸去底、人脸检测（排版避开脸）、本地 AI 出图与图像编辑。'
  },
  {
    title: '写稿资料与联网素材',
    desc:
      '文献、百科、新闻检索并读正文，列「事实｜数字｜出处」表再写稿，支持核对与查重；' +
      '联网找 B-roll、图片、真实音效，出处自动记录在素材旁。'
  },
  {
    title: '导出',
    desc:
      '逐帧合成导出（画面在预览引擎里逐帧画，ffmpeg 负责编码），支持多条时间线批量导出、' +
      '硬件编码、自定义画幅帧率码率、封面与响度处理。导出读的始终是原始素材，代理只用于预览。'
  }
]

export function AboutDialog({ open, onClose, onCommunity }: { open: boolean; onClose: () => void; onCommunity: () => void }) {
  const [section, setSection] = useState('about')
  /** 「查看完整许可清单」的结果提示 */
  const [notice, setNotice] = useState('')
  const closeRef = useRef<HTMLButtonElement>(null)
  const [maximized, toggleMaximized] = useMaximized('dialog:about')

  useEffect(() => {
    if (!open) return
    closeRef.current?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="music-dialog__backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className={`settings-dialog${maximized ? ' is-max' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-title"
      >
        <header
          className="music-dialog__head settings-dialog__head"
          onDoubleClick={(event) => {
            if (!(event.target as HTMLElement).closest('button')) toggleMaximized()
          }}
        >
          <strong id="about-title">关于 剪辑高手9527 开源版</strong>
          <span className="dialog-spacer" />
          <span className="win-head-tools">
            <MaximizeButton maximized={maximized} onToggle={toggleMaximized} />
            <button ref={closeRef} type="button" className="btn" onClick={onClose}>
              关闭
            </button>
          </span>
        </header>
        <div className="settings-body">
          <nav className="settings-nav">
            {SECTIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`settings-nav-item${section === item.id ? ' is-on' : ''}`}
                onClick={() => setSection(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>
          <div className="settings-page">
            {section === 'about' ? (
              <>
                <h3 className="settings-title">关于本软件</h3>
                <p className="hint">
                  <strong>剪辑高手9527 开源版</strong> 是一款多轨视频编辑与动画创作工具。
                  你可以在同一工程里剪辑素材、编排音轨与字幕、制作动效和三维场景，再合成导出。
                </p>
                <p className="hint">
                  内置 AI 助手和外部 MCP 客户端可以操作时间线。生成的片段、关键帧和分镜可继续手动调整。
                  转写、配音和图像处理可按需安装本地模型，也可以自行配置在线服务。
                </p>
                <p className="hint">
                  开源版免费使用，启动即可剪辑。「剪辑师」系列技能为专业版专属。可选云服务使用自己的账号，费用由服务商收取。
                </p>
                <button type="button" className="btn" onClick={onCommunity}>支持与关注 · 查看版本对比</button>
                <h4 className="settings-subtitle">版本与许可</h4>
                <p className="hint">ClipMaster9527 Open · {OPEN_APP_VERSION}</p>
                <p className="hint">
                  本项目自研源码采用 GNU 通用公共许可证第 3 版（GPL-3.0-only）。
                  许可全文见源码根目录的 LICENSE。依赖、模型、字体和素材的许可单独列出。
                </p>
                <p className="hint">Copyright © 2026 剪辑高手9527</p>
              </>
            ) : null}

            {section === 'features' ? (
              <>
                <h3 className="settings-title">主要功能</h3>
                <p className="hint">
                  功能很多，但不用一次学完。最省事的入门方式：把素材拖进来，在 AI 对话里直接说你想要什么。
                </p>
                <div className="settings-list">
                  {FEATURES.map((item) => (
                    <div key={item.title} className="settings-list__row">
                      <div className="settings-list__main">
                        <strong>{item.title}</strong>
                        <span className="hint">{item.desc}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="hint">
                  按键都能改：「帮助 → 快捷键」里可以搜索、改键。AI 用哪个模型在「设置 → 模型与工具」里挑，
                  留「自动」就会优先用本机可用的。
                </p>
              </>
            ) : null}

            {section === 'privacy' ? (
              <>
                <h3 className="settings-title">权限与隐私</h3>
                <p className="hint">
                  这是一个装在你自己电脑上的桌面程序。下面把它会碰的东西都列出来 ——
                  你有权知道一个要你付费的软件在你机器上做了什么。
                </p>

                <h4 className="settings-subtitle">它会读写什么</h4>
                <ul className="about-list">
                  <li>
                    <strong>你指定的素材和工程文件</strong>：你导入、拖进来、或在对话里让 AI 处理的那些。
                    AI 读文件的范围被限制在工程目录、资产目录、素材目录，以及你本次会话里亲手选过的文件。
                  </li>
                  <li>
                    <strong>开源版用户数据目录</strong>保存本地设置、API 密钥、会话记录和自动保存的草稿。
                  </li>
                  <li>
                    <strong>缓存目录</strong>：代理（预览用的低清副本）、抽帧、转写结果、生成的图和音频。
                    可在「设置 → 缓存与资产」里查看占用并清理。
                  </li>
                </ul>

                <h4 className="settings-subtitle">它什么时候联网</h4>
                <ul className="about-list">
                  <li>
                    <strong>你自己配置的 AI 厂商</strong>：用云端模型时，请求直接发往你在「API 配置」里填的那家厂商，
                    不经过我们的服务器。要发出去的内容就是那次任务需要的（文案、画面帧、音频片段）。
                    不想让内容出网就用本地引擎。
                  </li>
                  <li>
                    <strong>你主动触发的下载</strong>：找资料、找联网素材、下载模型或引擎、下载字体。
                  </li>
                </ul>
                <p className="hint">
                  MG 动效场景里的页面<strong>被禁止联网</strong>（它跑的是 AI 写的代码，只允许读本地库和登记过的素材目录）。
                </p>

                <h4 className="settings-subtitle">我们不做的事</h4>
                <ul className="about-list">
                  <li>不收集你的素材、文案、工程内容，也不上传它们到我们的服务器。</li>
                  <li>不在成片里加水印、不插广告、不卖数据。</li>
                  <li>不扫描与剪辑无关的磁盘内容。</li>
                </ul>
                <p className="hint">
                  日志只写在本机（「帮助 → 打开预览日志」可以自己看）。
                  反馈问题时用「复制诊断报告」，内容是硬件信息、报错和最近的操作记录 —— 发给开发者之前你可以先看一眼。
                </p>
              </>
            ) : null}

            {section === 'credits' ? (
              <>
                <h3 className="settings-title">自研与开源组件</h3>

                <h4 className="settings-subtitle">哪些是自研的</h4>
                <p className="hint">
                  <strong>时间线合成引擎与动效引擎是自主开发的</strong>，也是这软件的核心：
                  逐帧合成与上千个效果 / 转场的实现、手绘动画的矢量化与笔触、动态文字排版、三维翻书、
                  匹配剪辑等成套版式（预览引擎）；以及确定性动效引擎、歌词动效引擎、分镜层等动效工具包。
                  AI 工具编排、工程数据模型和编辑工具也包含在源码中。
                </p>
                <p className="hint">
                  它们运行在成熟的开源底座上：<strong>解码编码交给 FFmpeg，GPU 图形管线交给 Chromium / WebGL，
                    语音识别交给 whisper.cpp</strong> —— 这类基础设施没有必要也不现实自己重写一遍，
                  任何剪辑软件都是这么分层的。第三方库提供的是补间、图表、投影这些<strong>能力</strong>，
                  怎么组织它们、怎么保证逐帧确定性、怎么出成片，是自研引擎在做的事。
                </p>

                <h4 className="settings-subtitle">第三方组件与许可</h4>
                <p className="hint">
                  下列组件按各自许可条款使用，版权归各自作者所有。
                  <strong>完整清单（含每一项的许可正文）随安装包提供</strong>，点下面的按钮即可查看。
                </p>
                <div className="settings-row">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      void window.desktop
                        .openLicenses()
                        .then((result) => setNotice(result.ok ? '已用系统默认程序打开许可清单' : result.message))
                        .catch(() => setNotice('打不开许可清单'))
                    }}
                  >
                    查看完整第三方许可清单
                  </button>
                  {notice ? <span className="hint">{notice}</span> : null}
                </div>

                <h4 className="settings-subtitle">运行平台与界面</h4>
                <ul className="about-list">
                  <li>Electron（MIT；内含 Chromium、Node.js，其许可见程序目录下 LICENSES.chromium.html）</li>
                  <li>React、React DOM、Vite、zustand、Immer（MIT）　FlexLayout（ISC）</li>
                </ul>

                <h4 className="settings-subtitle">音视频处理</h4>
                <ul className="about-list">
                  <li>
                    <strong>FFmpeg（LGPL-3.0-or-later）</strong>：解码、编码、混音、响度处理。
                    本软件使用其 <strong>LGPL 动态库构建</strong>（未启用 GPL / nonfree 组件，不含 x264、x265、fdk-aac），
                    以独立可执行文件与动态库形式随包分发、未静态链接，可自行替换为同版本的其他 LGPL 构建。
                    许可正文在安装目录 <code>库\ffmpeg-…-lgpl-shared-8.1\LICENSE.txt</code>，源码见 ffmpeg.org/download.html。
                  </li>
                  <li>OpenCV.js（Apache-2.0）：画面分析、视频跟踪</li>
                  <li>
                    mediabunny（MPL-2.0）：媒体文件解析与帧读取。MPL-2.0 是文件级的弱著佐权，
                    本软件未修改其源文件，自身代码不受约束；mediabunny 源码见 github.com/Vanilagy/mediabunny
                  </li>
                </ul>

                <h4 className="settings-subtitle">本地 AI 引擎与模型</h4>
                <ul className="about-list">
                  <li>whisper.cpp（MIT）：语音转写　stable-diffusion.cpp（MIT）：出图</li>
                  <li>sherpa-onnx（Apache-2.0）：轻量语音识别与合成　ONNX Runtime（MIT）</li>
                  <li>
                    NVIDIA CUDA 运行库 cudart / cuBLAS / cuBLASLt（NVIDIA CUDA Toolkit EULA，专有）：
                    whisper 的 N 卡加速；属于 NVIDIA 允许随应用再分发的组件，原样随包
                  </li>
                  <li>
                    Microsoft DirectML（微软软件许可条款，专有）：ONNX Runtime 在 Windows 上的 GPU 加速；
                    条款允许随 Windows 应用分发，原样随包
                  </li>
                  <li>audio.cpp（Apache-2.0，Copyright ShugoAI LLC）：配音、AI 配乐、人声分离、强制对齐</li>
                  <li>YuNet（MIT）：人脸检测　Segment Anything / SAM（Apache-2.0）：交互式分割</li>
                </ul>
                <p className="hint hint--warn">
                  ⚠ 引擎与模型权重是两件事，<strong>模型各有自己的许可</strong>，程序内下载前会标注。
                  其中 YuE2 系列音乐模型权重为 <strong>CC-BY-NC-4.0（仅限非商用）</strong> ——
                  商用请改用钢琴卷帘编曲（内置音色可商用、不用署名）。
                </p>

                <h4 className="settings-subtitle">动效与可视化</h4>
                <ul className="about-list">
                  <li>anime.js、three.js、Matter.js、Lottie、Rough.js、rough-notation、chart.xkcd、KaTeX（MIT）</li>
                  <li>ECharts、MathJax（Apache-2.0）　D3、d3-geo-projection、TopoJSON、world-atlas（ISC）</li>
                  <li>highlight.js（BSD-3-Clause）　Tabler Icons（MIT）　dagre（MIT）　opentype.js、simplex-noise（MIT）</li>
                  <li>
                    <strong>GSAP</strong>：补间动画。采用 GSAP Standard License（Webflow 所有，<strong>非开源</strong>）：
                    自 2025 年 4 月 30 日起免费、含商业用途；条款另禁止用于与 Webflow 竞争的无代码可视化动画构建工具。
                  </li>
                  <li>
                    hanzi-writer（MIT）：汉字笔画动画。其笔画数据 hanzi-writer-data 采用
                    <strong>Arphic Public License（文鼎公众授权书）</strong>：原样分发不受限制，
                    仅要求随分发保留授权原文（已随包保留）。
                  </li>
                </ul>

                <h4 className="settings-subtitle">模板与素材</h4>
                <ul className="about-list">
                  <li>
                    45 个 MG 场景模板（hf-* 开头：人名条、标题、数据图表、标注、光效、揭示转场等）改编自
                    <strong>HyperFrames（Apache-2.0，Copyright 2026 HeyGen, Inc.）</strong>，每个文件开头写明了原始出处和改动
                  </li>
                  <li>
                    卡片版式库（纸拼贴、暗场极光玻璃两套）改编自 HyperFrames Student Kit（MIT，及其 Student Kit Use Permission，
                    版权声明原文见第三方许可清单附录），已去除品牌字样与品牌色
                  </li>
                  <li>
                    14 个 MG 风格模板（style-* 开头：扁平矢量、包豪斯、合成波、综艺花字、像素、赛博 HUD 等）和风格指南改编自
                    <strong>mg-styles-15（MIT，Copyright 2026 Vincentwei1021）</strong>，修改说明见
                    <code>resources\mg\styles\NOTICE.md</code>；片中的纸张纹理、照片和乐器采样按原仓库说明为 CC0 / 公有领域
                  </li>
                  <li>
                    随包字体（思源黑体、思源宋体、JetBrains Mono、霞鹜漫黑、抖音美好体、缝合像素字体等，字幕 / 花字的默认字体和风格模板都用它们）为
                    <strong>SIL Open Font License 1.1</strong>（Luckiest Guy 为 Apache-2.0），逐个来源与许可原文见
                    <code>resources\mg\styles\_shared\fonts</code>；「设置 → 字体」里能下载的字体也都是 OFL 1.1
                  </li>
                  <li>
                    上面几项的修改说明、移植清单与许可全文都收录在「完整第三方许可清单」的附录里
                  </li>
                  <li>
                    MG 场景材质贴图（纸张、布料、木纹、大理石等）：来自 ambientCG 与 Poly Haven，
                    <strong>CC0 1.0（公共领域，可商用免署名）</strong>，逐张出处见
                    <code>resources\mg\textures\NOTICE.md</code>
                  </li>
                  <li>
                    三维地球的昼 / 夜贴图：<strong>图像来源：NASA</strong>
                    （Visible Earth「Blue Marble Next Generation」与 Earth Observatory「Earth at Night 2016」），
                    按 NASA 图像使用政策不受版权保护
                  </li>
                </ul>

                <p className="hint">
                  感谢开源社区、素材创作者与参与测试和改进的用户。
                </p>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
