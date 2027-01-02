import { EFFECT_ASSETS, MOTION_ASSETS, CURSOR_FLEET_ID, STICKER_ASSETS, TRANSITION_ASSETS } from '@kb/preview-engine'
import { BUILTIN_SKILLS } from './agentSkills'
import { skillCategory } from './skillCategory'
import { COVER_PRESETS } from './coverPresets'

/** Count only registrations shipped with the app. Keep local plugins and custom presets out of a product film. */
export function presenterCatalog() {
  const groups = { style: 0, industry: 0, tool: 0 }
  for (const skill of BUILTIN_SKILLS) groups[skillCategory(skill)]++
  const separate = MOTION_ASSETS.filter(asset => asset.id === CURSOR_FLEET_ID).map(asset => asset.name)
  return {
    effects: EFFECT_ASSETS.length, motions: MOTION_ASSETS.length,
    inMotionPanel: MOTION_ASSETS.length - separate.length, separate,
    stickers: STICKER_ASSETS.length, transitions: TRANSITION_ASSETS.length,
    coverPresets: COVER_PRESETS.length, skillGroups: groups
  }
}

export function showcaseScript() {
  const a = presenterCatalog()
  return [
    '[5.75] 开源啦|我是猪大山。剪辑高手九五二七，开源啦！',
    '[5.25] 一起剪|你可以自己剪，也可以让助手在同一条时间线上帮忙。',
    '[6] 开源项目|这是项目主页。看这里，下载便携版，解压就能用。',
    '[6] 视频效果|内置视频效果有' + a.effects + '项。试试给这张脸加一圈光。',
    '[7] 动效|动效共' + a.motions + '项。选中标题，改字、挪位置，还能调时长。',
    '[6] 贴纸|在' + a.stickers + '款贴纸里，挑个箭头指给观众看。',
    '[6] 转场|两段画面之间，可以从' + a.transitions + '款转场里选个过渡。',
    '[6] 剪辑风格|打开技能与任务，在' + a.skillGroups.style + '组剪辑风格中先看样片。',
    '[6] 原生 AI 剪辑|在内置对话里说出需求，改完直接检查时间线。',
    '[7] Codex 插件|打开剪辑工作台，本机确认配对后，就能在右侧改时间线。',
    '[6] 文字转语音|贴进台词，选个音色，先听一句。',
    '[6] 声音克隆|有授权的干净参考声，整条片子都用同一段。',
    '[6] 封面设计|从' + a.coverPresets + '款内置预设开始，换图、改标题、选比例。',
    '[3] 案例：字幕提前|我只把这句字幕提前十八帧。',
    '[3] 案例：同帧对照|停在同一帧，只有字幕变了。',
    '[5] 下一条|下次你想先看我剪口播，还是做封面？'
  ].join('\n')
}
