import { openProgramUpdates } from './ProgramUpdates'
import { Pig2dSetup } from './Pig2dSetup'
import { useEffect, useMemo, useState } from 'react'
import {
  PROJECT_EXT,
  TIMELINE_FPS_PRESETS,
  conformNote,
  getTimeline,
  measureFpsConform,
  normalizeFrameSize
} from '@kb/project-schema'
import { ASPECT_PRESETS, aspectKey } from '../lib/aspect'
import { ColorInput } from './ColorInput'
import { FontSection } from './FontSection'
import { MapDataSection } from './MapDataSection'
import { McpSection } from './McpSection'
import { PluginSection } from './PluginSection'
import { ShortcutEditor } from './ShortcutEditor'
import { StorageSection } from './StorageSection'
import { WebMediaSection } from './WebMediaSection'
import { AiMattingSettings } from './AiMattingSettings'
import { FavoritePreferenceSetting } from './FavoritePreferenceSetting'
import {
  EXTERNAL_FOOTAGE_TABS,
  EXTERNAL_MUSIC_TABS,
  EXTERNAL_SFX_TABS,
  ExternalAssetStatus,
  ExternalAssetUseField
} from './ExternalAssetSettings'
import {
  PROXY_HEIGHTS,
  PROXY_HEIGHT_LABEL,
  normalizeProxyHeight,
  type ProxyStats
} from '../../../shared/proxyMedia'
import { copyDiagnostics, desktopCall, uiAction, uiFail } from '../lib/uiLog'
import { useEditor } from '../store'
import {
  autosaveNow,
  dropAutosaveDraft,
  openProjectAtPath,
  refreshAutosaves,
  saveProject,
  saveProjectAs,
  useProjectFile
} from '../lib/projectFile'
import { AUTO_COVER_RATIOS, useSettings, type AiEditSettings, type BeatMethod } from '../store/settingsStore'
import { useT, UI_LANGUAGES } from '../lib/i18n'
import { CONCURRENCY_MAX, clampConcurrency } from '../../../shared/concurrent'
import { isThinkingChoice } from '../../../shared/thinking'
import {
  CAPABILITY_DEFS,
  capabilityOptions,
  choiceKey,
  parseChoiceKey,
  type CapabilityOption
} from '../../../shared/capabilities'
import { apiSettingsForPick } from '../lib/capabilityPick'
import { MG_MUSIC_STYLES } from '../../../shared/mgMusicStyles'
import { SFX_CHANNELS, SFX_CHANNEL_LABEL, isSfxChannel, sfxRoleLabel, type SfxChannel } from '../../../shared/sfxChannel'
import {
  channelError,
  channelFilesNow,
  channelFilesReady,
  channelMissingRoles,
  ensureChannelFiles,
  onSfxChannelChange
} from '../lib/sfxChannel'
import { clapStatusNow, onClapStatusChange, refreshClapStatus } from '../lib/sfxClap'
import {
  DEFAULT_MUSIC_CHANNEL,
  MUSIC_CHANNELS,
  MUSIC_CHANNEL_LABEL,
  MUSIC_CHANNEL_SHORT,
  isMusicChannel,
  musicStyleLabel,
  type MusicChannel
} from '../../../shared/musicChannel'
import { channelMusic } from '../lib/musicChannel'
import type { IceCubeStatus } from '../../../shared/iceCube'
import type { MetahumanSetupStatus } from '../../../shared/metahuman'
import { VISIBLE_EXPERIMENTAL_FEATURES, experimentalDefault } from '../lib/experimental'
import {
  ANALYSIS_MAX_FRAMES_RANGE,
  SENTENCE_GAP_FRAME_SEC,
  SHORT_CLIP_SEC,
  clampAnalysisMode,
  clampEverySec,
  clampFramesPer,
  clampSentenceFrames,
  intervalLabel
} from '../lib/frameSampling'
import { TALKING_AUTO_TRANSCRIBE_SEC } from '../lib/assetSampling'
import { MaximizeButton, useMaximized } from './MaximizeButton'
import { STORY_IMAGE_RANKING, labelOf, listImageModels } from '../lib/storyImageModel'

/** 分镜出图模型：自动（按实测优先级挑本机装了的）或钉死一个本机模型 */
/** 音效渠道下面那一行：这个渠道有多少个音效、缺哪几类（lib/sfxChannel.ts） */
function SfxChannelStatus({ channel }: { channel: SfxChannel }) {
  const [, setRev] = useState(0)
  useEffect(() => {
    const off = onSfxChannelChange(() => setRev((n) => n + 1))
    // 外部资产每次打开都重读：可能刚往「外部资产\音效」里补了文件
    void ensureChannelFiles(channel, channel === 'external').then(() => setRev((n) => n + 1))
    return off
  }, [channel])
  if (channel === 'builtin') return <p className="hint sfx-channel-status">自研引擎现场合成 370+ 条，另含我的音效和音色音效</p>
  if (!channelFilesReady(channel)) return <p className="hint sfx-channel-status">正在读取「{SFX_CHANNEL_LABEL[channel]}」…</p>
  const error = channelError(channel)
  const missing = channelMissingRoles(channel).map(sfxRoleLabel)
  return (
    <p className="hint sfx-channel-status">
      共 {channelFilesNow(channel).length} 个；{missing.length ? `缺：${missing.join('、')}` : '16 类都有'}
      {error ? `（${error}）` : ''}
    </p>
  )
}

/** 配乐渠道下面那一行：这个渠道里有多少首、各风格几首（lib/musicChannel.ts）；外部资产每次打开都重读 */
function MusicChannelStatus({ channel }: { channel: MusicChannel }) {
  const [state, setState] = useState<{ channel: MusicChannel; text: string } | null>(null)
  useEffect(() => {
    if (channel === 'ai') return
    let alive = true
    void channelMusic(channel).then((listing) => {
      if (!alive) return
      const styles = new Map<string, number>()
      for (const track of listing.tracks) for (const id of track.styles) styles.set(id, (styles.get(id) ?? 0) + 1)
      const top = [...styles.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, n]) => `${musicStyleLabel(id)} ${n}`)
      const text = listing.tracks.length
        ? `共 ${listing.tracks.length} 首${top.length ? `；${top.join('、')}` : ''}${channel === 'external' && !styles.size ? '（文件名里看不出风格，AI 会按名称挑）' : ''}`
        : channel === 'external'
          ? `外部资产「音乐」文件夹里还没有曲子${listing.dir ? `（${listing.dir}）` : ''}：AI 配乐时会提示没有曲子，不会换别的渠道`
          : `读不到无版权音乐${listing.error ? `（${listing.error}）` : ''}`
      setState({ channel, text: listing.error && listing.tracks.length ? `${text}（${listing.error}）` : text })
    })
    return () => {
      alive = false
    }
  }, [channel])
  if (channel === 'ai') return <p className="hint sfx-channel-status music-channel-status">现场编曲 / 生成，不用现成曲子</p>
  if (!state || state.channel !== channel) return <p className="hint sfx-channel-status music-channel-status">正在读取「{MUSIC_CHANNEL_LABEL[channel]}」…</p>
  return <p className="hint sfx-channel-status music-channel-status">{state.text}</p>
}

/** 音效渠道状态下面一行：听音模型（CLAP）装没装、已索引多少（lib/sfxClap.ts） */
function SfxClapStatus() {
  const [, setRev] = useState(0)
  useEffect(() => {
    const off = onClapStatusChange(() => setRev((n) => n + 1))
    void refreshClapStatus().then(() => setRev((n) => n + 1))
    return off
  }, [])
  const status = clapStatusNow()
  if (!status) return null
  return (
    <p className="hint sfx-clap-status">
      {status.clap.installed
        ? `听音模型：CLAP 已装（已索引 ${status.clap.indexed} 个）· AI 配音效会按声音挑`
        : '听音模型没装：AI 配音效按类别轮换，搜索只按文字（设置 → API 配置 → 听音模型）'}
    </p>
  )
}

function StoryImageModelField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [models, setModels] = useState<string[] | null>(null)
  useEffect(() => {
    let alive = true
    listImageModels()
      .then((list) => alive && setModels(list))
      .catch(() => alive && setModels([]))
    return () => {
      alive = false
    }
  }, [])
  const auto = models ? STORY_IMAGE_RANKING.find((c) => models.some((id) => c.test.test(id))) : undefined
  const autoId = auto && models ? models.find((id) => auto.test.test(id)) : undefined
  const list = models ?? []
  return (
    <>
      <label className="music-dialog__field">
        <span>本地模型</span>
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">自动{autoId ? `（现在会用 ${labelOf(autoId)}）` : models ? '（本机还没有出图模型）' : ''}</option>
          {list.map((id) => (
            <option key={id} value={id}>
              {labelOf(id) === id ? id : `${labelOf(id)} · ${id}`}
            </option>
          ))}
          {value && !list.includes(value) ? <option value={value}>{value}（本机找不到）</option> : null}
        </select>
      </label>
      <p className="hint">
        「骰子人生」这类按分镜批量出图的功能用它。自动 = 按 12GB 显卡上的实测排序挑本机装了的第一个：
        {STORY_IMAGE_RANKING.slice(0, 3)
          .map((c) => `${c.label}（每张${c.sec}秒，${c.commercial ? '可商用' : '许可不许商用'}）`)
          .join(' → ')}
        。模型在「API 配置 → Stable Diffusion.cpp」里下载。
      </p>
    </>
  )
}

/**
 * 数字输入：打字过程中不夹范围，失焦或回车才提交。
 *
 * 边打边夹的话「360」打到第一个字就被夹成下限 30，接着再打就成了 306、3060 ——
 * 范围由 store 的入口统一夹（见 settingsStore 的 sanitizeAi）。
 */
function CommitNumber({
  value,
  min,
  max,
  step,
  onCommit
}: {
  value: number
  min: number
  max: number
  step: number
  onCommit: (value: number) => void
}) {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => setDraft(String(value)), [value])
  const commit = (): void => {
    const next = Number(draft)
    if (!draft.trim() || !Number.isFinite(next)) {
      setDraft(String(value))
      return
    }
    // 本地也夹一次再回显：夹完和原值相同时 value 不变，不这样输入框会一直停在越界的数上
    const clamped = Math.min(max, Math.max(min, Math.round(next)))
    setDraft(String(clamped))
    onCommit(clamped)
  }
  return (
    <input
      type="number"
      min={min}
      max={max}
      step={step}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit()
      }}
    />
  )
}

const SECTIONS = [
  // id 保持 'timeline' 不动：它被持久化在 settings 里，改 id 会让老用户打开设置时白屏。
  // 文案走 i18n：labelKey 过 t() 取词（见 lib/i18n.ts），缺英文时自动回退中文
  { id: 'timeline', labelKey: 'section.timeline' },
  { id: 'save', labelKey: 'section.save' },
  { id: 'models', labelKey: 'section.models' },
  { id: 'ai', labelKey: 'section.ai' },
  // 外部 IDE 的 Agent 通过 MCP 操作软件剪辑（开关 / 端口 / 令牌 / 各家 IDE 的配置片段），见 McpSection.tsx
  { id: 'mcp', labelKey: 'section.mcp' },
  // 第三方插件：安装 / 开关 / 开发目录，见 PluginSection.tsx
  { id: 'plugins', labelKey: 'section.plugins' },
  { id: 'proxy', labelKey: 'section.proxy' },
  { id: 'storage', labelKey: 'section.storage' },
  { id: 'beat', labelKey: 'section.beat' },
  { id: 'font', labelKey: 'section.font' },
  // MG 地图场景的数据包（中国行政区划 / 历史疆域 / 高清卫星底图），见 MapDataSection.tsx
  { id: 'mapdata', labelKey: 'section.mapdata' },
  { id: 'shortcuts', labelKey: 'section.shortcuts' },
  // 所有实验功能的开关都在这一页（lib/experimental.ts 的清单）；关着时这些功能的入口一律灰掉
  { id: 'experimental', labelKey: 'section.experimental' },
  { id: 'diagnostics', labelKey: 'section.diagnostics' },
  { id: 'language', labelKey: 'section.language' }
]

