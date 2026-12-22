import type { ReactElement } from 'react'
import { parseChoiceKey } from '../../../shared/capabilities'
import { videoModelSpec } from '../../../shared/cloudMedia'
import { CAMERA_MOVE_INFO, SHOT_SIZE_INFO, type StoryShot } from '../../../shared/storyboard'
import { getStylePreset } from '../../../shared/storyboardStyles'
import { capabilityChoices } from '../lib/capabilityPick'
import { uiFail } from '../lib/uiLog'
import { useCanvas, type CanvasNode } from '../store/canvasStore'
import { useStoryboard } from '../store/storyboardStore'
import { CharacterCard, SceneCard, ShotRow, StoryScriptEditor } from './StoryboardEditors'

/**
 * AI 画布上的故事板节点（原来独立的「AI 故事板」窗口并进画布之后的样子）。
 *
 * 节点身上只画缩略：剧本节点是统计和状态，角色 / 场景节点是定妆图 / 定调图，分镜节点是这一镜的图；
 * 选中之后底部卡片里出现 {@link StoryComposer}，字段全在那里改（读写的都是 storyboardStore）。
 */

/** 剧本节点身上：标题、画风、分镜统计、拆解 / 批量出图的状态 */
export function StoryScriptBody(): ReactElement {
  const title = useStoryboard((s) => s.title)
  const presetId = useStoryboard((s) => s.style.presetId)
  const shots = useStoryboard((s) => s.shots)
  const characters = useStoryboard((s) => s.characters.length)
  const scenes = useStoryboard((s) => s.scenes.length)
  const busyBreakdown = useStoryboard((s) => s.busyBreakdown)
  const breakdownLabel = useStoryboard((s) => s.breakdownLabel)
  const busyAll = useStoryboard((s) => s.busyAll)
  const source = useStoryboard((s) => s.source.length)
  const done = shots.filter((shot) => shot.imagePath).length
  const seconds = shots.reduce((sum, shot) => sum + shot.durationSec, 0)
  return (
    <div className="icv-story-script">
      <strong className="icv-story-script__title">{title || '故事板'}</strong>
      <span>画风：{getStylePreset(presetId).label}</span>
      <span>
        {shots.length} 镜 · 已出图 {done} · 共 {seconds.toFixed(1)} 秒
      </span>
      <span>
        角色 {characters} · 场景 {scenes} · 原文 {source} 字
      </span>
      {busyBreakdown ? <em className="is-busy">{breakdownLabel || '正在拆解原文…'}</em> : null}
      {busyAll ? <em className="is-busy">正在逐镜出图…</em> : null}
      {!busyBreakdown && !busyAll ? (
        <em>选中后在下方卡片里粘原文「拆解」，或者直接新增分镜；角色 / 场景 / 分镜都是右边的节点</em>
      ) : null}
    </div>
  )
}

/** 角色 / 场景节点身上：定妆图 / 定调图 + 名字 */
export function StoryAssetBody({
  node,
  onImageLoad
}: {
  node: CanvasNode
  onImageLoad: (width: number, height: number) => void
}): ReactElement {
  const person = useStoryboard((s) => (node.kind === 'sbCharacter' ? s.characters.find((item) => item.id === node.refId) : undefined))
  const scene = useStoryboard((s) => (node.kind === 'sbScene' ? s.scenes.find((item) => item.id === node.refId) : undefined))
  const entity = person ?? scene
  const image = person?.sheetPath || scene?.platePath
  const name = entity?.name?.trim() || (node.kind === 'sbCharacter' ? '未命名角色' : '未命名场景')
  return (
    <div className="icv-node__image icv-story-asset">
      {image ? (
        <img
          src={window.desktop.toMediaUrl(image)}
          alt=""
          draggable={false}
          onLoad={(event) => onImageLoad(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)}
        />
      ) : (
        <span className="icv-node__empty">
          {node.kind === 'sbCharacter'
            ? '角色 · 选中后写外观锚点，点「出定妆图」（定妆图会当这个角色出场分镜的参考）'
            : '场景 · 选中后写环境锚点，点「出定调图」（定调图用来锁这一场的色调）'}
        </span>
      )}
      <span className="icv-story-cap">
        {node.kind === 'sbCharacter' ? '角色' : '场景'} · {name}
        {entity?.status === 'running' ? ' · 出图中…' : ''}
      </span>
    </div>
  )
}

