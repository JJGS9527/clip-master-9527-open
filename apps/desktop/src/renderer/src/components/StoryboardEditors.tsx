import { useEffect, useMemo, useState } from 'react'
import {
  CAMERA_MOVES,
  CAMERA_MOVE_INFO,
  SHOT_SIZES,
  SHOT_SIZE_INFO,
  type StoryCharacter,
  type StoryScene,
  type StoryShot
} from '../../../shared/storyboard'
import { getStylePreset } from '../../../shared/storyboardStyles'
import { parseChoiceKey, type CapabilityOption } from '../../../shared/capabilities'
import { cloudImageSpec } from '../../../shared/cloudMedia'
import { capabilityChoices } from '../lib/capabilityPick'
import { useSdModels, useSdStyleAssets, withCurrent } from '../lib/sdAssets'
import { desktopCall, uiAction, uiFail, uiWarn } from '../lib/uiLog'
import { useCanvas } from '../store/canvasStore'
import { useStoryboard } from '../store/storyboardStore'
import { StoryboardStylePicker } from './StoryboardStylePicker'
import { saveFileAsAsset } from '../lib/assetSave'

/** 参考图来源 → 中文说明。用户要能一眼看出这一镜的一致性是靠什么锚住的 */
const REFERENCE_FROM_LABEL: Record<string, string> = {
  character: '角色定妆图',
  scene: '场景定调图',
  global: '全局风格参考图',
  none: '无参考图'
}

/** 「a, b, c」↔ 数组。道具列表用逗号分隔录入，中英文逗号都认 */
function splitProps(text: string): string[] {
  return text
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean)
}

/**
 * 故事板的编辑面板（原来「AI 故事板」窗口的三列内容）。
 *
 * 窗口并进 AI 画布之后，故事板摊成节点：剧本节点 / 角色节点 / 场景节点 / 分镜节点。
 * 选中哪个节点，画布底部的卡片就显示这里对应的那一块：
 * - 剧本节点 → {@link StoryScriptEditor}：原文拆解 + 全局动作 + 画风与出图参数 + 排到时间线
 * - 角色节点 → {@link CharacterCard}，场景节点 → {@link SceneCard}
 * - 分镜节点 → {@link ShotRow}
 * 所有字段直接读写 storyboardStore，和以前的面板是同一套数据、同一套出图逻辑。
 */

/** 故事板的全局动作（原来面板第一行的工具条） */
export function StoryboardActions({ onMessage }: { onMessage: (message: string) => void }) {
  const shots = useStoryboard((s) => s.shots)
  const addShot = useStoryboard((s) => s.addShot)
  const addCharacter = useStoryboard((s) => s.addCharacter)
  const addScene = useStoryboard((s) => s.addScene)
  const generateAll = useStoryboard((s) => s.generateAll)
  const layoutToTimeline = useStoryboard((s) => s.layoutToTimeline)
  const busyAll = useStoryboard((s) => s.busyAll)
  const cancelAll = useStoryboard((s) => s.cancelAll)
  const reset = useStoryboard((s) => s.reset)
  const relayout = useCanvas((s) => s.relayoutStoryboard)
  const removeStoryboard = useCanvas((s) => s.removeStoryboard)

  const totalSec = shots.reduce((sum, shot) => sum + shot.durationSec, 0)
  const done = shots.filter((shot) => shot.imagePath).length

  const saveAll = async (): Promise<void> => {
    let saved = 0
    let failed = 0
    for (const shot of useStoryboard.getState().shots) {
      if (!shot.imagePath) continue
      const result = await saveFileAsAsset(shot.imagePath, 'storyboard')
      if (!result.ok) {
        failed += 1
        continue
      }
      if (result.path !== shot.imagePath) {
        const oldPath = shot.imagePath
        useStoryboard.getState().updateShot(shot.id, {
          imagePath: result.path,
          candidates: shot.candidates?.map((item) => (item === oldPath ? result.path : item))
        })
      }
      saved += 1
    }
    onMessage(failed ? `已保存 ${saved} 张为资产，${failed} 张失败` : `已把 ${saved} 张分镜图保存为资产`)
  }

  const confirmRemove = async (): Promise<void> => {
    const choice = await window.desktop.confirmDialog({
      title: '删除故事板',
      message: '删掉整个故事板：所有分镜、角色、场景和已经出的分镜图（已保存为资产的不删），原文也清掉。',
      detail: '画风和出图参数会留着，下次新建故事板还是这一套。这一步不能撤销。',
      buttons: ['取消', '删除'],
      defaultId: 0,
      cancelId: 0,
      type: 'warning'
    })
    if (choice !== 1) return
    uiAction('storyboard', '删除故事板')
    removeStoryboard()
  }

  return (
    <div className="sbd-actions">
      <div className="story-actions">
        <button type="button" className="btn" onClick={() => addShot()}>
          新增分镜
        </button>
        <button type="button" className="btn" onClick={() => addCharacter()}>
          新增角色
        </button>
        <button type="button" className="btn" onClick={() => addScene()}>
          新增场景
        </button>
        {busyAll ? (
          <button type="button" className="btn" onClick={cancelAll}>
            停止批量
          </button>
        ) : (
          <button
            type="button"
            className="btn"
            disabled={!shots.length}
            title="按顺序逐镜出图（每一镜几十秒）"
            onClick={() => void generateAll()}
          >
            全部生成
          </button>
        )}
        <button
          type="button"
          className="btn btn--primary"
          disabled={!done}
          title={done ? '按分镜顺序排进当前时间线（字幕、机位运动、转场按下面「排到时间线」的选项）' : '还没有任何已出图的分镜'}
          onClick={() => void layoutToTimeline().then(onMessage)}
        >
          排到时间线
        </button>
        <button
          type="button"
          className="btn"
          disabled={!done}
          title="把每一镜当前选中的那张图复制到资产目录「分镜图」里；之后清理工程缓存也不会丢"
          onClick={() => void saveAll()}
        >
          保存为资产
        </button>
        <button type="button" className="btn" title="角色、场景、分镜节点按「剧本 | 角色·场景 | 分镜」重新排一遍" onClick={relayout}>
          整理布局
        </button>
        <button
          type="button"
          className="btn"
          title="清空分镜、角色、场景，并删掉已出的图（原文保留，可以重新拆解）"
          onClick={() => {
            reset()
            onMessage('已清空分镜与资产（原文还在）')
          }}
        >
          清空分镜
        </button>
        <button type="button" className="btn" title="删掉整个故事板（分镜、角色、场景、分镜图、原文）" onClick={() => void confirmRemove()}>
          删除故事板
        </button>
      </div>
      <span className="sbd__stat">
        {shots.length} 镜 · 已出图 {done} · 共 {totalSec.toFixed(1)} 秒
      </span>
    </div>
  )
}