/**
 * 设置 → 实验功能。
 *
 * 一项一个开关；默认值跟着程序形态走（开发版开、安装包 / 便携版关），拨过的记住，
 * 「恢复默认」把这一项交回默认。关掉的功能菜单栏上不显示，其他入口变灰、点不动。
 */
const ICE_CUBE_STATE_LABEL: Record<IceCubeStatus['addonState'], string> = {
  missing: '还没装进 Blender',
  broken: 'Blender 里那份不能用（缺口播工作台的代码）',
  current: '已安装（随软件的这一版）',
  outdated: '已安装，软件里带的更新',
  foreign: '已安装（另外装的那份）',
  linked: '已安装（目录联接，开发用）'
}

/** 方块人口播：插件装没装进 Blender、一键安装 / 重装（插件随软件带着，出片时也会自动装） */
function PodcastBallSetup() {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const choices = [['cast','打开五球模型'], ['glasses','独立眼镜'], ['stage','打开口技舞台'], ['performance','表情试演'], ['samples','口技采样'], ['addon','定位插件 ZIP']] as const
  return <div style={{ marginTop: 9 }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {choices.map(([action, title]) => <button key={action} type="button" className="btn" disabled={busy}
        onClick={() => {
          setBusy(true)
          void window.desktop.podcastBallsOpen(action).then(setNote)
            .catch((e: unknown) => setNote(e instanceof Error ? e.message : String(e))).finally(() => setBusy(false))
        }}>{title}</button>)}
    </div>
    <div style={{ marginTop: 6, fontSize: 12, overflowWrap: 'anywhere' }}>
      {busy ? '正在准备副本…' : note || '直接打开模型即可编辑。需要 Blender 侧栏时，在偏好设置的插件菜单中选「从磁盘安装」，选择 podcast_balls.zip。'}
    </div>
  </div>
}

function IceCubeSetup() {
  const [status, setStatus] = useState<IceCubeStatus | null>(null)
  const [busy, setBusy] = useState<'' | 'check' | 'install'>('check')
  const [note, setNote] = useState('')
  const check = (): void => {
    setBusy('check')
    void window.desktop
      .iceCubeStatus()
      .then(setStatus)
      .catch((error: unknown) => setNote(`检查失败：${error instanceof Error ? error.message : String(error)}`))
      .finally(() => setBusy(''))
  }
  useEffect(check, [])
  const install = (force: boolean): void => {
    uiAction('settings', '安装方块人插件', { force })
    setBusy('install')
    setNote('正在把插件装进 Blender（复制文件、后台启用，十几秒到一分钟）…')
    void window.desktop
      .iceCubeInstall(force)
      .then((r) => {
        setNote(r.message)
        return window.desktop.iceCubeStatus().then(setStatus)
      })
      .catch((error: unknown) => setNote(`安装失败：${error instanceof Error ? error.message : String(error)}`))
      .finally(() => setBusy(''))
  }
  const state = status?.addonState
  const needs = state === 'missing' || state === 'broken' || state === 'outdated'
  return (
    <div className="exp-row__extra">
      <p className="hint">
        {busy === 'check' && !status
          ? '正在检查 Blender 和插件…'
          : status
            ? `Blender：${status.blender ?? '没找到（先到 blender.org 下载安装 4.4 以上）'}　·　插件：${state ? ICE_CUBE_STATE_LABEL[state] : '—'}${status.addonVersion ? `（软件带的是 ${status.addonVersion}）` : ''}`
            : ''}
      </p>
      {status && !status.ok ? <p className="hint">{status.message}</p> : null}
      {note ? <p className="hint">{note}</p> : null}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="btn" disabled={busy !== '' || !status?.canInstall} title={status?.addonTarget ?? ''} onClick={() => install(!needs)}>
          {busy === 'install' ? '安装中…' : needs ? (state === 'outdated' ? '更新插件' : '一键安装插件') : '重新安装插件'}
        </button>
        <button type="button" className="btn" disabled={busy !== ''} onClick={check}>
          重新检查
        </button>
      </div>
    </div>
  )
}

/** MetaHuman 数字人主播：找到的虚幻引擎、插件装没装、一键安装（插件随软件带着，只有本体约 2 MB） */
function MetahumanSetup() {
  const [status, setStatus] = useState<MetahumanSetupStatus | null>(null)
  const [busy, setBusy] = useState<'' | 'check' | 'install' | 'pick'>('check')
  const [note, setNote] = useState('')
  const [live, setLive] = useState('')
  const check = (): void => {
    setBusy('check')
    void Promise.all([window.desktop.metahumanSetupStatus(), window.desktop.metahumanStatus().catch(() => null)])
      .then(([setup, conn]) => {
        setStatus(setup)
        setLive(conn?.ok ? `已连上 UE 本机接口${conn.project ? `（工程 ${conn.project}）` : ''}` : '还没连上 UE（打开 UE 工程，在「数字人演播室 → 出片」里勾选「开启本机接口」）')
      })
      .catch((error: unknown) => setNote(`检查失败：${error instanceof Error ? error.message : String(error)}`))
      .finally(() => setBusy(''))
  }
  useEffect(check, [])
  const install = (target: { kind: 'engine'; root: string } | { kind: 'project'; uproject: string }): void => {
    uiAction('settings', '安装数字人演播室插件', { 装到: target.kind })
    setBusy('install')
    setNote('正在把插件复制进去（装在 Program Files 下会弹管理员确认）…')
    void window.desktop
      .metahumanInstall(target)
      .then((r) => {
        setNote(r.message)
        return window.desktop.metahumanSetupStatus().then(setStatus)
      })
      .catch((error: unknown) => setNote(`安装失败：${error instanceof Error ? error.message : String(error)}`))
      .finally(() => setBusy(''))
  }
  const pickEngine = (): void => {
    setBusy('pick')
    void window.desktop
      .metahumanPickEngine()
      .then((r) => {
        if (r.message !== '没选') setNote(r.message)
        return window.desktop.metahumanSetupStatus().then(setStatus)
      })
      .finally(() => setBusy(''))
  }
  const pickProject = (): void => {
    setBusy('pick')
    void window.desktop.metahumanPickProject().then((r) => {
      if (r.ok && r.uproject) install({ kind: 'project', uproject: r.uproject })
      else setBusy('')
    })
  }
  const engines = status?.engines ?? []
  return (
    <div className="exp-row__extra">
      <p className="hint">
        {busy === 'check' && !status
          ? '正在找虚幻引擎和插件…'
          : status
            ? `随软件带的插件：${status.bundled ? `数字人演播室 ${status.bundledVersion}（给 UE ${status.bundledEngine} 编的）` : '没有'}${status.editorRunning ? '　·　UE 编辑器正在运行（装插件前先关掉）' : ''}`
            : ''}
      </p>
      {status?.message ? <p className="hint">{status.message}</p> : null}
      {engines.map((engine) => (
        <div key={engine.root} style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '4px 0' }}>
          <span className="hint" style={{ flex: 1 }} title={engine.root}>
            UE {engine.version || '?'}　{engine.root}　·
            {engine.installedVersion ? (engine.upToDate ? `已装 ${engine.installedVersion}（最新）` : `已装 ${engine.installedVersion}（不是这一版）`) : '没装插件'}
            {engine.compatible ? '' : '　·　版本不对，装不了'}
          </span>
          <button type="button" className="btn" disabled={busy !== '' || !status?.bundled || !engine.compatible} onClick={() => install({ kind: 'engine', root: engine.root })}>
            {busy === 'install' ? '安装中…' : engine.installedVersion ? (engine.upToDate ? '重新安装' : '更新插件') : '一键安装插件'}
          </button>
        </div>
      ))}
      {live ? <p className="hint">{live}</p> : null}
      {note ? <p className="hint">{note}</p> : null}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="btn" disabled={busy !== ''} onClick={pickEngine} title="引擎不是 Epic 启动器装的、没被找到时用">
          选择引擎目录…
        </button>
        <button type="button" className="btn" disabled={busy !== '' || !status?.bundled} onClick={pickProject} title="只装进这一个工程的 Plugins 目录，不用管理员权限">
          装到工程…
        </button>
        <button type="button" className="btn" disabled={busy !== ''} onClick={check}>
          重新检查
        </button>
      </div>
    </div>
  )
}
function ExperimentalSection() {
  const overrides = useSettings((state) => state.experimental)
  const setExperimental = useSettings((state) => state.setExperimental)
  const packaged = window.desktop?.isPackaged === true
  return (
    <>
      <h3 className="settings-title">实验功能</h3>
      <p className="hint">
        还在打磨的功能都放在这里，以后新的实验功能也在这一页开启。没开启时，菜单栏上不显示这些功能，
        其他地方的入口（视图菜单、右键菜单、属性面板）是灰的、点不动；
        已经做进工程里的内容（比如时间线上的 3D合成片段、放好的手绘动画）照常预览、照常导出，只是不能再进去编辑。
        实验功能可能有明显的问题，打开前先保存工程。
      </p>
      <p className="hint">
        {packaged
          ? '当前是正式版（安装包 / 便携版）：实验功能默认关闭，需要的话在下面打开。'
          : '当前是开发版（未打包运行）：实验功能默认开启（会改变 AI 执行方式的「水果助手」除外，要自己打开）。'}
      </p>
      <div className="exp-list">
        {VISIBLE_EXPERIMENTAL_FEATURES.map((feature) => {
          const override = overrides[feature.id]
          const fallback = experimentalDefault(feature.id)
          const on = typeof override === 'boolean' ? override : fallback
          return (
            <div key={feature.id} className={`exp-row${on ? ' is-on' : ''}`}>
              <div className="exp-row__head">
                <label className="exp-row__switch">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(event) => {
                      uiAction('settings', '拨实验功能', { 功能: feature.id, 开: event.target.checked })
                      setExperimental(feature.id, event.target.checked)
                    }}
                  />
                  <strong>{feature.label}</strong>
                  <span className="exp-badge">实验功能</span>
                </label>
                <span className="exp-row__state">
                  {typeof override === 'boolean'
                    ? on
                      ? '已开启'
                      : '已关闭'
                    : `默认${fallback ? '开启' : '关闭'}`}
                </span>
                {typeof override === 'boolean' ? (
                  <button
                    type="button"
                    className="btn"
                    title={`交回默认（这台机器上默认${fallback ? '开启' : '关闭'}）`}
                    onClick={() => setExperimental(feature.id, null)}
                  >
                    恢复默认
                  </button>
                ) : null}
              </div>
              <p className="hint">{feature.desc}</p>
              <p className="hint exp-row__entries">关闭时：{feature.entries}</p>
              {feature.id === 'greasePencil2d' && on ? <Pig2dSetup /> : null}
              {feature.id === 'podcastBalls' && on ? <PodcastBallSetup /> : null}
              {feature.id === 'iceCube' && on ? <IceCubeSetup /> : null}
              {feature.id === 'metahuman' && on ? <MetahumanSetup /> : null}
            </div>
          )
        })}
      </div>
    </>
  )
}

