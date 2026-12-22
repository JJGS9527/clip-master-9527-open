import { useEffect, useRef, useState } from 'react'
import bili from '../assets/community/bilibili.png'
import douyin from '../assets/community/douyin.png'
import wechat from '../assets/community/wechat.jpg'
import support from '../assets/community/support.png'
import './CommunityDialog.css'

const project = 'https://github.com/JJGS9527/clip-master-9527-open'
const site = 'https://jjgs9527.github.io/clip-master-9527-open/'

export const publicLinks = {
  project,
  skills: site + 'showcase.html',
  mcp: project + '/blob/main/docs/mcp.md',
  editions: project + '/blob/main/docs/editions.md',
  bilibili: 'https://space.bilibili.com/508715752',
  x: 'https://x.com/3DDaiyu',
  instagram: 'https://www.instagram.com/jianjigaoshou9527',
  youtube: 'https://youtube.com/@daiyude3d?si=EH11Kf9OsTDPoGa3'
} as const

const cards = [
  { title: '哔哩哔哩', img: bili, hint: '用哔哩哔哩扫码，查看视频教程' },
  { title: '抖音', img: douyin, hint: '用抖音扫一扫，或搜索 AZU66150011' },
  { title: '微信公众号', img: wechat, hint: '用微信扫一扫，关注公众号' },
  { title: '赞赏作者', img: support, hint: '微信自愿赞赏，与购买专业版分开' }
]

const links = [
  ['哔哩哔哩', publicLinks.bilibili],
  ['YouTube', publicLinks.youtube],
  ['Instagram', publicLinks.instagram],
  ['X / 3DDaiyu', publicLinks.x]
] as const

export function CommunityDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const pick = useRef<HTMLButtonElement[]>([])
  const back = useRef<HTMLButtonElement>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [error, setError] = useState('')
  const card = selected === null ? null : cards[selected]

  useEffect(() => {
    const el = ref.current
    el?.showModal()
    return () => el?.close()
  }, [])

  useEffect(() => {
    if (selected !== null) back.current?.focus()
  }, [selected])

  function leave() {
    if (selected === null) {
      onClose()
    } else {
      const previous = selected
      setSelected(null)
      requestAnimationFrame(() => pick.current[previous]?.focus())
    }
  }

  async function open(url: string) {
    setError('')
    try {
      await window.desktop.openExternal(url)
    } catch {
      setError('浏览器无法打开链接，请复制网址访问 ' + url)
    }
  }

  return (
    <dialog
      ref={ref}
      className="cm-support"
      aria-labelledby="cm-support-title"
      onCancel={e => { e.preventDefault(); leave() }}
      onKeyDown={e => {
        e.stopPropagation()
        if (e.key === 'Escape') {
          e.preventDefault()
          if (!e.repeat) leave()
        }
      }}
      onClick={e => { if (e.target === e.currentTarget) leave() }}
    >
      <div className="cm-support__inner">
        <div className="cm-support__head">
          <h2 id="cm-support-title">{card ? card.title : '支持与关注'}</h2>
          <button type="button" ref={back} onClick={leave}>{card ? '返回' : '关闭'}　Esc</button>
        </div>
        {card ? (
          <div className="cm-support__scan">
            <img src={card.img} alt={card.title + '二维码原图'} />
            <p>{card.hint}</p>
          </div>
        ) : (
          <>
            <p className="cm-support__lead">剪辑高手9527 · 开源版免费使用，启动即可剪辑。点击下方图片放大扫码。</p>
            <div className="cm-support__cards">
              {cards.map((c, i) => (
                <button
                  key={c.title}
                  ref={el => { if (el) pick.current[i] = el }}
                  type="button"
                  onClick={() => setSelected(i)}
                  title={c.hint}
                >
                  <img src={c.img} alt="" />
                  <b>{c.title}</b>
                  <span>{['UID 508715752', 'AZU66150011', '微信扫一扫', '自愿支持开发'][i]}</span>
                </button>
              ))}
            </div>
            <div className="cm-support__links">
              {links.map(([label, url]) => <button type="button" key={url} onClick={() => void open(url)}>{label} ↗</button>)}
            </div>
            <section>
              <h3>喜欢剪辑高手，想支持后续开发？</h3>
              <p>可以选用<strong>专业版（198 元）</strong>，获得额外的「剪辑师」系列技能。开源版同样提供多轨剪辑、动效、配音与原生 MCP 服务。</p>
              <p>购买事宜请通过公众号咨询。微信赞赏仅用于自愿支持作者。</p>
            </section>
            <div className="cm-support__docs">
              <button type="button" onClick={() => void open(publicLinks.editions)}>版本与代码规模对比 ↗</button>
              <button type="button" onClick={() => void open(publicLinks.skills)}>剪辑技能样片 ↗</button>
              <button type="button" onClick={() => void open(publicLinks.mcp)}>MCP 接入指南 ↗</button>
              <button type="button" onClick={() => void open(publicLinks.project)}>GitHub 源码 ↗</button>
            </div>
          </>
        )}
        {error && <p className="cm-support__error" role="alert">{error}</p>}
      </div>
    </dialog>
  )
}
