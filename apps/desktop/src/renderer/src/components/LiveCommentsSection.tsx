import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { LiveOcrSource } from '../../../shared/liveOcr'
import {
  LIVE_MSG_LABEL,
  chooseSource,
  grabWindowFrame,
  listSources,
  recognizeImage,
  resetLiveComments,
  setLiveCommentSettings,
  startLiveComments,
  stopLiveComments,
  useLiveComments,
  type LiveOcrRegion
} from '../lib/liveComments'


/**
 * AI 剪辑直播面板里的「评论识别」：选直播伴侣窗口 → 框出评论区 → 开始识别，识别到的消息列在下面。
 * 只做识别（基础版），AI 回复以后从 onLiveMessage 接。
 */

const row: CSSProperties = { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', margin: '6px 0' }
const KIND_COLOR: Record<string, string> = { comment: '#e4e4e4', enter: '#8ab4f8', gift: '#fbbf24', like: '#f472b6', follow: '#4ade80', share: '#4ade80', other: '#9ca3af' }

/** 窗口列表（带缩略图）弹层 */
export function SourcePicker({ onPick, onClose, agent }: { agent?: boolean; onPick: (s: LiveOcrSource) => void; onClose: () => void }) {
  const [list, setList] = useState<LiveOcrSource[] | null>(null)
  useEffect(() => {
    void listSources().then(setList).catch(() => setList([]))
  }, [])
  return (
    <div className="music-dialog__backdrop" style={{ zIndex: 1000 }} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="settings-dialog" style={{ width: 760, height: 'auto', maxHeight: '80vh', padding: 14, overflow: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}>
          <strong>{agent ? '选择对话窗口 · 下一步框选消息区域' : '选要识别评论的窗口（直播伴侣）'}</strong>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            取消
          </button>
        </div>
        {!list ? <p className="hint">正在列出窗口…</p> : null}
        {list && !list.length ? <p className="hint">没找到可截的窗口：{agent ? '请恢复 Codex 或其他 Agent 窗口' : '先打开直播伴侣（不要最小化）'}</p> : null}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          {(list ?? []).map((s) => (
            <button key={s.id} type="button" className="btn" style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', padding: 6, height: 'auto' }} onClick={() => onPick(s)}>
              {s.thumb ? <img src={s.thumb} alt="" style={{ width: '100%', aspectRatio: '16 / 10', objectFit: 'contain', background: '#000' }} /> : <span style={{ aspectRatio: '16 / 10' }} />}
              <span style={{ marginTop: 4, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={s.name}>
                {s.name}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/** 在窗口截图上拖出评论区 */
export function RegionPicker({ frame, initial, onDone, onClose, agent }: { agent?: boolean; frame: { dataUrl: string; w: number; h: number }; initial: LiveOcrRegion | null; onDone: (r: LiveOcrRegion) => void; onClose: () => void }) {
  const img = useRef<HTMLDivElement>(null)
  const [r, setR] = useState<LiveOcrRegion | null>(initial)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const at = (e: { clientX: number; clientY: number }): { x: number; y: number } => {
    const b = img.current?.getBoundingClientRect()
    if (!b) return { x: 0, y: 0 }
    return { x: Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)), y: Math.max(0, Math.min(1, (e.clientY - b.top) / b.height)) }
  }
  const maxW = Math.min(window.innerWidth * 0.86, 1400)
  const maxH = window.innerHeight * 0.74
  const k = Math.min(maxW / frame.w, maxH / frame.h)
  return (
    <div className="music-dialog__backdrop" style={{ zIndex: 1000 }}>
      <div className="settings-dialog" style={{ width: 'auto', height: 'auto', padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <strong>{agent ? '拖动框选对话区域' : '按住鼠标拖出评论区'}</strong>
          <span className="hint">{agent ? '仅显示框内内容。请排除侧栏、输入框和敏感信息。' : '只框评论列表那一块（不要带输入框、按钮），框得越准识别越干净'}</span>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            取消
          </button>
          <button type="button" className="btn btn--primary" disabled={!r || r.w < 0.02 || r.h < 0.02} onClick={() => r && onDone(r)}>
            用这块
          </button>
        </div>
        <div
          ref={img}
          style={{ position: 'relative', width: frame.w * k, height: frame.h * k, cursor: 'crosshair', overflow: 'hidden', touchAction:'none', flexShrink:0, userSelect: 'none', background: `center / contain no-repeat url("${frame.dataUrl}")` }}
          onPointerDown={(e) => {
            ; (e.target as HTMLElement).setPointerCapture(e.pointerId)
            drag.current = at(e)
            setR({ ...drag.current, w: 0, h: 0 })
          }}
          onPointerMove={(e) => {
            if (!drag.current) return
            const p = at(e)
            const d = drag.current
            setR({ x: Math.min(d.x, p.x), y: Math.min(d.y, p.y), w: Math.abs(p.x - d.x), h: Math.abs(p.y - d.y) })
          }}
          onLostPointerCapture={() => (drag.current = null)} onPointerUp={() => (drag.current = null)}
        >
          {r ? (
            <div
              style={{
                position: 'absolute',
                left: `${r.x * 100}%`,
                top: `${r.y * 100}%`,
                width: `${r.w * 100}%`,
                height: `${r.h * 100}%`,
                border: '2px solid #4ade80',
                boxShadow: '0 0 0 9999px rgba(0,0,0,0.45)',
                pointerEvents: 'none'
              }}
            />
          ) : null}
        </div>
      </div>
    </div>
  )
}

export function LiveCommentsSection() {
  const st = useLiveComments()
  const [picking, setPicking] = useState(false)
  const [frame, setFrame] = useState<{ dataUrl: string; w: number; h: number } | null>(null)
  const [showRaw, setShowRaw] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    listRef.current?.scrollTo({ top: 1e9 })
  }, [st.msgs.length])

  const pickRegion = async (): Promise<void> => {
    const f = await grabWindowFrame()
    if (!f) useLiveComments.setState({ message: '先选窗口' })
    else setFrame(f)
  }

  return (
    <>
      <div style={row}>
        <button type="button" className="btn" onClick={() => setPicking(true)} title="直播伴侣要开着（可以被挡住，不能最小化）">
          {st.sourceName ? '换窗口' : '选直播伴侣窗口…'}
        </button>
        <span className="hint" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={st.sourceName}>
          {st.sourceName || '还没选窗口'}
        </span>
      </div>
      <div style={row}>
        <button type="button" className="btn" disabled={!st.sourceName} onClick={() => void pickRegion()}>
          {st.region ? '重新框评论区' : '框评论区…'}
        </button>
        {st.running ? (
          <button type="button" className="btn" onClick={() => stopLiveComments()}>
            停止识别
          </button>
        ) : (
          <button
            type="button"
            className="btn btn--primary"
            disabled={!st.sourceName}
            onClick={() => {

              void startLiveComments().then((r) => !r.ok && useLiveComments.setState({ message: r.message }))
            }}
          >
            开始识别
          </button>
        )}
        <button type="button" className="btn" onClick={() => resetLiveComments()}>
          清空
        </button>
      </div>
      <div style={row}>
        <span style={{ opacity: 0.75 }}>每</span>
        <select value={st.intervalMs} onChange={(e) => setLiveCommentSettings({ intervalMs: Number(e.target.value) })}>
          {[500, 1000, 2000, 3000].map((v) => (
            <option key={v} value={v}>
              {v / 1000} 秒
            </option>
          ))}
        </select>
        <span style={{ opacity: 0.75 }} title="PP-OCR 用 1 倍最准；Windows 自带识别字小时放大 2–3 倍">
          截一次，放大
        </span>
        <select value={st.scale} onChange={(e) => setLiveCommentSettings({ scale: Number(e.target.value) })}>
          {[1, 1.5, 2, 3].map((v) => (
            <option key={v} value={v}>
              {v} 倍
            </option>
          ))}
        </select>
      </div>
      <div style={row}>
        <span style={{ opacity: 0.75 }}>识别引擎</span>
        <select value={st.engine} onChange={(e) => setLiveCommentSettings({ engine: e.target.value === 'windows' ? 'windows' : 'paddle' })}>
          <option value="paddle">PP-OCR 中文识别（准，默认）</option>
          <option value="windows">Windows 自带识别（备用）</option>
        </select>
        <button type="button" className="btn" title="拿一张截图测试识别效果（不用开直播）" onClick={() => fileRef.current?.click()}>
          识别一张图片…
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void f.arrayBuffer().then((ab) => recognizeImage(new Uint8Array(ab))).then((r) => useLiveComments.setState({ message: r.message }))
          }}
        />
      </div>
      <p className="hint" style={{ margin: '2px 0' }}>
        {st.message || '文字识别在本机跑（不联网、不花钱）。'}
        {st.frames ? `　已识别 ${st.frames} 张，上一张 ${st.lastMs} 毫秒` : ''}
      </p>
      <div ref={listRef} style={{ maxHeight: 220, overflowY: 'auto', background: 'rgba(0,0,0,0.25)', borderRadius: 6, padding: '4px 6px', fontSize: 12 }}>
        {st.msgs.length ? (
          st.msgs.map((m) => (
            <div key={m.id} style={{ padding: '2px 0', color: KIND_COLOR[m.kind] }} title={`原文：${m.raw}`}>
              <span style={{ opacity: 0.6 }}>[{LIVE_MSG_LABEL[m.kind]}]</span> {m.user ? <strong>{m.user}</strong> : null}
              {m.kind === 'comment' ? `：${m.text}` : m.kind === 'gift' ? ` 送出 ${m.text}${m.count && m.count > 1 ? ` ×${m.count}` : ''}` : m.kind === 'other' ? m.text : ''}
            </div>
          ))
        ) : (
          <div className="hint" style={{ padding: 6 }}>
            识别到的评论、进场、礼物会列在这里
          </div>
        )}
      </div>
      <label style={{ display: 'block', margin: '4px 0' }}>
        <input type="checkbox" checked={showRaw} onChange={(e) => setShowRaw(e.target.checked)} /> 显示上一张的原始识别文字
      </label>
      {showRaw ? <pre style={{ whiteSpace: 'pre-wrap', fontSize: 11, opacity: 0.8, maxHeight: 160, overflow: 'auto', margin: 0 }}>{st.lastLines.join('\n') || '（还没有）'}</pre> : null}
      {picking ? (
        <SourcePicker
          onClose={() => setPicking(false)}
          onPick={(s) => {
            setPicking(false)
            chooseSource(s)
            // 选完直接框评论区
            window.setTimeout(() => void pickRegion(), 100)
          }}
        />
      ) : null}
      {frame ? (
        <RegionPicker
          frame={frame}
          initial={st.region}
          onClose={() => setFrame(null)}
          onDone={(r) => {
            setFrame(null)
            setLiveCommentSettings({ region: r })
            resetLiveComments()
          }}
        />
      ) : null}
    </>
  )
}
