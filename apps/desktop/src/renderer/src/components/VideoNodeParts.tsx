import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import type { CapabilityOption } from '../../../shared/capabilities'
import { VIDEO_MODE_LABELS, type VideoGenMode } from '../../../shared/cloudMedia'
import { capabilityChoices } from '../lib/capabilityPick'
import { inferVideoMode, planVideo, type CanvasVideoParams, type VideoNodeInputs } from '../lib/canvasVideoPlan'
import { uiAction, uiFail } from '../lib/uiLog'
import { useEditor } from '../store'
import { VIDEO_REF_SLOTS, useCanvas, type CanvasNode, type CanvasSlotId } from '../store/canvasStore'
import { useVideoGen, type VideoGenJob } from '../store/videoGenStore'

/**
 * AI 画布的「视频节点」（原来独立的「AI 视频」窗口并进画布之后的样子）：
 * - {@link VideoNodeBody}：节点身上的成片预览 / 进度；
 * - {@link VideoComposer}：选中节点后底部卡片里的参数（模型、玩法、描述、分辨率、时长、比例、声音、seed）；
 * - {@link VideoJobList}：工具条「视频任务」抽屉，列出所有生视频任务（画布发起的、AI 对话发起的）。
 *
 * 首帧 / 尾帧 / 参考图不在表单里选：把图像节点（导入的图、出的图、分镜图、定妆图…）接到视频节点左边的口上。
 */

const STATUS_LABEL: Record<VideoGenJob['status'], string> = {
  running: '生成中',
  done: '完成',
  failed: '失败',
  cancelled: '已取消'
}

/** 从画布上取视频节点接着的图（和 store 的 videoInputs 同一口径，这里按订阅到的 nodes 现算，接线一变卡片就跟着变） */
function inputsOf(node: CanvasNode, nodes: readonly CanvasNode[]): VideoNodeInputs {
  const pathOf = (slot: CanvasSlotId): string | undefined => {
    const upstreamId = node.inputs?.[slot]
    return upstreamId ? nodes.find((item) => item.id === upstreamId)?.imagePath : undefined
  }
  return {
    first: pathOf('first'),
    last: pathOf('last'),
    refs: VIDEO_REF_SLOTS.map(pathOf).filter((path): path is string => Boolean(path))
  }
}

function useVideoJob(jobKey: string | undefined): VideoGenJob | undefined {
  return useVideoGen((state) => (jobKey ? state.jobs.find((job) => job.jobKey === jobKey) : undefined))
}

/** 节点身上：在跑显示阶段和进度；有成片显示视频（悬停自动播放、静音） */
export function VideoNodeBody({ node }: { node: CanvasNode }): ReactElement {
  const job = useVideoJob(node.videoJobKey)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const running = job?.status === 'running'
  return (
    <div className="icv-node__video">
      {node.videoUrl ? (
        <video
          ref={videoRef}
          className={running ? 'is-dim' : ''}
          src={node.videoUrl}
          muted
          loop
          playsInline
          preload="metadata"
          // 悬停播放、移开暂停：节点上不放播放控件，免得点视频变成拖节点（拖节点用标题条）
          onPointerEnter={() => void videoRef.current?.play().catch(() => undefined)}
          onPointerLeave={() => videoRef.current?.pause()}
        />
      ) : (
        <span className="icv-node__empty">
          视频节点 · 左边可以接首帧 / 尾帧 / 参考图（都可选），选中后在下方卡片里写画面描述、选模型，再点「生成视频」
        </span>
      )}
      {running ? (
        <div className="icv-node__vprog" title={job?.label}>
          <i style={{ width: `${Math.round(Math.max(0.02, job?.ratio ?? 0) * 100)}%` }} />
          <span>
            {job?.label || '生成中…'}
            {job?.elapsedSec ? ` · ${Math.round(job.elapsedSec)} 秒` : ''}
          </span>
        </div>
      ) : null}
    </div>
  )
}

