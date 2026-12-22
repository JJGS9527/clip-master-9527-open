import { useEffect, useRef, useState } from 'react'
import { CLAP_NOT_INSTALLED, clapReady, ensureClapStatus, onClapStatusChange, rankByClap, type ClapCandidate, type ClapRank } from '../lib/sfxClap'

const TOGGLE_KEY = 'kb.sfxClapSearch'
const DEBOUNCE_MS = 400

export type ClapSearch = {
  /** 开关开着 */
  on: boolean
  setOn: (on: boolean) => void
  /** CLAP 装好了 */
  ready: boolean
  /** 开着、装好了、有查询词：这时按声音排序 */
  active: boolean
  /** 当前查询 + 当前候选的排序结果（还在算 / 没开是 null） */
  rank: ClapRank | null
}

function readToggle(): boolean {
  try {
    return localStorage.getItem(TOGGLE_KEY) !== '0'
  } catch {
    return true
  }
}

/**
 * 音效页搜索框旁的「按声音」：开着且装了 CLAP 时，用 rankByClap 给本页当前分类下的文件排序（查询 400 ms 防抖，旧请求的结果作废）。
 * candidates 要由调用方 useMemo 住，换了才重排。
 */
export function useClapSearch(query: string, candidates: ClapCandidate[]): ClapSearch {
  const [on, setOnState] = useState(readToggle)
  const [ready, setReady] = useState(clapReady)
  const [rank, setRank] = useState<{ query: string; candidates: ClapCandidate[]; result: ClapRank } | null>(null)
  const seq = useRef(0)

  useEffect(() => {
    const off = onClapStatusChange(() => setReady(clapReady()))
    void ensureClapStatus().then(setReady)
    return off
  }, [])

  const q = query.trim()
  const active = on && ready && Boolean(q)

  useEffect(() => {
    const mine = ++seq.current
    if (!active) return
    const timer = window.setTimeout(() => {
      void rankByClap(q, candidates).then((result) => {
        if (mine === seq.current) setRank({ query: q, candidates, result })
      })
    }, DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [active, q, candidates])

  const setOn = (next: boolean): void => {
    setOnState(next)
    try {
      localStorage.setItem(TOGGLE_KEY, next ? '1' : '0')
    } catch {
      // 存不下就只在这次打开里有效
    }
  }

  const current = active && rank && rank.query === q && rank.candidates === candidates ? rank.result : null
  return { on, setOn, ready, active, rank: current }
}

/**
 * 按声音的顺序排 items：CLAP 排出来的在前（按分数），剩下的照文字匹配（textMatch）排在后面。
 * 没开 / 还在算 / CLAP 出错时返回 null，调用方照原来的文字匹配。
 */
export function clapOrdered<T>(clap: ClapSearch, items: T[], pathOf: (item: T) => string, textMatch: (item: T) => boolean): Array<{ item: T; cos?: number }> | null {
  const rank = clap.rank
  if (!rank || !rank.ok) return null
  const byPath = new Map<string, T>()
  for (const item of items) {
    const path = pathOf(item)
    if (path) byPath.set(path.toLowerCase(), item)
  }
  const out: Array<{ item: T; cos?: number }> = []
  const used = new Set<T>()
  for (const hit of rank.hits) {
    const item = byPath.get(hit.path.toLowerCase())
    if (!item || used.has(item)) continue
    used.add(item)
    out.push(rank.en ? { item, cos: hit.cos } : { item })
  }
  for (const item of items) if (!used.has(item) && textMatch(item)) out.push({ item })
  return out
}

/** 提示行：「按声音排序（查询已翻成英文：…）· N 个还没建索引」；出错时说明已改用文字匹配 */
export function clapNote(clap: ClapSearch): string {
  if (!clap.active) return ''
  const rank = clap.rank
  if (!rank) return '正在按声音排序…'
  if (!rank.ok) return `${rank.message ?? '按声音搜索失败'}，这次只按文字匹配。`
  const parts: string[] = []
  if (!rank.en) parts.push('翻不出英文查询，只按文字匹配')
  else if (rank.via === 'none') parts.push(`按声音排序（英文查询：${rank.en}）`)
  else parts.push(`按声音排序（查询已翻成英文：${rank.en}${rank.via === 'dict' ? '，没配对话模型，按词表翻的' : ''}）`)
  if (rank.notIndexed) parts.push(`${rank.notIndexed} 个还没建索引（后台在补）`)
  return `${parts.join(' · ')}。`
}

/** 搜索框旁的小开关 */
export function SfxClapToggle({ clap }: { clap: ClapSearch }) {
  return (
    <label
      className={`sfx-clap-toggle${clap.ready ? '' : ' is-disabled'}`}
      title={clap.ready ? '按听音模型（CLAP）听出来的声音排序：描述想要的声音就行，中英文都可以，不用每个词都对上' : CLAP_NOT_INSTALLED}
    >
      <input type="checkbox" checked={clap.on && clap.ready} disabled={!clap.ready} onChange={(event) => clap.setOn(event.target.checked)} />
      <span>按声音</span>
    </label>
  )
}

/** 卡片右下角的相似度 */
export function ClapScore({ cos }: { cos?: number }) {
  if (cos === undefined) return null
  return (
    <span className="sfx-clap-score" title="和查询的声音相似度（听音模型 CLAP）">
      {Math.round(cos * 100)}%
    </span>
  )
}