/** 分镜节点身上：这一镜的图（出图中显示采样预览）+ 镜号、景别、时长 */
export function StoryShotBody({
  node,
  onImageLoad
}: {
  node: CanvasNode
  onImageLoad: (width: number, height: number) => void
}): ReactElement {
  const shots = useStoryboard((s) => s.shots)
  const index = shots.findIndex((item) => item.id === node.refId)
  const shot = index >= 0 ? shots[index] : undefined
  const running = shot?.status === 'running'
  return (
    <div className="icv-node__image icv-story-shot">
      {running && shot?.previewUrl ? (
        <img className="is-preview" src={shot.previewUrl} alt="" draggable={false} />
      ) : shot?.imagePath ? (
        <img
          src={window.desktop.toMediaUrl(shot.imagePath)}
          alt=""
          draggable={false}
          onLoad={(event) => onImageLoad(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)}
        />
      ) : (
        <span className="icv-node__empty">
          {shot?.action?.trim() ? shot.action.trim().slice(0, 80) : '分镜 · 选中后写画面动作，点「生成」'}
        </span>
      )}
      <span className="icv-story-cap">
        镜 {index + 1} · {shot ? SHOT_SIZE_INFO[shot.size].label : ''} · {shot ? `${shot.durationSec} 秒` : ''}
        {shot?.candidates && shot.candidates.length > 1 ? ` · 候选 ${shot.candidates.length}` : ''}
      </span>
      {running ? (
        <div className="icv-node__vprog">
          <i style={{ width: `${Math.round(Math.max(0.02, shot?.progress ?? 0) * 100)}%` }} />
          <span>{shot?.progressLabel || '排队中…'}</span>
        </div>
      ) : null}
    </div>
  )
}

/**
 * 分镜「生视频」：在这一镜右边建一个视频节点，这一镜的图接进首帧，动作 + 机位运动写进描述、时长带过去。
 * 只建节点不提交：生视频按秒计费，让用户在视频节点的卡片里看一眼模型和时长再点生成。
 * 画布记住的模型做不了首帧图生视频（比如万相 2.7 的 t2v）就换成第一个能做的。
 */
async function shotToVideo(node: CanvasNode, shot: StoryShot): Promise<void> {
  const canvas = useCanvas.getState()
  let cloudKey = canvas.config.videoKey ?? ''
  const current = parseChoiceKey(cloudKey)
  if (!videoModelSpec(current.providerId, current.modelId)?.modes.includes('i2v')) {
    const options = await capabilityChoices('video').catch((error: unknown) => {
      uiFail('storyboard', '读取生视频模型失败', error)
      return []
    })
    const canI2v = options.filter((item) => videoModelSpec(item.providerId, item.modelId)?.modes.includes('i2v'))
    const hit = canI2v.find((item) => item.ready) ?? canI2v[0]
    if (hit) cloudKey = hit.key
  }
  // 图生视频的提示词写「怎么动」：主体动作 + 机位运动（画面内容首帧里已经有了）
  const prompt = [shot.action.trim(), CAMERA_MOVE_INFO[shot.move].prompt].filter(Boolean).join(', ')
  const durationSec = Math.max(2, Math.round(shot.durationSec))
  const id = canvas.addVideoNode(node.x + node.w + 48, node.y, { sourceId: node.id, slot: 'first', prompt, durationSec })
  if (cloudKey) canvas.patchParams(id, { video: { cloudKey, mode: 'auto', durationSec } })
}

/** 选中故事板节点时底部卡片里的内容 */
export function StoryComposer({ node }: { node: CanvasNode }): ReactElement | null {
  const shots = useStoryboard((s) => s.shots)
  const person = useStoryboard((s) => (node.kind === 'sbCharacter' ? s.characters.find((item) => item.id === node.refId) : undefined))
  const scene = useStoryboard((s) => (node.kind === 'sbScene' ? s.scenes.find((item) => item.id === node.refId) : undefined))
  if (node.kind === 'sbScript') return <StoryScriptEditor />
  if (node.kind === 'sbCharacter') {
    return person ? <CharacterCard person={person} /> : <p className="msc-gen__note">这个角色已经不在故事板里了。</p>
  }
  if (node.kind === 'sbScene') {
    return scene ? <SceneCard scene={scene} /> : <p className="msc-gen__note">这个场景已经不在故事板里了。</p>
  }
  if (node.kind === 'sbShot') {
    const index = shots.findIndex((item) => item.id === node.refId)
    if (index < 0) return <p className="msc-gen__note">这一镜已经不在故事板里了。</p>
    return <ShotRow shot={shots[index]} index={index} onToVideo={(shot) => void shotToVideo(node, shot)} />
  }
  return null
}
