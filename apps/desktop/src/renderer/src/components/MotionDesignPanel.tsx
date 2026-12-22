import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent } from 'react'
import { motionAssetById, paintMotionDoc, stickerAssetById } from '@kb/preview-engine'
import {
  API_PROVIDERS,
  FALLBACK_MODELS,
  modelsOfKind,
  isChatProvider,
  providerReadiness,
  type ApiProviderId
} from '../../../shared/apiSettings'
import { DOC_PICKER_EXTENSIONS } from '../../../shared/documentText'
import { MOTION_MAX_DRAFT_TEXTS, motionAttachSink, useMotionDesign } from '../store/motionDesignStore'
import { useEditor } from '../store'
import { describeDocStatus, formatDoc } from '../lib/motionDocText'
import { useApiSettings } from '../lib/useApiSettings'
import { attachBlobToChat, attachPathToChat, attachTextToChat } from '../lib/chatAttach'
import { ASSET_DND, droppedFilePaths, readAssetId } from '../lib/dnd'
import { uiFail } from '../lib/uiLog'
import { fitRect } from '../lib/aspect'
import { RunStatusBar, ThinkingBlock, ToolRow } from './AgentThread'
import { DraftAttachmentList, MessageImages, MessageTexts } from './ChatAttachments'
import { continueCardText } from '../lib/agentLoopPolicy'

const MEDIA_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'mp4', 'mov', 'm4v', 'mkv', 'webm', 'avi', 'flv', 'wmv', 'mts']

/** 「＋ 附件」的文件类型过滤（和剪辑对话同一组；图片排前面，这个窗口附得最多的是参考图和 logo） */
const ATTACH_FILTERS = [
  { name: '图片、视频、文档和文本', extensions: [...MEDIA_EXTENSIONS, ...DOC_PICKER_EXTENSIONS] },
  { name: '图片和视频', extensions: MEDIA_EXTENSIONS },
  { name: '文档和文本（Word / Excel / PDF / txt / md…）', extensions: DOC_PICKER_EXTENSIONS },
  { name: '所有文件', extensions: ['*'] }
]

/** 粘贴的文字超过这么长就当附件，不整段塞进输入框（和剪辑对话一致） */
const LONG_PASTE_CHARS = 2000

/** 拖进来的是不是文件 / 素材库里的素材（普通文字拖拽照常交给输入框） */
function isAttachDrag(event: DragEvent<HTMLElement>): boolean {
  const types = Array.from(event.dataTransfer.types)
  return types.includes('Files') || types.includes(ASSET_DND)
}

/** 预览循环一圈多少毫秒。和动效面板的缩略图一致，看着同一个节奏。 */
const LOOP_MS = 1600

/**
 * 实时预览。
 *
 * 用 `paintMotionDoc` 直接画，和成片走的是**同一个函数** ——
 * 所以这里看到的就是最终效果，不存在「预览和成品不一样」这种事。
 */
