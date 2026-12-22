import { useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { activeSong, usePianoRoll } from '../store/pianoRollStore'
import { useSoundFonts, loadedFont, type BankEntry } from '../store/soundfontStore'
import { useEditor } from '../store'
import {
  NOTE_NAMES,
  MIN_DUR,
  SCALES,
  SNAPS,
  beatsPerBar,
  keyLabel,
  parsePitch,
  pitchName,
  snapBeats,
  songBars,
  songBeats,
  tidy,
  type RollSong,
  type RollTrack,
  type ScaleId,
  type SnapId
} from '../lib/music/song'
import { parsePresetKey, presetKey } from '../lib/music/presetKey'
import { auditionNote, ensureBankList, instrumentName } from '../lib/music/songAudio'
import { gmFamily, type SoundFont } from '../lib/music/soundfont'
import { MIDI_MAX_BYTES } from '../../../shared/pianoRoll'
import { PianoRollEditor, type RollViewport } from './PianoRollEditor'
import { PianoRollChat } from './PianoRollChat'
import { SoundFontCatalog } from './SoundFontCatalog'

const TIME_SIGS: Array<[number, number]> = [[4, 4], [3, 4], [2, 4], [5, 4], [6, 8], [7, 8], [9, 8], [12, 8]]

/** 播放位置读数（小节.拍）：播放时自己按帧刷新，不让整页跟着重渲染 */
function PositionReadout() {
  const playing = usePianoRoll((s) => s.playing)
  const cursor = usePianoRoll((s) => s.cursor)
  const song = usePianoRoll((s) => s.songs.find((x) => x.id === s.activeId) ?? s.songs[0])
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const format = (beat: number): string => {
      const bpb = beatsPerBar(song)
      const bar = Math.floor(beat / bpb + 1e-9)
      const inBar = beat - bar * bpb
      const sec = Math.round((beat * 600) / song.bpm) / 10
      return `${bar + 1}.${Math.floor(inBar + 1e-9) + 1} · ${Math.floor(sec / 60)}:${(sec % 60).toFixed(1).padStart(4, '0')}`
    }
    const node = ref.current
    if (!node) return
    if (!playing) {
      node.textContent = format(cursor)
      return
    }
    let raf = 0
    const tick = (): void => {
      node.textContent = format(usePianoRoll.getState().position())
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, cursor, song])
  return <span ref={ref} className="pr-pos" title="小节.拍 · 分:秒" />
}

/** 滑块的撤销：按下开一个手势，拖动中只预览，松手记一步（不然拖一下就是几十步撤销） */
function useSliderCommit(label: string) {
  const dragging = useRef(false)
  const end = (): void => {
    window.removeEventListener('pointerup', end)
    window.removeEventListener('pointercancel', end)
    if (!dragging.current) return
    dragging.current = false
    usePianoRoll.getState().endGesture(label)
  }
  return {
    onPointerDown: () => {
      dragging.current = true
      usePianoRoll.getState().beginGesture()
      // 松手可能在滑块外面：挂在 window 上收尾
      window.addEventListener('pointerup', end, { once: true })
      window.addEventListener('pointercancel', end, { once: true })
    },
    onPointerUp: end,
    change: (next: RollSong) => {
      const st = usePianoRoll.getState()
      if (dragging.current) st.previewGesture(next)
      else st.apply(label, next)
    }
  }
}

function withTrack(song: RollSong, id: string, patch: Partial<RollTrack>): RollSong {
  return { ...song, tracks: song.tracks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }
}

/** 音色库下拉的悬停提示：许可摘要，要署名的附上署名文字 */
function bankTitle(bank: BankEntry | undefined): string {
  if (!bank) return '音色库'
  return [bank.license.summary, bank.license.attribution ? `发布作品时署名：${bank.license.attribution}` : ''].filter(Boolean).join('\n')
}