const METHODS: Array<{ value: BeatMethod; label: string; desc: string }> = [
  {
    value: 'ai',
    label: 'AI 节拍 · 每一拍（推荐）',
    desc:
      '本机 AI 模型 Beat This!（奥地利林茨大学 CPJKU，ISMIR 2024，MIT 许可可商用）直接从频谱里认出每一拍和每小节的第一拍，' +
      '流行、电子、说唱、古典都跟得住。模型随软件安装，在 CPU 上跑，一首 4 分钟的歌十秒上下，算过的有缓存；' +
      '灵敏度、最小间隔、BPM 对它不起作用。算不了时自动改用「波峰 + 节奏混合」。配乐适配和卡点技能的拍点也用它。'
  },
  {
    value: 'ai-bar',
    label: 'AI 强拍 · 每小节第一拍',
    desc: '同一个 AI 模型，只取每小节的第一拍（强拍），适合每小节切一次画面；拍号（每小节几拍）也是模型测的。'
  },
  {
    value: 'hybrid',
    label: '波峰 + 节奏混合',
    desc: '先用频谱通量估 BPM，再把等距节奏网格吸附到最近的波峰（类似 BTrack / Essentia 的思路）。AI 节拍算不了时用它。'
  },
  {
    value: 'flux',
    label: '频谱通量（Spectral Flux）',
    desc: 'librosa / aubio 最常用的起音检测，对大多数音乐表现均衡。'
  },
  {
    value: 'hfc',
    label: '高频内容（HFC）',
    desc: '给高频加权重，对鼓点、打击乐、踩镲尤其敏感（aubio 的 onset 方法之一）。'
  },
  { value: 'energy', label: '能量峰值', desc: '按音量包络取峰，最快，适合节奏明显、鼓点重的音频。' },
  { value: 'grid', label: '固定 BPM 网格', desc: '按 BPM 等距生成卡点，不做分析，适合电子乐或已知 BPM 的情况。' }
]

function fpsLabel(fps: number): string {
  return Number.isInteger(fps) ? String(fps) : fps.toFixed(3)
}

function sizeLabel(bytes: number): string {
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function timeLabel(iso: string): string {
  const at = Date.parse(iso)
  if (!Number.isFinite(at)) return '时间未知'
  return new Date(at).toLocaleString('zh-CN', { hour12: false })
}

/**
 * 保存 / 自动保存。
 *
 * 这一页要说清楚一件容易踩坑的事：自动保存**不会**覆盖用户的工程文件。
 * 「我只是开着没动，它把上次保存的好版本覆盖成误操作后的样子」这种事一旦发生就没救了，
 * 所以草稿一律落在应用数据目录，由用户显式恢复。
 */
function SaveSection() {
  const t = useT()
  const settings = useSettings((state) => state.project)
  const setProjectSettings = useSettings((state) => state.setProjectSettings)
  const filePath = useEditor((state) => state.projectFilePath)
  const setStatus = useEditor((state) => state.setStatus)
  const dirty = useProjectFile((state) => state.dirty)
  const savedAt = useProjectFile((state) => state.savedAt)
  const autosavedAt = useProjectFile((state) => state.autosavedAt)
  const autosaves = useProjectFile((state) => state.autosaves)

  useEffect(() => {
    void refreshAutosaves()
  }, [])

  return (
    <>
      <h3 className="settings-title">{t('section.save')}</h3>
      <p className="hint">
        <code>{PROJECT_EXT}</code> 工程保存时间线、片段参数和素材路径。换电脑时请一起复制工程目录和引用的原始素材。
        打开旧版工程后，首次保存会在原目录生成新文件，保留旧文件。
      </p>

      <h4 className="settings-subtitle">当前工程</h4>
      <p className="hint">
        文件：{filePath ? <code>{filePath}</code> : '还没有保存位置（第一次 Ctrl+S 会让你选）'}
        <br />
        状态：{dirty ? '有未保存的修改' : '已保存'}
        {savedAt ? ` · 最近保存 ${new Date(savedAt).toLocaleTimeString('zh-CN', { hour12: false })}` : ''}
        {autosavedAt
          ? ` · 最近自动保存草稿 ${new Date(autosavedAt).toLocaleTimeString('zh-CN', { hour12: false })}`
          : ''}
      </p>
      <div className="settings-row">
        <button type="button" className="btn" onClick={() => void saveProject()}>
          保存（Ctrl+S）
        </button>
        <button type="button" className="btn" onClick={() => void saveProjectAs()}>
          另存为（Ctrl+Shift+S）
        </button>
      </div>

      <h4 className="settings-subtitle">自动保存</h4>
      <label className="settings-check">
        <input
          type="checkbox"
          checked={settings.autosaveEnabled}
          onChange={(event) => setProjectSettings({ autosaveEnabled: event.target.checked })}
        />
        <span>定时写自动保存草稿</span>
      </label>
      <p className="hint">
        草稿写到应用数据目录（<code>autosave</code> 子目录），**不会覆盖你的工程文件**。
        只有真的有未保存修改时才写盘；每个工程保留最近 3 份。崩溃或断电之后在「文件 → 开始页」里恢复。
      </p>
      <label className="music-dialog__field">
        <span>间隔（分钟）</span>
        <input
          type="number"
          min={1}
          max={60}
          step={1}
          value={settings.autosaveMinutes}
          disabled={!settings.autosaveEnabled}
          onChange={(event) => setProjectSettings({ autosaveMinutes: Number(event.target.value) })}
        />
      </label>
      <div className="settings-row">
        <button
          type="button"
          className="btn"
          onClick={() => {
            void autosaveNow(true).then((ok) => {
              setStatus(ok ? '已写入自动保存草稿' : '自动保存失败，详情见日志')
              void refreshAutosaves()
            })
          }}
        >
          立即写一份草稿
        </button>
      </div>

      <h4 className="settings-subtitle">已有草稿（{autosaves.length}）</h4>
      {autosaves.length === 0 ? (
        <p className="hint">还没有草稿。</p>
      ) : (
        <div className="settings-list">
          {autosaves.slice(0, 8).map((item) => (
            <div key={item.path} className="settings-list__row">
              <div className="settings-list__main">
                <strong>{item.name}</strong>
                <span className="hint">
                  {timeLabel(item.savedAt)} · {sizeLabel(item.sizeBytes)}
                  {item.stats ? ` · ${item.stats.clips} 个片段` : ''}
                  {item.originPath ? ` · 原文件 ${item.originPath}` : ' · 没有对应的工程文件'}
                </span>
              </div>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  void openProjectAtPath(item.path, { asDraft: true }).then((ok) => {
                    if (ok) useSettings.getState().setOpen(false)
                  })
                }}
              >
                恢复
              </button>
              <button type="button" className="btn" onClick={() => void dropAutosaveDraft(item.path)}>
                删除
              </button>
            </div>
          ))}
        </div>
      )}

      <h4 className="settings-subtitle">启动</h4>
      <label className="settings-check">
        <input
          type="checkbox"
          checked={settings.showStartupDialog}
          onChange={(event) => setProjectSettings({ showStartupDialog: event.target.checked })}
        />
        <span>启动时显示开始页（新建工程 / 最近项目）</span>
      </label>
      <p className="hint">关掉之后启动直接进空工程，开始页仍可从「文件 → 开始页」打开。</p>
    </>
  )
}

/**
 * 模型与工具：每项能力用哪个厂商 / 哪个模型。
 *
 * ## 为什么需要这一页
 *
 * 改造前每个 AI 工具自己决定用什么：`generate_voiceover` 写死默认本地引擎、
 * `generate_music` 把 modelId 原样透传、`detect_scenes` 又自己跑一套挑选。
 * 三处互不相干，也都不看「这个模型到底装了没」。
 *
 * 用户遇到的就是这个：本机**一个本地 TTS 模型都没装**，而 MiMo 的云 TTS 是配好的，
 * 可每次配音都往本地撞，报「模型目录里没有找到」。程序手里有能用的路，没人去选。
 *
 * 这一页把选择权交出来，而且**只列真的能用的** —— 本地看模型文件在不在，
 * 云端看密钥填没填。不可用的也列出来但标出原因，因为「只列可用的」会让用户
 * 以为软件不支持某个厂商，而真相往往只是密钥没填。
 *
 * 选了之后 AI 工具走同一套解析（`shared/capabilities.ts`），所以这里改完
 * 对话窗口那边立刻生效，不需要每次在 prompt 里交代用哪个模型。
 */
function ModelsSection() {
  const t = useT()
  const prefs = useSettings((state) => state.modelPrefs)
  const setModelPref = useSettings((state) => state.setModelPref)
  const resetModelPrefs = useSettings((state) => state.resetModelPrefs)
  const [options, setOptions] = useState<Record<string, CapabilityOption[]>>({})
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let alive = true
    setLoading(true)
    void (async () => {
      /**
       * 强制重读一次厂商配置：`pickCapability` 那边有 2 秒缓存，而用户打开这一页
       * 往往就是刚在 API 配置里改完密钥 / 刚下载完模型，缓存会让他看到旧状态。
       */
      const settings = await apiSettingsForPick(true)
      if (!alive) return
      const next: Record<string, CapabilityOption[]> = {}
      for (const def of CAPABILITY_DEFS) next[def.id] = capabilityOptions(def.id, settings)
      setOptions(next)
      setLoading(false)
    })()
    return () => {
      alive = false
    }
  }, [reloadKey])

  return (
    <>
      <h3 className="settings-title">{t('section.models')}</h3>
      <p className="hint">
        每项能力用哪个模型。<b>留「自动」就够用</b> —— 程序会挑一个本机可用的（本地优先，本地没有就用配好的云厂商）。
        钉死某一个的场合：有多个能用、想固定花哪家的钱、或者某个模型效果明显更好。
        这里的选择<b>对 AI 对话窗口同样生效</b>：AI 调配音/配乐/出图时走的是同一套解析，不用每次在对话里交代。
      </p>
      <div className="settings-row">
        <button type="button" className="btn" onClick={() => setReloadKey((key) => key + 1)}>
          重新检测
        </button>
        <button type="button" className="btn" onClick={resetModelPrefs}>
          全部恢复自动
        </button>
        {loading ? <span className="hint">正在检测本机模型与厂商配置…</span> : null}
      </div>

      {CAPABILITY_DEFS.map((def) => {
        const list = options[def.id] ?? []
        const usable = list.filter((item) => item.ready)
        const saved = prefs[def.id]
        const current = choiceKey(saved.providerId, saved.modelId)
        /**
         * 钉死的那个已经不可用了要明说。
         *
         * 静默退回自动的话，用户会以为设置还在生效 —— 而实际用的是别的模型，
         * 「我明明选了 A，出来的是 B」就是这么来的。
         */
        const stale = Boolean(current) && !usable.some((item) => item.key === current)
        const auto = usable[0]
        return (
          <div key={def.id} className="settings-cap">
            <h4 className="settings-subtitle">{def.label}</h4>
            <p className="hint">{def.purpose}</p>
            <label className="music-dialog__field">
              <span>用哪个</span>
              <select
                value={stale ? '' : current}
                onChange={(event) => setModelPref(def.id, parseChoiceKey(event.target.value))}
              >
                <option value="">
                  {auto
                    ? `自动（现在会用 ${auto.local ? '本地' : auto.providerName} · ${auto.label}）`
                    : '自动（现在没有可用的）'}
                </option>
                {list.map((item) => (
                  <option key={item.key} value={item.key} disabled={!item.ready}>
                    {item.local ? '本地' : item.providerName} · {item.label}
                    {item.ready ? '' : `（${item.note || '不可用'}）`}
                  </option>
                ))}
              </select>
            </label>
            {stale ? (
              <p className="hint hint--warn">
                ⚠ 之前钉的「{saved.providerId}/{saved.modelId}」现在不可用了（模型被删了，或密钥没了），
                已临时退回自动。重新选一个，或让它保持自动。
              </p>
            ) : null}
            {!usable.length ? (
              <p className="hint hint--warn">
                ⚠ 这项能力现在一个可用的都没有。
                {list.length
                  ? '上面列出的候选都还差东西：本地的要用「API 配置」里的下载按钮装，云端的要填密钥。'
                  : '连候选都没有 —— 可能是这台机器的厂商配置整个空着。'}
              </p>
            ) : null}
          </div>
        )
      })}
    </>
  )
}

