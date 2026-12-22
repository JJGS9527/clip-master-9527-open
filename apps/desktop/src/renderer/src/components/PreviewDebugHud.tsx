import { previewLog, type LogEntry, type LogLevel } from '@kb/preview-engine'
import { useEffect, useState } from 'react'
import { uiAction } from '../lib/uiLog'

type Tab = 'overview' | 'errors' | 'spans' | 'counters' | 'logs'

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'overview', label: '概览' },
  { id: 'errors', label: '错误' },
  { id: 'spans', label: '耗时' },
  { id: 'counters', label: '计数' },
  { id: 'logs', label: '日志' }
]

/** 日志级别的显示顺序，用于「至少这个级别」的过滤。 */
const LEVEL_RANK: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 }

function agoText(t: number): string {
  const sec = Math.max(0, (performance.now() - t) / 1000)
  if (sec < 1) return '刚刚'
  if (sec < 60) return `${sec.toFixed(0)}s 前`
  return `${(sec / 60).toFixed(1)}min 前`
}

function shortData(data: Record<string, unknown> | undefined): string {
  if (!data) return ''
  try {
    const text = JSON.stringify(data)
    return text.length > 220 ? `${text.slice(0, 220)}…` : text
  } catch {
    // 循环引用之类的进不来，但诊断面板绝不能因为一条日志而白屏
    return '<无法序列化>'
  }
}

function LogLine({ entry }: { entry: LogEntry }) {
  return (
    <div className={`hud-log hud-log--${entry.level}`}>
      <span className="hud-log__seq">{entry.seq.toString().padStart(5, '0')}</span>
      <span className="hud-log__cat">{entry.cat}</span>
      <span className="hud-log__msg">{entry.msg}</span>
      <span className="hud-log__data">{shortData(entry.data)}</span>
    </div>
  )
}

/**
 * 面板状态记在 localStorage：排查问题时会反复刷新窗口，
 * 每次都要重新展开、重新切到「错误」页很折磨人。
 */
const VIEW_KEY = 'kb.debug.hudView'

function loadView(): { open: boolean; tab: Tab; minLevel: LogLevel } {
  const fallback = { open: true, tab: 'overview' as Tab, minLevel: 'debug' as LogLevel }
  try {
    const raw = localStorage.getItem(VIEW_KEY)
    if (!raw) return fallback
    const saved = JSON.parse(raw) as Partial<typeof fallback>
    return {
      open: typeof saved.open === 'boolean' ? saved.open : fallback.open,
      tab: TABS.some((item) => item.id === saved.tab) ? (saved.tab as Tab) : fallback.tab,
      minLevel: saved.minLevel && saved.minLevel in LEVEL_RANK ? (saved.minLevel as LogLevel) : fallback.minLevel
    }
  } catch {
    // 面板状态坏了不值得报错，直接用默认
    return fallback
  }
}

