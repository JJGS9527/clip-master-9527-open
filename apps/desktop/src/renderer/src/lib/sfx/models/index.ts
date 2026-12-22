/**
 * 声音模型注册表。模型 id 会写进用户存下的音效（预设的 layers[].model），发布后不要改名。
 */
import type { SfxModel } from '../types'
import { riser, whoosh, wind } from './air'
import { bird, insect, voice } from './animal'
import { modal, rattle } from './bell'
import { cartoon } from './cartoon'
import { crowd } from './crowd'
import { electric } from './electric'
import { foley } from './foley'
import { explosion, impact } from './impact'
import { magic } from './magic'
import { mech } from './mech'
import { cymbal, drone, glitch, shatter, stinger, tape, whistle } from './mood'
import { fire, rain, thunder, water, waves } from './nature'
import { laser, scifi } from './scifi'
import { chip, click, tones } from './ui'
import { aircraft, engine, horn, rail, siren } from './vehicle'
import { weapon } from './weapon'

/** 按「生成器页里的分组」排好的模型清单 */
export const SFX_MODEL_GROUPS: ReadonlyArray<{ label: string; models: readonly SfxModel[] }> = [
  { label: '电与科幻', models: [electric, laser, scifi, glitch] },
  { label: '交通', models: [rail, engine, horn, siren, aircraft] },
  { label: '魔法与卡通', models: [magic, cartoon, chip] },
  { label: '铃铛与材质', models: [modal, rattle, shatter] },
  { label: '冲击与转场', models: [impact, explosion, whoosh, riser, stinger, cymbal, tape] },
  { label: '界面与提示', models: [tones, click] },
  { label: '自然', models: [rain, thunder, wind, fire, water, waves] },
  { label: '动物与人', models: [bird, voice, insect, crowd] },
  { label: '机械与生活', models: [mech, foley, weapon, whistle] },
  { label: '氛围', models: [drone] }
]

export const SFX_MODELS: Readonly<Record<string, SfxModel>> = Object.fromEntries(
  SFX_MODEL_GROUPS.flatMap((group) => group.models).map((model) => [model.id, model])
)

export function sfxModel(id: string): SfxModel | undefined {
  return SFX_MODELS[id]
}