/** 音色选择：音色库 → 搜索 → 预设列表（点一下换上并试听） */
function InstrumentPicker({ track, onClose }: { track: RollTrack; onClose: () => void }) {
  const banks = useSoundFonts((s) => s.banks)
  const load = useSoundFonts((s) => s.load)
  const importFiles = useSoundFonts((s) => s.importFiles)
  const updateTrack = usePianoRoll((s) => s.updateTrack)
  const setMessage = (message: string): void => usePianoRoll.setState({ message })
  const current = parsePresetKey(track.instrument)
  const [bankId, setBankId] = useState(current?.bankId ?? 'builtin')
  const [font, setFont] = useState<SoundFont | null>(() => loadedFont(current?.bankId ?? 'builtin') ?? null)
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    setError('')
    const ready = loadedFont(bankId)
    if (ready) {
      setFont(ready)
      return
    }
    setFont(null)
    load(bankId)
      .then((f) => {
        if (!cancelled) setFont(f)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e))
      })
    return () => {
      cancelled = true
    }
  }, [bankId, load])

  const presets = useMemo(() => {
    if (!font) return []
    const q = query.trim().toLowerCase()
    return font.presets
      .filter((p) => !q || p.name.toLowerCase().includes(q) || `${p.bank}:${p.program}`.includes(q) || (p.bank === 128 ? '鼓组 drum kit' : gmFamily(p.program)).includes(q))
      .slice()
      .sort((a, b) => (track.drums ? Number(b.bank === 128) - Number(a.bank === 128) : 0) || a.bank - b.bank || a.program - b.program)
  }, [font, query, track.drums])

  // 只在预设列表内部将当前项居中，避免把窄栏里的搜索框和导入按钮滚出视野。
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const row = list.querySelector('.is-on')
    if (row) {
      const box = row.getBoundingClientRect()
      list.scrollTop += box.top - list.getBoundingClientRect().top + (box.height - list.clientHeight) / 2
    } else list.scrollTop = 0
    list.closest('.pr-picker')?.scrollIntoView({ block: 'nearest' })
  }, [font])

  const choose = (bank: number, program: number): void => {
    const key = presetKey(bankId, bank, program)
    const drums = bank === 128
    updateTrack(track.id, { instrument: key, drums }, '换音色')
    void auditionNote({ ...track, instrument: key, drums }, drums ? 38 : track.notes[0]?.pitch ?? 60, 100, 0.8).catch(() => undefined)
  }

  return (
    <div className="pr-picker" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="pr-picker__bar">
        <select value={bankId} onChange={(e) => setBankId(e.target.value)} title={bankTitle(banks.find((b) => b.id === bankId))}>
          {banks.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
              {b.kind !== 'builtin' ? ` · ${b.kind}` : ''}
              {b.license.commercial ? '' : ' · 许可未知'}
              {b.license.attribution ? ' · 需署名' : ''}
            </option>
          ))}
        </select>
        <input autoFocus aria-label="搜索音色" placeholder="搜索音色或编号" title="可搜名称、类别或编号，如 piano、贝斯、0:48" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="button" className="btn btn--mini" onClick={onClose}>收起</button>
      </div>
      <div className="pr-picker__list" ref={listRef} role="listbox" aria-label="音色">
        {error ? <p className="pr-picker__note">⚠ {error}</p> : null}
        {!font && !error ? <p className="pr-picker__note">正在加载音色库…</p> : null}
        {presets.map((p) => {
          const on = current?.bankId === bankId && current.bank === p.bank && current.program === p.program
          return (
            <button
              key={`${p.bank}:${p.program}:${p.name}`}
              type="button"
              className={`pr-picker__item${on ? ' is-on' : ''}`}
              role="option"
              aria-selected={on}
              onClick={() => choose(p.bank, p.program)}
              title={`${p.name} · bank ${p.bank} · program ${p.program}`}
            >
              <em>
                {String(p.bank).padStart(3, '0')}:{String(p.program).padStart(3, '0')}
              </em>
              <span>{p.name || '(未命名)'}</span>
              <i>{p.bank === 128 ? '鼓组' : gmFamily(p.program)}</i>
            </button>
          )
        })}
        {font && !presets.length ? <p className="pr-picker__note">没有匹配的音色</p> : null}
      </div>
      <div className="pr-picker__foot">
        <button type="button" className="btn btn--mini" onClick={() => usePianoRoll.getState().setCatalogOpen(true)} title="下载免费、可商用的采样音色库（GM 全套、钢琴、吉他贝斯、打击乐、合成铺底和音效）">
          免费音色库
        </button>
        <button type="button" className="btn btn--mini" onClick={() => void importFiles().then((m) => setMessage(m))} title="选 sf2 / sf3 文件，复制进资产目录「音色库」（自己导入的请确认许可允许商用）">
          导入音色库
        </button>
      </div>
    </div>
  )
}

