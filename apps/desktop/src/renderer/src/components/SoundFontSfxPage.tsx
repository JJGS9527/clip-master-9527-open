import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { loadedFont, useSoundFonts, presetKey } from '../store/soundfontStore'
import { useSfx } from '../store/sfxStore'
import { playheadOf, useEditor } from '../store'
import { fileEntry, type CustomSfx } from '../lib/sfxCatalog'
import { placeSfx } from '../lib/sfxPlace'
import { writeSfxDrag } from '../lib/dnd'
import { setTimelineDragGhost } from '../lib/assetThumb'
import { uiFail } from '../lib/uiLog'
import { decodeAudioFile, drawBufferWaveform, playAudioBuffer, sfxAudioContext, stopPreview, unlockAudio } from '../lib/sfx/client'
import { encodeWav } from '../lib/sfx/engine'
import { hashString } from '../lib/sfx/rng'
import { SfPlayer, prewarmPreset, type VoiceHandle } from '../lib/music/sfSynth'
import { GM_DRUMS, gmFamily, type SfPreset, type SoundFont } from '../lib/music/soundfont'
import { CHORDS, CHORD_LABELS, SFX_RECIPES, keyName, recipeEvents, renderSoundFontNotes, renderVersionTag, type SfxRecipe } from '../lib/music/sfRender'
import { SoundFontCatalog } from './SoundFontCatalog'
import { ClapScore, SfxClapToggle, clapNote, clapOrdered, useClapSearch } from './SfxClapToggle'

const RECIPE_KEY = 'kb.sfsfx.recipe.v1'
const SF_COLOR = '#0ea5e9'

const DEFAULT_RECIPE: SfxRecipe = { mode: 'note', key: 60, vel: 100, length: 0.8, chord: 'major', step: 0.07, count: 12 }

function loadRecipe(): SfxRecipe {
  try {
    const raw = JSON.parse(localStorage.getItem(RECIPE_KEY) || 'null') as Partial<SfxRecipe> | null
    return raw ? { ...DEFAULT_RECIPE, ...raw } : DEFAULT_RECIPE
  } catch {
    return DEFAULT_RECIPE
  }
}

let livePlayer: SfPlayer | null = null
function player(): SfPlayer {
  const ctx = sfxAudioContext()
  if (!livePlayer || livePlayer.ctx !== ctx) livePlayer = new SfPlayer(ctx, ctx.destination, { reverb: 0.6, limiter: true })
  return livePlayer
}

/** 两个八度的小键盘：按下发声、松开放掉（和真键盘一样有释放段） */
function MiniKeyboard({ low, active, onDown, onUp }: { low: number; active: number; onDown: (key: number) => void; onUp: () => void }) {
  const whites: number[] = []
  for (let k = low; k < low + 25; k += 1) if (![1, 3, 6, 8, 10].includes(k % 12)) whites.push(k)
  const blackLeft = (key: number): number => {
    const whiteIndex = whites.findIndex((w) => w > key) - 1
    return ((whiteIndex + 1) / whites.length) * 100
  }
  return (
    <div className="sf-keys" onMouseLeave={onUp} onMouseUp={onUp}>
      {whites.map((key) => (
        <button
          key={key}
          type="button"
          className={`sf-key sf-key--white${key === active ? ' is-on' : ''}`}
          style={{ width: `${100 / whites.length}%` }}
          onMouseDown={() => onDown(key)}
          title={keyName(key)}
        >
          {key % 12 === 0 ? keyName(key) : ''}
        </button>
      ))}
      {Array.from({ length: 25 }, (_, i) => low + i)
        .filter((k) => [1, 3, 6, 8, 10].includes(k % 12))
        .map((key) => (
          <button
            key={key}
            type="button"
            className={`sf-key sf-key--black${key === active ? ' is-on' : ''}`}
            style={{ left: `calc(${blackLeft(key)}% - ${35 / whites.length}%)`, width: `${70 / whites.length}%` }}
            onMouseDown={() => onDown(key)}
            title={keyName(key)}
          />
        ))}
    </div>
  )
}

function SavedThumb({ item }: { item: CustomSfx }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let cancelled = false
    void decodeAudioFile(item.path).then((buffer) => {
      if (!cancelled && buffer && ref.current) drawBufferWaveform(ref.current, buffer, '#38bdf8')
    })
    return () => {
      cancelled = true
    }
  }, [item.path])
  return <canvas ref={ref} className="sf-saved__wave" width={220} height={56} />
}