function DocPreview() {
  const status = useMotionDesign((state) => state.status)
  const playing = useMotionDesign((state) => state.playing)
  const progress = useMotionDesign((state) => state.previewProgress)
  const setProgress = useMotionDesign((state) => state.setPreviewProgress)
  const aspect = useEditor((state) => state.project.width / state.project.height)
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [box, setBox] = useState({ width: 320, height: 180 })

  // 画布跟着容器尺寸走（浮窗可以任意缩放）
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const update = (): void => {
      const rect = host.getBoundingClientRect()
      setBox({ width: Math.max(80, Math.floor(rect.width)), height: Math.max(60, Math.floor(rect.height)) })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(host)
    return () => observer.disconnect()
  }, [])

  const doc = status.kind === 'ok' ? status.doc : null

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    let raf = 0
    const started = performance.now()

    const paint = (p: number): void => {
      const { width, height } = canvas
      ctx.clearRect(0, 0, width, height)
      const frame = fitRect(width, height, aspect)
      // 棋盘垫底：自定义元件几乎都是透明叠层，纯色背景下「黑图形」和「没画」分不开
      const cell = Math.max(8, Math.round(Math.min(frame.w, frame.h) / 10))
      ctx.save()
      ctx.beginPath()
      ctx.rect(frame.x, frame.y, frame.w, frame.h)
      ctx.clip()
      ctx.fillStyle = '#1c1f24'
      ctx.fillRect(frame.x, frame.y, frame.w, frame.h)
      ctx.fillStyle = '#2a2e34'
      for (let y = 0; y < frame.h; y += cell) {
        for (let x = 0; x < frame.w; x += cell) {
          if ((((x / cell) | 0) + ((y / cell) | 0)) & 1) {
            ctx.fillRect(frame.x + x, frame.y + y, cell, cell)
          }
        }
      }
      if (doc) {
        ctx.translate(frame.x, frame.y)
        paintMotionDoc(ctx, doc, p, frame.w, frame.h)
      }
      ctx.restore()
    }

    if (!doc || !playing) {
      paint(progress)
      return
    }
    const tick = (nowMs: number): void => {
      const p = ((nowMs - started) % LOOP_MS) / LOOP_MS
      paint(p)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [aspect, box.height, box.width, doc, playing, progress])

  return (
    <div className="mdz-preview">
      <div className="mdz-col__head">
        <span>预览</span>
        <em>{doc ? `${doc.durationFrames} 帧` : '—'}</em>
      </div>
      <div className="mdz-preview__stage" ref={hostRef}>
        <canvas ref={canvasRef} width={box.width * 2} height={box.height * 2} style={{ width: '100%', height: '100%' }} />
        {status.kind !== 'ok' ? <p className="mdz-preview__blocked">{describeDocStatus(status)}</p> : null}
      </div>
      <div className="mdz-col__foot">
        <button type="button" className="btn" onClick={() => useMotionDesign.getState().setPlaying(!playing)}>
          {playing ? '暂停' : '播放'}
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={progress}
          disabled={playing}
          onChange={(event) => setProgress(Number(event.target.value))}
          title={playing ? '暂停后可以拖动查看某一刻' : '拖动查看某一刻'}
        />
        <span className="mdz-preview__at">{playing ? '循环' : `${Math.round(progress * 100)}%`}</span>
      </div>
    </div>
  )
}

/**
 * JSON 编辑区。
 *
 * 用原生 `textarea` 而不是引入 Monaco/CodeMirror：MotionDoc 只有几十行，
 * 而 Monaco 在 Electron 的 `file://` 下要额外折腾 worker 与 CSP，
 * 换来的高亮折叠对这个体量的文档没什么价值。行号自己画，出错行标红。
 *
 * 文档操作（整理格式 / 重置 / 保存）贴在**这一栏的底部**而不是窗口顶栏：
 * 顶栏是窗口级的（模型、停靠、关闭），把栏内的操作混上去会让顶栏挤成一排按钮，
 * 也让人分不清哪个按钮作用于什么。
 */