function TrackItem({ track, active, picking, onPick }: { track: RollTrack; active: boolean; picking: boolean; onPick: (open: boolean) => void }) {
  const selectTrack = usePianoRoll((s) => s.selectTrack)
  const updateTrack = usePianoRoll((s) => s.updateTrack)
  const removeTrack = usePianoRoll((s) => s.removeTrack)
  const moveTrack = usePianoRoll((s) => s.moveTrack)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(track.name)
  const volume = useSliderCommit('调音量')
  const pan = useSliderCommit('调声像')
  const reverb = useSliderCommit('调混响')
  // 音色库加载完成后名字才拿得到：订阅一下音色库状态，加载好就重渲染
  useSoundFonts((s) => s.banks.find((b) => b.id === parsePresetKey(track.instrument)?.bankId)?.status)

  const commitName = (): void => {
    setEditing(false)
    const next = name.trim()
    if (next && next !== track.name) updateTrack(track.id, { name: next.slice(0, 40) }, '改轨道名')
    else setName(track.name)
  }

  return (
    <div className={`pr-track${active ? ' is-on' : ''}${track.mute ? ' is-muted' : ''}`} onClick={() => selectTrack(track.id)}>
      <div className="pr-track__row">
        <span className="pr-track__swatch" style={{ background: track.color }} />
        {editing ? (
          <input
            className="pr-track__name-input"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitName()
              if (e.key === 'Escape') {
                setName(track.name)
                setEditing(false)
              }
            }}
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <b onDoubleClick={() => { setName(track.name); setEditing(true) }} title="双击改名">
            {track.name}
          </b>
        )}
        <em>{track.notes.length}</em>
        <button
          type="button"
          className={`pr-mini${track.mute ? ' is-on' : ''}`}
          title="静音"
          onClick={(e) => {
            e.stopPropagation()
            updateTrack(track.id, { mute: !track.mute }, track.mute ? '取消静音' : '静音')
          }}
        >
          M
        </button>
        <button
          type="button"
          className={`pr-mini${track.solo ? ' is-on is-solo' : ''}`}
          title="独奏（只听这几条）"
          onClick={(e) => {
            e.stopPropagation()
            updateTrack(track.id, { solo: !track.solo }, track.solo ? '取消独奏' : '独奏')
          }}
        >
          S
        </button>
      </div>
      <button
        type="button"
        className="pr-track__inst"
        onClick={(e) => {
          e.stopPropagation()
          selectTrack(track.id)
          onPick(!picking)
        }}
        title={`${track.instrument}\n点开换音色`}
      >
        <span>{instrumentName(track.instrument)}</span>
        {track.drums ? <i>鼓</i> : null}▾
      </button>
      {picking ? <InstrumentPicker track={track} onClose={() => onPick(false)} /> : null}
      {active ? (
        <div className="pr-track__mix" onClick={(e) => e.stopPropagation()}>
          <label title="音量">
            <span>音量</span>
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.01}
              value={track.volume}
              onPointerDown={volume.onPointerDown}
              onPointerUp={volume.onPointerUp}
              onChange={(e) => volume.change(withTrack(activeSong(), track.id, { volume: Number(e.target.value) }))}
            />
            <em>{Math.round(track.volume * 100)}</em>
          </label>
          <label title="声像：左 … 右">
            <span>声像</span>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={track.pan}
              onPointerDown={pan.onPointerDown}
              onPointerUp={pan.onPointerUp}
              onChange={(e) => pan.change(withTrack(activeSong(), track.id, { pan: Number(e.target.value) }))}
              onDoubleClick={() => updateTrack(track.id, { pan: 0 }, '声像归中')}
            />
            <em>{track.pan === 0 ? '中' : track.pan < 0 ? `左${Math.round(-track.pan * 100)}` : `右${Math.round(track.pan * 100)}`}</em>
          </label>
          <label title="混响发送">
            <span>混响</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={track.reverb}
              onPointerDown={reverb.onPointerDown}
              onPointerUp={reverb.onPointerUp}
              onChange={(e) => reverb.change(withTrack(activeSong(), track.id, { reverb: Number(e.target.value) }))}
            />
            <em>{Math.round(track.reverb * 100)}</em>
          </label>
          <div className="pr-track__ops">
            <button type="button" className="btn btn--mini" onClick={() => moveTrack(track.id, -1)} title="上移">
              ↑
            </button>
            <button type="button" className="btn btn--mini" onClick={() => moveTrack(track.id, 1)} title="下移">
              ↓
            </button>
            <label className="pr-track__drums" title="切换到鼓组音色，取消时切回钢琴。导出鼓轨走 MIDI 第 10 通道">
              <input type="checkbox" checked={track.drums} onChange={(e) => updateTrack(track.id, { drums: e.target.checked }, '切换鼓轨')} />
              鼓轨
            </label>
            <span className="icv-gap" />
            <button type="button" className="btn btn--mini is-danger" onClick={() => removeTrack(track.id)} title="删掉这条轨道（Ctrl+Z 撤销）">
              删除
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function TrackList() {
  const song = usePianoRoll((s) => s.songs.find((x) => x.id === s.activeId) ?? s.songs[0])
  const trackId = usePianoRoll((s) => s.trackId)
  const addTrack = usePianoRoll((s) => s.addTrack)
  const [picking, setPicking] = useState<string | null>(null)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    setPicking((id) => id === trackId ? id : null)
    const el = list.current?.querySelector('.pr-track.is-on')
    el?.scrollIntoView({ block: 'nearest' })
  }, [trackId, song.id])
  const active = song.tracks.find((t) => t.id === trackId) ?? song.tracks[0]
  const sameBank = (): string => parsePresetKey(active?.instrument ?? '')?.bankId ?? 'builtin'
  return (
    <aside className="pr-tracks">
      <div className="pr-tracks__head">
        <b>轨道</b>
        <em>{song.tracks.length}</em>
        <span className="icv-gap" />
        <button type="button" className="btn btn--mini" onClick={() => setPicking(addTrack({ instrument: presetKey(sameBank(), 0, 0) }) || null)} title="加一条有音高的轨道（音色和当前轨道同一个音色库）">
          ＋ 轨道
        </button>
        <button type="button" className="btn btn--mini" onClick={() => addTrack({ name: '鼓', drums: true, instrument: presetKey(sameBank(), 128, 0) })} title="加一条鼓轨（GM 鼓组）">
          ＋ 鼓
        </button>
      </div>
      <div className="pr-tracks__list" ref={list}>
        {song.tracks.map((t) => (
          <TrackItem key={t.id} track={t} active={t.id === active?.id} picking={picking === t.id} onPick={(open) => setPicking(open ? t.id : null)} />
        ))}
        {!song.tracks.length ? <p className="pr-tracks__empty">没有轨道。点「＋ 轨道」开始，或者在右边让 AI 写。</p> : null}
      </div>
    </aside>
  )
}

