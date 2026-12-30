import type { Project, Timeline } from '@kb/project-schema'
import { BOOK_EFFECT_ID } from './book/bookTimeline'
import { disposeBook } from './fxBook'
import { ARENA_ID, disposeArena } from './fxEb7Arena'
import { COLOR_SPLIT_ID, disposeColorMasks } from './fxColorSplit'
import { disposeFrenzy, EB5FRENZY_IDS } from './fxEb5Frenzy'
import { disposeLensShadows, LAB_LENS } from './fxLabLens'

import { mv18Index } from './fxMv18'
import { disposeMv18 } from './mv18WebGL'
import { scoreIndex, disposeMvScore } from './mv18Tracked'
import { disposeTalkCards } from './splitTalkCard'

const MV18 = 64
const CARDS = 32
const LENS = 16
const FRENZY = 8
const COLOR = 4
const BOOK = 1
const ARENA = 2
const cache = new WeakMap<Timeline['clips'], number>()

function timelineEffects({ clips }: Timeline): number {
  const known = cache.get(clips)
  if (known !== undefined) return known
  let mask = 0
  for (const clip of clips) {
    if (clip.effect?.id === BOOK_EFFECT_ID) mask |= BOOK
    if (clip.effect?.id === ARENA_ID) mask |= ARENA
    if (clip.effect?.id === COLOR_SPLIT_ID) mask |= COLOR
    if (clip.effect && EB5FRENZY_IDS.has(clip.effect.id)) mask |= FRENZY
    if (clip.effect?.id === LAB_LENS.id) mask |= LENS
    if (clip.effect?.id === 'fx-split-talk-card') mask |= CARDS
    if (clip.effect && (mv18Index.has(clip.effect.id) || scoreIndex.has(clip.effect.id))) mask |= MV18
    if (mask === (BOOK | ARENA | COLOR | FRENZY | LENS | CARDS | MV18)) break
  }
  cache.set(clips, mask)
  return mask
}

// Programs and scratch targets belong to the renderer process. A second
// engine (export, embedded composition, preview) may still be using them.
const pools = [
  { bit: MV18, owners:new Set<string>(), release:() => { disposeMv18(); disposeMvScore() } },
  { bit: CARDS, owners:new Set<string>(), release:disposeTalkCards },
  { bit: LENS, owners:new Set<string>(), release:disposeLensShadows },
  { bit: FRENZY, owners:new Set<string>(), release:disposeFrenzy },
  { bit: COLOR, owners: new Set<string>(), release: disposeColorMasks },
  { bit: BOOK, owners: new Set<string>(), release: disposeBook },
  { bit: ARENA, owners: new Set<string>(), release: disposeArena }
]

export function retainEffectHosts(owner: string, project?: Project): void {
  let next = 0
  for (const timeline of project?.timelines ?? []) next |= timelineEffects(timeline)
  for (const pool of pools) {
    if (next & pool.bit) pool.owners.add(owner)
    else if (pool.owners.delete(owner) && !pool.owners.size) pool.release()
  }
}