/** 选中视频节点时底部卡片里的内容 */
export function VideoComposer({ node }: { node: CanvasNode }): ReactElement {
  const nodes = useCanvas((s) => s.nodes)
  const videoKey = useCanvas((s) => s.config.videoKey ?? '')
  const patchParams = useCanvas((s) => s.patchParams)
  const runVideo = useCanvas((s) => s.runVideo)
  const cancelVideo = useCanvas((s) => s.cancelVideo)
  const resumeVideo = useCanvas((s) => s.resumeVideo)
  const projectWidth = useEditor((s) => s.project.width)
  const projectHeight = useEditor((s) => s.project.height)
  const job = useVideoJob(node.videoJobKey)
  const [options, setOptions] = useState<CapabilityOption[]>([])

  useEffect(() => {
    let alive = true
    void capabilityChoices('video')
      .then((list) => {
        if (alive) setOptions(list)
      })
      .catch((error: unknown) => {
        if (alive) uiFail('canvas', '读取生视频模型失败', error)
      })
    return () => {
      alive = false
    }
  }, [])

  const params: CanvasVideoParams = node.params?.video ?? {}
  /**
   * 节点还没选过模型：落在画布记住的上一个上（列表里还有它的话），否则第一个配好了的。
   * 写进节点自己的参数 —— 卡片显示的和点生成时 store 用的必须是同一个模型。
   */
  useEffect(() => {
    if (params.cloudKey || !options.length) return
    const fallback = options.some((item) => item.key === videoKey)
      ? videoKey
      : (options.find((item) => item.ready) ?? options[0]).key
    patchParams(node.id, { video: { ...params, cloudKey: fallback } })
  }, [node.id, options, params, patchParams, videoKey])
  const inputs = useMemo(() => inputsOf(node, nodes), [node, nodes])
  const plan = planVideo({
    params,
    prompt: node.text ?? '',
    inputs,
    fallbackKey: videoKey,
    projectWidth,
    projectHeight
  })
  const spec = plan.spec
  const picked = options.find((item) => item.key === plan.cloudKey)
  const running = job?.status === 'running'
  const problem = !options.length
    ? '没有生视频模型：去「API 配置」填千问 / 豆包 / MiniMax 的 Key，或在「Stable Diffusion.cpp」里下载本机视频模型（8GB 卡推荐 Wan2.2 5B Turbo）'
    : picked?.local && !picked.ready
      ? '本机视频模型还没下载完（去「API 配置 → Stable Diffusion.cpp」点它旁边的「下载」）'
      : picked && !picked.ready
      ? `不可用：${picked.note || '这家厂商还没配好'}（去「菜单栏 → API 配置」）`
      : plan.problem
  const setVideo = (patch: Partial<CanvasVideoParams>): void => patchParams(node.id, { video: { ...params, ...patch } })
  const canResume = Boolean(job && (job.status === 'failed' || job.status === 'cancelled') && job.vendorTaskId)
  const autoMode = inferVideoMode(inputs)

  return (
    <div className="vgn-composer">
      <div className="vgn-composer__col">
        <label className="msc-field">
          <span>模型</span>
          <select value={plan.cloudKey} onChange={(event) => setVideo({ cloudKey: event.target.value })}>
            <option value="">（选一个）</option>
            {options.map((item) => (
              <option key={item.key} value={item.key}>
                {item.providerName} · {item.label}
                {item.ready ? '' : '（未配置）'}
              </option>
            ))}
          </select>
        </label>
        {spec ? <p className="msc-gen__note">{spec.note}</p> : null}
        <label className="msc-field" title="自动 = 看左边接了哪几个口：接了参考图 → 参考图生视频；首尾帧都接了 → 首尾帧；只接首帧 → 图生视频；都没接 → 文生视频">
          <span>玩法</span>
          <select
            value={params.mode && params.mode !== 'auto' ? params.mode : 'auto'}
            onChange={(event) => setVideo({ mode: event.target.value as VideoGenMode | 'auto' })}
          >
            <option value="auto">自动（按接线：{VIDEO_MODE_LABELS[autoMode]}）</option>
            {(spec?.modes ?? []).map((item) => (
              <option key={item} value={item}>
                {VIDEO_MODE_LABELS[item]}
              </option>
            ))}
          </select>
        </label>
        <p className="msc-gen__note">
          接线：首帧{inputs.first ? '✓' : '—'} · 尾帧{inputs.last ? '✓' : '—'} · 参考图 {inputs.refs.length} 张
          {spec?.maxRefImages && plan.mode === 'r2v' ? `（这个模型最多 ${spec.maxRefImages} 张）` : ''}
          {plan.mode === 't2v' && (inputs.first || inputs.refs.length) ? ' · 文生视频不用图，接着的图这次不发' : ''}
        </p>
        <div className="vgn-row">
          <label className="msc-field">
            <span>分辨率</span>
            <select value={plan.resolution} onChange={(event) => setVideo({ resolution: event.target.value })}>
              {plan.resolutions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="msc-field">
            <span>时长</span>
            <select value={plan.duration} onChange={(event) => setVideo({ durationSec: Number(event.target.value) })}>
              {plan.durations.map((item) => (
                <option key={item} value={item}>
                  {item} 秒
                </option>
              ))}
            </select>
          </label>
          {plan.ratioUsable ? (
            <label className="msc-field">
              <span>比例</span>
              <select value={plan.ratio} onChange={(event) => setVideo({ aspectRatio: event.target.value })}>
                {(spec?.ratios ?? []).map((item) => (
                  <option key={item} value={item}>
                    {/* adaptive：文生 / 参考生是模型按描述和参考图自己选 */}
                    {item === 'adaptive' ? '自动' : item}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
        {spec && !plan.ratioUsable && plan.mode !== 't2v' ? <p className="msc-gen__note">宽高比跟随首帧图片。</p> : null}
        {spec?.audio === 'switch' ? (
          <label className="msc-check">
            <input type="checkbox" checked={params.withAudio === true} onChange={(event) => setVideo({ withAudio: event.target.checked })} />
            <span>有声视频（音画同出，{spec.family === 'dashscope-wan3' ? '万相 3.0 开不开同价' : '价格更高'}）</span>
          </label>
        ) : spec?.audio === 'auto' ? (
          <p className="msc-gen__note">这个模型出片自带声音（音乐 / 音效，关不掉）。放到时间线后可以把音量拉低或静音。</p>
        ) : null}
        <label className="msc-field">
          <span>seed</span>
          <input
            type="number"
            min={0}
            value={params.seed ?? 0}
            title="0 = 随机"
            onChange={(event) => setVideo({ seed: Math.max(0, Math.round(Number(event.target.value) || 0)) })}
          />
        </label>
      </div>
      <div className="vgn-composer__col">
        <label className="icv-prompt">
          <span>画面描述（主体 + 动作 + 镜头 + 场景；参考图模式里用「图1、图2」指代）</span>
          <textarea
            rows={5}
            value={node.text ?? ''}
            placeholder="清晨的咖啡馆，女生端起拿铁轻轻一笑，镜头缓慢推近，暖色调，浅景深"
            onChange={(event) => patchParams(node.id, { prompt: event.target.value })}
          />
        </label>
        {spec?.negative ? (
          <label className="msc-field">
            <span>反向描述</span>
            <input
              value={params.negative ?? ''}
              placeholder="不想出现的东西（可留空）"
              onChange={(event) => setVideo({ negative: event.target.value })}
            />
          </label>
        ) : null}
        <div className="icv-pane__run">
          {running ? (
            <button type="button" className="btn" onClick={() => cancelVideo(node.id)}>
              取消
            </button>
          ) : (
            <button
              type="button"
              className="btn btn--primary icv-run"
              disabled={Boolean(problem)}
              title={
                problem ||
                (spec?.local
                  ? '用本机显卡生成（不花钱；8GB / 12GB 卡一条几分钟到几十分钟，生成时别的出图任务会排队）'
                  : '提交到云端生成（按秒 / 按 token 计费，一条几十秒到十几分钟）')
              }
              onClick={() => {
                uiAction('canvas', '视频节点生成', { id: node.id, 模型: plan.cloudKey, 玩法: plan.mode, 时长: plan.duration })
                runVideo(node.id)
              }}
            >
              {node.videoUrl ? '再生成一条' : '生成视频'}
            </button>
          )}
          {canResume ? (
            <button
              type="button"
              className="btn"
              title={`厂商任务 ${job?.vendorTaskId}：只查询 + 下载，不重新提交（不重复收费）`}
              onClick={() => resumeVideo(node.id)}
            >
              接着取
            </button>
          ) : null}
        </div>
        {running && job ? (
          <div className="icv-progress">
            <div className="icv-progress__bar" style={{ width: `${Math.round(Math.max(0.02, job.ratio) * 100)}%` }} />
            <span className="icv-progress__text">
              {job.label || '生成中…'}
              {job.elapsedSec ? ` · ${Math.round(job.elapsedSec)} 秒` : ''}
            </span>
          </div>
        ) : null}
        {problem && !running ? <p className="msc-gen__note">{problem}</p> : null}
        {node.error && !running ? <div className="icv-composer__err">上次失败：{node.error}</div> : null}
        {job?.status === 'done' && job.message ? <p className="msc-gen__note">{job.message}</p> : null}
        <p className="msc-gen__note">
          云端生视频：几十秒到十几分钟一条，按秒 / 按 token 计费。成片自动进工程素材（标成 AI 生成），也挂在这个节点上，
          工具条「视频任务」里能看到所有任务。
        </p>
      </div>
    </div>
  )
}

/** 工具条「视频任务」抽屉：所有生视频任务（画布发起的、AI 对话发起的），失败了能接着取 */
export function VideoJobList({ onLocate }: { onLocate?: (nodeId: string) => void }): ReactElement {
  const jobs = useVideoGen((s) => s.jobs)
  const cancel = useVideoGen((s) => s.cancel)
  const resume = useVideoGen((s) => s.resume)
  const removeJob = useVideoGen((s) => s.removeJob)
  const nodeIds = useCanvas((s) => s.nodes.filter((node) => node.kind === 'video').map((node) => node.id).join('|'))
  const alive = useMemo(() => new Set(nodeIds.split('|').filter(Boolean)), [nodeIds])
  return (
    <div className="vgn-jobs">
      <div className="msc-pane__title">视频任务（{jobs.length}）</div>
      {jobs.length === 0 ? (
        <p className="msc-gen__note vgn-empty">
          还没有任务。在画布上建一个视频节点（工具条「视频节点」，或在图片节点上右键「新建视频节点」），生成好的视频会自动进工程素材。
        </p>
      ) : null}
      {jobs.map((job) => (
        <div key={job.jobKey} className={`vgn-job is-${job.status}`}>
          <div className="vgn-job__head">
            <strong>{STATUS_LABEL[job.status]}</strong>
            <em>
              {job.modelId} · {VIDEO_MODE_LABELS[job.mode]}
              {job.elapsedSec ? ` · ${Math.round(job.elapsedSec)} 秒` : ''}
              {job.origin === 'agent' ? ' · AI 对话' : ''}
            </em>
          </div>
          <p className="vgn-job__prompt" title={job.prompt}>
            {job.prompt || '（无描述）'}
          </p>
          {job.status === 'running' ? (
            <div className="vgn-progress" title={job.label}>
              <i style={{ width: `${Math.round(Math.max(0.02, job.ratio) * 100)}%` }} />
              <span>{job.label}</span>
            </div>
          ) : null}
          {job.status === 'done' && job.path ? (
            <video className="vgn-video" src={window.desktop.toMediaUrl(job.path)} controls preload="metadata" />
          ) : null}
          {job.message ? <p className="msc-gen__note">{job.message}</p> : null}
          {job.hint ? <p className="msc-gen__note">{job.hint}</p> : null}
          <div className="vgn-job__tools">
            {job.status === 'running' ? (
              <button type="button" className="btn" onClick={() => void cancel(job.jobKey)}>
                取消
              </button>
            ) : null}
            {(job.status === 'failed' || job.status === 'cancelled') && job.vendorTaskId ? (
              <button
                type="button"
                className="btn"
                title={`厂商任务 ${job.vendorTaskId}：只查询 + 下载，不重新提交（不重复收费）`}
                onClick={() => void resume(job.jobKey)}
              >
                接着取
              </button>
            ) : null}
            {job.nodeId && alive.has(job.nodeId) && onLocate ? (
              <button type="button" className="btn" title="在画布上找到发起它的视频节点" onClick={() => onLocate(job.nodeId as string)}>
                定位节点
              </button>
            ) : null}
            {job.status !== 'running' ? (
              <button type="button" className="btn" onClick={() => removeJob(job.jobKey)}>
                移除
              </button>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  )
}