function Toolbar({ fit, rewind, chatOpen, toggleChat, compact }: {
  fit: () => void
  rewind: () => void
  chatOpen: boolean
  toggleChat: () => void
  compact?: { tracks: boolean; toggleTracks: () => void }
}) {
  const s = usePianoRoll()
  const song = s.songs.find((x) => x.id === s.activeId) ?? s.songs[0]
  const banks = useSoundFonts((st) => st.banks)
  const [renderLoop, setRenderLoop] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [title, setTitle] = useState(song.title)
  const [bpm, setBpm] = useState(String(song.bpm))
  const [bars, setBars] = useState(String(song.bars))
  useEffect(() => setTitle(song.title), [song.title, song.id])
  useEffect(() => setBpm(String(song.bpm)), [song.bpm, song.id])
  useEffect(() => setBars(String(songBars(song))), [song])

  const commitBpm = (): void => {
    const v = Number(bpm)
    if (Number.isFinite(v) && v >= 20 && v <= 320 && v !== song.bpm) s.setSongInfo({ bpm: v })
    else setBpm(String(song.bpm))
  }
  const commitBars = (): void => {
    const v = Math.round(Number(bars))
    if (Number.isFinite(v) && v >= 1 && v <= 512 && v !== song.bars) s.setSongInfo({ bars: v })
    else setBars(String(songBars(song)))
  }
  useEffect(() => setRenderLoop(false), [song.id, song.loop.on])

  const chatButton = (
    <button type="button" className={`btn btn--mini${chatOpen ? ' is-on' : ''}`} onClick={toggleChat} title="打开 / 收起 AI 编曲对话" aria-pressed={chatOpen}>
      {compact && chatOpen ? '返回卷帘' : 'AI 编曲'}
    </button>
  )
  return (
    <div className={`pr-toolbar${compact && !expanded ? ' is-compact' : ''}`}>
      <div className="pr-toolbar__row pr-project">
        <select className="pr-song" value={song.id} onChange={(e) => s.selectSong(e.target.value)} title="曲子（都存在本机，换工程也在）">
          {s.songs.map((x) => (
            <option key={x.id} value={x.id}>
              {x.title}
            </option>
          ))}
        </select>
        <input
          className="pr-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => (title.trim() && title !== song.title ? s.setSongInfo({ title: title.trim() }) : setTitle(song.title))}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          title="曲名"
        />
        <button type="button" className="btn btn--mini" onClick={() => s.newSong('blank')} title="新建一首空白曲子">
          新建
        </button>
        <button type="button" className="btn btn--mini" onClick={() => s.newSong('demo')} title="新建一首示例（钢琴 + 铺底 + 贝斯 + 鼓），看看能怎么写">
          示例
        </button>
        <button type="button" className="btn btn--mini" onClick={() => s.duplicateSong()} title="复制一份再改">
          复制
        </button>
        <button
          type="button"
          className="btn btn--mini"
          onClick={() => {
            if (window.confirm(`删除曲子「${song.title}」？（本机存档里删掉，不能撤销；想留着先导出 MIDI）`)) s.deleteSong(song.id)
          }}
          title="删除这首曲子"
        >
          删除
        </button>
      </div>
      <div className="pr-toolbar__row pr-transport">
        <button type="button" className="btn btn--mini" onClick={rewind} title="停止并回到曲首或循环起点（Home）" aria-label="回到起点">⏮</button>
        <button type="button" className={`btn pr-play${s.playing ? ' is-on' : ''}`} onClick={() => s.toggle()} title="播放 / 暂停（空格），准备音色时可取消">
          {s.preparing ? '取消准备' : s.playing ? 'Ⅱ 暂停' : '▶ 播放'}
        </button>
        <PositionReadout />
        <button type="button" className={`btn btn--mini${song.loop.on ? ' is-on' : ''}`} onClick={s.toggleLoop} title="循环播放循环区（在标尺上拖动设循环区，双击标尺开关）">
          ⟲ 循环
        </button>
        <button type="button" className={`btn btn--mini${s.follow ? ' is-on' : ''}`} onClick={() => s.setFollow(!s.follow)} title="播放时卷帘跟着翻页">
          跟随
        </button>
        {compact && <>
          <button type="button" className={`btn btn--mini${compact.tracks ? ' is-on' : ''}`} disabled={chatOpen} aria-pressed={compact.tracks} onClick={compact.toggleTracks}>轨道</button>
          {chatButton}
          <button type="button" className="btn btn--mini" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} title="曲目、拍号、速度、音色库、MIDI 和音频输出">
            {expanded ? '收起 ▴' : '更多 ▾'}
          </button>
        </>}
      </div>
      <div className="pr-toolbar__row pr-settings">
        <label className="pr-field" title="速度（每分钟拍数）">
          <span>BPM</span>
          <input value={bpm} onChange={(e) => setBpm(e.target.value)} onBlur={commitBpm} onKeyDown={(e) => e.key === 'Enter' && commitBpm()} />
        </label>
        <label className="pr-field" title="拍号">
          <span>拍号</span>
          <select
            value={`${song.timeSig[0]}/${song.timeSig[1]}`}
            onChange={(e) => {
              const [n, d] = e.target.value.split('/').map(Number)
              s.setSongInfo({ timeSig: [n, d] })
            }}
          >
            {!TIME_SIGS.some(([n, d]) => n === song.timeSig[0] && d === song.timeSig[1]) && <option value={song.timeSig.join('/')}>{song.timeSig.join('/')}</option>}
            {TIME_SIGS.map(([n, d]) => (
              <option key={`${n}/${d}`} value={`${n}/${d}`}>
                {n}/{d}
              </option>
            ))}
          </select>
        </label>
        <label className="pr-field pr-key" title="调：卷帘里调外的行会压暗，AI 写旋律也按它来">
          <span>调</span>
          <select
            value={song.key ? String(song.key.tonic) : ''}
            onChange={(e) => s.setSongInfo({ key: e.target.value === '' ? null : { tonic: Number(e.target.value), scale: song.key?.scale ?? 'major' } })}
          >
            <option value="">不指定</option>
            {NOTE_NAMES.map((n, i) => (
              <option key={n} value={i}>
                {n}
              </option>
            ))}
          </select>
          {song.key ? (
            <select value={song.key.scale} onChange={(e) => s.setSongInfo({ key: { tonic: song.key?.tonic ?? 0, scale: e.target.value as ScaleId } })}>
              {(Object.keys(SCALES) as ScaleId[]).map((id) => (
                <option key={id} value={id}>
                  {SCALES[id].label}
                </option>
              ))}
            </select>
          ) : null}
        </label>
        <label className="pr-field" title="曲长（小节）。导出音频按这个长度">
          <span>小节</span>
          <input value={bars} onChange={(e) => setBars(e.target.value)} onBlur={commitBars} onKeyDown={(e) => e.key === 'Enter' && commitBars()} />
        </label>
      </div>
      <div className="pr-toolbar__row pr-tools">
        <button type="button" className={`btn btn--mini${s.tool === 'draw' ? ' is-on' : ''}`} onClick={() => s.setTool('draw')} title="画笔（B）：点空白处画音，拖右边缘改长短，右键删">
          ✎ 画笔
        </button>
        <button type="button" className={`btn btn--mini${s.tool === 'select' ? ' is-on' : ''}`} onClick={() => s.setTool('select')} title="选择（V）：框选、拖动；双击空白处画音">
          ⬚ 选择
        </button>
        <label className="pr-field" title="吸附格：画音、拖动、量化都对齐到它">
          <span>吸附</span>
          <select value={s.snap} onChange={(e) => s.setSnap(e.target.value as SnapId)}>
            {SNAPS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn btn--mini" onClick={() => s.setZoom(s.zoomX / 1.25)} title="缩小（Ctrl+滚轮）">
          −
        </button>
        <button type="button" className="btn btn--mini" onClick={() => s.setZoom(s.zoomX * 1.25)} title="放大（Ctrl+滚轮）">
          ＋
        </button>
        <button type="button" className="btn btn--mini" onClick={fit} title="适配选中的音符，未选中时适配全曲（F）">适配</button>
        <button type="button" className={`btn btn--mini${s.ghosts ? ' is-on' : ''}`} onClick={() => s.setGhosts(!s.ghosts)} title="淡淡地显示其它轨道的音（对着和声写旋律）">
          重影
        </button>
        <button type="button" className="btn btn--mini" disabled={!s.canUndo} onClick={() => s.undo()} title="撤销（Ctrl+Z）">
          撤销
        </button>
        <button type="button" className="btn btn--mini" disabled={!s.canRedo} onClick={() => s.redo()} title="重做（Ctrl+Y）">
          重做
        </button>
        <button type="button" className="btn btn--mini" disabled={s.snap === 'off'} onClick={() => s.quantizeSelection()} title="量化（Q）：选中的音（没选就整条轨道）对齐到吸附格">
          量化
        </button>
      </div>
      <div className="pr-toolbar__row pr-output">
        <button type="button" className="btn btn--mini" onClick={() => void s.importMidi()} title="导入 .mid（也可以直接把文件拖进来）">
          导入 MIDI
        </button>
        <button type="button" className="btn btn--mini" onClick={() => void s.exportMidi()} title="导出成标准 MIDI 文件（别的软件也能打开）">
          导出 MIDI
        </button>
        <label className="pr-field" title="整首换音色库，缺少同号音色的轨道保留原音色">
          <span>音色库</span>
          <select
            value=""
            disabled={Boolean(s.busy)}
            onChange={(e) => {
              if (e.target.value) void s.remapBank(e.target.value)
            }}
          >
            <option value="">整首换成…</option>
            {banks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <span className="icv-gap" />
        {song.loop.on ? (
          <label className="pr-check" title="只把循环区渲成音频（首尾能无缝接上）">
            <input type="checkbox" checked={renderLoop} onChange={(e) => setRenderLoop(e.target.checked)} />
            只渲循环段
          </label>
        ) : null}
        <button type="button" className="btn btn--mini" disabled={Boolean(s.busy)} onClick={() => void s.renderToLibrary({ range: renderLoop && song.loop.on ? 'loop' : 'song' })} title="渲染成 wav，进「AI 音乐」曲库（能在播放器里听、保存为资产）">
          渲染进曲库
        </button>
        <button
          type="button"
          className="btn btn--mini btn--primary"
          disabled={Boolean(s.busy)}
          onClick={() => void s.renderToLibrary({ range: renderLoop && song.loop.on ? 'loop' : 'song', place: true })}
          title="渲染并放到时间线播放头处的配乐轨"
        >
          放到时间线
        </button>
        {!compact && chatButton}
      </div>
    </div>
  )
}

/** 输入过程中允许暂时为空、小数或音名，失焦时再整步提交。 */
function NoteField({ label, value, hint, commit }: {
  label: string; value: string | number; hint: string; commit: (raw: string) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const cancelled = useRef(false)
  return (
    <label title={hint}>
      {label}
      <input
        aria-label={label}
        value={draft ?? value}
        placeholder="混合"
        onFocus={(e) => { cancelled.current = false; e.target.select() }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (!cancelled.current && draft?.trim() && draft.trim() !== String(value)) commit(draft.trim())
          setDraft(null)
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Escape' || e.key === 'Enter') {
            cancelled.current = e.key === 'Escape'
            e.currentTarget.blur()
            e.currentTarget.closest<HTMLElement>('.pr')?.focus({ preventScroll: true })
          }
        }}
      />
    </label>
  )
}