/**
 * 剧本节点的编辑面板：左边原文拆解 + 全局动作，右边画风与出图参数（所有分镜共用）。
 * 角色 / 场景 / 分镜各自是画布上的节点，选中它们编辑。
 */
export function StoryScriptEditor() {
  const [message, setMessage] = useState('')
  return (
    <div className="sbd-editor">
      <div className="sbd-editor__col">
        <BreakdownPane onMessage={setMessage} />
        <StoryboardActions onMessage={setMessage} />
        {message ? <p className="sbd__msg">{message}</p> : null}
        <p className="msc-gen__note">
          角色、场景、分镜都是画布上的节点：选中它们改外观、出定妆图 / 定调图 / 分镜图；
          从角色 / 场景节点的输出口拖线到分镜节点的「角色」「场景」口，就是这一镜的出场角色和场景。
          分镜的图也能往下接（放大、重绘、当视频节点的首帧）。
        </p>
      </div>
      <div className="sbd-editor__col sbd-editor__col--style">
        <StylePane onMessage={setMessage} />
      </div>
    </div>
  )
}

/** 左列上半：原文 → 角色 / 场景 / 分镜 */
function BreakdownPane({ onMessage }: { onMessage: (message: string) => void }) {
  const source = useStoryboard((s) => s.source)
  const setSource = useStoryboard((s) => s.setSource)
  const targetShots = useStoryboard((s) => s.targetShots)
  const setTargetShots = useStoryboard((s) => s.setTargetShots)
  const styleHint = useStoryboard((s) => s.styleHint)
  const setStyleHint = useStoryboard((s) => s.setStyleHint)
  const breakdown = useStoryboard((s) => s.breakdown)
  const busyBreakdown = useStoryboard((s) => s.busyBreakdown)
  const breakdownLabel = useStoryboard((s) => s.breakdownLabel)
  const presetId = useStoryboard((s) => s.style.presetId)
  const preset = getStylePreset(presetId)

  return (
    <section className="sbd-pane">
      <div className="msc-pane__title">原文拆解</div>
      <textarea
        className="sbd-source"
        value={source}
        placeholder="把文章、故事或小说片段粘进来。先抽出角色与场景（外观会成为全片共用的锚点），再逐段切成镜头。长文会自动按段分块串着跑。"
        onChange={(e) => setSource(e.target.value)}
      />
      <div className="sbd-grid2">
        <label className="msc-field" title="0 = 由模型按内容自己决定切多少个镜头">
          <span>分镜数</span>
          <input
            type="number"
            min={0}
            value={targetShots}
            onChange={(e) => setTargetShots(Number(e.target.value) || 0)}
          />
        </label>
        {/* 画风已经给了一份取向，这里是**追加**而不是替代 —— 不覆盖用户输入，也不被覆盖 */}
        <label
          className="msc-field"
          title={
            preset.llmHint
              ? `已按画风「${preset.label}」带上这段取向：\n${preset.llmHint}\n\n这里填的会和它一起送给模型。`
              : '当前画风没有自带取向，这里填的会直接送给模型'
          }
        >
          <span>额外取向</span>
          <input
            value={styleHint}
            placeholder={preset.id === 'custom' ? '电影感写实 / 日系动画' : `已带「${preset.label}」，可再补充`}
            onChange={(e) => setStyleHint(e.target.value)}
          />
        </label>
      </div>
      <div className="story-actions">
        <button
          type="button"
          className="btn btn--primary"
          disabled={busyBreakdown || !source.trim()}
          onClick={() => void breakdown(false).then(onMessage)}
          title="保留现有分镜，把新拆出来的接在后面。适合一章一章地拆"
        >
          拆解并追加
        </button>
        <button
          type="button"
          className="btn"
          disabled={busyBreakdown || !source.trim()}
          onClick={() => void breakdown(true).then(onMessage)}
          title="顶掉现有分镜（连已出的图一起删），重新拆一遍"
        >
          重新拆解
        </button>
        <span className="sbd-pane__note">{busyBreakdown ? '' : `${source.length} 字`}</span>
      </div>
      {busyBreakdown ? (
        <div className="story-shot__progress">
          <div className="story-shot__bar is-idle" />
          <span>{breakdownLabel || '正在调用对话模型…'}</span>
        </div>
      ) : null}
    </section>
  )
}

