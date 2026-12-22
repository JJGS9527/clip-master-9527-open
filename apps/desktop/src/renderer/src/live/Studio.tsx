import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { LiveCommentsSection, RegionPicker, SourcePicker } from '../components/LiveCommentsSection'
import { stopLiveComments } from '../lib/liveComments'
import { defaults, labels, type LiveSettings, type Mode } from './director'
import { WindowStream } from './capture'
import { Producer, type Status } from './producer'
import './studio.css'

const modes: Mode[] = ['auto', 'edit', 'talk', 'follow', 'review']
type Selection = { stream: WindowStream; name: string; frame: ReturnType<WindowStream['frame']> }
function Studio({ session }: { session: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const producer = useRef<Producer | null>(null)
  const pending = useRef<WindowStream | null>(null)
  const [s, settings] = useState(defaults)
  const [status, setStatus] = useState<Status>()
  const [guide, guides] = useState(true)
  const [size, resize] = useState(540)
  const [list, pick] = useState(false)
  const [choice, select] = useState<Selection>()
  const [notice, report] = useState('')
  const [name, rename] = useState('')
  const [loading, load] = useState(false)
  const patch = (kv: Partial<LiveSettings>) => settings((v) => ({ ...v, ...kv }))
  useEffect(() => {
    const p = (producer.current = new Producer(session, canvas.current!, setStatus, () => {
      patch({ source: 'none' })
      report('窗口已关闭或改变尺寸。已隐藏对话，请重新框选。')
    }))
    const keydown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancel()
      if (e.ctrlKey && e.shiftKey && e.code === 'KeyH') settings((v) => ({ ...v, privacy: !v.privacy }))
    }
    window.addEventListener('keydown', keydown)
    const quit = () => {
      pending.current?.close()
      p.close()
      stopLiveComments()
    }
    window.addEventListener('pagehide', quit)
    return () => {
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('pagehide', quit)
      quit()
    }
  }, [session])
  useEffect(() => {
    producer.current?.set(s)
  }, [s])
  const output = async (w: number) => {
    try {
      await producer.current?.output(w)
      report('')
    } catch {
      report('无法打开输出窗口，请重新打开导播台。')
    }
  }
  const cancel = () => {
    pending.current?.close()
    pending.current = null
    select(undefined)
    load(false)
    pick(false)
  }
  async function prepare(id: string, title: string) {
    pick(false)
    load(true)
    report('')
    const stream = (pending.current = new WindowStream())
    try {
      await stream.open(id)
      if (pending.current !== stream) return
      select({ stream, name: title, frame: stream.frame() })
    } catch {
      if (pending.current === stream) {
        cancel()
        report('采集失败。请恢复目标窗口，确认它允许录屏后重新选择。')
      }
    } finally {
      if (pending.current === stream) load(false)
    }
  }
  const range = (
    key: 'zoom' | 'speed' | 'duration' | 'wait' | 'top' | 'bottom',
    label: string,
    min: number,
    max: number,
    step: number,
    unit: string
  ) => (
    <label className="slider">
      {label}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={s[key]}
        onChange={(e) => patch({ [key]: +e.target.value })}
      />
      <output>
        {s[key]}
        {unit}
      </output>
    </label>
  )
  const toggle = (key: 'replay' | 'sound' | 'follow', text: string) => (
    <label>
      <input type="checkbox" checked={s[key]} onChange={(e) => patch({ [key]: e.target.checked })} />
      {text}
    </label>
  )
  const mode = status?.shot ?? 'edit'
  return (
    <main>
      <header>
        <b>
          <i>❯❯</i> AI 剪辑直播
        </b>
        <small>实验性</small>
        <span className="grow" />
        <span className={'signal ' + (status?.active ? 'on' : '')}>{status?.active ? '输出窗口已打开' : '本地预演'}</span>
        <button
          title="导播台内按 Ctrl + Shift + H 快速遮屏"
          className={s.privacy ? 'restore' : 'pause'}
          onClick={() => patch({ privacy: !s.privacy })}
        >
          {s.privacy ? '恢复画面' : '暂时遮屏'}
        </button>
        <button
          className="start"
          disabled={!status?.ready && !status?.active}
          onClick={() => void output(status?.active ? 0 : size)}
        >
          {status?.active ? '关闭输出' : '打开输出窗口'}
        </button>
      </header>
      <aside>
        <div className="monitor">
          <canvas ref={canvas} id="mix" width="1080" height="1920" />
          {guide && (
            <div className="guide">
              <div>关注与榜单</div>
              <div>活动卡</div>
              <div>评论与礼物</div>
            </div>
          )}
        </div>
        <label>
          <input type="checkbox" checked={guide} onChange={(e) => guides(e.target.checked)} />
          预览平台遮挡范围 · 不输出
        </label>
      </aside>
      <div className="controls">
        <section>
          <div className="line">
            <h2>导播</h2>
            <span className="grow" />
            <em>{s.privacy ? '已遮屏' : !status?.ready ? '连接中…' : '当前 · ' + labels[mode]}</em>
          </div>
          <div className="tabs">
            {modes.map((m) => (
              <button key={m} aria-pressed={s.mode === m} onClick={() => patch({ mode: m })}>
                {m === 'auto' ? '自动' : labels[m]}
              </button>
            ))}
          </div>
          <p>
            {s.mode === 'auto'
              ? '对话更新时突出消息，落片时跟拍时间线。编辑器播放时切到节目画面。'
              : '当前锁定手动镜头，点「自动」恢复跟随。'}
          </p>
          <div className="line">
            <button
              disabled={s.privacy || status?.playing || !status?.ready}
              onClick={() => {
                if (status?.reviewing) {
                  producer.current?.cancel()
                  patch({ mode: 'auto' })
                } else if (s.mode === 'auto' || s.mode === 'review') producer.current?.replay()
                else patch({ mode: 'review' })
              }}
            >
              {status?.reviewing ? '停止回看' : '▶ 回看最近片段'}
            </button>
            {toggle('replay', '空闲回看')}
            {toggle('sound', '回看原声')}
            {toggle('follow', '跟随落片')}
          </div>
          <div className="sources">
            <span>{status?.ready ? (status.fallback ? '剪辑全窗 · 兼容采集' : '剪辑全窗 · 已连接') : '等待剪辑窗口'}</span>
            <span>已跟拍 {status?.serial ?? 0} 次</span>
          </div>
        </section>
        <section>
          <div className="line">
            <h2>对话来源</h2>
            <span className="grow" />
            <em>{status?.chat ? '已接入' : s.source === 'none' ? '未展示' : '等待画面'}</em>
          </div>
          <div className="line">
            <button
              aria-pressed={s.source === 'internal'}
              onClick={() => {
                patch({ source: 'internal' })
                report('')
              }}
            >
              剪辑高手对话
            </button>
            <button aria-pressed={s.source === 'window'} disabled={loading} onClick={() => pick(true)}>
              {loading ? '正在获取画面…' : s.source === 'window' ? '重新选窗口并框选' : '框选 Codex / 其他 Agent'}
            </button>
            <button
              aria-pressed={s.source === 'none'}
              onClick={() => {
                cancel()
                patch({ source: 'none' })
                report('')
              }}
            >
              隐藏
            </button>
          </div>
          <p className="name">
            {s.source === 'window'
              ? (status?.chat ? '仅显示框选区域 · ' : '采集暂停，请恢复窗口 · ') + name
              : s.source === 'internal'
                ? '请展开剪辑高手的 AI 对话，保持消息列表可见。'
                : '选窗口后，在截图上拖动鼠标框出消息列表。确认前不会展示新窗口。'}
          </p>
          <p>右上会显示剪辑全窗，打开敏感页面前请先遮屏。切换外部会话时请留意框内内容。</p>
          {(notice || status?.error) && <p role="alert">{notice || status?.error}</p>}
        </section>
        <section>
          <h2>窗口采集</h2>
          <div className="line">
            <label>
              输出尺寸
              <select
                value={size}
                onChange={(e) => {
                  const n = +e.target.value
                  resize(n)
                  if (status?.active) void output(n)
                }}
              >
                {[360, 540, 720, 1080].map((n) => (
                  <option key={n} value={n}>
                    {n} × {(n * 16) / 9}
                  </option>
                ))}
              </select>
            </label>
            <span className="hint">竖屏 9∶16</span>
          </div>
          <p>在 OBS 或抖音直播伴侣中采集「AI 剪辑直播」窗口，并采集剪辑高手的声音。导播台可最小化，关闭后停止输出。</p>
        </section>
        <details>
          <summary>跟拍与回看</summary>
          {range('zoom', '时间线倍率', 0.5, 2.5, 0.1, '×')}
          {range('speed', '运镜时长', 0, 1200, 20, ' ms')}
          {range('wait', '空闲等待', 3, 15, 1, ' 秒')}
          {range('duration', '回看时长', 2, 20, 1, ' 秒')}
        </details>
        <details>
          <summary>画面与避让</summary>
          {range('top', '内容顶边', 215, 355, 1, ' px')}
          {range('bottom', '内容底边', 980, 1300, 1, ' px')}
          <div className="line">
            <label>
              名称
              <input value={s.title} maxLength={8} onChange={(e) => patch({ title: e.target.value })} />
            </label>
            <label>
              副标题
              <input value={s.caption} maxLength={14} onChange={(e) => patch({ caption: e.target.value })} />
            </label>
            <label>
              强调色
              <input type="color" value={s.tint} onChange={(e) => patch({ tint: e.target.value })} />
            </label>
          </div>
          <div className="line">
            <button aria-pressed={s.background === 'lake'} onClick={() => patch({ background: 'lake' })}>
              冰湖
            </button>
            <button aria-pressed={s.background === 'dark'} onClick={() => patch({ background: 'dark' })}>
              深色
            </button>
            <label className="file">
              自选背景
              <input
                hidden
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  try {
                    await producer.current?.mixer.background(file)
                    patch({ background: 'custom' })
                  } catch {
                    report('无法加载背景，请改用 PNG 或 JPEG。')
                  }
                }}
              />
            </label>
            <button
              onClick={() =>
                patch({
                  top: defaults.top,
                  bottom: defaults.bottom,
                  title: defaults.title,
                  caption: defaults.caption,
                  tint: defaults.tint,
                  background: 'lake'
                })
              }
            >
              恢复画面默认值
            </button>
          </div>
        </details>
        <details>
          <summary>直播评论识别</summary>
          <LiveCommentsSection />
        </details>
      </div>
      {list && <SourcePicker agent onPick={(src) => void prepare(src.id, src.name)} onClose={cancel} />}
      {choice && (
        <RegionPicker
          agent
          frame={choice.frame}
          initial={null}
          onClose={cancel}
          onDone={(rect) => {
            const { stream, frame } = choice
            if (stream.ended || frame.w !== stream.video.videoWidth || frame.h !== stream.video.videoHeight) {
              cancel()
              report('窗口发生变化，请重新选择。')
              return
            }
            pending.current = null
            producer.current!.useWindow(stream, rect)
            rename(choice.name)
            select(undefined)
            patch({ source: 'window' })
            report('')
          }}
        />
      )}
    </main>
  )
}
export async function mount() {
  const session = await window.desktop.aiLiveSession()
  createRoot(document.getElementById('root')!).render(<Studio session={session} />)
}
