import type { ReactElement } from 'react'
import { externalTabOfRel } from '../../../shared/externalAssets'
import { FREE_MUSIC_PREFIX } from '../../../shared/freeMusic'
import { useFavorites } from '../store/favoriteStore'
import { useSettings } from '../store/settingsStore'

/**
 * 设置 → AI 剪辑 →「AI 剪辑偏好」：勾上「优先用收藏的内容」后，AI 剪辑时先从各面板的收藏里挑
 * （提示词那一层见 lib/favoritesPrompt.ts，工具层见 lib/favoritePicks.ts）。
 * 下面列一行各类收藏了多少个，一个都没收藏的类别 AI 照常挑。
 */
export function FavoritePreferenceSetting(): ReactElement {
  const on = useSettings((s) => s.ai.preferFavorites)
  const setAi = useSettings((s) => s.setAi)
  const lists = useFavorites((s) => s.lists)
  const externalTab = (tab: string): number => lists.external.filter((rel) => externalTabOfRel(rel) === tab).length
  const music = lists.sfx.filter((id) => id.startsWith(FREE_MUSIC_PREFIX)).length + externalTab('音乐')
  const sfx = lists.sfx.length - lists.sfx.filter((id) => id.startsWith(FREE_MUSIC_PREFIX)).length + externalTab('音效')
  const footage = lists.external.length - externalTab('音乐') - externalTab('音效')
  const counts: Array<[string, number]> = [
    ['动效', lists.motion.length],
    ['视频效果', lists.effect.length],
    ['转场', lists.transition.length],
    ['贴纸动画', lists.sticker.length],
    ['字幕效果', lists.subtitle.length],
    ['音效', sfx],
    ['配乐', music],
    ['外部素材', footage]
  ]
  const total = counts.reduce((sum, [, n]) => sum + n, 0)
  return (
    <>
      <h4 className="settings-subtitle">AI 剪辑偏好</h4>
      <label className="settings-check">
        <input type="checkbox" checked={on} onChange={(event) => setAi({ preferFavorites: event.target.checked })} />
        <span>优先用收藏的内容剪辑（动效、视频效果、转场、贴纸动画、字幕效果、音效、配乐、外部素材）</span>
      </label>
      <p className="hint">
        开着时，AI 剪辑每次都先从各面板「★ 收藏」里挑：整条片子大约六成用收藏、四成按片子需要补别的，收藏里没有合适的就照常挑，不会因为收藏少而不包装、不配音效。
        用剪辑风格时，风格自己的卡片和版式照风格来；风格放的音效、配乐会先换成收藏里同一类的（转场嗖声、弹出、叮…），收藏里没有这一类再从音效渠道 / 配乐渠道补。
        收藏的音效和曲子是你自己挑的，不受上面「只用一个渠道」的限制。关着时只在对话里说「用收藏的…」才这样做；开着时说「这次别用收藏」就不用。
      </p>
      <p className="hint sfx-channel-status">
        {total ? `现在的收藏：${counts.map(([label, n]) => `${label} ${n}`).join(' · ')}` : '还没有收藏：在各素材面板的卡片上点左上角的 ☆ 收藏常用的。'}
      </p>
    </>
  )
}