/**
 * 诊断 / 日志。
 *
 * 这一页把原来挂在**预览窗口底部**的那排调试按钮收了过来。
 * 放在预览窗口里有两个问题：平时剪片它压在画面下沿挡视野，而且展开状态下
 * 每 200ms 触发一次重渲染。挪到设置里之后，需要时再开。
 *
 * 日志本身不受开关影响 —— 一直在写文件，下面两个按钮任何时候都能用。
 */
function DiagnosticsSection() {
  const t = useT()
  const settings = useSettings((state) => state.project)
  const setProjectSettings = useSettings((state) => state.setProjectSettings)
  const [copied, setCopied] = useState('')

  const copy = async (): Promise<void> => {
    setCopied('正在汇总…')
    const ok = await copyDiagnostics(400)
    setCopied(ok ? '已复制到剪贴板' : '剪贴板不可用，已输出到控制台')
    window.setTimeout(() => setCopied(''), 4000)
  }

  return (
    <>
      <h3 className="settings-title">{t('section.diagnostics')}</h3>
      <p className="hint">
        出问题时用这一页取证：预览卡顿、素材解码失败、转场取帧不对、导出报错，都会在日志里留下原因。
      </p>

      <h4 className="settings-subtitle">预览日志面板</h4>
      <label className="settings-check">
        <input
          type="checkbox"
          checked={settings.showPreviewHud}
          onChange={(event) => setProjectSettings({ showPreviewHud: event.target.checked })}
        />
        <span>在预览窗口里显示诊断日志面板</span>
      </label>
      <p className="hint">
        默认关闭。它压在预览画面下沿，展开时每 200ms 刷一次，平时剪片用不上。
        关掉**不影响日志记录** —— 日志一直在写文件，下面两个按钮随时可用。
      </p>

      <h4 className="settings-subtitle">取证</h4>
      <div className="settings-row">
        <button type="button" className="btn" onClick={() => void copy()}>
          复制诊断报告
        </button>
        <button type="button" className="btn" onClick={() => void window.desktop.openLogFolder()}>
          打开日志文件夹
        </button>
        {copied ? <span className="hint">{copied}</span> : null}
      </div>
      <p className="hint">
        「复制诊断报告」会把硬件信息、最近的错误、耗时排行和最后 400 条日志汇总到剪贴板，反馈问题时直接粘贴。
      </p>
    </>
  )
}

/**
 * 时间线 / 帧率。
 *
 * 这一页有一个不可撤销的动作：改当前工程的帧率。工程里所有时间都是整数帧号，
 * 改帧率要把每个帧号按比例重算，所以必须先把影响面摊开给用户看再确认。
 */