export function PreviewDebugHud() {
  const initial = loadView()
  const [open, setOpen] = useState(initial.open)
  const [tab, setTab] = useState<Tab>(initial.tab)
  const [minLevel, setMinLevel] = useState<LogLevel>(initial.minLevel)
  const [copied, setCopied] = useState('')
  const [, bump] = useState(0)

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, JSON.stringify({ open, tab, minLevel }))
    } catch {
      /* 写不进去就算了，不影响调试 */
    }
  }, [open, tab, minLevel])

  useEffect(() => {
    let raf = 0
    let last = 0
    const loop = (ts: number): void => {
      // 面板收起时不必刷：rAF 本身在窗口隐藏时会停，但收起状态下还刷是纯浪费
      if (ts - last > (open ? 200 : 1000)) {
        last = ts
        bump((n) => n + 1)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [open])

  const s = previewLog.stats

  // 「复制诊断」已挪到「设置 → 诊断 / 日志」（菜单栏也有一份），这里不再重复
  const errors = previewLog.recentErrors(24)
  const spans = previewLog.topSpans(16)
  const counters = previewLog.counterEntries(48)
  const logs = previewLog
    .recent(400)
    .filter((entry) => LEVEL_RANK[entry.level] >= LEVEL_RANK[minLevel])
    .slice(-120)
    .reverse()

  return (
    <div className={`preview-hud${open ? '' : ' is-min'}`}>
      <div className="preview-hud-bar">
        <button type="button" onClick={() => setOpen((v) => !v)}>
          {open ? '收起日志' : '预览日志'}
        </button>
        {open
          ? TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={tab === item.id ? 'is-on' : undefined}
              onClick={() => setTab(item.id)}
            >
              {item.label}
              {item.id === 'errors' && errors.length ? ` ${errors.length}` : ''}
            </button>
          ))
          : null}
        {/*
          「复制诊断」和「打开日志文件」已经挪到「设置 → 诊断 / 日志」里了
          （菜单栏里也有一份）。这里不再重复，省下预览画面下沿的横向空间。
        */}
        {open ? (
          <button
            type="button"
            title="清空错误表 / 耗时排行 / 计数器与各项累计数（不动日志文件），用来干净地复现一次问题"
            onClick={() => {
              uiAction('hud', '清零重测', {
                清零前错误: s.errorCount,
                清零前警告: s.warnCount,
                说明: '统计归零，日志文件里这条之前的记录都还在'
              })
              previewLog.resetSession()
              setCopied('统计已清零，现在重现一次问题')
              window.setTimeout(() => setCopied(''), 4000)
            }}
          >
            清零重测
          </button>
        ) : null}
        {copied ? <span className="preview-hud__hint">{copied}</span> : null}
      </div>
      {open && tab === 'overview' ? (
        <pre className="preview-hud-body">
          {`状态  ${s.scrubbing ? '拖动中' : '静止'}  诊断：${s.diagnose}
硬件  画布 ${s.hwCanvas}  合成 ${s.hwCompositor}  预览解码 ${s.hwDecode}  片源偏好 ${s.hwDecodePreferred}  导出NVENC ${s.hwNvenc ? '开' : '关'}
绘制  本帧 ${s.lastDrawMs.toFixed(1)}ms  均 ${s.avgDrawMs.toFixed(1)}ms  出图 ${s.paintFps}/s
顶层  画面源 ${s.topSource}  错开帧数 ${s.topStale}
转场  ${s.transitionState}
转场  合成 ${s.transitionMs.toFixed(1)}ms  均 ${s.transitionAvgMs.toFixed(1)}ms  取帧 出${s.transitionOut}/入${s.transitionInn}  凑帧 ${s.transitionStale}  缺帧 ${s.transitionMissing}
次数  调度 ${s.scheduleScrub}  绘制 ${s.drawCalls}  出图 ${s.paints}  取消 ${s.cancelled}  跳过黑帧 ${s.skippedBlack}
Seek  发出 ${s.seeksIssued}  排队 ${s.seeksQueued}  完成 ${s.seeksCompleted}  后台解码 ${s.seeking ? '是' : '否'}
视频  readyState ${s.readyState}  目标 ${s.wantTime.toFixed(3)}s  实际 ${s.videoTime.toFixed(3)}s  偏差 ${s.driftMs.toFixed(0)}ms
出图  ${s.lastPaintReason || '-'}  跳过  ${s.lastSkipReason || '-'}  丢日志 ${s.droppedLogs}
异常  错误 ${s.errorCount}  警告 ${s.warnCount}  最近 ${s.lastError ? `[${s.lastErrorCat}] ${s.lastError}` : '-'}
耗时  最慢 ${s.slowSpan || '-'} ${s.slowSpanMs.toFixed(1)}ms  超预算 ${s.spanOverBudget} 次`}
        </pre>
      ) : null}
      {open && tab === 'errors' ? (
        <div className="preview-hud-body preview-hud-body--table">
          {errors.length ? (
            errors.map((err) => (
              <div key={err.sig} className="hud-row hud-row--error">
                <div className="hud-row__head">
                  <span className="hud-row__cat">{err.cat}</span>
                  <span className="hud-row__msg">{err.msg}</span>
                  <span className="hud-row__count">×{err.count}</span>
                  <span className="hud-row__time">{agoText(err.lastAt)}</span>
                </div>
                <div className="hud-row__detail">{err.detail}</div>
                {err.data ? <div className="hud-row__data">{shortData(err.data)}</div> : null}
                {err.stack ? (
                  <div className="hud-row__stack">
                    {err.stack
                      .split('\n')
                      .slice(1, 4)
                      .map((line) => line.trim())
                      .join('\n')}
                  </div>
                ) : null}
              </div>
            ))
          ) : (
            <div className="hud-empty">没有错误。累计警告 {s.warnCount} 条。</div>
          )}
        </div>
      ) : null}
      {open && tab === 'spans' ? (
        <div className="preview-hud-body preview-hud-body--table">
          {spans.length ? (
            spans.map((span) => (
              <div key={span.name} className={`hud-row${span.overBudget ? ' hud-row--over' : ''}`}>
                <div className="hud-row__head">
                  <span className="hud-row__msg">{span.name}</span>
                  <span className="hud-row__count">
                    均 {span.avgMs.toFixed(2)}ms · 最大 {span.maxMs.toFixed(2)}ms · 末次{' '}
                    {span.lastMs.toFixed(2)}ms
                  </span>
                </div>
                <div className="hud-row__detail">
                  次数 {span.count} · 超预算 {span.overBudget} 次（预算 {span.budgetMs}ms）
                </div>
              </div>
            ))
          ) : (
            <div className="hud-empty">还没有计时记录。</div>
          )}
        </div>
      ) : null}
      {open && tab === 'counters' ? (
        <div className="preview-hud-body preview-hud-body--table">
          {counters.length ? (
            counters.map(([name, value]) => (
              <div key={name} className="hud-counter">
                <span className="hud-counter__name">{name}</span>
                <span className="hud-counter__value">{value}</span>
              </div>
            ))
          ) : (
            <div className="hud-empty">还没有计数。</div>
          )}
          <div className="hud-empty">
            once.* 表示「只警告过一次但实际发生了这么多次」，数值很大说明那条警告是持续状态。
          </div>
        </div>
      ) : null}
      {open && tab === 'logs' ? (
        <div className="preview-hud-body preview-hud-body--table">
          <div className="hud-filter">
            最低级别：
            {(['debug', 'info', 'warn', 'error'] as LogLevel[]).map((level) => (
              <button
                key={level}
                type="button"
                className={minLevel === level ? 'is-on' : undefined}
                onClick={() => setMinLevel(level)}
              >
                {level}
              </button>
            ))}
            <span className="hud-filter__count">{logs.length} 条（新的在上）</span>
          </div>
          {logs.length ? (
            logs.map((entry) => <LogLine key={entry.seq} entry={entry} />)
          ) : (
            <div className="hud-empty">这个级别没有日志。</div>
          )}
        </div>
      ) : null}
    </div>
  )
}