/** 右列：风格锚点与出图参数，所有分镜共用 */
export function StylePane({ onMessage }: { onMessage: (message: string) => void }) {
  const title = useStoryboard((s) => s.title)
  const setTitle = useStoryboard((s) => s.setTitle)
  const style = useStoryboard((s) => s.style)
  const setStyle = useStoryboard((s) => s.setStyle)
  const characters = useStoryboard((s) => s.characters)
  const sd = useSdModels()
  const assets = useSdStyleAssets()

  /** 云端出图候选（千问 / 豆包 / MiniMax），没配 Key 的也列出来并写明。只在选了云端通道时去取 */
  const cloud = style.engine === 'cloud'
  const [cloudOptions, setCloudOptions] = useState<CapabilityOption[]>([])
  useEffect(() => {
    if (!cloud) return
    let alive = true
    void capabilityChoices('image')
      .then((options) => {
        if (alive) setCloudOptions(options.filter((item) => !item.local))
      })
      .catch((error: unknown) => {
        if (alive) onMessage(uiFail('storyboard', '读取云端出图模型失败', error))
      })
    return () => {
      alive = false
    }
  }, [cloud, onMessage])
  const cloudChoice = parseChoiceKey(style.cloudKey ?? '')
  const cloudSpec = cloud ? cloudImageSpec(cloudChoice.providerId, cloudChoice.modelId) : null
  const cloudPicked = cloudOptions.find((item) => item.key === style.cloudKey)

  // 列表里没有当前值时把它补进去，否则下拉会自动跳到第一项、悄悄改掉用户的设置
  const models = useMemo(
    () => withCurrent(sd.models, style.modelId, (id) => ({ id, name: `${id}（手填）`, kind: 'image' as const })),
    [sd.models, style.modelId]
  )
  const loras = useMemo(() => {
    const list = assets?.loras ?? []
    const current = style.loraModel.trim()
    // LoRA 存的是文件名；老数据里可能是完整路径，按文件名比对才对得上
    const currentName = current.split(/[\\/]/).pop() ?? current
    return current && !list.includes(currentName) ? [currentName, ...list] : list
  }, [assets, style.loraModel])

  /** IP-Adapter 要「模型 + CLIP Vision」两个文件都在，缺一个引擎会静默跳过整段 */
  const ipReady = Boolean(assets?.ipAdapter && assets?.clipVision)
  const anySheet = characters.some((person) => person.sheetPath)

  /**
   * 选文件。原来这两个函数没有 catch，调用点又是 `void pick().then(...)`，
   * 主进程一 reject 就变成未处理的 Promise 拒绝 —— 点「浏览」没反应且日志里没痕迹。
   */
  const pickFile = async (
    label: string,
    options: { title: string; filters: Array<{ name: string; extensions: string[] }> }
  ): Promise<string> => {
    uiAction('storyboard', `选择${label}`)
    try {
      const path = await desktopCall('storyboard', 'pickPath', () => window.desktop.pickPath(options), {
        data: { 用途: label }
      })
      if (!path) {
        uiWarn('storyboard', `未选择${label}（用户取消或没有可用路径）`, { 用途: label })
        return ''
      }
      return path
    } catch (error) {
      onMessage(uiFail('storyboard', `选择${label}失败`, error, { 用途: label }))
      return ''
    }
  }

  const pickImage = (): Promise<string> =>
    pickFile('风格参考图', {
      title: '选择风格参考图',
      filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }]
    })

  const pickLora = (): Promise<string> =>
    pickFile('风格 LoRA', {
      title: '选择风格 LoRA',
      filters: [{ name: 'LoRA', extensions: ['safetensors', 'ckpt', 'pt'] }]
    })

  return (
    <div className="sbd-setup">
      {/* 画风放最前：它决定下面所有参数的取舍，先选画风再调参才有意义 */}
      <StoryboardStylePicker />
      <div className="msc-pane__title">出图参数（所有分镜共用）</div>
      <label className="msc-field">
        <span>标题</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      {cloud ? (
        // 云端通道时本地模型不参与：模型在下面「出图通道」里选，这里只留一句说明，免得以为两边都生效
        <p className="msc-gen__note">出图走云端 API：模型在下面「出图通道」里选；步数、CFG、LoRA、IP 强度只对本地引擎生效。</p>
      ) : (
        <>
          <label className="msc-field" title={sd.note}>
            <span>模型</span>
            <select value={style.modelId} onChange={(e) => setStyle({ modelId: e.target.value })}>
              <option value="">（引擎默认模型）</option>
              {models.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name || item.id}
                </option>
              ))}
            </select>
          </label>
          <p className="msc-gen__note">{sd.note}</p>
        </>
      )}
      {/* 基准 seed：每一镜在它上面加自己的偏移。
          全片同 seed 会让构图互相克隆，而一致性本来靠的是 IP-Adapter 和 LoRA */}
      <label className="msc-field" title="每一镜在这个值上加自己的偏移，所以改它会让全片构图一起换">
        <span>基准 seed</span>
        <input type="number" value={style.seed} onChange={(e) => setStyle({ seed: Number(e.target.value) || 0 })} />
      </label>
      <label className="msc-field">
        <span>尺寸</span>
        <span className="msc-field__pair">
          <input
            type="number"
            value={style.width}
            onChange={(e) => setStyle({ width: Number(e.target.value) || 1024 })}
          />
          <em>×</em>
          <input
            type="number"
            value={style.height}
            onChange={(e) => setStyle({ height: Number(e.target.value) || 1024 })}
          />
        </span>
      </label>
      {/* 0 = 自动按模型家族。给蒸馏模型（flux2-klein 官方 cfg 1.0）填 7 会把人像画坏 */}
      <label className="msc-field" title="0 = 由主进程按模型家族给官方推荐值">
        <span>步数</span>
        <input
          type="number"
          min={0}
          value={style.steps}
          onChange={(e) => setStyle({ steps: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
        />
      </label>
      <label className="msc-field" title="0 = 由主进程按模型家族给官方推荐值。蒸馏模型给 7 会把人像画坏">
        <span>CFG</span>
        <input
          type="number"
          min={0}
          step={0.5}
          value={style.cfgScale}
          onChange={(e) => setStyle({ cfgScale: Math.max(0, Number(e.target.value) || 0) })}
        />
      </label>

      {/* 这两栏是画风预设写进来的。改了会落到「自定义」，否则卡片高亮和实际风格会对不上 */}
      <div className="msc-gen__field">
        <span>
          风格提示词
          {style.presetId === 'custom' ? '' : `（来自「${getStylePreset(style.presetId).label}」，改了会转为自定义）`}
        </span>
        <textarea rows={3} value={style.stylePrompt} onChange={(e) => setStyle({ stylePrompt: e.target.value })} />
      </div>
      <div className="msc-gen__field">
        <span>负向词</span>
        <textarea rows={2} value={style.negative} onChange={(e) => setStyle({ negative: e.target.value })} />
      </div>

      <div className="msc-pane__title">一致性</div>
      <label className="msc-field" title="角色有定妆图时优先用定妆图，这里只是兜底">
        <span>风格参考图</span>
        <span className="msc-field__pair">
          <input
            value={style.referenceImage}
            onChange={(e) => setStyle({ referenceImage: e.target.value })}
            placeholder="兜底用"
          />
          <button
            type="button"
            className="btn"
            onClick={() => void pickImage().then((p) => p && setStyle({ referenceImage: p }))}
          >
            …
          </button>
        </span>
      </label>
      <label className="msc-field">
        <span>IP 强度</span>
        <input
          type="number"
          step={0.05}
          min={0}
          max={1.5}
          value={style.ipAdapterStrength}
          onChange={(e) => setStyle({ ipAdapterStrength: Number(e.target.value) || 0.8 })}
        />
      </label>
      {/* 定调图当底图：默认 0（不用）。开了色调锁得死，但镜头间的构图差异会被抹平 */}
      <label
        className="msc-field"
        title="0=不用。大于 0 时把该场景的定调图当底图重绘，色调锁得更死，代价是各镜构图会趋同。Flux 系模型会走参考编辑通道，此强度不生效"
      >
        <span>定调图底图</span>
        <input
          type="number"
          step={0.05}
          min={0}
          max={1}
          value={style.scenePlateStrength}
          onChange={(e) => setStyle({ scenePlateStrength: Math.min(1, Math.max(0, Number(e.target.value) || 0)) })}
        />
      </label>
      <label className="msc-field" title={assets ? `LoRA 目录：${assets.loraDir}` : ''}>
        <span>风格 LoRA</span>
        <span className="msc-field__pair">
          <select value={style.loraModel} onChange={(e) => setStyle({ loraModel: e.target.value })}>
            <option value="">（不用 LoRA）</option>
            {loras.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          {/* 下拉只列风格资产目录里的文件；LoRA 放在别处时还得能手选 */}
          <button
            type="button"
            className="btn"
            title="从别的目录选一个 LoRA 文件"
            onClick={() => void pickLora().then((p) => p && setStyle({ loraModel: p }))}
          >
            …
          </button>
        </span>
      </label>
      <label className="msc-field">
        <span>LoRA 权重</span>
        <input
          type="number"
          step={0.05}
          min={0}
          max={2}
          value={style.loraWeight}
          onChange={(e) => setStyle({ loraWeight: Number(e.target.value) || 0.8 })}
        />
      </label>
      {assets && !loras.length ? (
        <p className="msc-gen__note">
          风格资产目录里没有 LoRA。把 .safetensors 放到 {assets.loraDir} 再重开面板。
        </p>
      ) : null}

      <div className="msc-pane__title">出图通道</div>
      <label className="msc-field" title="一次出几张候选再挑一张。第二张起成本只有第一张的四分之一左右">
        <span>抽卡张数</span>
        <select
          value={style.batchCount}
          onChange={(e) => setStyle({ batchCount: Math.max(1, Math.min(4, Number(e.target.value) || 1)) })}
        >
          {[1, 2, 3, 4].map((count) => (
            <option key={count} value={count}>
              {count === 1 ? '1（不抽卡）' : `${count} 张`}
            </option>
          ))}
        </select>
      </label>
      <label
        className="msc-field"
        title="常驻服务端省掉每次的模型加载，但不支持 IP-Adapter，也没有进度与预览；云端 API 按张计费，参考图当多图参考发"
      >
        <span>引擎</span>
        <select
          value={style.engine}
          onChange={(e) => {
            const value = e.target.value
            setStyle({ engine: value === 'server' ? 'server' : value === 'cloud' ? 'cloud' : 'local' })
          }}
        >
          <option value="local">每次起进程（有进度与预览）</option>
          <option value="server">常驻服务端（快，但无参考图）</option>
          {/* 云端：main/cloudImage.ts（千问 / 万相 / Z-Image / 可灵、豆包 Seedream、MiniMax image-01） */}
          <option value="cloud">云端 API（千问 / 豆包 / MiniMax，按张计费）</option>
        </select>
      </label>
      {cloud ? (
        <>
          <label className="msc-field" title={cloudSpec?.note ?? '选一个云端出图模型'}>
            <span>云端模型</span>
            <select value={style.cloudKey ?? ''} onChange={(e) => setStyle({ cloudKey: e.target.value })}>
              <option value="">（选一个）</option>
              {cloudOptions.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.providerName} · {item.label}
                  {item.ready ? '' : '（未配置）'}
                </option>
              ))}
            </select>
          </label>
          <p className={cloudPicked && !cloudPicked.ready ? 'msc-gen__note sbd-warn' : 'msc-gen__note'}>
            {cloudPicked && !cloudPicked.ready
              ? `不可用：${cloudPicked.note || '这家厂商还没配好'}（去「菜单栏 → API 配置」）`
              : cloudSpec
                ? cloudSpec.maxRefs > 0
                  ? `${cloudSpec.note}。定妆图 / 定调图 / 全局参考图会当参考图发（最多 ${cloudSpec.maxRefs} 张），一致性靠模型自己的多图参考，比本地 IP-Adapter 松一些。`
                  : `${cloudSpec.note}。这个模型只能文生图：定妆图 / 定调图发不过去，角色一致性只靠提示词里的外观描述。`
                : cloudOptions.length
                  ? '按张计费；出完自动另存进分镜目录'
                  : '没有云端出图模型：去「API 配置」填千问 / 豆包 / MiniMax 的 Key'}
            {cloudSpec?.needsRef ? ' 这是编辑模型：没有参考图的定妆图 / 分镜会直接失败，建议换能文生图的模型。' : ''}
          </p>
        </>
      ) : null}
      {style.engine === 'server' ? (
        <p className="msc-gen__note sbd-warn">
          常驻服务端不支持 IP-Adapter 与 ControlNet，也不回传进度与预览帧。
          {anySheet || style.referenceImage
            ? '当前有参考图（定妆图或全局参考图），走这条通道会直接报错 —— 要么清掉参考图，要么换回「每次起进程」。'
            : ''}
        </p>
      ) : null}

      {/* IP-Adapter 缺文件时引擎会静默跳过整段，出的图完全不参考定妆图，界面上看不出任何异常（云端不走 IP-Adapter，不提示） */}
      {assets && !ipReady && !cloud ? (
        <p className="msc-gen__note sbd-warn">
          没找到 IP-Adapter{assets.ipAdapter ? '' : ' 模型'}
          {!assets.ipAdapter && !assets.clipVision ? ' 与' : ''}
          {assets.clipVision ? '' : ' CLIP Vision'}，参考图会被引擎静默忽略 ——
          定妆图这一层一致性等于没开。去「API 配置 → Stable Diffusion.cpp」补齐这两个文件。
        </p>
      ) : null}

      <p className="msc-gen__note">
        一致性靠三层叠：角色定妆图走 IP-Adapter、关键道具转成反漂移负向词、风格 LoRA 锁画风。
        本地 sd.cpp 没有注意力注入的接口，所以做不到 StoryDiffusion 那类方法。
      </p>

      <LayoutPane />
    </div>
  )
}