function NoteInspector() {
  const s = usePianoRoll()
  const song = s.songs.find((x) => x.id === s.activeId) ?? s.songs[0]
  const track = song.tracks.find((t) => t.id === s.trackId)
  const selected = useMemo(() => {
    if (!s.selection.length || !track) return []
    const ids = new Set(s.selection)
    return track.notes.filter((n) => ids.has(n.id))
  }, [s.selection, track])
  const one = selected.length === 1 ? selected[0] : null
  const count = selected.length
  const common = (key: 'dur' | 'vel'): string | number =>
    selected.every((n) => n[key] === selected[0][key]) ? selected[0][key] : ''
  const change = (key: 'dur' | 'vel', raw: string): void => {
    const v = Number(raw)
    if (!Number.isFinite(v) || (key === 'vel' ? v < 1 || v > 127 : v < MIN_DUR || v > 256)) {
      usePianoRoll.setState({ message: key === 'vel' ? '力度范围为 1–127' : '时值范围为 1/64–256 拍，请输入小数' })
      return
    }
    if (count) s.setNoteValues({ [key]: v })
    usePianoRoll.setState(key === 'vel' ? { brushVel: Math.round(v) } : { brushDur: tidy(v) })
  }
  return (
    <div className="pr-inspector" key={song.id + ':' + s.trackId + ':' + (one?.id ?? count)}>
      <strong>{count ? `已选 ${count} 音` : '画笔默认'}</strong>
      {one && <>
        <NoteField label="音高" value={pitchName(one.pitch)} hint="输入音名（C4、F#3）或 MIDI 键号 0–127" commit={(raw) => {
          const pitch = parsePitch(raw)
          if (pitch === null) usePianoRoll.setState({ message: '请输入音名（如 C4）或 MIDI 键号 0–127' })
          else s.setNoteValues({ pitch })
        }} />
        <NoteField label="起拍" value={one.start} hint="从 0 拍开始，四分音符为 1 拍" commit={(raw) => s.setNoteValues({ start: Number(raw) })} />
      </>}
      <NoteField label="时值" value={count ? common('dur') : s.brushDur} hint="单位为拍，四分音符为 1，八分音符为 0.5" commit={(raw) => change('dur', raw)} />
      <NoteField label="力度" value={count ? common('vel') : s.brushVel} hint="1–127，可同时修改选中音符" commit={(raw) => change('vel', raw)} />
      {count ? <>
        <button type="button" className="btn btn--mini" onClick={s.splitSelection} title="在播放头处切开选中的音（S）">切分</button>
        <button type="button" className="btn btn--mini" onClick={s.duplicateSelection} title="在选区后复制一份（Ctrl+D）">复制选区</button>
        <button type="button" className="btn btn--mini" onClick={s.loopSelection} title="用选中音符的起止范围循环（L）">循环选区</button>
        <button type="button" className="btn btn--mini" onClick={() => s.setSelection([])}>取消选择</button>
      </> : <span>单击画音 · 右键擦除 · 选中音符可编辑或切分</span>}
      <span className="icv-gap" />
      <span>{song.loop.on ? `循环 ${tidy(song.loop.start)}–${tidy(song.loop.end)} 拍` : `全曲 ${(songBeats(song) * 60 / song.bpm).toFixed(1)} 秒`}</span>
    </div>
  )
}