/** 层级视图要显示的内容：只有字符串和数字 */
type PresetTreeModel = {
  name: string
  detail: string
  groups: Array<{ name: string; detail: string; samples: Array<{ name: string; detail: string }>; more: number }>
}

/**
 * 预设 → 乐器 → 采样的层级，先在这里算成纯文字。
 * 组件 props 里不放整个音色库对象：React 开发版会对变了的 props 做深比较，音色库里几千万个采样点会被逐个展开，
 * 切一次音色库卡几十秒（见 soundfont.ts hideBulkData）。
 */
function presetTreeModel(font: SoundFont, preset: SfPreset): PresetTreeModel {
  const groups: PresetTreeModel['groups'] = []
  for (const pz of preset.zones.slice(0, 16)) {
    const inst = font.instruments[pz.instrument]
    if (!inst) continue
    groups.push({
      name: inst.name || `#${inst.index}`,
      detail: `键 ${keyName(pz.keyLo)}–${keyName(pz.keyHi)} · ${inst.zones.length} 个区域`,
      samples: inst.zones.slice(0, 12).map((iz) => {
        const s = font.samples[iz.sample]
        const range = preset.bank === 128 && iz.keyLo === iz.keyHi ? `${GM_DRUMS[iz.keyLo] ?? keyName(iz.keyLo)} · ` : `${keyName(iz.keyLo)}–${keyName(iz.keyHi)} · `
        return {
          name: s?.name || `#${iz.sample}`,
          detail: `${range}根音 ${s ? keyName(s.originalPitch) : '-'} · ${s ? `${(s.rate / 1000).toFixed(1)}k` : ''}${s?.compressed ? ' · Ogg' : ''}`
        }
      }),
      more: Math.max(0, inst.zones.length - 12)
    })
  }
  return {
    name: preset.name || '(未命名)',
    detail: `bank ${preset.bank} · program ${preset.program}${preset.bank === 128 ? ' · 打击乐' : ` · ${gmFamily(preset.program)}`}`,
    groups
  }
}

/** 预设 → 乐器 → 采样的层级（SoundFont 2 规范里的三层结构） */
function PresetTree({ tree }: { tree: PresetTreeModel }) {
  return (
    <div className="sf-tree">
      <div className="sf-tree__row sf-tree__row--preset">
        预设 <b>{tree.name}</b>
        <em>{tree.detail}</em>
      </div>
      {tree.groups.map((group, i) => (
        <div key={i} className="sf-tree__group">
          <div className="sf-tree__row sf-tree__row--inst">
            乐器 <b>{group.name}</b>
            <em>{group.detail}</em>
          </div>
          {group.samples.map((sample, k) => (
            <div key={k} className="sf-tree__row sf-tree__row--sample">
              采样 <b>{sample.name}</b>
              <em>{sample.detail}</em>
            </div>
          ))}
          {group.more ? <div className="sf-tree__row sf-tree__more">…另有 {group.more} 个区域</div> : null}
        </div>
      ))}
    </div>
  )
}