/**
 * 常用转场。
 *
 * 只列几个：转场库有两百多个，全塞进下拉里没人挑得动。
 * 这几个是静帧分镜之间最不容易出戏的 —— 叠化与黑场靠不动声色，
 * 缓推 / 推镜给静帧补一点运动感，左甩是节奏快的短视频常用切法。
 */
const LAYOUT_TRANSITIONS: Array<{ id: string; label: string }> = [
  { id: '', label: '（不加转场）' },
  { id: 'tr-dissolve', label: '叠化' },
  { id: 'tr-fade-black', label: '黑场' },
  { id: 'tr-kenburns', label: '缓推' },
  { id: 'tr-zoom-in', label: '推镜' },
  { id: 'tr-whip-left', label: '左甩' },
  { id: 'tr-slide-left', label: '左滑' }
]

/** 排到时间线的选项。和出图参数分开：改这些不会让任何一张图作废 */
function LayoutPane() {
  const layout = useStoryboard((s) => s.layout)
  const setLayout = useStoryboard((s) => s.setLayout)
  const shots = useStoryboard((s) => s.shots)
  const withDialogue = shots.filter((shot) => shot.dialogue?.trim()).length
  const moving = shots.filter((shot) => shot.move !== 'static').length

  return (
    <>
      <div className="msc-pane__title">排到时间线</div>
      <label className="msc-check msc-check--flush">
        <input
          type="checkbox"
          checked={layout.subtitles}
          onChange={(e) => setLayout({ subtitles: e.target.checked })}
        />
        <span>对白排成字幕（{withDialogue} 镜有对白）</span>
      </label>
      <label className="msc-check msc-check--flush" title="固定机位不会被加效果 —— 那正是它的意思">
        <input
          type="checkbox"
          checked={layout.moveEffects}
          onChange={(e) => setLayout({ moveEffects: e.target.checked })}
        />
        <span>机位转成画面运动（{moving} 镜非固定）</span>
      </label>
      <label className="msc-field">
        <span>转场</span>
        <select value={layout.transitionId} onChange={(e) => setLayout({ transitionId: e.target.value })}>
          {LAYOUT_TRANSITIONS.map((item) => (
            <option key={item.id || 'none'} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <p className="msc-gen__note">
        每镜长度按它自己的「时长秒」排，不再是统一 5 秒。转场要靠两侧的源帧余量，
        静帧之间引擎可能自动缩短并在状态栏说明。
      </p>
    </>
  )
}

/** 角色卡：外观锚点 + 关键道具 + 定妆图（画布上选中角色节点时出现在底部卡片里） */
export function CharacterCard({ person }: { person: StoryCharacter }) {
  const updateCharacter = useStoryboard((s) => s.updateCharacter)
  const removeCharacter = useStoryboard((s) => s.removeCharacter)
  const generateSheet = useStoryboard((s) => s.generateCharacterSheet)
  // 范例跟着画风走：给简笔画用户看「羊毛衫 + 圆框眼镜」，他照着填就是一堆画不出来的细节
  const preset = getStylePreset(useStoryboard((s) => s.style.presetId))
  return (
    <div className="story-asset">
      <div className="story-asset__thumb">
        {person.sheetPath ? <img src={window.desktop.toMediaUrl(person.sheetPath)} alt="" /> : <span>无定妆图</span>}
      </div>
      <div className="story-asset__body">
        <div className="story-asset__row">
          <input
            className="story-asset__name"
            value={person.name}
            placeholder="角色名"
            onChange={(e) => updateCharacter(person.id, { name: e.target.value })}
          />
          <input
            value={person.keyProps.join(', ')}
            placeholder="关键道具/配色，逗号分隔（转成反漂移负向词）"
            onChange={(e) => updateCharacter(person.id, { keyProps: splitProps(e.target.value) })}
          />
        </div>
        <textarea
          rows={2}
          value={person.appearance}
          placeholder={`外观锚点（英文更准）：${preset.appearanceExample}`}
          title={preset.appearanceRule}
          onChange={(e) => updateCharacter(person.id, { appearance: e.target.value })}
        />
        <div className="story-shot__foot">
          {person.status === 'running' ? (
            <button
              type="button"
              className="btn"
              onClick={() => person.requestId && window.desktop.cancelGenerateImage(person.requestId)}
            >
              取消
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn--primary"
                disabled={!person.appearance.trim()}
                onClick={() => void generateSheet(person.id)}
              >
                {person.sheetPath ? '重出定妆图' : '出定妆图'}
              </button>
              {person.sheetPath ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => void generateSheet(person.id, true)}
                  title="seed 偏移 +1，换个构图"
                >
                  换一张
                </button>
              ) : null}
            </>
          )}
          <button type="button" className="btn" onClick={() => removeCharacter(person.id)}>
            删除
          </button>
          {person.status === 'running' ? <span className="story-shot__seed">出图中…</span> : null}
          {person.error ? <span className="icv-node__err">{person.error}</span> : null}
        </div>
      </div>
    </div>
  )
}

/** 场景卡：环境锚点 + 关键道具 + 定调图（画布上选中场景节点时出现在底部卡片里） */
export function SceneCard({ scene }: { scene: StoryScene }) {
  const updateScene = useStoryboard((s) => s.updateScene)
  const removeScene = useStoryboard((s) => s.removeScene)
  const generatePlate = useStoryboard((s) => s.generateScenePlate)
  const preset = getStylePreset(useStoryboard((s) => s.style.presetId))
  return (
    <div className="story-asset">
      <div className="story-asset__thumb">
        {scene.platePath ? <img src={window.desktop.toMediaUrl(scene.platePath)} alt="" /> : <span>无定调图</span>}
      </div>
      <div className="story-asset__body">
        <div className="story-asset__row">
          <input
            className="story-asset__name"
            value={scene.name}
            placeholder="场景名"
            onChange={(e) => updateScene(scene.id, { name: e.target.value })}
          />
          <input
            value={scene.keyProps.join(', ')}
            placeholder="关键道具/配色，逗号分隔"
            onChange={(e) => updateScene(scene.id, { keyProps: splitProps(e.target.value) })}
          />
        </div>
        <textarea
          rows={2}
          value={scene.setting}
          placeholder={`环境锚点（英文更准）：${preset.settingExample}`}
          onChange={(e) => updateScene(scene.id, { setting: e.target.value })}
        />
        <div className="story-shot__foot">
          {scene.status === 'running' ? (
            <button
              type="button"
              className="btn"
              onClick={() => scene.requestId && window.desktop.cancelGenerateImage(scene.requestId)}
            >
              取消
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn--primary"
                disabled={!scene.setting.trim()}
                onClick={() => void generatePlate(scene.id)}
              >
                {scene.platePath ? '重出定调图' : '出定调图'}
              </button>
              {scene.platePath ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => void generatePlate(scene.id, true)}
                  title="seed 偏移 +1，换个构图"
                >
                  换一张
                </button>
              ) : null}
            </>
          )}
          <button type="button" className="btn" onClick={() => removeScene(scene.id)}>
            删除
          </button>
          {scene.status === 'running' ? <span className="story-shot__seed">出图中…</span> : null}
          {scene.error ? <span className="icv-node__err">{scene.error}</span> : null}
        </div>
      </div>
    </div>
  )
}

