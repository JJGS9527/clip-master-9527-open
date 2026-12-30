import { useEffect, useState } from 'react'
import { normalizeAlgorithm, type AlgorithmMatting, normalizeMattingMethod, normalizeMattingQuality } from '../../../shared/matting'
import { useSettings } from '../store/settingsStore'

export function AiMattingSettings() {
  const method = useSettings(s => s.ai.mattingMethod)
  const quality = useSettings(s => s.ai.customMattingQuality)
  const setAi = useSettings(s => s.setAi)
  const alg = useSettings(s => s.ai.algorithmMatting)
  const change = (patch: Partial<AlgorithmMatting>) => setAi({ algorithmMatting: normalizeAlgorithm({ ...alg, ...patch }) })
  const [available, setAvailable] = useState<boolean | null>(null)
  useEffect(() => {
    let disposed = false
    if (method === 'custom') {
      void window.desktop?.samStatus?.().then(result => {
        if (!disposed) setAvailable(result.installed)
      }).catch(() => { if (!disposed) setAvailable(null) })
    }
    return () => { disposed = true }
  }, [method])
  return (
    <section aria-labelledby="ai-matting-title">
      <h4 className="settings-subtitle" id="ai-matting-title">抠像设置</h4>
      <div className="story-grid">
        <label className="music-dialog__field">
          <span>默认抠像方式</span>
          <select value={method} onChange={e => setAi({ mattingMethod: normalizeMattingMethod(e.target.value) })}>
            <option value="custom">自定义抠像 · SAM 2.1（默认）</option>
            <option value="algorithm">纯算法抠像 · CPU（无需模型）</option>
            <option value="modnet">MODNet · 人像</option>
            <option value="birefnet">BiRefNet · 精细人像</option>
          </select>
        </label>
        {method === 'custom' && (
          <label className="music-dialog__field">
            <span>视频跟踪精度</span>
            <select value={quality} onChange={e => setAi({ customMattingQuality: normalizeMattingQuality(e.target.value) })}>
              <option value="adaptive">自适应 · 运动时加密（默认）</option>
              <option value="precise">逐帧精细 · 快速运动或遮挡</option>
            </select>
          </label>
        )}
      </div>
      {method === 'algorithm' && (
        <>
          <div className="story-grid">
            <label className="music-dialog__field">
              <span>分离方式</span>
              <select value={alg.mode} onChange={e => change({ mode: e.target.value as AlgorithmMatting['mode'] })}>
                <option value="auto">自动分离 · 边界与颜色</option>
                <option value="portrait">口播人像 · 居中主体</option>
                <option value="color">指定背景色 · 绿幕等</option>
                <option value="grabcut">OpenCV GrabCut · 图割分离</option>
                <option value="mog2">OpenCV MOG2 · 固定机位运动前景</option>
                <option value="knn">KNN 近邻法 · 固定机位运动前景</option>
              </select>
            </label>
            {alg.mode === 'color' && (
              <label className="music-dialog__field">
                <span>背景色 {alg.keyColor.toUpperCase()}</span>
                <input type="color" value={alg.keyColor} onChange={e => change({ keyColor: e.target.value })} />
              </label>
            )}
            {([['tolerance', '背景容差'], ['softness', '边缘柔和'], ['despill', '幕布去溢色'], ['stability', '视频稳定性']] as const)
              .map(([key, label]) => key === 'despill' && alg.mode !== 'color' ? null : (
                <label key={key} className="music-dialog__field">
                  <span>{label}　{Math.round(alg[key] * 100)}%</span>
                  <input type="range" min="0" max="1" step="0.01" value={alg[key]}
                    onChange={e => change({ [key]: Number(e.target.value) })} />
                </label>
              ))}
          </div>
          <p className="hint">
            只用 CPU 分析画面，无需下载模型。
            {alg.mode === 'mog2' || alg.mode === 'knn'
              ? '适合固定机位视频。每个镜头取首帧为背景，首帧请留空景。静止物体会逐渐融入背景，人物始终在画面中时请用 GrabCut 或人像。'
              : alg.mode === 'grabcut'
                ? '按前景、背景颜色与轮廓分离。建议用「纯算法抠像」效果的四边选区框住主体，可通过点选指定保留和排除的部分。'
                : '纯色背景可用自动分离或指定背景色。人物居中时可选口播人像。同色衣物或遮挡可能误抠，可在效果条上缩小选区并修边。'}
            <button type="button" className="btn" onClick={() => setAi({ algorithmMatting: normalizeAlgorithm() })}>恢复算法参数</button>
          </p>
        </>
      )}
      <p className="hint">
        所有 AI 剪辑风格、对话和批量工作流共用。更改会在下次抠像时生效，已有片段保持原样。
        {method === 'custom' && (quality === 'adaptive'
          ? '自动定位人物，静止时减少重复推理，每帧按原画面修边。'
          : '每帧都重新分析主体轮廓，耗时更长。')}
        手动指定模型或选定主体时优先按你的选择处理。
      </p>
      {method === 'custom' && available === false && (
        <p className="hint" role="status">尚未安装 SAM 2.1。可在「设置 → API 配置 → AI 抠像」下载。自动抠人像会尝试本机已安装的其他模型。</p>
      )}
    </section>
  )
}