/** 第二页「音色音效」：用 SoundFont 音色库（内置自研音色 / 免费可商用音色库 / 导入的 sf2、sf3）里的音色做音效 */
export function SoundFontSfxPage() {
  const banks = useSoundFonts((s) => s.banks)
  const refresh = useSoundFonts((s) => s.refresh)
  const importFiles = useSoundFonts((s) => s.importFiles)
  const hideBank = useSoundFonts((s) => s.hide)
  const loadBank = useSoundFonts((s) => s.load)
  const customItems = useSfx((s) => s.items)
  const addCustom = useSfx((s) => s.add)
  const removeCustom = useSfx((s) => s.remove)
  const volume = useSfx((s) => s.previewVolume)
  const setStatus = useEditor((s) => s.setStatus)
  const [bankId, setBankId] = useState<string>(() => localStorage.getItem('kb.sfsfx.bank.v1') || 'builtin')
  const [font, setFont] = useState<SoundFont | null>(null)
  const [presetIndex, setPresetIndex] = useState(0)
  const [query, setQuery] = useState('')
  const [recipe, setRecipeState] = useState<SfxRecipe>(loadRecipe)
  const [octave, setOctave] = useState(3)
  const [busy, setBusy] = useState('')
  const [reverb, setReverb] = useState(0.35)
  const [catalogOpen, setCatalogOpen] = useState(false)
  const held = useRef<VoiceHandle | null>(null)
  /** 每次按下 / 松开都加一：异步发声回来时对不上号，说明中途已经松键了 */
  const pressId = useRef(0)

  const setRecipe = (patch: Partial<SfxRecipe>): void =>
    setRecipeState((prev) => {
      const next = { ...prev, ...patch }
      localStorage.setItem(RECIPE_KEY, JSON.stringify(next))
      return next
    })

  useEffect(() => {
    void refresh()
  }, [refresh])

  const bank = banks.find((item) => item.id === bankId) ?? banks[0]

  useEffect(() => {
    if (!bank) return
    let cancelled = false
    localStorage.setItem('kb.sfsfx.bank.v1', bank.id)
    // 加载过的库直接换上：不先清空列表再等一轮，列表不闪、小键盘也没有空档
    const ready = loadedFont(bank.id)
    if (ready) {
      setFont(ready)
      setPresetIndex(0)
      return
    }
    setFont(null)
    loadBank(bank.id)
      .then((loaded) => {
        if (cancelled) return
        setFont(loaded)
        setPresetIndex(0)
      })
      .catch((error: unknown) => {
        if (!cancelled) setStatus(uiFail('soundfont', `音色库「${bank.name}」加载失败`, error))
      })
    return () => {
      cancelled = true
    }
    // 只在换库时重载；bank 对象的其它字段（进度）变化不该触发
  }, [bank?.id, loadBank, setStatus]) // eslint-disable-line react-hooks/exhaustive-deps

  const presets = useMemo(() => {
    if (!font) return []
    const q = query.trim().toLowerCase()
    return font.presets
      .map((p, index) => ({ p, index }))
      .filter(({ p }) => !q || p.name.toLowerCase().includes(q) || `${p.bank}:${p.program}`.includes(q) || (p.bank !== 128 && gmFamily(p.program).includes(q)))
  }, [font, query])

  const preset = font?.presets[presetIndex] ?? null
  const tree = useMemo(() => (font && preset ? presetTreeModel(font, preset) : null), [font, preset])
  const saved = useMemo(() => customItems.filter((item) => item.family === 'soundfont'), [customItems])
  // 「按声音」：搜索框有字时，下面「用音色做的音效」按听音模型（CLAP）的相似度排（没建索引的排在后面，不藏起来）
  const clapCandidates = useMemo(() => saved.map((item) => ({ path: item.path, name: item.name, description: item.prompt })), [saved])
  const clap = useClapSearch(query, clapCandidates)
  const savedShown = useMemo(
    () => (query.trim() ? clapOrdered(clap, saved, (item) => item.path, () => true) : null) ?? saved.map((item): { item: CustomSfx; cos?: number } => ({ item })),
    [clap, query, saved]
  )

  // 选中一个音色就把小键盘这两个八度的采样准备好（内置音色按需合成、sf3 要解 Ogg）：之后在小键盘上按不用等。
  // 换音色 / 换八度时撤掉上一次还没开始的预热，不让连着浏览的音色堵住当前这个
  useEffect(() => {
    if (!font || !preset) return
    const low = (octave + 1) * 12
    return prewarmPreset(font, preset, low, low + 24)
  }, [font, preset, octave])

  const noteDown = async (key: number): Promise<void> => {
    if (!font || !preset) return
    const press = ++pressId.current
    setRecipe({ key })
    await unlockAudio()
    held.current?.release(sfxAudioContext().currentTime)
    held.current = null
    const startAt = sfxAudioContext().currentTime + 0.005
    const handle = await player().noteOn(font, preset, key, recipe.vel, startAt, null, { gain: volume })
    if (press !== pressId.current) {
      // 松键比发声先到（内置音色第一次要合成、sf3 第一次要解码）：按「点一下」处理，
      // 从实际起音（等采样时往后挪过）留一小段再放掉，不会卡住长音
      const now = sfxAudioContext().currentTime
      handle.release(Math.max(now, handle.start + 0.18))
      return
    }
    held.current = handle
  }
  const noteUp = (): void => {
    pressId.current += 1
    held.current?.release(sfxAudioContext().currentTime)
    held.current = null
  }

  const renderRecipe = async (): Promise<{ l: Float32Array; r: Float32Array; duration: number }> => {
    if (!font || !preset) throw new Error('先选一个音色')
    return renderSoundFontNotes(font, preset, recipeEvents(recipe), { reverb })
  }

  const audition = async (): Promise<void> => {
    try {
      setBusy('渲染中…')
      await unlockAudio()
      const res = await renderRecipe()
      const ctx = sfxAudioContext()
      const buffer = ctx.createBuffer(2, res.l.length, 48000)
      buffer.copyToChannel(new Float32Array(res.l), 0)
      buffer.copyToChannel(new Float32Array(res.r), 1)
      playAudioBuffer(buffer, volume)
    } catch (error) {
      setStatus(uiFail('soundfont', '试听失败', error))
    } finally {
      setBusy('')
    }
  }

  const saveAsSfx = async (): Promise<void> => {
    if (!font || !preset || !bank) return
    try {
      setBusy('存为音效…')
      const res = await renderRecipe()
      const label = SFX_RECIPES.find((r) => r.id === recipe.mode)?.label ?? '音'
      const name = `${preset.name || '音色'} ${label}${recipe.mode === 'chord' || recipe.mode.startsWith('arp') ? `（${CHORD_LABELS[recipe.chord] ?? ''}）` : ''} ${keyName(recipe.key)}`
      // 文件名带发声链 / 内置音色库版本：引擎或音色改了不会复用旧声音
      const stem = `sf-${renderVersionTag()}-${hashString(JSON.stringify({ b: bank.id, p: `${preset.bank}:${preset.program}`, recipe, reverb })).toString(36)}`
      const written = await window.desktop.writeGeneratedAudio(stem, encodeWav(res.l, res.r, 48000))
      if (!written.ok) throw new Error(written.message)
      const credit = bank.license.attribution
      const entry = addCustom({
        name,
        path: written.path,
        durationSec: res.duration,
        // 要署名的音色库：署名跟着音效走（悬停提示里、AI 的 list_sfx 里都看得到）
        prompt: `${bank.name} · ${preset.name} · ${label} · ${keyName(recipe.key)} · 力度 ${recipe.vel}${credit ? ` · 发布时需署名：${credit}` : ''}`,
        negativePrompt: '',
        modelId: presetKey(bank.id, preset.bank, preset.program),
        family: 'soundfont',
        seed: 0,
        steps: 0,
        guidance: 0
      })
      setStatus(`已存为音效「${entry.name}」：可以拖到时间线，AI 也能用（list_sfx 分类 custom）${credit ? `。这个音色库要求署名，发布时在简介或片尾写上：${credit}` : ''}`)
    } catch (error) {
      setStatus(uiFail('soundfont', '存为音效失败', error))
    } finally {
      setBusy('')
    }
  }

  const placeSaved = async (item: CustomSfx): Promise<void> => {
    try {
      const result = await placeSfx(fileEntry(item), { startFrame: playheadOf(useEditor.getState()), volume })
      setStatus(result.message)
    } catch (error) {
      setStatus(uiFail('soundfont', `放入「${item.name}」失败`, error))
    }
  }

  const onDragSaved = (event: DragEvent<HTMLDivElement>, item: CustomSfx): void => {
    writeSfxDrag(event.dataTransfer, item.id)
    const thumb = event.currentTarget.querySelector('canvas')
    setTimelineDragGhost(event.dataTransfer, { thumb: thumb instanceof HTMLCanvasElement ? thumb : null, label: '音效', color: SF_COLOR })
  }

  const recipeInfo = SFX_RECIPES.find((r) => r.id === recipe.mode)
  const usesChord = recipe.mode === 'chord' || recipe.mode === 'arpUp' || recipe.mode === 'arpDown'
  const usesStep = recipe.mode.startsWith('arp') || recipe.mode.startsWith('gliss') || recipe.mode === 'roll'
  const usesCount = recipe.mode.startsWith('gliss') || recipe.mode === 'roll'

  return (
    <div className="asset-library sf-page">
      <div className="asset-header">
        <div className="asset-bar">
          <select className="sf-bank" value={bank?.id ?? ''} onChange={(event) => setBankId(event.target.value)} title="音色库">
            {banks.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
                {item.kind !== 'builtin' ? ` · ${item.kind}` : ''}
                {item.license.commercial ? '' : ' · 许可未知'}
                {item.license.attribution ? ' · 需署名' : ''}
                {item.status === 'loading' ? '（加载中）' : item.status === 'error' ? '（加载失败）' : ''}
              </option>
            ))}
          </select>
          <button type="button" className={`btn${catalogOpen ? ' is-on' : ''}`} onClick={() => setCatalogOpen((on) => !on)} title="下载免费、可商用的采样音色库（GM 全套、钢琴、吉他贝斯、打击乐、合成铺底和音效）">
            免费音色库
          </button>
          <button type="button" className="btn" onClick={() => void importFiles().then(setStatus)} title="选 sf2 / sf3 文件，复制进资产目录「音色库」（自己导入的请确认许可允许商用）">
            导入音色库
          </button>
          <button type="button" className="btn" onClick={() => void window.desktop.storageOpen('asset', 'soundfont')} title="打开资产目录「音色库」">
            文件夹
          </button>
          {bank && bank.kind !== 'builtin' ? (
            <button type="button" className="btn" onClick={() => hideBank(bank.id)} title="从列表里隐藏（文件还在资产目录里）">
              隐藏
            </button>
          ) : null}
        </div>
        <div className="asset-bar">
          <input className="asset-search" placeholder="搜索音色：piano、strings、drum、bank:program…" value={query} onChange={(event) => setQuery(event.target.value)} />
          <SfxClapToggle clap={clap} />
          <span
            className="asset-page-hint"
            title={[
              bank?.license.summary,
              bank?.license.attribution ? `发布作品时署名：${bank.license.attribution}` : '',
              font?.info.ICOP ? `音色库自己写的版权信息：${font.info.ICOP}` : ''
            ]
              .filter(Boolean)
              .join('\n')}
          >
            {bank ? <span className={`sf-license${bank.license.commercial ? ' sf-license--ok' : ' sf-license--warn'}`}>{bank.license.commercial ? `${bank.license.name} · 可商用` : bank.license.name}</span> : null}
            {bank?.license.attribution ? <span className="sf-license sf-license--warn">需署名</span> : null}
            {bank?.status === 'loading'
              ? '正在读取音色库…'
              : bank?.status === 'error'
                ? `⚠ ${bank.error ?? '加载失败'}`
                : font
                  ? `${font.presets.length} 个预设 · ${font.instruments.length} 个乐器 · ${font.samples.length} 个采样${bank?.kind === 'builtin' ? '（按需合成）' : ''}`
                  : ''}
          </span>
        </div>
      </div>
      {catalogOpen ? <SoundFontCatalog onClose={() => setCatalogOpen(false)} onInstalled={(id) => setBankId(id)} /> : null}
      <div className="sf-body">
        <div className="sf-presets" role="listbox" aria-label="音色预设">
          {presets.map(({ p, index }) => (
            <button
              key={index}
              type="button"
              className={`sf-preset${index === presetIndex ? ' is-on' : ''}`}
              onClick={() => setPresetIndex(index)}
              onDoubleClick={() => void audition()}
              title={`${p.name} · bank ${p.bank} · program ${p.program}`}
            >
              <em>
                {String(p.bank).padStart(3, '0')}:{String(p.program).padStart(3, '0')}
              </em>
              <span>{p.name || '(未命名)'}</span>
            </button>
          ))}
          {font && !presets.length ? <p className="asset-note">没有匹配的音色。</p> : null}
        </div>
        <div className="sf-detail">
          {font && preset ? (
            <>
              {tree ? <PresetTree tree={tree} /> : null}
              <div className="sf-keybar">
                <button type="button" className="btn btn--mini" onClick={() => setOctave((o) => Math.max(0, o - 1))} title="低一个八度">
                  ◀
                </button>
                <MiniKeyboard low={(octave + 1) * 12} active={recipe.key} onDown={(key) => void noteDown(key)} onUp={noteUp} />
                <button type="button" className="btn btn--mini" onClick={() => setOctave((o) => Math.min(8, o + 1))} title="高一个八度">
                  ▶
                </button>
              </div>
              <div className="sf-recipe">
                <label>
                  <span>手法</span>
                  <select value={recipe.mode} onChange={(event) => setRecipe({ mode: event.target.value as SfxRecipe['mode'] })}>
                    {SFX_RECIPES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label title="点上面的琴键也会改这里">
                  <span>根音</span>
                  <input type="range" min={12} max={108} value={recipe.key} onChange={(event) => setRecipe({ key: Number(event.target.value) })} />
                  <em>{keyName(recipe.key)}</em>
                </label>
                {usesChord ? (
                  <label>
                    <span>和弦</span>
                    <select value={recipe.chord} onChange={(event) => setRecipe({ chord: event.target.value })}>
                      {Object.keys(CHORDS).map((id) => (
                        <option key={id} value={id}>
                          {CHORD_LABELS[id]}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <label>
                  <span>力度</span>
                  <input type="range" min={1} max={127} value={recipe.vel} onChange={(event) => setRecipe({ vel: Number(event.target.value) })} />
                  <em>{recipe.vel}</em>
                </label>
                <label>
                  <span>音长</span>
                  <input type="range" min={0.05} max={6} step={0.05} value={recipe.length} onChange={(event) => setRecipe({ length: Number(event.target.value) })} />
                  <em>{recipe.length.toFixed(2)}s</em>
                </label>
                {usesStep ? (
                  <label>
                    <span>间隔</span>
                    <input type="range" min={0.015} max={0.5} step={0.005} value={recipe.step} onChange={(event) => setRecipe({ step: Number(event.target.value) })} />
                    <em>{Math.round(recipe.step * 1000)}ms</em>
                  </label>
                ) : null}
                {usesCount ? (
                  <label>
                    <span>音数</span>
                    <input type="range" min={3} max={48} step={1} value={recipe.count} onChange={(event) => setRecipe({ count: Number(event.target.value) })} />
                    <em>{recipe.count}</em>
                  </label>
                ) : null}
                <label>
                  <span>混响</span>
                  <input type="range" min={0} max={1} step={0.01} value={reverb} onChange={(event) => setReverb(Number(event.target.value))} />
                  <em>{Math.round(reverb * 100)}%</em>
                </label>
                <p className="sf-recipe__note">{recipeInfo?.note}</p>
                <div className="sf-recipe__actions">
                  <button type="button" className="btn btn--primary" disabled={Boolean(busy)} onClick={() => void audition()}>
                    ▶ 试听
                  </button>
                  <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => void saveAsSfx()}>
                    存为音效
                  </button>
                  {busy ? <em>{busy}</em> : null}
                </div>
              </div>
            </>
          ) : (
            <p className="asset-note">
              {bank?.status === 'loading'
                ? '加载中…'
                : '选一个音色库。内置音色（自研合成，可商用）一直都在；想要真实乐器的采样，点「免费音色库」下载，或者「导入音色库」用自己的 sf2 / sf3。'}
            </p>
          )}
          <div className="sf-saved">
            <div className="sf-saved__head">
              <b>用音色做的音效</b>
              <em>{saved.length} 条 · 单击试听 · 双击放到播放头 · 拖到时间线 · 右键删除{clap.active && saved.length ? ` · ${clapNote(clap)}` : ''}</em>
            </div>
            {saved.length ? (
              <div className="sf-saved__grid">
                {savedShown.map(({ item, cos }) => (
                  <div
                    key={item.id}
                    className="sf-saved__item"
                    draggable
                    title={`${item.name}\n${item.prompt}\n${item.durationSec.toFixed(2)}s`}
                    onDragStart={(event) => onDragSaved(event, item)}
                    onClick={() =>
                      void decodeAudioFile(item.path).then((buffer) => {
                        if (buffer) {
                          stopPreview()
                          playAudioBuffer(buffer, volume)
                        }
                      })
                    }
                    onDoubleClick={() => void placeSaved(item)}
                    onContextMenu={(event) => {
                      event.preventDefault()
                      removeCustom(item.id)
                      setStatus(`已移除「${item.name}」（磁盘上的 wav 还在）`)
                    }}
                  >
                    <SavedThumb item={item} />
                    <span>{item.name}</span>
                    <ClapScore cos={cos} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="asset-note">还没有。选好音色和手法，点「存为音效」。</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