export function PianoRollView() {
  const viewport = useRef<RollViewport>(null)
  const rewind = (): void => {
    const st = usePianoRoll.getState()
    const loop = activeSong().loop
    const beat = loop.on ? loop.start : 0
    st.stop()
    st.setCursor(beat)
    viewport.current?.locate(beat)
  }
  const panel = useRef<HTMLDivElement>(null)
  const wideChat = usePianoRoll((s) => s.chatOpen)
  const [compact, setCompact] = useState(false)
  const [smallChat, setSmallChat] = useState(false)
  const [smallTracks, setSmallTracks] = useState(true)
  // 停靠时先留出画音区域。独立记录窄栏开关，拖回宽窗口时沿用用户的并排偏好。
  useLayoutEffect(() => {
    const el = panel.current
    if (!el) return
    // 切页后的首帧先按实际宽度布局，避免等观察器回调时对话栏短暂挤占卷帘。
    const measure = (): void => setCompact(el.getBoundingClientRect().width <= 720)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const chatOpen = compact ? smallChat : wideChat
  const toggleChat = (): void => {
    if (compact) setSmallChat(!smallChat)
    else usePianoRoll.getState().setChatOpen(!wideChat)
  }
  const catalogOpen = usePianoRoll((s) => s.catalogOpen)
  const message = usePianoRoll((s) => s.message)
  const busy = usePianoRoll((s) => s.busy)
  const song = usePianoRoll((s) => s.songs.find((x) => x.id === s.activeId) ?? s.songs[0])
  const [dragOver, setDragOver] = useState(false)
  const setStatus = useEditor((s) => s.setStatus)

  // 音色库清单 + 这首曲子用到的库先加载好（轨道上的音色名、试听都要它）
  const banksKey = [...new Set(song.tracks.map((t) => parsePresetKey(t.instrument)?.bankId ?? 'builtin'))].join('|')
  useEffect(() => {
    let cancelled = false
    void (async () => {
      await ensureBankList()
      const store = useSoundFonts.getState()
      for (const id of banksKey.split('|')) {
        if (cancelled || !id || !store.banks.some((b) => b.id === id)) continue
        await store.load(id).catch(() => undefined)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [banksKey])

  // 离开这一页就停（页面不在了，停止按钮也看不见了）；「免费音色库」浮层也收起：
  // catalogOpen 在 store 里，不收的话关掉 AI 音乐窗口再打开，浮层会自己冒出来
  useEffect(
    () => () => {
      const st = usePianoRoll.getState()
      st.stop()
      st.setCatalogOpen(false)
    },
    []
  )

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>): void => {
    const target = e.target as HTMLElement
    const tag = target.tagName
    // 表单控件自己处理（App 的全局快捷键同样放行它们）；对话栏的输入框也在这里面
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return
    if (target.closest('.pr-chat')) return
    const st = usePianoRoll.getState()
    const ctrl = e.ctrlKey || e.metaKey
    const key = e.key.toLowerCase()
    const s = activeSong()
    const grid = snapBeats(st.snap, s) || 0.25
    let handled = true
    if (e.code === 'Space') { if (!e.repeat) st.toggle() }
    else if (ctrl && key === 'z') {
      if (e.shiftKey) st.redo()
      else st.undo()
    } else if (ctrl && key === 'y') st.redo()
    else if (ctrl && key === 'a') st.selectAll()
    else if (ctrl && key === 'c') st.copySelection(false)
    else if (ctrl && key === 'x') st.copySelection(true)
    else if (ctrl && key === 'v') st.paste()
    else if (ctrl && key === 'd') st.duplicateSelection()
    else if (!ctrl && (key === 'delete' || key === 'backspace')) st.deleteSelection()
    else if (!ctrl && key === 'arrowup') st.transposeSelection(e.shiftKey ? 12 : 1)
    else if (!ctrl && key === 'arrowdown') st.transposeSelection(e.shiftKey ? -12 : -1)
    else if (!ctrl && key === 'arrowleft') st.nudgeSelection(-(e.shiftKey ? beatsPerBar(s) : grid))
    else if (!ctrl && key === 'arrowright') st.nudgeSelection(e.shiftKey ? beatsPerBar(s) : grid)
    else if (!ctrl && key === 'q') st.quantizeSelection()
    else if (!ctrl && !e.altKey && key === 'f') viewport.current?.fit()
    else if (!ctrl && !e.altKey && key === 's') st.splitSelection()
    else if (!ctrl && !e.altKey && key === 'l') st.loopSelection()
    else if (!ctrl && (key === 'b' || key === 'p')) st.setTool('draw')
    else if (!ctrl && key === 'v') st.setTool('select')
    else if (key === 'escape') {
      if (st.catalogOpen) st.setCatalogOpen(false)
      else st.setSelection([])
    }
    else if (key === 'home') rewind()
    // 工程级快捷键（保存、打开、新建、导出）照常交给全局
    else if (ctrl && ['s', 'o', 'n', 'e'].includes(key)) handled = false
    // 其它单键吞掉：在卷帘里按个字母不该把时间线的工具切了
    else if (!ctrl && !e.altKey && key.length === 1) handled = true
    else handled = false
    if (handled) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  const hasFile = (e: DragEvent): boolean => [...e.dataTransfer.items].some((item) => item.kind === 'file')
  const onDrop = async (e: DragEvent<HTMLDivElement>): Promise<void> => {
    setDragOver(false)
    const file = [...e.dataTransfer.files].find((f) => /\.(mid|midi|kar|rmi)$/i.test(f.name))
    if (!file) return
    e.preventDefault()
    e.stopPropagation()
    if (file.size > MIDI_MAX_BYTES) {
      usePianoRoll.setState({ message: `「${file.name}」有 ${(file.size / 1024 / 1024).toFixed(1)}MB，不像是 MIDI` })
      return
    }
    usePianoRoll.getState().importMidiBytes(new Uint8Array(await file.arrayBuffer()), file.name.replace(/\.[^.]+$/, ''))
  }

  // 渲染完成等重要结果也同步到主状态栏（AI 音乐窗口可能是浮窗，用户在看别处）
  const lastMessage = useRef('')
  useEffect(() => {
    if (message && message !== lastMessage.current && /已渲染|渲染失败|导入|导出/.test(message)) setStatus(message)
    lastMessage.current = message
  }, [message, setStatus])

  return (
    <div
      ref={panel}
      className={`pr${dragOver ? ' is-drop' : ''}`}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onMouseDown={(e) => {
        // 点在页面的空白处（不是按钮 / 输入框）也把焦点收进来：空格播放的是卷帘，而不是背后的时间线
        const target = e.target as HTMLElement
        if (!target.closest('input,textarea,select,button,[tabindex="0"]')) e.currentTarget.focus({ preventScroll: true })
      }}
      onDragOver={(e) => {
        if (!hasFile(e)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
        setDragOver(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false)
      }}
      onDrop={(e) => void onDrop(e)}
    >
      <Toolbar
        fit={() => viewport.current?.fit()}
        rewind={rewind}
        chatOpen={chatOpen}
        toggleChat={toggleChat}
        compact={compact ? { tracks: smallTracks, toggleTracks: () => setSmallTracks(!smallTracks) } : undefined}
      />
      <div className="pr-body">
        {/*
          轨道列表 + 编辑区。「免费音色库」浮层挂在这一块里：原来挂在整页右上角，正好压住 AI 编曲对话栏的输入框 ——
          点下去落在浮层上，焦点掉到卷帘，打的字全被卷帘的单键快捷键吞掉，看起来就是「输入框打不了字」。
          放在这里，右边的对话栏永远不会被压住，窗口停靠得很窄时浮层也不会伸出左边。
        */}
        <div className="pr-work" style={compact && smallChat ? { display: 'none' } : undefined}>
          {(!compact || smallTracks) && <TrackList />}
          <div className="pr-main">
            <PianoRollEditor viewport={viewport} />
          </div>
          {catalogOpen ? (
            <div className="pr-catalog" onMouseDown={(e) => e.stopPropagation()}>
              <SoundFontCatalog
                onClose={() => usePianoRoll.getState().setCatalogOpen(false)}
                onInstalled={() => usePianoRoll.setState({ message: '下载好了：在轨道的音色菜单里切到这个音色库，或者用工具栏「音色库 → 整首换成…」' })}
              />
            </div>
          ) : null}
        </div>
        {chatOpen ? <PianoRollChat /> : null}
      </div>
      <NoteInspector />
      <div className="pr-status">
        <span role="status" title={busy || message} className={busy ? 'is-busy' : ''}>{busy || message || `${keyLabel(song.key)} · ${song.bpm} BPM · ${song.timeSig[0]}/${song.timeSig[1]} · ${songBars(song)} 小节 · ${song.tracks.length} 条轨道`}</span>
        <span className="icv-gap" />
        <em>空格 播放 · B 画笔 · V 选择 · 右键 删除 · Ctrl+拖 复制 · ↑↓ 移调 · Ctrl+滚轮 缩放 · 拖 .mid 进来导入</em>
      </div>
      {dragOver ? <div className="pr-drop">松手导入 MIDI</div> : null}
    </div>
  )
}