function DocEditor() {
  const docText = useMotionDesign((state) => state.docText)
  const status = useMotionDesign((state) => state.status)
  const setDocText = useMotionDesign((state) => state.setDocText)
  const resetDoc = useMotionDesign((state) => state.resetDoc)
  const saveDoc = useMotionDesign((state) => state.saveDoc)
  const savedId = useMotionDesign((state) => state.savedId)
  const savedScope = useMotionDesign((state) => state.savedScope)
  const saveTarget = useMotionDesign((state) => state.saveTarget)
  const saveAsAsset = useMotionDesign((state) => state.saveAsAsset)
  const setSaveTarget = useMotionDesign((state) => state.setSaveTarget)
  const setSaveAsAsset = useMotionDesign((state) => state.setSaveAsAsset)
  const promoteSavedToAsset = useMotionDesign((state) => state.promoteSavedToAsset)
  // 面板里的自定义项增删后要重新判断「上一次存的那份还在不在」
  const customRev = useEditor((state) => state.customAssetsRev)
  const setStatusText = useEditor((state) => state.setStatus)
  const gutterRef = useRef<HTMLDivElement>(null)
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const [saving, setSaving] = useState(false)
  /** 上一次存的那份：还在不在、叫什么（「更新」按钮上要写清楚更新的是谁） */
  const savedEntry = useMemo(() => {
    void customRev
    if (!savedId) return null
    const def = motionAssetById(savedId) ?? stickerAssetById(savedId)
    return def ? { id: savedId, name: def.name } : null
  }, [customRev, savedId])

  const badLine = status.kind === 'syntax' ? status.line : null
  const lines = useMemo(() => docText.split('\n').length, [docText])

  // 行号列要跟着代码一起滚
  const syncScroll = (): void => {
    const gutter = gutterRef.current
    const area = areaRef.current
    if (gutter && area) gutter.scrollTop = area.scrollTop
  }

  const tidy = (): void => {
    if (status.kind !== 'ok') {
      setStatusText('JSON 还不合法，先修好再整理格式')
      return
    }
    setDocText(formatDoc(status.doc))
  }

  const onSave = async (mode: 'new' | 'update'): Promise<void> => {
    setSaving(true)
    try {
      const result = await saveDoc({ mode, target: saveTarget, asAsset: saveAsAsset })
      setStatusText(result.message)
    } finally {
      setSaving(false)
    }
  }

  const onPromote = async (): Promise<void> => {
    setSaving(true)
    try {
      const result = await promoteSavedToAsset()
      setStatusText(result.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mdz-editor">
      <div className="mdz-col__head">
        <span>文档</span>
        <em>{lines} 行</em>
      </div>
      <div className="mdz-editor__code">
        <div className="mdz-editor__gutter" ref={gutterRef}>
          {Array.from({ length: lines }, (_, index) => (
            <i key={index} className={badLine === index + 1 ? 'is-bad' : ''}>
              {index + 1}
            </i>
          ))}
        </div>
        <textarea
          ref={areaRef}
          spellCheck={false}
          value={docText}
          onScroll={syncScroll}
          onChange={(event) => setDocText(event.target.value)}
        />
      </div>
      <div className={`mdz-editor__status is-${status.kind}`}>
        {status.kind === 'ok' ? '✓ ' : '⚠ '}
        {describeDocStatus(status)}
        {status.kind === 'invalid' && status.issues.length ? (
          <ul>
            {status.issues.slice(0, 6).map((issue, index) => (
              <li key={index}>{issue}</li>
            ))}
            {status.issues.length > 6 ? <li>…还有 {status.issues.length - 6} 条</li> : null}
          </ul>
        ) : null}
      </div>
      {/**
       * 保存条。两件事要让用户自己决定：存到哪个面板（动效 / 贴纸动画），存在哪（工程缓存 / 资产）。
       * 「保存为新的」永远另存一份，不会覆盖之前的作品；只有「更新」才覆盖上一次存的那一份。
       */}
      <div className="mdz-save">
        <label className="mdz-save__field" title="存进哪个面板的「自定义」分类">
          <span>保存到</span>
          <select value={saveTarget} onChange={(event) => setSaveTarget(event.target.value === 'sticker' ? 'sticker' : 'motion')}>
            <option value="motion">动效 · 自定义</option>
            <option value="sticker">贴纸动画 · 自定义</option>
          </select>
        </label>
        <label
          className="mdz-save__check"
          title="资产：所有工程都能用，清理工程缓存也不会丢；只能到资产目录里手动删除。不勾 = 只存在当前工程缓存"
        >
          <input type="checkbox" checked={saveAsAsset} onChange={(event) => setSaveAsAsset(event.target.checked)} />
          存为资产
        </label>
        {savedEntry ? (
          <span className="mdz-save__saved" title={`id：${savedEntry.id}`}>
            已存：{savedEntry.name}（{savedScope === 'asset' ? '资产' : '工程缓存'}）
          </span>
        ) : null}
      </div>
      <div className="mdz-col__foot">
        <button type="button" className="btn" onClick={tidy} title="按 2 空格缩进重新排版">
          整理格式
        </button>
        <button type="button" className="btn" onClick={resetDoc} title="换一份空白模板重新开始">
          重置
        </button>
        <span className="icv-gap" />
        {savedEntry && savedScope === 'cache' ? (
          <button
            type="button"
            className="btn"
            disabled={saving}
            onClick={() => void onPromote()}
            title="把已存在工程缓存里的这一份转成资产（所有工程可用）"
          >
            转为资产
          </button>
        ) : null}
        {savedEntry ? (
          <button
            type="button"
            className="btn"
            disabled={status.kind !== 'ok' || saving}
            onClick={() => void onSave('update')}
            title={`覆盖上一次存的「${savedEntry.name}」`}
          >
            更新「{savedEntry.name.length > 8 ? `${savedEntry.name.slice(0, 8)}…` : savedEntry.name}」
          </button>
        ) : null}
        <button
          type="button"
          className="btn btn--primary"
          disabled={status.kind !== 'ok' || saving}
          onClick={() => void onSave('new')}
          title={status.kind === 'ok' ? '另存一份新的（不会覆盖之前的作品），出现在所选面板的「自定义」分类里' : '文档不合法，不能保存'}
        >
          {saving ? '保存中…' : '保存为新的'}
        </button>
      </div>
    </div>
  )
}

export function MotionDesignPanel({
  mode,
  onDock,
  onFloat,
  onClose
}: {
  mode: 'float' | 'docked'
  onDock?: () => void
  onFloat?: () => void
  onClose?: () => void
}) {
  const chats = useMotionDesign((state) => state.chats)
  const activeChatId = useMotionDesign((state) => state.activeChatId)
  const providerId = useMotionDesign((state) => state.providerId)
  const modelId = useMotionDesign((state) => state.modelId)
  const draft = useMotionDesign((state) => state.draft)
  const run = useMotionDesign((state) => state.run)
  const setDraft = useMotionDesign((state) => state.setDraft)
  const setModel = useMotionDesign((state) => state.setModel)
  const newChat = useMotionDesign((state) => state.newChat)
  const sendDraft = useMotionDesign((state) => state.sendDraft)
  const resume = useMotionDesign((state) => state.resume)
  const stop = useMotionDesign((state) => state.stop)
  // API 配置存盘后会自动重读（见 useApiSettings）：刚启用的厂商不用重启就能选
  const settings = useApiSettings('motionDesign')
  const draftImages = useMotionDesign((state) => state.draftImages)
  const draftTexts = useMotionDesign((state) => state.draftTexts)
  const removeDraftAttachment = useMotionDesign((state) => state.removeDraftAttachment)
  const clearDraftAttachments = useMotionDesign((state) => state.clearDraftAttachments)
  const [attachBusy, setAttachBusy] = useState(false)
  const [dropOver, setDropOver] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  /** 用户手动往上翻过就不要再抢滚动条 */
  const pinnedRef = useRef(true)
  const running = run.running

  const notify = (message: string): void => {
    if (message) useEditor.getState().setStatus(message)
  }

  /** 附件的异步动作（读图、抽帧、存文件）期间按钮置灰，防止连点附进好几张一样的图 */
  const runAttach = async (job: () => Promise<string>): Promise<void> => {
    setAttachBusy(true)
    try {
      notify(await job())
    } catch (error) {
      notify(uiFail('motionDesign', '附件处理失败', error))
    } finally {
      setAttachBusy(false)
    }
  }

  /**
   * 粘贴（规则和剪辑对话一致）：短文字照常进输入框；很长的当文本附件；
   * 资源管理器里复制的文件按文件附；截图当附图（存一份到工程缓存，能直接放进动效）。
   */
  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>): void => {
    const data = event.clipboardData
    const types = Array.from(data?.types ?? [])
    const plain = data?.getData('text/plain') ?? ''
    if (plain.trim()) {
      if (plain.length < LONG_PASTE_CHARS) return
      if (useMotionDesign.getState().draftTexts.length >= MOTION_MAX_DRAFT_TEXTS) return
      event.preventDefault()
      const attached = attachTextToChat(plain, '粘贴的文本', motionAttachSink)
      if (!attached.ok) {
        // 附件额度满了：退回成普通粘贴，别把用户的文字吞掉
        const current = useMotionDesign.getState().draft
        setDraft(current ? `${current}\n${plain}` : plain)
      }
      notify(attached.message)
      return
    }
    if (types.includes('text/html') && !Array.from(data?.items ?? []).some((item) => item.kind === 'file')) return
    const files = Array.from(data?.items ?? [])
      .filter((item) => item.kind === 'file')
      .map((item) => item.getAsFile())
      .filter((file): file is File => Boolean(file))
    if (!files.length) return
    event.preventDefault()
    void runAttach(async () => {
      const messages: string[] = []
      for (const file of files.slice(0, 6)) {
        let path = ''
        try {
          path = window.desktop.pathFromFile(file).trim()
        } catch {
          path = ''
        }
        if (path) messages.push(await attachPathToChat(path, { reveal: false, sink: motionAttachSink }))
        else if (file.type.startsWith('image/')) messages.push(await attachBlobToChat(file, '粘贴的截图', motionAttachSink))
        else messages.push(`「${file.name || '粘贴的内容'}」没有附上：拿不到文件路径`)
      }
      return messages.join('；')
    })
  }

  /** 拖入：资源管理器里的图片 / 视频 / 文档，或素材库里的图片 / 视频素材 */
  const onDropAttach = (event: DragEvent<HTMLElement>): void => {
    setDropOver(false)
    if (!isAttachDrag(event)) return
    event.preventDefault()
    const assetId = readAssetId(event.dataTransfer)
    const items: Array<{ path: string; assetId?: string; name?: string }> = []
    if (assetId) {
      const asset = useEditor.getState().project.assets.find((item) => item.id === assetId)
      if (!asset || (asset.kind !== 'video' && asset.kind !== 'image')) {
        notify('动效设计里只能拖入图片或视频素材（图片能直接放进动效，视频会抽几帧当参考）')
        return
      }
      items.push({ path: asset.path, assetId: asset.id, name: asset.name })
    } else {
      items.push(...droppedFilePaths(event.dataTransfer).map((path) => ({ path })))
    }
    if (!items.length) return
    void runAttach(async () => {
      const messages: string[] = []
      for (const item of items.slice(0, 6)) {
        messages.push(await attachPathToChat(item.path, { reveal: false, assetId: item.assetId, name: item.name, sink: motionAttachSink }))
      }
      return messages.join('；')
    })
  }

  const pickAttachment = (): void => {
    void runAttach(async () => {
      const paths = await window.desktop.pickPaths({
        title: '选择要给 AI 的文件（参考图、logo、产品图、视频、Word / Excel / PDF、文本，可多选）',
        filters: ATTACH_FILTERS
      })
      if (!paths.length) return ''
      const messages: string[] = []
      for (const path of paths.slice(0, 8)) messages.push(await attachPathToChat(path, { reveal: false, sink: motionAttachSink }))
      return messages.join('；')
    })
  }

  const chat = chats.find((item) => item.id === activeChatId) ?? chats[0]
  /** 和剪辑窗口同一套：已配置好的排前面，没配好的标出原因（见 AgentPanel 里的说明）。 */
  const chatProviders = useMemo(() => {
    const list = API_PROVIDERS.filter((item) => isChatProvider(item)).map((item) => {
      const { ready, note } = providerReadiness(settings?.providers[item.id])
      return { id: item.id, name: item.name, ready, note }
    })
    return [...list.filter((item) => item.ready), ...list.filter((item) => !item.ready)]
  }, [settings])
  const providerModels = useMemo(() => {
    const id = (providerId || 'qwen') as ApiProviderId
    const models = settings?.providers[id]?.models ?? FALLBACK_MODELS[id] ?? []
    return modelsOfKind(models, 'chat')
  }, [providerId, settings])

  /** 和剪辑窗口同一套判断：厂商要开、密钥要填、模型要选出来，三者缺一发不出去。 */
  const { modelReady, modelHint } = useMemo(() => {
    const id = (providerId || '') as ApiProviderId
    const config = id ? settings?.providers[id] : undefined
    if (!config) return { modelReady: false, modelHint: '还没选厂商' }
    const { ready, note } = providerReadiness(config)
    if (!ready) {
      const name = API_PROVIDERS.find((item) => item.id === id)?.name ?? id
      return {
        modelReady: false,
        modelHint:
          note === '未启用'
            ? `「${name}」在 API 配置里是关闭状态`
            : note === '缺密钥'
              ? `「${name}」还没填密钥`
              : `「${name}」还没配置`
      }
    }
    if (!modelId.trim() && !config.fields.defaultModel?.trim()) {
      return { modelReady: false, modelHint: '还没选具体的对话模型' }
    }
    return { modelReady: true, modelHint: '' }
  }, [providerId, modelId, settings])

  /**
   * 选中的模型不能看图时的提示。
   *
   * 这个窗口的工作流是「写文档 → 渲染出来自己核对 → 改」，中间那一步靠
   * `render_motion_doc` 把画面回灌给模型。选了纯文本模型时厂商会直接拒掉整个请求
   * （MiMo 回 `404 No endpoints found that support image input`），模型从此只能盲写 ——
   * 形状、位置、时机全凭想象，做出来的东西基本不能用。所以这条要在开工前就说清。
   *
   * 只在**明确标了**不支持时才提示：用户自填的模型 id、厂商接口返回的新模型都拿不到
   * 这个标记，那种情况下宁可不说也不要瞎猜（猜错会让人去换一个本来就好用的模型）。
   */
  const visionBlocked = useMemo(() => {
    const effective = modelId.trim()
    if (!effective) return null
    const info = providerModels.find((item) => item.id === effective)
    /**
     * `vision` 是**三态**：true 能看图、false 确知不能、undefined 不确定。
     *
     * 这里必须显式比 `=== false`。写成 `if (info.vision) return null` 的话
     * undefined 会掉进报警分支 —— 也就是上面那段注释说好「宁可不说」的情况，
     * 反而变成了对所有没标记的模型都红字说「不能看图，换一个」。
     * 这条提示还会列出「换成 X 就行」，在一家模型全都没标记时列表是空的，
     * 于是收尾变成「这个厂商没有能看图的模型，换一个厂商」，把人直接劝走。
     */
    if (!info || info.vision !== false) return null
    return { name: info.name, alternatives: providerModels.filter((item) => item.vision).map((item) => item.name) }
  }, [modelId, providerModels])
  /**
   * 附了图、但选的模型明确标了不能看图：厂商会把整个请求拒掉（MiMo 回 404 No endpoints found that support image input），
   * 附图不会被「忽略」而是这一轮直接失败。所以不让发，提示换模型或去掉附图只发文字。
   */
  const attachVisionBlocked = visionBlocked?.name ?? ''
  const blockSend = draftImages.length > 0 && Boolean(attachVisionBlocked)

  const streamLength = chat?.messages.reduce((sum, item) => sum + item.content.length, 0) ?? 0
  useEffect(() => {
    const node = scroller.current
    if (!node || !pinnedRef.current) return
    node.scrollTop = node.scrollHeight
  }, [chat?.messages.length, streamLength, running])

  const onScroll = (): void => {
    const node = scroller.current
    if (!node) return
    pinnedRef.current = node.scrollHeight - node.scrollTop - node.clientHeight < 60
  }

  return (
    <div className="mdz">
      {/**
       * 顶栏。和 AI 画布 / AI 音乐 / AI 故事板同一套 `.icv-toolbar`：
       * 功能项靠左、`icv-gap` 撑开、分隔线之后是停靠与关闭。
       *
       * 这里只放**窗口级**的东西（模型、新对话、停靠、关闭）。
       * 文档操作和预览控制各自贴在所属分栏的底部 —— 全堆到顶栏会变成一排
       * 认不出作用范围的按钮。
       */}
      <div className="icv-toolbar">
        <label className="agent-main__model">
          <select
            value={providerId}
            onChange={(event) => setModel(event.target.value, '')}
            title="没配好的厂商会标出原因，去「菜单栏 → API 配置」补齐"
          >
            {chatProviders.map((item) => (
              <option key={item.id} value={item.id}>
                {item.ready ? item.name : `${item.name}（${item.note}）`}
              </option>
            ))}
          </select>
          <select value={modelId} onChange={(event) => setModel(providerId, event.target.value)}>
            <option value="">选择对话模型</option>
            {providerModels.map((model) => (
              // 能看图的标个眼睛：这个窗口要靠渲染自检才干得了活，选错了只能盲写
              <option key={model.id} value={model.id} title={model.note}>
                {model.vision ? '👁 ' : ''}
                {model.name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn" onClick={newChat} title="开一段新的设计对话">
          新设计
        </button>
        <span className="icv-gap" />
        <span className="mdz-toolbar__hint">
          {running ? '正在生成…' : modelReady ? '对话生成 · 可手改 JSON · 存为动效或贴纸' : '未配置对话模型'}
        </span>
        <span className="icv-sep" />
        {mode === 'float' ? (
          <button type="button" className="btn" onClick={onDock}>
            停靠
          </button>
        ) : (
          <button type="button" className="btn" onClick={onFloat}>
            弹出
          </button>
        )}
        <button type="button" className="btn" onClick={onClose}>
          关闭
        </button>
      </div>
      <div className="mdz-body">
        <section className="mdz-chat">
          <div className="mdz-col__head">
            <span>对话</span>
            <em>{chat?.messages.length ? `${chat.messages.length} 条` : '新设计'}</em>
          </div>
          {/* data-select-scope：Ctrl+A 只全选这段对话，不做文档级全选（见 lib/shortcuts/editorCommands.ts 的 edit.selectAll） */}
          <div className="agent-thread" data-select-scope ref={scroller} onScroll={onScroll}>
            {!modelReady ? (
              <div className="agent-note is-error">
                ⚠ 还没有可用的对话模型：{modelHint}。去「菜单栏 → API 配置」开一个厂商、填密钥并选模型。
                在此之前你仍然可以手写右边的 JSON 并保存，只是没法让 AI 帮你写。
              </div>
            ) : visionBlocked ? (
              <div className="agent-note is-error">
                ⚠「{visionBlocked.name}」不能看图。这个窗口要靠「渲染出来自己核对」才改得对形状和时机，
                纯文本模型只能盲写。
                {visionBlocked.alternatives.length
                  ? `换成 ${visionBlocked.alternatives.join(' 或 ')} 就行。`
                  : '这个厂商没有能看图的模型，换一个厂商。'}
              </div>
            ) : null}
            {!chat?.messages.length ? (
              <div className="agent-empty">
                <h3>动效设计</h3>
                <p>
                  可以附参考图、logo、产品图（粘贴截图 / 拖入文件或素材库里的素材 / 点「＋ 附件」），
                  附的图片既能当参考，也能直接放进动效里；附视频会抽几帧给 AI 看。
                </p>
                <p>
                  说你想要什么元件，我写成文档、渲染出来自己看一眼、改到对为止。
                  满意了在中间一栏底部选「保存到」动效或贴纸动画，点「保存为新的」——
                  每次都另存一份，不会覆盖之前的作品；想改上一次存的那一份就点「更新」。
                  勾上「存为资产」就所有工程都能用。
                </p>
                <p>
                  例如「做一个从左边滑进来的标题条，底色可调」、「做个圆形角标，里面数字会从 0 数到目标值」。
                </p>
              </div>
            ) : (
              chat.messages.map((message) => {
                if (message.role === 'tool') return <ToolRow key={message.id} message={message} />
                if (message.role === 'system') {
                  if (message.noteKind === 'continue') {
                    return (
                      <div key={message.id} className="agent-continue">
                        <span>{continueCardText(message.content)}</span>
                        <button type="button" className="btn" disabled={running} onClick={resume}>
                          继续
                        </button>
                      </div>
                    )
                  }
                  return (
                    <div key={message.id} className={`agent-note${message.noteKind === 'error' ? ' is-error' : ''}`}>
                      {message.noteKind === 'error' ? '⚠ ' : ''}
                      {message.content}
                    </div>
                  )
                }
                return (
                  <article key={message.id} className={`agent-msg agent-msg--${message.role}`}>
                    <span>{message.role === 'user' ? '你' : 'AI'}</span>
                    {/* 用户附的图 / 文档（渲染预览图挂在工具消息上，不在这里） */}
                    {message.role === 'user' && message.images?.length ? <MessageImages images={message.images} /> : null}
                    {message.role === 'user' && message.texts?.length ? <MessageTexts texts={message.texts} /> : null}
                    {message.thinking?.trim() ? (
                      <ThinkingBlock text={message.thinking} live={Boolean(message.streaming)} />
                    ) : null}
                    {message.content ? (
                      <p className={message.streaming ? 'is-streaming' : ''}>{message.content}</p>
                    ) : null}
                  </article>
                )
              })
            )}
            <RunStatusBar run={run} onStop={stop} />
          </div>
          {/* 输入框贴在**对话这一栏**自己的底部，和另外两栏的操作条一样各管各的 */}
          <footer
            className={`agent-composer mdz-composer${dropOver ? ' is-drop' : ''}`}
            onDragOver={(event) => {
              if (!isAttachDrag(event)) return
              event.preventDefault()
              event.dataTransfer.dropEffect = 'copy'
              if (!dropOver) setDropOver(true)
            }}
            onDragLeave={(event) => {
              // 在子元素之间移动也会触发 dragleave，只有真正离开整个输入区才取消高亮
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropOver(false)
            }}
            onDrop={onDropAttach}
          >
            <DraftAttachmentList images={draftImages} texts={draftTexts} onRemove={removeDraftAttachment} onClear={() => clearDraftAttachments()} />
            {draftImages.length && attachVisionBlocked ? (
              <div className="agent-note is-error mdz-attach-warn">
                ⚠「{attachVisionBlocked}」不能看图，附图发过去会被厂商拒掉。换一个标了 👁 的模型，或
                <button type="button" className="btn btn--mini" onClick={() => clearDraftAttachments({ onlyImages: true })}>
                  去掉附图
                </button>
                只发文字。
              </div>
            ) : null}
            <div className="agent-composer__tools">
              <button
                type="button"
                className="btn btn--mini"
                disabled={attachBusy}
                onClick={pickAttachment}
                title="附文件给 AI（可多选）：图片（参考图 / logo / 产品图，能直接放进动效）、视频（抽几帧当参考）、Word / Excel / PDF / 文本"
              >
                {attachBusy ? '处理中…' : '＋ 附件'}
              </button>
              <em>可粘贴截图 / 长文本，或把图片、视频、文档、素材库里的素材拖到这里</em>
            </div>
            <div className="agent-composer__row">
              <textarea
                rows={2}
                placeholder={
                  chat?.messages.length
                    ? '说要改什么，Enter 发送，Shift+Enter 换行'
                    : '例如「做一个从左边滑进来的标题条，底色和文案可调」'
                }
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onPaste={onPaste}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    if (!running && !blockSend) sendDraft()
                  }
                }}
              />
              {running ? (
                <button type="button" className="btn agent-composer__stop" onClick={stop}>
                  停止
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={(!draft.trim() && !draftImages.length && !draftTexts.length) || blockSend}
                  title={blockSend ? '当前模型不能看图：换一个能看图的模型，或去掉附图' : undefined}
                  onClick={sendDraft}
                >
                  发送
                </button>
              )}
            </div>
          </footer>
        </section>
        <DocEditor />
        <DocPreview />
      </div>
    </div>
  )
}