/**
 * 分镜的编辑面板（画布上选中分镜节点时出现在底部卡片里）。
 *
 * onToVideo：「生视频」—— 画布在这一镜旁边建一个视频节点、把这一镜的图接进首帧，
 * 描述和时长带过去，用户在视频节点的卡片里确认模型和时长再点生成（按秒计费，不自动提交）。
 */
export function ShotRow({ shot, index, onToVideo }: { shot: StoryShot; index: number; onToVideo?: (shot: StoryShot) => void }) {
  const style = useStoryboard((s) => s.style)
  const characters = useStoryboard((s) => s.characters)
  const scenes = useStoryboard((s) => s.scenes)
  const updateShot = useStoryboard((s) => s.updateShot)
  const removeShot = useStoryboard((s) => s.removeShot)
  const moveShot = useStoryboard((s) => s.moveShot)
  const generateShot = useStoryboard((s) => s.generateShot)
  const cancelShot = useStoryboard((s) => s.cancelShot)
  const pickCandidate = useStoryboard((s) => s.pickCandidate)
  const preset = getStylePreset(style.presetId)
  const [more, setMore] = useState(false)

  const toVideo = (): void => {
    if (!shot.imagePath || !onToVideo) return
    uiAction('storyboard', '分镜送去生视频', { id: shot.id, 时长: shot.durationSec })
    onToVideo(shot)
  }

  /**
   * 拼出来的提示词。
   *
   * 走 store 的 shotPrompt 而不是在这里再调一遍 buildShotPrompt ——
   * 出图和预览必须是同一个拼装入口，两边各拼一次就会慢慢对不上，
   * 表现是「预览里明明有这句，出的图却没有」，极难察觉。
   *
   * 用 useMemo + getState 而不是 selector：selector 每次返回新对象，
   * React 18 的 useSyncExternalStore 会判定 snapshot 没缓存而无限重渲染。
   */
  const assembled = useMemo(
    () => useStoryboard.getState().shotPrompt(shot.id),
    [shot, characters, scenes, style]
  )

  const toggleCharacter = (id: string): void => {
    const on = shot.characterIds.includes(id)
    updateShot(shot.id, {
      characterIds: on ? shot.characterIds.filter((item) => item !== id) : [...shot.characterIds, id],
      speakerId: on && shot.speakerId === id ? undefined : shot.speakerId
    })
  }

  return (
    <div className="story-shot">
      <div className="story-shot__index">{index + 1}</div>
      <div className="story-shot__body">
        <div className="story-shot__meta">
          <label>
            <span>景别</span>
            <select
              value={shot.size}
              onChange={(e) => updateShot(shot.id, { size: e.target.value as StoryShot['size'] })}
            >
              {SHOT_SIZES.map((size) => (
                <option key={size} value={size}>
                  {SHOT_SIZE_INFO[size].label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>机位</span>
            <select
              value={shot.move}
              onChange={(e) => updateShot(shot.id, { move: e.target.value as StoryShot['move'] })}
            >
              {CAMERA_MOVES.map((move) => (
                <option key={move} value={move}>
                  {CAMERA_MOVE_INFO[move].label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>场景</span>
            <select
              value={shot.sceneId ?? ''}
              onChange={(e) => updateShot(shot.id, { sceneId: e.target.value || undefined })}
            >
              <option value="">（不指定）</option>
              {scenes.map((scene) => (
                <option key={scene.id} value={scene.id}>
                  {scene.name || '未命名场景'}
                </option>
              ))}
            </select>
          </label>
          <label title="排到时间线时这一镜占多长">
            <span>时长秒</span>
            <input
              type="number"
              min={0.2}
              step={0.5}
              value={shot.durationSec}
              onChange={(e) => updateShot(shot.id, { durationSec: Math.max(0.2, Number(e.target.value) || 0.2) })}
            />
          </label>
          {/* 单色线稿画风不吃这一栏：标出来，否则用户只会觉得「填了没反应」 */}
          <label
            title={
              preset.lighting
                ? '会拼进提示词，写在景别后面'
                : `当前画风「${preset.label}」不吃时间/光线，这一栏不会进提示词`
            }
          >
            <span>时间/光线{preset.lighting ? '' : '（本画风不用）'}</span>
            <input
              value={shot.timeOfDay ?? ''}
              placeholder={preset.lighting ? 'late night' : '本画风忽略'}
              onChange={(e) => updateShot(shot.id, { timeOfDay: e.target.value || undefined })}
            />
          </label>
        </div>

        <textarea
          rows={2}
          value={shot.action}
          placeholder="画面主体动作（英文更准）：she pushes the cafe door open and glances back at the street"
          onChange={(e) => updateShot(shot.id, { action: e.target.value })}
        />

        {characters.length ? (
          <div className="story-chips">
            <span className="story-chips__label">出场角色</span>
            {characters.map((person) => (
              <button
                key={person.id}
                type="button"
                className={`story-chip${shot.characterIds.includes(person.id) ? ' is-on' : ''}`}
                onClick={() => toggleCharacter(person.id)}
                title={person.appearance || '还没写外观锚点'}
              >
                {person.name || '未命名'}
                {person.sheetPath ? ' ●' : ''}
              </button>
            ))}
          </div>
        ) : null}

        {more ? (
          <div className="story-shot__more">
            <label className="msc-gen__field">
              <span>对白（给字幕与 TTS 用）</span>
              <textarea
                rows={2}
                value={shot.dialogue ?? ''}
                onChange={(e) => updateShot(shot.id, { dialogue: e.target.value || undefined })}
              />
            </label>
            {shot.characterIds.length ? (
              <label className="msc-field">
                <span>说话人</span>
                <select
                  value={shot.speakerId ?? ''}
                  onChange={(e) => updateShot(shot.id, { speakerId: e.target.value || undefined })}
                >
                  <option value="">（不指定）</option>
                  {shot.characterIds.map((id) => {
                    const person = characters.find((item) => item.id === id)
                    return (
                      <option key={id} value={id}>
                        {person?.name || '未命名'}
                      </option>
                    )
                  })}
                </select>
              </label>
            ) : null}
            <label className="msc-gen__field">
              <span>本镜额外负向词</span>
              <textarea
                rows={1}
                value={shot.negativeExtra ?? ''}
                onChange={(e) => updateShot(shot.id, { negativeExtra: e.target.value || undefined })}
              />
            </label>
            <label className="msc-gen__field">
              <span>手改提示词（填了就完全以它为准，上面各字段不再参与拼装）</span>
              <textarea
                rows={2}
                value={shot.promptOverride ?? ''}
                placeholder="留空 = 由景别/场景/角色/动作自动拼"
                onChange={(e) => updateShot(shot.id, { promptOverride: e.target.value || undefined })}
              />
            </label>
            {shot.sourceQuote ? (
              <div className="story-shot__quote" title="这一镜来自原文的哪一段">
                原文：{shot.sourceQuote}
              </div>
            ) : null}
            <div className="story-shot__assembled">
              <div>
                <b>正向</b> {assembled.prompt || '(空)'}
              </div>
              <div>
                <b>负向</b> {assembled.negative || '(空)'}
              </div>
              <div>
                <b>参考图</b> {REFERENCE_FROM_LABEL[assembled.referenceFrom] ?? assembled.referenceFrom}
              </div>
            </div>
          </div>
        ) : null}

        <div className="story-shot__foot">
          {shot.status === 'running' ? (
            // 生成中把「生成」换成「取消」：一镜能跑几十秒，没有取消只能干等
            <button type="button" className="btn" onClick={() => cancelShot(shot.id)}>
              取消
            </button>
          ) : (
            <button
              type="button"
              className="btn btn--primary"
              disabled={!assembled.prompt.trim()}
              onClick={() => void generateShot(shot.id)}
            >
              {shot.imagePath ? '重新生成' : '生成'}
            </button>
          )}
          {shot.imagePath && shot.status !== 'running' && onToVideo ? (
            <button
              type="button"
              className="btn"
              title="在这一镜旁边建一个视频节点，这一镜的图接进首帧、动作和机位写进描述（千问万相 / 豆包 Seedance / MiniMax H3 · 海螺，按秒计费，在视频节点上确认后再生成）"
              onClick={toVideo}
            >
              生视频
            </button>
          ) : null}
          <button type="button" className="btn" onClick={() => setMore(!more)}>
            {more ? '收起' : '对白/提示词'}
          </button>
          <button type="button" className="btn" onClick={() => moveShot(shot.id, -1)}>
            ↑
          </button>
          <button type="button" className="btn" onClick={() => moveShot(shot.id, 1)}>
            ↓
          </button>
          <button type="button" className="btn" onClick={() => removeShot(shot.id)}>
            删除
          </button>
          <span className="story-shot__seed" title="基准 seed + 本镜偏移，改基准 seed 全片一起变">
            seed {style.seed + shot.seedOffset}
          </span>
          {shot.error ? <span className="icv-node__err">{shot.error}</span> : null}
        </div>
        {shot.status === 'running' ? (
          <div className="story-shot__progress">
            <div
              className={`story-shot__bar${shot.progress ? '' : ' is-idle'}`}
              style={shot.progress ? { width: `${Math.round(shot.progress * 100)}%` } : undefined}
            />
            <span>{shot.progressLabel || '排队中…'}</span>
          </div>
        ) : null}
        {/* 抽卡候选：点一下换正选。其余几张留着，随时能换回去 */}
        {shot.candidates && shot.candidates.length > 1 ? (
          <div className="story-shot__cands">
            {shot.candidates.map((path, at) => (
              <button
                key={path}
                type="button"
                className={`story-shot__cand${at === (shot.pickedIndex ?? 0) ? ' is-on' : ''}`}
                title={`候选 ${at + 1}${at === (shot.pickedIndex ?? 0) ? '（当前）' : ''}`}
                onClick={() => pickCandidate(shot.id, at)}
              >
                <img src={window.desktop.toMediaUrl(path)} alt="" />
                <em>{at + 1}</em>
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="story-shot__thumb">
        {/* 生成中优先显示采样预览帧：让人看到画面在成形，而不是一个空框 */}
        {shot.status === 'running' && shot.previewUrl ? (
          <img src={shot.previewUrl} alt="" className="is-preview" />
        ) : shot.imagePath ? (
          <img src={window.desktop.toMediaUrl(shot.imagePath)} alt="" />
        ) : (
          <span>无图</span>
        )}
      </div>
    </div>
  )
}
