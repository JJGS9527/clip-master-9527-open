import { useState, type ReactElement } from 'react'
import {
  useAgent,
  type AgentDraftFile,
  type AgentDraftImage,
  type AgentDraftText,
  type AgentMessageText
} from '../store/agentStore'

/** 字数显示：一万以上写成「1.2 万字」 */
function charsLabel(chars: number): string {
  return chars >= 10_000 ? `${(chars / 10_000).toFixed(1)} 万字` : `${chars} 字`
}

/** 文本附件的图标：按读法区分一下，一眼认得出是表格 / PDF / 粘贴的文字 */
function textIcon(kind: string): string {
  if (kind === 'xlsx') return '📊'
  if (kind === 'pdf') return '📕'
  if (kind === 'paste') return '📋'
  return '📄'
}

/** 悬停提示里给的内容预览（前几行） */
function previewOf(content: string | undefined): string {
  if (!content) return ''
  const head = content.slice(0, 240).trim()
  return content.length > 240 ? `${head}…` : head
}

/**
 * 对话输入框上方的附件条（剪辑对话窗口）：数据来自 useAgent。
 * 画法在 DraftAttachmentList 里，动效设计窗口用同一个组件、喂自己 store 里的附件。
 */
export function DraftAttachmentStrip(): ReactElement | null {
  const images = useAgent((state) => state.draftImages)
  const files = useAgent((state) => state.draftFiles)
  const texts = useAgent((state) => state.draftTexts)
  const remove = useAgent((state) => state.removeDraftAttachment)
  const clear = useAgent((state) => state.clearDraftAttachments)
  return <DraftAttachmentList images={images} files={files} texts={texts} onRemove={remove} onClear={clear} />
}

/**
 * 附件条本体：附图缩略图 + 附带的视频 / 图片文件 + 文档 / 文本，每个都能单独删掉。
 *
 * 纯 props：哪个窗口的附件、删掉之后改哪个 store 由调用方决定。
 * 附图带 `sourcePath`（动效设计里能直接用进图片图层的文件）时，悬停提示里写出来。
 * 没有附件时整条不渲染，不占输入区高度。
 */
export function DraftAttachmentList({
  images,
  files = [],
  texts,
  onRemove: remove,
  onClear: clear
}: {
  images: Array<AgentDraftImage & { sourcePath?: string }>
  files?: AgentDraftFile[]
  texts: AgentDraftText[]
  onRemove: (id: string) => void
  onClear: () => void
}): ReactElement | null {
  if (!images.length && !files.length && !texts.length) return null
  return (
    <div className="agent-attach" aria-label="待发送的附件">
      {images.map((image) => (
        <figure
          key={image.id}
          className="agent-attach__img"
          title={`${image.label}\n${image.width}×${image.height}${image.sourcePath ? `\n可以直接用进动效：${image.sourcePath}` : ''}`}
        >
          <img src={`data:${image.mime};base64,${image.data}`} alt={image.label} draggable={false} />
          <figcaption>{image.label}</figcaption>
          <button type="button" aria-label={`删除附图：${image.label}`} title="删除这张" onClick={() => remove(image.id)}>
            ×
          </button>
        </figure>
      ))}
      {files.map((file) => (
        <span key={file.id} className="agent-attach__file" title={file.path}>
          <i>{file.kind === 'video' ? '🎬' : file.kind === 'audio' ? '🎵' : '🖼'}</i>
          <em>{file.name}</em>
          <button type="button" aria-label={`移除附件：${file.name}`} title="移除" onClick={() => remove(file.id)}>
            ×
          </button>
        </span>
      ))}
      {texts.map((text) => (
        <span
          key={text.id}
          className="agent-attach__file agent-attach__text"
          title={[
            text.path ?? '粘贴的文本',
            `${charsLabel(text.chars)}${text.truncated ? `（太长，只带前 ${charsLabel(text.content.length)}）` : ''}`,
            '',
            previewOf(text.content)
          ].join('\n')}
        >
          <i>{textIcon(text.kind)}</i>
          <em>{text.name}</em>
          <small>{charsLabel(text.chars)}</small>
          <button type="button" aria-label={`移除附件：${text.name}`} title="移除" onClick={() => remove(text.id)}>
            ×
          </button>
        </span>
      ))}
      {images.length + files.length + texts.length > 1 ? (
        <button type="button" className="agent-attach__clear" onClick={clear} title="清空全部附件">
          清空
        </button>
      ) : null}
    </div>
  )
}

/**
 * 用户消息里附的图（只在本次会话内存里有；重启后只剩正文里的「[附图…]」说明）。
 *
 * 点一下放大 / 再点缩回，方便回看当时给 AI 看的是哪一帧。
 */
export function MessageImages({
  images
}: {
  images: Array<{ mime: 'image/jpeg' | 'image/png'; data: string }>
}): ReactElement | null {
  const [open, setOpen] = useState<number | null>(null)
  if (!images.length) return null
  return (
    <div className="agent-msg__imgs">
      {images.map((image, index) => (
        <button
          key={index}
          type="button"
          className={open === index ? 'is-open' : ''}
          title={open === index ? '点击缩小' : '点击放大'}
          onClick={() => setOpen(open === index ? null : index)}
        >
          <img src={`data:${image.mime};base64,${image.data}`} alt={`附图 ${index + 1}`} draggable={false} />
        </button>
      ))}
    </div>
  )
}

/**
 * 用户消息里附的文档 / 文本：一排小卡片，悬停看开头几行。
 * 正文只在本次会话内存里；重启后卡片还在（名字、字数、路径），内容要 AI 按路径重读。
 */
export function MessageTexts({ texts }: { texts: AgentMessageText[] }): ReactElement | null {
  if (!texts.length) return null
  return (
    <div className="agent-msg__texts">
      {texts.map((text, index) => (
        <span
          key={`${text.name}-${index}`}
          className="agent-attach__file agent-attach__text"
          title={[
            text.path ?? '粘贴的文本',
            `${charsLabel(text.chars)}${text.truncated ? '（只带了前面一部分）' : ''}`,
            text.content ? `\n${previewOf(text.content)}` : '\n（内容只在当次会话里；AI 需要时会按路径重读）'
          ].join('\n')}
        >
          <i>{textIcon(text.kind)}</i>
          <em>{text.name}</em>
          <small>{charsLabel(text.chars)}</small>
        </span>
      ))}
    </div>
  )
}