function TimelineSection() {
  const t = useT()
  const timeline = useSettings((state) => state.timeline)
  const setTimeline = useSettings((state) => state.setTimeline)
  const project = useEditor((state) => state.project)
  const setProjectFps = useEditor((state) => state.setProjectFps)
  const setProjectAspect = useEditor((state) => state.setProjectAspect)
  const setProjectName = useEditor((state) => state.setProjectName)
  const setStatus = useEditor((state) => state.setStatus)
  /** 待确认的帧率变更（null = 没有待确认的） */
  const [pending, setPending] = useState<number | null>(null)
  /** 工程名编辑缓冲：直接绑 project.name 的话每敲一个字都会写一次工程 */
  const [nameDraft, setNameDraft] = useState(project.name)
  /** 自定义画幅的输入缓冲，失焦或回车才提交 */
  const [customW, setCustomW] = useState(String(project.width))
  const [customH, setCustomH] = useState(String(project.height))

  // 工程换了（新建/打开）要把三个缓冲同步回来
  useEffect(() => {
    setNameDraft(project.name)
    setCustomW(String(project.width))
    setCustomH(String(project.height))
  }, [project.name, project.width, project.height])

  const commitName = (): void => {
    if (nameDraft.trim() && nameDraft.trim() !== project.name) setProjectName(nameDraft)
    else setNameDraft(project.name)
  }
  const commitCustomSize = (): void => {
    const w = normalizeFrameSize(Number(customW), project.width)
    const h = normalizeFrameSize(Number(customH), project.height)
    setCustomW(String(w))
    setCustomH(String(h))
    if (w !== project.width || h !== project.height) setProjectAspect(w, h)
  }

  const currentFps = project.fps
  const currentAspectKey = aspectKey(project.width, project.height)
  const matchedPreset = ASPECT_PRESETS.find((item) => aspectKey(item.width, item.height) === currentAspectKey)
  const ratio = project.height > 0 ? project.width / project.height : 1
  const orientation = ratio > 1.02 ? '横屏' : ratio < 0.98 ? '竖屏' : '方形'
  // 只在有待确认变更时才算影响面，平时不必每次渲染都遍历整个工程
  const impact = useMemo(
    () => (pending === null ? null : measureFpsConform(project, pending)),
    [pending, project]
  )
  const timelineClips = getTimeline(project).clips.length
  const videoAssets = project.assets.filter((asset) => asset.kind === 'video')
  const mismatched = videoAssets.filter(
    (asset) => asset.nativeFps && Math.abs(asset.nativeFps - currentFps) > 0.5
  )

  return (
    <>
      <h3 className="settings-title">{t('section.timeline')}</h3>
      <p className="hint">
        画幅和帧率是工程的两个基准：画幅决定成品的尺寸与构图，帧率决定工程里所有时间的刻度。
        导出弹窗里的「跟工程」就是读这两个值。
      </p>

      <h4 className="settings-subtitle">当前工程</h4>
      <label className="music-dialog__field">
        <span>工程名</span>
        <input
          type="text"
          value={nameDraft}
          placeholder="未命名工程"
          onChange={(event) => setNameDraft(event.target.value)}
          onBlur={commitName}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commitName()
            if (event.key === 'Escape') setNameDraft(project.name)
          }}
        />
      </label>
      <p className="hint">保存工程时会用它作为默认文件名；批量导出多条时间线时，文件夹里按时间线名命名。</p>

      <label className="music-dialog__field">
        <span>画幅</span>
        <select
          value={matchedPreset ? currentAspectKey : 'custom'}
          onChange={(event) => {
            if (event.target.value === 'custom') return
            const preset = ASPECT_PRESETS.find((item) => aspectKey(item.width, item.height) === event.target.value)
            if (preset) setProjectAspect(preset.width, preset.height)
          }}
        >
          {ASPECT_PRESETS.map((item) => (
            <option key={item.id} value={aspectKey(item.width, item.height)}>
              {item.label} · {item.width}×{item.height}
            </option>
          ))}
          <option value="custom">自定义…</option>
        </select>
      </label>
      <div className="story-grid">
        <label className="music-dialog__field">
          <span>宽</span>
          <input
            type="number"
            min={128}
            max={7680}
            step={2}
            value={customW}
            onChange={(event) => setCustomW(event.target.value)}
            onBlur={commitCustomSize}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitCustomSize()
            }}
          />
        </label>
        <label className="music-dialog__field">
          <span>高</span>
          <input
            type="number"
            min={128}
            max={7680}
            step={2}
            value={customH}
            onChange={(event) => setCustomH(event.target.value)}
            onBlur={commitCustomSize}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitCustomSize()
            }}
          />
        </label>
      </div>
      <p className="hint">
        当前 {project.width}×{project.height}（{orientation}，{ratio.toFixed(3)}:1）
        {matchedPreset ? `，匹配预设 ${matchedPreset.label}` : '，自定义尺寸'}。
        宽高会被收敛成 <b>偶数</b>——导出用 yuv420p，奇数尺寸 FFmpeg 会直接拒绝。
        <br />
        改画幅<b>不重算任何帧号</b>，改回去就还原，所以是安全可逆的。但它会改变取景：
        动效、贴纸、效果的位置是按画面比例存的，换了画幅之后它们相对内容的位置会变，
        建议改完抓几帧看一眼有没有挡脸或出画。
      </p>

      <label className="music-dialog__field">
        <span>时间线帧率</span>
        <select
          value={String(currentFps)}
          onChange={(event) => {
            const next = Number(event.target.value)
            if (!Number.isFinite(next) || Math.abs(next - currentFps) < 1e-9) return
            setPending(next)
          }}
        >
          {TIMELINE_FPS_PRESETS.some((item) => Math.abs(item.value - currentFps) < 1e-9) ? null : (
            <option value={String(currentFps)}>{fpsLabel(currentFps)}（当前，非预设）</option>
          )}
          {TIMELINE_FPS_PRESETS.map((item) => (
            <option key={item.value} value={String(item.value)}>
              {item.label}
              {item.note ? ` · ${item.note}` : ''}
            </option>
          ))}
        </select>
      </label>
      <p className="hint">
        当前工程 {fpsLabel(currentFps)}fps，{project.timelines.length} 条时间线、当前时间线 {timelineClips} 个片段。
        改帧率会重算工程里全部帧号（片段位置、字幕、关键帧、卡点、淡入淡出），**不可撤销**，所以会先让你确认。
      </p>

      {impact && pending !== null ? (
        <div className="fps-confirm">
          <strong>
            确认把时间线帧率从 {fpsLabel(impact.fromFps)} 改成 {fpsLabel(impact.toFps)}？
          </strong>
          <ul>
            <li>
              重算 <b>{impact.clips}</b> 个片段（其中字幕 {impact.subtitleClips} 条）、
              <b>{impact.timelines}</b> 条时间线
            </li>
            <li>
              重算 <b>{impact.keyframes}</b> 个参数关键帧、<b>{impact.volumeKeyframes}</b> 个音量关键帧、
              <b>{impact.markers}</b> 个卡点、<b>{impact.fades}</b> 处淡入淡出
            </li>
            <li>
              重算 <b>{impact.assets}</b> 个素材的帧长度（按秒重算，不累积舍入误差）
            </li>
            {impact.rounded > 0 ? (
              <li className="is-warn">
                有 <b>{impact.rounded}</b> 个位置除不尽，会四舍五入到最近的整帧（单点最多偏半帧）。
                相邻片段不会因此裂缝——首尾用同一套取整规则。
              </li>
            ) : (
              <li>所有位置都能整除，不会产生取整偏移。</li>
            )}
            {impact.willDropFrames.length ? (
              <li>
                <b>{impact.willDropFrames.length}</b> 个素材原生帧率更高，预览与导出会丢帧（正常）：
                {impact.willDropFrames
                  .slice(0, 3)
                  .map((item) => ` ${item.name}（${fpsLabel(item.nativeFps)}）`)
                  .join('、')}
                {impact.willDropFrames.length > 3 ? ' …' : ''}
              </li>
            ) : null}
            {impact.willDuplicateFrames.length ? (
              <li>
                <b>{impact.willDuplicateFrames.length}</b> 个素材原生帧率更低，预览与导出会重复帧（正常）：
                {impact.willDuplicateFrames
                  .slice(0, 3)
                  .map((item) => ` ${item.name}（${fpsLabel(item.nativeFps)}）`)
                  .join('、')}
                {impact.willDuplicateFrames.length > 3 ? ' …' : ''}
              </li>
            ) : null}
          </ul>
          <p className="hint">建议先保存一份工程再改。改完检查一下字幕和关键帧是否还对得上。</p>
          <div className="settings-row">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                uiAction('settings', '用户确认改时间线帧率', {
                  从: impact.fromFps,
                  到: impact.toFps,
                  片段: impact.clips,
                  关键帧: impact.keyframes
                })
                const result = setProjectFps(pending)
                setStatus(result.message)
                setPending(null)
              }}
            >
              确认重算
            </button>
            <button type="button" className="btn" onClick={() => setPending(null)}>
              取消
            </button>
          </div>
        </div>
      ) : null}

      <h4 className="settings-subtitle">新建工程</h4>
      <div className="story-grid">
        <label className="music-dialog__field">
          <span>默认帧率</span>
          <select
            value={String(timeline.defaultFps)}
            onChange={(event) => setTimeline({ defaultFps: Number(event.target.value) })}
          >
            {TIMELINE_FPS_PRESETS.map((item) => (
              <option key={item.value} value={String(item.value)}>
                {item.label}
                {item.note ? ` · ${item.note}` : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="music-dialog__field">
          <span>默认画幅</span>
          <select
            value={aspectKey(timeline.defaultWidth, timeline.defaultHeight)}
            onChange={(event) => {
              const preset = ASPECT_PRESETS.find((item) => aspectKey(item.width, item.height) === event.target.value)
              if (preset) setTimeline({ defaultWidth: preset.width, defaultHeight: preset.height })
            }}
          >
            {ASPECT_PRESETS.some(
              (item) => aspectKey(item.width, item.height) === aspectKey(timeline.defaultWidth, timeline.defaultHeight)
            ) ? null : (
              <option value={aspectKey(timeline.defaultWidth, timeline.defaultHeight)}>
                {timeline.defaultWidth}×{timeline.defaultHeight}（当前，非预设）
              </option>
            )}
            {ASPECT_PRESETS.map((item) => (
              <option key={item.id} value={aspectKey(item.width, item.height)}>
                {item.label} · {item.width}×{item.height}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="hint">
        只影响以后新建的工程，不动当前工程。默认给竖屏 1080×1920 —— 这是个口播工具，
        主战场是竖屏短视频；以前这里写死横屏 1920×1080，做竖屏的人每次新建都要手改一次。
      </p>
      <div className="settings-row">
        <button
          type="button"
          className="btn"
          disabled={
            timeline.defaultWidth === project.width &&
            timeline.defaultHeight === project.height &&
            Math.abs(timeline.defaultFps - currentFps) < 1e-9
          }
          onClick={() => {
            // 画幅可以直接套；帧率走确认流程（要重算所有帧号）
            if (timeline.defaultWidth !== project.width || timeline.defaultHeight !== project.height) {
              setProjectAspect(timeline.defaultWidth, timeline.defaultHeight)
            }
            if (Math.abs(timeline.defaultFps - currentFps) > 1e-9) setPending(timeline.defaultFps)
          }}
        >
          把默认值应用到当前工程
        </button>
      </div>

      <h4 className="settings-subtitle">素材处理</h4>
      <label className="settings-check">
        <input
          type="checkbox"
          checked={timeline.proxyConformFps}
          onChange={(event) => setTimeline({ proxyConformFps: event.target.checked })}
        />
        <span>生成代理时把帧率也转成时间线帧率</span>
      </label>
      <p className="hint">
        默认关。预览本来就按时间取帧（天然丢帧/补帧），关着也是对的。打开的好处是代理的帧栅格和时间线对齐，
        seek 落点更准、快进更稳；代价是代理转码稍慢。改了这个开关，当前工程的代理会在后台按新口径重新生成，转完自动换用。
      </p>
      <label className="settings-check">
        <input
          type="checkbox"
          checked={timeline.showConformHints}
          onChange={(event) => setTimeline({ showConformHints: event.target.checked })}
        />
        <span>在素材上显示帧率差异提示</span>
      </label>

      <h4 className="settings-subtitle">当前工程里的素材帧率</h4>
      {videoAssets.length === 0 ? (
        <p className="hint">还没有视频素材。</p>
      ) : (
        <table className="fps-table">
          <thead>
            <tr>
              <th>素材</th>
              <th>原生帧率</th>
              <th>放到 {fpsLabel(currentFps)}fps 时间线后</th>
            </tr>
          </thead>
          <tbody>
            {videoAssets.slice(0, 40).map((asset) => (
              <tr key={asset.id} className={asset.nativeFps && Math.abs(asset.nativeFps - currentFps) > 0.5 ? 'is-diff' : ''}>
                <td title={asset.path}>{asset.name}</td>
                <td>{asset.nativeFps ? `${fpsLabel(asset.nativeFps)}fps` : '未知'}</td>
                <td>{conformNote(asset.nativeFps, currentFps) || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="hint">
        {mismatched.length
          ? `${mismatched.length} / ${videoAssets.length} 个素材与时间线帧率不同。这不是错误——时长会保持一致，只是画面按时间重采样。`
          : '所有素材都和时间线同帧率。'}
        {videoAssets.length > 40 ? ` 只列出前 40 个。` : ''}
      </p>
    </>
  )
}

export function SettingsDialog() {
  const t = useT()
  const open = useSettings((state) => state.open)
  const setOpen = useSettings((state) => state.setOpen)
  const language = useSettings((state) => state.language)
  const setLanguage = useSettings((state) => state.setLanguage)
  const section = useSettings((state) => state.section)
  const setSection = useSettings((state) => state.setSection)
  const beat = useSettings((state) => state.beat)
  const setBeat = useSettings((state) => state.setBeat)
  const ai = useSettings((state) => state.ai)
  const setAi = useSettings((state) => state.setAi)
  const proxy = useSettings((state) => state.proxy)
  const setProxy = useSettings((state) => state.setProxy)
  const [proxyStats, setProxyStats] = useState<ProxyStats | null>(null)
  const [proxyBusy, setProxyBusy] = useState('')
  const [maximized, toggleMaximized] = useMaximized('dialog:settings')

  // 缓存占用要现查（用户可能刚导入过一批素材），只在打开这一页时拉
  const refreshProxyStats = (): void => {
    void desktopCall('settings', 'getProxyStats', () => window.desktop.getProxyStats())
      .then(setProxyStats)
      .catch((error: unknown) => {
        setProxyBusy(uiFail('settings', '读取代理缓存信息失败', error))
      })
  }
  useEffect(() => {
    if (!open || section !== 'proxy') return
    refreshProxyStats()
  }, [open, section])

  // Esc 关设置（和其它弹窗一致）。快捷键页录制键位时 Esc 在捕获阶段就被拦掉了，到不了这里
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, setOpen])

  if (!open) return null
  const activeMethod = METHODS.find((method) => method.value === beat.method)

  return (
    <div className="music-dialog__backdrop" onClick={() => setOpen(false)}>
      <div className={`settings-dialog${maximized ? ' is-max' : ''}`} onClick={(event) => event.stopPropagation()}>
        <header
          className="music-dialog__head settings-dialog__head"
          onDoubleClick={(event) => {
            if (!(event.target as HTMLElement).closest('button')) toggleMaximized()
          }}
        >
          <strong>{t('settings.title')}</strong>
          <span className="win-head-tools">
            <button type="button" className="btn" onClick={openProgramUpdates}>软件更新</button>
            <MaximizeButton maximized={maximized} onToggle={toggleMaximized} />
            <button type="button" className="btn" onClick={() => setOpen(false)}>
              {t('settings.close')}
            </button>
          </span>
        </header>
        <div className="settings-body">
          <nav className="settings-nav">
            {SECTIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`settings-nav-item${section === item.id ? ' is-on' : ''}`}
                onClick={() => setSection(item.id)}
              >
                {t(item.labelKey)}
              </button>
            ))}
          </nav>
          <div className="settings-page">
            {t('settings.l10nNotice') ? <p className="hint hint--warn">{t('settings.l10nNotice')}</p> : null}
            {section === 'timeline' ? <TimelineSection /> : null}
            {section === 'save' ? <SaveSection /> : null}
            {section === 'models' ? <ModelsSection /> : null}
            {section === 'font' ? <FontSection /> : null}
            {section === 'mapdata' ? <MapDataSection /> : null}
            {section === 'shortcuts' ? (
              <>
                <h3 className="settings-title">{t('section.shortcuts')}</h3>
                <p className="hint">和「帮助 → 快捷键」（F1）是同一份设置：点「＋」或已有的键位录新键，改动立即生效、自动保存。</p>
                <ShortcutEditor variant="embedded" />
              </>
            ) : null}
            {section === 'storage' ? <StorageSection /> : null}
            {section === 'mcp' ? <McpSection /> : null}
            {section === 'plugins' ? <PluginSection /> : null}
            {section === 'experimental' ? <ExperimentalSection /> : null}
            {section === 'diagnostics' ? <DiagnosticsSection /> : null}
            {section === 'language' ? (
              <>
                <h3 className="settings-title">{t('language.title')}</h3>
                <label className="music-dialog__field">
                  <span>{t('language.label')}</span>
                  <select
                    value={language}
                    onChange={(event) => setLanguage(event.target.value === 'en' ? 'en' : 'zh')}
                  >
                    {UI_LANGUAGES.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="hint">{t('language.hint')}</p>
              </>
            ) : null}
            {section === 'ai' ? (
              <>
                <h3 className="settings-title">{t('section.ai')}</h3>
                <p className="hint">
                  这里决定 AI 怎么"看懂画面、怎么粗剪、缺素材时怎么办"。设置会被 AI 助手读取并写进它的工作说明里。
                </p>

                <FavoritePreferenceSetting />

                <AiMattingSettings />

                <h4 className="settings-subtitle">剪辑速度</h4>
                <label className="music-dialog__field">
                  <span>深度思考</span>
                  <select
                    value={ai.agentThinking}
                    onChange={(event) => {
                      const value = event.target.value
                      setAi({ agentThinking: isThinkingChoice(value) ? value : 'auto' })
                    }}
                  >
                    <option value="auto">自动思考（定计划、排错、看图核对时思考，推荐）</option>
                    <option value="always">每轮思考（强度用厂商默认，最慢）</option>
                    <optgroup label="每轮思考 · 指定强度（仅 DeepSeek）">
                      <option value="low">思考 low（想得最少、最快）</option>
                      <option value="high">思考 high（DeepSeek 默认强度）</option>
                      <option value="max">思考 max（想得最深、最慢）</option>
                    </optgroup>
                    <option value="off">不思考（最快）</option>
                  </select>
                </label>
                <p className="hint">
                  AI 剪一条片子的等待时间大部分花在模型「思考」上：每一轮思考动辄上万字、几分钟。
                  「自动思考」只在每条消息的第一轮（定计划）、工具报错之后、看图核对、读完技能 / 参考资料之后开思考，连着几轮没想过也会复盘一次；
                  照着计划连续落包装/音效的轮次直接执行，通常能把整条成片的耗时压到原来的几分之一。
                  「自动思考」下单轮想了 5 分钟还没开口会截停、带着想到的要点直接动手；选「每轮思考」或某个强度时不截停。
                  只对接了思考参数的厂商生效：DeepSeek 有开关和 low / high / max 三档强度；小米 MiMo 只有开 / 关，选强度按「每轮思考」算。
                  AI 剪辑输入框右下角（上下文额度下面）也能直接切换，和这里是同一项，所有对话窗口共用。
                </p>

                <h4 className="settings-subtitle">画面识别方式</h4>
                <label className="music-dialog__field">
                  <span>识别路径</span>
                  <select
                    value={ai.visionMode}
                    onChange={(event) =>
                      setAi({ visionMode: event.target.value === 'video' ? 'video' : 'frames' })
                    }
                  >
                    <option value="frames">抽帧识别图像（便宜，推荐）</option>
                    <option value="video">直接识别视频（更贵，画面更连续）</option>
                  </select>
                </label>
                <p className="hint">
                  {ai.visionMode === 'frames'
                    ? '按下面的抽帧规则把素材抽成图片再交给模型：识别图像比识别视频便宜很多，绝大多数口播剪辑够用。'
                    : '直接把视频送给模型：能看连续动作，但消耗明显更高，只在动作/连贯性关键时用。' +
                    '目前只在小米 MiMo 上接了视频输入（V2.6 全系，以及 V2.5 的 Omni 档），' +
                    `选别的厂商时会自动退回抽帧。视频会先压到模型能收的体积（降到${intervalLabel(ai)}、短边 720），` +
                    '压缩掉的都是模型本来就不会看的帧。'}
                </p>
                <label className="music-dialog__field">
                  <span>识别并发条数</span>
                  <input
                    type="number"
                    min={1}
                    max={CONCURRENCY_MAX}
                    value={ai.concurrency}
                    onChange={(event) => setAi({ concurrency: clampConcurrency(Number(event.target.value)) })}
                  />
                </label>
                <p className="hint">
                  AI 批量看素材（inspect_assets）时同时跑几条，可填 1–{CONCURRENCY_MAX}。素材多的时候调大能明显缩短总时长 —— 几十条素材串行要等很久。
                  合适的值取决于**你用的那家厂商的限流**：豆包这类 RPM 数万级的可以往上放，
                  限流紧的（或者共用一个 key 的）一般 3–6 比较稳。撞到 429 就是调大了，重试比串行还慢，降回去。
                  本地引擎（whisper 转写、audio.cpp 配音配乐）不受这个值影响：它们在主进程各有一条串行队列，显存就那么多，并发只会互相拖慢。
                </p>
                <label className="music-dialog__field">
                  <span>素材识别的抽帧方式</span>
                  <select
                    value={ai.analysisMode}
                    onChange={(event) => setAi({ analysisMode: clampAnalysisMode(event.target.value) })}
                  >
                    <option value="auto">自动（口播按句子，其它按间隔，推荐）</option>
                    <option value="interval">一律按间隔抽帧</option>
                    <option value="sentence">有人声就按句子抽帧</option>
                  </select>
                </label>
                <div className="story-grid">
                  <label className="music-dialog__field">
                    <span>间隔：每几秒</span>
                    <select
                      value={String(ai.analysisEverySec)}
                      onChange={(event) => setAi({ analysisEverySec: clampEverySec(event.target.value) })}
                    >
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={String(n)}>
                          {n} 秒
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="music-dialog__field">
                    <span>这几秒里抽几帧</span>
                    <select
                      value={String(ai.analysisFramesPer)}
                      onChange={(event) => setAi({ analysisFramesPer: clampFramesPer(event.target.value) })}
                    >
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={String(n)}>
                          {n} 帧
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="music-dialog__field">
                    <span>口播每句抽几帧</span>
                    <select
                      value={String(ai.sentenceFrames)}
                      onChange={(event) => setAi({ sentenceFrames: clampSentenceFrames(event.target.value) })}
                    >
                      {[1, 2, 3].map((n) => (
                        <option key={n} value={String(n)}>
                          {n} 帧
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="music-dialog__field">
                    <span>单条最多抽几帧</span>
                    <CommitNumber
                      min={ANALYSIS_MAX_FRAMES_RANGE.min}
                      max={ANALYSIS_MAX_FRAMES_RANGE.max}
                      step={1}
                      value={ai.analysisMaxFrames}
                      onCommit={(value) => setAi({ analysisMaxFrames: value })}
                    />
                  </label>
                </div>
                <p className="hint">
                  AI 识别素材（批量看素材、看片段、镜头切分）的抽帧：
                  <strong>按间隔</strong> —— 超过 {SHORT_CLIP_SEC} 秒的素材{intervalLabel(ai)}，帧均匀铺开、取每个小间隔中间那一刻（避开首帧黑场和整秒处的切点）；
                  <strong>按句子</strong> —— 镜头基本不切的口播，逐秒抽出来几乎全是同一个画面，改成用本地转写（免费，不花 token）拿带时间戳的句子，
                  每句抽 {ai.sentenceFrames} 帧、台词一起交给画面理解模型，句间超过 {SENTENCE_GAP_FRAME_SEC} 秒没人声的空档补一帧。
                  「自动」时这样判断口播：有声音的视频、只解关键帧量一遍画面变化（一两秒，不花 token）基本不切、转写出来说话占一大半；
                  已经转写过的素材直接用，没转写过的只有 {TALKING_AUTO_TRANSCRIBE_SEC} 秒到 20 分钟之间的才自动转写（短素材多半是空镜；更长的先转写再识别）。
                  不管哪种方式，{SHORT_CLIP_SEC} 秒及以内只抽中间 1 帧，图片只看 1 帧；帧数超过上限时间隔等比放大（按句子时先降成每句 1 帧、再均匀挑句子）。
                  帧多时单张图会自动缩小（7 帧以上 512 宽、17 帧以上 384 宽）。
                </p>

                <h4 className="settings-subtitle">学习复刻</h4>
                <p className="hint">
                  对话窗口切到「学习复刻」后，把参考视频 / 图片放进输入框，AI 会按这里的间隔逐帧阅读，
                  分析剪辑节奏、包装、字幕、转场、动效，再用动效设计和自定义效果把风格复刻出来。
                  间隔按<strong>帧</strong>算不按秒：快切和字幕弹出都只有几帧，按秒抽会全部漏掉。
                  帧数超过上限时会等比放大间隔（AI 会被告知实际间隔）。抽出的帧存在工程缓存「学习复刻」里，可在「缓存与资产」单独清理。
                </p>
                <div className="story-grid">
                  <label className="music-dialog__field">
                    <span>每几帧读一帧</span>
                    <CommitNumber
                      min={1}
                      max={60}
                      step={1}
                      value={ai.learnFrameInterval}
                      onCommit={(value) => setAi({ learnFrameInterval: value })}
                    />
                  </label>
                  <label className="music-dialog__field">
                    <span>最多抽几帧</span>
                    <CommitNumber
                      min={30}
                      max={1200}
                      step={10}
                      value={ai.learnMaxFrames}
                      onCommit={(value) => setAi({ learnMaxFrames: value })}
                    />
                  </label>
                  <label className="music-dialog__field">
                    <span>帧短边像素</span>
                    <CommitNumber
                      min={180}
                      max={1080}
                      step={20}
                      value={ai.learnShortSide}
                      onCommit={(value) => setAi({ learnShortSide: value })}
                    />
                  </label>
                </div>

                <h4 className="settings-subtitle">粗剪（两条互相独立的路子）</h4>
                <p className="hint">
                  <strong>机剪气口</strong>：不看文字，直接用音频波形找静默段剪掉 —— 不依赖 AI、不转写，快；入口是时间线上片段的右键菜单「机剪气口（剪掉静默段）」，AI 也能用 auto_rough_cut 调它。
                  <br />
                  <strong>AI 剪气口</strong>：片段右键「AI 剪气口…」。先转写，再让 AI（或本地规则）逐个判断停顿是剪紧、留长一点还是保留，可选剪到留几帧或统一压到固定时长、先分离人声再找停顿、顺带去语气词和说错重来；先出清单，勾好再剪。对话里的 AI 用 smart_pause_cut 调它。
                  <br />
                  <strong>语境剪辑</strong>：需要词级转写，再由 AI 理解哪句该留、哪句该剪（口误/重复/无意义气口可剪，强调、笑点、思考停顿必须留）—— 这条路走 get_transcript + apply_cut_ranges。
                </p>
                <div className="story-grid">
                  <label className="music-dialog__field">
                    <span>机剪静默阈值（秒）</span>
                    <input
                      type="number"
                      min={0.2}
                      max={3}
                      step={0.05}
                      value={ai.silenceSec}
                      onChange={(event) =>
                        setAi({ silenceSec: Math.max(0.2, Math.min(3, Number(event.target.value) || 0.5)) })
                      }
                    />
                  </label>
                  <label className="music-dialog__field">
                    <span>语境剪辑（要转写 + AI 判断）</span>
                    <select
                      value={ai.semanticCut ? 'on' : 'off'}
                      onChange={(event) => setAi({ semanticCut: event.target.value === 'on' })}
                    >
                      <option value="on">开启（需要 AI 时用这条）</option>
                      <option value="off">关闭，只用机剪气口</option>
                    </select>
                  </label>
                  <label className="music-dialog__field">
                    <span>导入后自动转写</span>
                    <select
                      value={ai.autoTranscribeOnImport ? 'on' : 'off'}
                      onChange={(event) => setAi({ autoTranscribeOnImport: event.target.value === 'on' })}
                    >
                      <option value="off">关闭（默认，导入更快更安静）</option>
                      <option value="on">开启，导入后立刻在后台转写</option>
                    </select>
                  </label>
                  <label className="music-dialog__field">
                    <span>剪辑前先出效果图</span>
                    <select
                      value={ai.preEditPreview ? 'on' : 'off'}
                      onChange={(event) => setAi({ preEditPreview: event.target.value === 'on' })}
                    >
                      <option value="off">关闭（默认，AI 直接剪）</option>
                      <option value="on">开启：先在「效果预览」窗口看真实效果图，确认后再剪</option>
                    </select>
                  </label>
                </div>
                <p className="hint">
                  「导入后自动转写」默认关闭：转写很重（长素材要几分钟），会和导入后的代理转码抢 CPU，
                  进度还会一路刷在菜单栏右侧。字幕、AI 语境剪辑这些功能需要词级时间戳时会自己按需转写，
                  不依赖这个开关。
                  「剪辑前先出效果图」默认关闭：开启后 AI 想好怎么剪，先不动时间线，用软件自己的渲染引擎把每个要加效果的时间点
                  真的渲染出来，弹出「效果预览」窗口按时间排好；每张下面可以写修改意见一起提交给 AI 改，确认后才正式剪全片。
                </p>

                <h4 className="settings-subtitle">素材来源</h4>
                <p className="hint">
                  AI 配 B-roll、配图时按「现成的真实素材 → 联网找 → 生成兜底」的顺序找。外部资产是程序目录「外部资产」文件夹里你自己放的视频 /
                  图像 / GIF / 动画（和菜单里「外部资产」窗口是同一份），按「一级文件夹\二级文件夹\文件」分类，文件名和文件夹名就是 AI 挑素材的依据。
                </p>
                <div className="story-grid">
                  <ExternalAssetUseField
                    label="外部资产（视频 / 图像 / GIF / 动画）"
                    value={ai.footageExternal}
                    onChange={(value) => setAi({ footageExternal: value })}
                    labels={{
                      prefer: '优先用（先在外部资产里找，再看素材库、联网）',
                      mix: '和素材库一起找（默认）',
                      off: '不主动用（对话里点名了照样能用）'
                    }}
                  />
                </div>
                <ExternalAssetStatus tabs={EXTERNAL_FOOTAGE_TABS} />
                <p className="hint">
                  用到的外部资产文件原地引用、不复制。表情包剪辑用的「表情包」「GIF」「图像」不受这一项影响。
                </p>

                <h4 className="settings-subtitle">缺素材时自动生成</h4>
                <label className="music-dialog__field">
                  <span>生成通道</span>
                  <select
                    value={ai.assetGenerateMode}
                    onChange={(event) =>
                      setAi({
                        assetGenerateMode:
                          event.target.value === 'local' ? 'local' : event.target.value === 'cloud' ? 'cloud' : 'off'
                      })
                    }
                  >
                    <option value="off">不自动生成（默认）</option>
                    <option value="local">本地生成（SD 等本地引擎）</option>
                    {/* 云端出图已接（main/cloudImage.ts）：千问 / 万相 / Z-Image / 可灵（百炼）、豆包 Seedream、MiniMax image-01 */}
                    <option value="cloud">云模型生成（千问 / 豆包 / MiniMax，按张计费）</option>
                  </select>
                </label>
                <p className="hint">
                  文件夹里找不到合适素材时用什么通道生成。提示词不在这里配：在对话窗口里和 AI 多轮商量 ——
                  AI 先按台词与画面给提示词，你确认或改，满意了再让它生成，生成后自动进对应文件夹。
                </p>
                {ai.assetGenerateMode === 'cloud' ? (
                  <p className="hint">
                    云端用哪个模型在「模型与工具 → 出图」里指定；不指定就自动挑配好 Key 的那家（千问 qwen-image-2.0-pro、
                    豆包 Seedream 5.0、MiniMax image-01）。透明背景的贴纸云端出不了，会改用本地 Qwen-Image 2.1。
                  </p>
                ) : null}
                <div className="story-grid">
                  <label className="music-dialog__field">
                    <span>素材尺寸</span>
                    <select
                      value={ai.assetGenerateSize}
                      onChange={(event) =>
                        setAi({ assetGenerateSize: event.target.value as AiEditSettings['assetGenerateSize'] })
                      }
                    >
                      <option value="1080x1920">1080x1920 竖版</option>
                      <option value="1920x1080">1920x1080 横版</option>
                      <option value="1024x1024">1024x1024 方形</option>
                      <option value="832x1216">832x1216 竖版（SD 常用）</option>
                      <option value="1216x832">1216x832 横版（SD 常用）</option>
                    </select>
                  </label>
                </div>

                <h4 className="settings-subtitle">分镜出图模型</h4>
                <StoryImageModelField value={ai.storyImageModel} onChange={(value) => setAi({ storyImageModel: value })} />

                <h4 className="settings-subtitle">音效</h4>
                <p className="hint">
                  AI 剪辑配音效（含各剪辑风格自动配的、动效贴纸自带的音效）只用这里选的一个渠道，不混用。选中的渠道缺某类音效时会明确提示，不会去别的渠道拿。
                </p>
                <div className="story-grid">
                  <label className="music-dialog__field">
                    <span>AI 用哪个音效渠道</span>
                    <select
                      value={ai.sfxChannel}
                      onChange={(event) => {
                        if (isSfxChannel(event.target.value)) setAi({ sfxChannel: event.target.value })
                      }}
                    >
                      {SFX_CHANNELS.map((channel) => (
                        <option key={channel} value={channel}>
                          {SFX_CHANNEL_LABEL[channel]}
                          {channel === 'free' ? '（默认，随包 CC0 真实录音）' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <SfxChannelStatus channel={ai.sfxChannel} />
                <SfxClapStatus />
                <ExternalAssetStatus tabs={EXTERNAL_SFX_TABS} />

                <h4 className="settings-subtitle">配乐</h4>
                <p className="hint">
                  AI 剪辑配乐（含一键成片、各剪辑风格自动配的、MG 场景自带的配乐）只用这里选的一个渠道，不混用。选中的渠道里没有曲子时会明确提示，不会去别的渠道拿。
                </p>
                <div className="story-grid">
                  <label className="music-dialog__field">
                    <span>AI 用哪个配乐渠道</span>
                    <select
                      value={ai.musicChannel}
                      onChange={(event) => {
                        if (isMusicChannel(event.target.value)) setAi({ musicChannel: event.target.value })
                      }}
                    >
                      {MUSIC_CHANNELS.map((channel) => (
                        <option key={channel} value={channel}>
                          {MUSIC_CHANNEL_LABEL[channel]}
                          {channel === 'free' ? '（随包 CC0 曲库，可商用）' : ''}{channel === DEFAULT_MUSIC_CHANNEL ? '（默认）' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="music-dialog__field">
                    <span>自动配乐</span>
                    <select value={ai.musicAuto ? 'on' : 'off'} onChange={(event) => setAi({ musicAuto: event.target.value !== 'off' })}>
                      <option value="on">自动配乐（默认）</option>
                      <option value="off">不自动配乐（对话里要了才做）</option>
                    </select>
                  </label>
                  {ai.musicChannel === 'ai' ? (
                    <label className="music-dialog__field">
                      <span>AI 生成的方式</span>
                      <select value={ai.musicSource} onChange={(event) => setAi({ musicSource: event.target.value === 'model' ? 'model' : 'pianoRoll' })}>
                        <option value="pianoRoll">钢琴卷帘编曲（默认，免费可商用、可接着改）</option>
                        <option value="model">AI 音乐模型生成（本地 YuE 等，要装模型）</option>
                      </select>
                    </label>
                  ) : null}
                  {ai.musicChannel === 'ai' && ai.musicSource === 'pianoRoll' ? (
                    <label className="music-dialog__field">
                      <span>钢琴卷帘设计方式</span>
                      <select
                        value={ai.musicRollMethod}
                        onChange={(event) => setAi({ musicRollMethod: event.target.value === 'template' ? 'template' : 'compose' })}
                      >
                        <option value="compose">AI 逐音编曲（和声 / 贝斯 / 鼓 / 旋律由 AI 写）</option>
                        <option value="template">风格模板（几秒出结果，不花 token）</option>
                      </select>
                    </label>
                  ) : null}
                  {ai.musicAuto ? (
                    <label className="music-dialog__field">
                      <span>默认风格</span>
                      <select value={ai.musicStyle} onChange={(event) => setAi({ musicStyle: event.target.value })}>
                        <option value="auto">自动（AI 按片子内容挑）</option>
                        {MG_MUSIC_STYLES.map((style) => (
                          <option key={style.id} value={style.id}>
                            {style.label}（{style.mood}）
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  {ai.musicChannel === 'ai' && ai.musicSource === 'pianoRoll' ? (
                    <label className="music-dialog__field">
                      <span>音色库</span>
                      <select value={ai.musicBank} onChange={(event) => setAi({ musicBank: event.target.value === 'builtin' ? 'builtin' : 'auto' })}>
                        <option value="auto">自动（装了 GM 采样音色库就用，更像真乐器）</option>
                        <option value="builtin">只用内置音色（可商用、不用署名）</option>
                      </select>
                    </label>
                  ) : null}
                  {ai.musicAuto ? (
                    <>
                      <label className="music-dialog__field">
                        <span>有旁白时配乐音量（%）</span>
                        <CommitNumber
                          min={5}
                          max={100}
                          step={5}
                          value={Math.round(ai.musicVolumeVoice * 100)}
                          onCommit={(value) => setAi({ musicVolumeVoice: value / 100 })}
                        />
                      </label>
                      <label className="music-dialog__field">
                        <span>没有旁白时配乐音量（%）</span>
                        <CommitNumber
                          min={5}
                          max={100}
                          step={5}
                          value={Math.round(ai.musicVolumeSolo * 100)}
                          onCommit={(value) => setAi({ musicVolumeSolo: value / 100 })}
                        />
                      </label>
                    </>
                  ) : null}
                </div>
                {!ai.musicAuto ? (
                  <p className="hint">
                    不自动配乐：一键成片、AI 剪辑都不会主动加配乐；你在对话里说「配个乐」时照常做，用上面选的「{MUSIC_CHANNEL_SHORT[ai.musicChannel]}」渠道。
                  </p>
                ) : null}
                {ai.musicChannel === 'free' ? (
                  <p className="hint">
                    无版权音乐：AI 从随软件带的 CC0 曲库（音效窗口「无版权音乐」页）里按片子的风格挑一首，铺到配乐轨并按小节适配到片长，音量按上面的配乐音量。可商用、不用署名。
                    想指定哪首，在对话里说曲名就行。
                  </p>
                ) : ai.musicChannel === 'external' ? (
                  <p className="hint">
                    外部资产音乐：AI 按文件名和文件夹名（比如「轻快\Vlog 日常.mp3」）在 外部资产\音乐 里挑曲子，铺到配乐轨并按小节适配到片长，音量按上面的配乐音量。
                    曲子的版权由你自己负责，商用前确认授权。文件夹里没有曲子时 AI 会告诉你，不会换别的渠道。
                  </p>
                ) : ai.musicSource === 'pianoRoll' ? (
                  <p className="hint">
                    {ai.musicRollMethod === 'compose'
                      ? 'AI 逐音编曲：对话模型按片子的内容、时长和情绪，用钢琴卷帘的工具一条条写轨道（和弦、贝斯、鼓、旋律），速度会微调到最后一小节正好落在画面结尾，再用 SoundFont 音色渲染成配乐铺到配乐轨。一首要几轮模型请求（通常半分钟到两分钟）；没写成时自动退回风格模板。'
                      : '风格模板：按选的风格（科技、温暖、电影感、中国风…）直接展开成和弦 + 贝斯 + 鼓的编曲，几秒出结果、长度正好、结尾按风格收住，不花 token。'}
                    曲子会存进「AI 音乐 → 钢琴卷帘」（可以打开接着改、重新渲染）和「AI 音乐」曲库。用到要求署名的音色库时 AI 会告诉你署名文字。
                  </p>
                ) : (
                  <p className="hint">
                    AI 音乐模型：本地 audio.cpp 跑 YuE 等配乐模型，编曲更丰富、能有人声，但要先下载几个 GB 的模型、要显存，一首要几分钟。
                    用哪个模型在
                    <button type="button" className="btn btn--mini" onClick={() => setSection('models')}>
                      模型与工具 → 配乐
                    </button>
                    里选；没装时 AI 会先告诉你要下多大、等你同意再装。
                  </p>
                )}
                <MusicChannelStatus channel={ai.musicChannel} />
                {ai.musicChannel === 'external' ? <ExternalAssetStatus tabs={EXTERNAL_MUSIC_TABS} /> : null}

                <h4 className="settings-subtitle">安全确认</h4>
                <p className="hint">
                  AI 或外部 Agent（MCP）读过网页、第三方插件的内容之后，联网、花钱、导出、写入文件这类操作会先弹框问你。
                  在框里点过「始终允许这个工具」的列在下面，它们以后不再问；点「撤销」恢复成每次问。
                </p>
                {ai.alwaysAllowTools.length ? (
                  <ul className="plugin-facts">
                    {ai.alwaysAllowTools.map((key) => {
                      const [channel, ...rest] = key.split(':')
                      return (
                        <li key={key}>
                          {channel === 'mcp' ? '外部 Agent（MCP）' : '内置 AI'} · <code className="plugin-code">{rest.join(':')}</code>{' '}
                          <button type="button" className="btn-link" onClick={() => setAi({ alwaysAllowTools: ai.alwaysAllowTools.filter((item) => item !== key) })}>
                            撤销
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <p className="hint">还没有始终允许的工具。</p>
                )}
                {ai.alwaysAllowTools.length > 1 ? (
                  <button type="button" className="btn btn--mini" onClick={() => setAi({ alwaysAllowTools: [] })}>
                    全部撤销
                  </button>
                ) : null}

                <h4 className="settings-subtitle">封面</h4>
                <label className="settings-check">
                  <input
                    type="checkbox"
                    checked={ai.autoCover}
                    onChange={(event) => setAi({ autoCover: event.target.checked, autoCoverPicked: true })}
                  />
                  <span>AI 剪辑时自动设计封面（默认开）</span>
                </label>
                <div className="auto-cover-ratios" role="group" aria-label="自动封面的比例">
                  {AUTO_COVER_RATIOS.map((ratio) => (
                    <label key={ratio} className={`auto-cover-ratio${ai.autoCover ? '' : ' is-off'}`}>
                      <input
                        type="checkbox"
                        disabled={!ai.autoCover}
                        checked={ai.autoCoverRatios.includes(ratio)}
                        onChange={(event) =>
                          setAi({
                            autoCoverRatios: event.target.checked
                              ? [...ai.autoCoverRatios, ratio]
                              : ai.autoCoverRatios.filter((item) => item !== ratio)
                          })
                        }
                      />
                      <span>{ratio}</span>
                    </label>
                  ))}
                </div>
                <p className="hint">
                  开着时，AI 剪完、导出前按勾选的比例各做一张封面：先从项目窗口「封面预设 → 收藏」里挑模板（可以混用内置预设和自己存的模板），
                  一个都没收藏就自己挑一款对题的内置预设，再换成这条视频的画面、改成这条视频的标题。导出视频时（AI 导出和导出窗口都算）
                  每个比例写一张同名封面放在视频旁边，例如「标题-4x3.png」「标题-3x4.png」。做好的比例版本在「封面」窗口底栏能切换、接着手动改。
                  外部 AI 工具经 MCP 剪辑时同样按这一项做封面。
                  {ai.autoCover && !ai.autoCoverRatios.length ? ' 现在一个比例都没勾，等于没开。' : ''}
                </p>

                <h4 className="settings-subtitle">角标与片尾</h4>
                <div className="story-grid">
                  <label className="music-dialog__field">
                    <span>合规角标</span>
                    <select
                      value={ai.complianceBadge ? 'on' : 'off'}
                      onChange={(event) => setAi({ complianceBadge: event.target.value === 'on' })}
                    >
                      <option value="off">不加（默认）</option>
                      <option value="on">按题材自动加（财经 / 医美 / 健康…）</option>
                    </select>
                  </label>
                  <label className="music-dialog__field">
                    <span>片尾卡脚注</span>
                    <select value={ai.endCardNote ? 'on' : 'off'} onChange={(event) => setAi({ endCardNote: event.target.value === 'on' })}>
                      <option value="off">不加（默认）</option>
                      <option value="on">加「画面版权归原作者所有」+ 题材免责声明</option>
                    </select>
                  </label>
                  <label className="music-dialog__field">
                    <span>素材来源角标</span>
                    <select
                      value={ai.webCreditBadge ? 'on' : 'off'}
                      onChange={(event) => setAi({ webCreditBadge: event.target.value === 'on' })}
                    >
                      <option value="off">不加（默认）</option>
                      <option value="on">联网素材右上角标「来源：频道 / 档案馆」</option>
                    </select>
                  </label>
                  <label className="music-dialog__field">
                    <span>片尾资料来源卡</span>
                    <select
                      value={ai.webCreditEndCard ? 'on' : 'off'}
                      onChange={(event) => setAi({ webCreditEndCard: event.target.value === 'on' })}
                    >
                      <option value="on">用了联网素材就接一屏（默认）</option>
                      <option value="off">不接</option>
                    </select>
                  </label>
                </div>
                <p className="hint">
                  <strong>合规角标</strong>是画面角上常驻的一行小字（「不构成投资建议」「广告」这类），<strong>片尾卡脚注</strong>是片尾资料来源卡最下面那行
                  「画面版权归原作者所有」和题材免责声明。这两项默认都不加；关着时 AI 不会自己加，你在对话里明确要了照样能加。
                  素材出处不管开不开角标都会记在素材旁的 .source.json 和工程里，AI 汇报时也会列出来。
                </p>

                <WebMediaSection />
              </>
            ) : null}
            {section === 'proxy' ? (
              <>
                <h3 className="settings-title">{t('section.proxy')}</h3>
                <p className="hint">
                  代理是<strong>只给预览用</strong>的低分辨率副本。原始 4K / 高帧率素材的随机 seek 要从上一个关键帧解起，
                  拖动播放头时会明显卡顿甚至黑屏；代理把分辨率降下来、关键帧间距缩到 1 秒、编码换成 H.264，拖动就跟手了。
                  <br />
                  <strong>导出画质完全不受影响</strong>：导出读的始终是原始文件。
                </p>

                <label className="music-dialog__field">
                  <span>启用代理</span>
                  <select
                    value={proxy.enabled ? 'on' : 'off'}
                    onChange={(event) => setProxy({ enabled: event.target.value === 'on' })}
                  >
                    <option value="on">开启（推荐）</option>
                    <option value="off">关闭，预览直接解原始素材</option>
                  </select>
                </label>
                {!proxy.enabled ? (
                  <p className="hint">
                    关闭后导入不再生成代理，已生成的也不会被使用。多轨或高分辨率素材下拖动会明显变慢。
                  </p>
                ) : null}
                <p className="hint">带透明通道的素材（抠像结果、透明 MG 场景）不做代理，预览始终解原文件，透明区和描边才不会丢。</p>

                <h4 className="settings-subtitle">代理分辨率</h4>
                <label className="music-dialog__field">
                  <span>档位（按短边高度）</span>
                  <select
                    value={String(proxy.height)}
                    disabled={!proxy.enabled}
                    onChange={(event) => setProxy({ height: normalizeProxyHeight(event.target.value) })}
                  >
                    {PROXY_HEIGHTS.map((height) => (
                      <option key={height} value={String(height)}>
                        {PROXY_HEIGHT_LABEL[height]}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="hint">
                  最低 360p，最高 1080p，默认 540p。档位按短边算（竖屏素材按宽），越低拖动越顺、占用越小；越高预览越清晰但多轨时仍可能吃力。
                  <br />
                  开启代理或改了档位后，当前工程的素材会在后台按新档位补生成，转完自动换用（状态栏有进度）；没转好的素材先解原文件。
                </p>

                <h4 className="settings-subtitle">缓存</h4>
                <p className="hint">
                  {proxyStats
                    ? `已有 ${proxyStats.files} 个代理文件，占用 ${(proxyStats.bytes / 1048576).toFixed(1)} MB${proxyStats.running ? `；正在生成：${proxyStats.running}` : ''}${proxyStats.queued ? `（排队 ${proxyStats.queued}）` : ''}`
                    : '正在读取缓存信息…'}
                  {proxyStats?.failedTotal
                    ? ` — 本次会话有 ${proxyStats.failedTotal} 个生成失败，这些素材预览仍在解原文件`
                    : ''}
                </p>
                <p className="hint">目录：{proxyStats?.dir ?? '—'}</p>
                <div className="error-boundary__actions">
                  <button type="button" className="btn" onClick={refreshProxyStats}>
                    刷新
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      uiAction('settings', '清空代理缓存')
                      setProxyBusy('正在清空…')
                      void desktopCall('settings', 'clearProxyCache', () =>
                        window.desktop.clearProxyCache()
                      )
                        .then((removed) => {
                          setProxyBusy(`已删除 ${removed} 个代理文件`)
                          refreshProxyStats()
                        })
                        .catch((error: unknown) => {
                          setProxyBusy(uiFail('settings', '清空代理缓存失败', error))
                        })
                    }}
                  >
                    清空缓存
                  </button>
                  {proxyBusy ? <span className="error-boundary__hint">{proxyBusy}</span> : null}
                </div>
                <p className="hint">
                  正在被预览占用的代理文件可能删不掉（Windows 文件锁），关掉当前工程再清一次即可。
                </p>
              </>
            ) : null}
            {section === 'beat' ? (
              <>
                <h3 className="settings-title">音频节奏 / 节拍检测</h3>
                <p className="hint">
                  AI 节拍用随软件安装的 Beat This! 模型；其余几种参考 aubio、librosa、Essentia、BTrack 的起音与节拍跟踪算法。全部在本地计算，不联网、不依赖 Python。
                </p>
                <label className="music-dialog__field">
                  <span>检测方式</span>
                  <select
                    value={beat.method}
                    onChange={(event) => setBeat({ method: event.target.value as BeatMethod, methodPicked: true })}
                  >
                    {METHODS.map((method) => (
                      <option key={method.value} value={method.value}>
                        {method.label}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="hint">{activeMethod?.desc}</p>
                <div className="story-grid">
                  <label className="music-dialog__field">
                    <span>灵敏度 {beat.sensitivity.toFixed(2)}</span>
                    <input
                      type="range"
                      min={0.2}
                      max={2.4}
                      step={0.05}
                      value={beat.sensitivity}
                      onChange={(event) => setBeat({ sensitivity: Number(event.target.value) })}
                    />
                  </label>
                  <label className="music-dialog__field">
                    <span>最小间隔（秒）</span>
                    <input
                      type="number"
                      min={0.05}
                      max={2}
                      step={0.05}
                      value={beat.minInterval}
                      onChange={(event) =>
                        setBeat({ minInterval: Math.max(0.05, Number(event.target.value) || 0.2) })
                      }
                    />
                  </label>
                  <label className="music-dialog__field">
                    <span>BPM（固定网格 / 参考）</span>
                    <input
                      type="number"
                      min={40}
                      max={220}
                      step={1}
                      value={beat.bpm}
                      onChange={(event) =>
                        setBeat({ bpm: Math.max(40, Math.min(220, Number(event.target.value) || 120)) })
                      }
                    />
                  </label>
                </div>
                <label className="music-dialog__field">
                  <span>自动标记颜色</span>
                  {/* 设置每改一次都写盘：取色拖动中节流写，弹窗关掉补写最后一个值 */}
                  <ColorInput value={beat.color} onChange={(color) => setBeat({ color })} />
                </label>
                <p className="hint">
                  检测入口：在时间线选中音频片段 → 右键菜单「音频节拍检测…」，用这里的默认参数检测并自动打标记。
                </p>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
