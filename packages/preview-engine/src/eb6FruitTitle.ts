/** 宣传展示 · 水果助手。角标和标题同轨，保留画面中心给人物和操作。 */
import { C, R, T } from './fxWgKit'
import { motion } from './motionLib/kit'

export const FRUIT_TITLE = motion({
  id: 'eb6t-fruit-title',
  name: '水果助手·剪辑标题',
  cat: 'tutorial',
  sec: 4,
  note: '胶片齿孔、章节条与主标题分拍进入，叠在人物侧边或操作画面的空白处',
  build: 0.62,
  exit: 0.22,
  params: [
    T('tag', '章节文字', '宣传展示   /   48'),
    T('headline', '主标题', '解放双手'),
    T('detail', '说明文字', 'AI 剪辑实录'),
    C('stripe', '章节条颜色', '#bdff62'),
    C('ink', '文字颜色', '#fffef3'),
    C('paper', '底板颜色', '#101d26'),
    R('leftEdge', '左边距', 'transform', 0, 0.68, 0.01, 0.045),
    R('topEdge', '上边距', 'transform', 0, 0.72, 0.01, 0.11),
    R('typeScale', '标题组缩放', 'transform', 0.5, 1.5, 0.01, 1),
    R('arrive', '入场用时', 'anim', 0.12, 1.1, 0.02, 0.42, '秒')
  ],
  draw(m) {
    const c = m.c
    const progress = m.t / Math.min(m.D * 0.6, m.n('arrive', 0.42))
    const ease = (start: number) => 1 - (1 - Math.max(0, Math.min(1, (progress - start) / (1 - start)))) ** 3
    const accent = m.s('stripe', '#bdff62')
    const ink = m.s('ink', '#fffef3')
    const paper = m.s('paper', '#101d26')
    const scale = m.S / 1080 * m.n('typeScale', 1)
    const label = m.s('tag', '宣传展示   /   48')
    const title = m.s('headline', '解放双手')
    const detail = m.s('detail', 'AI 剪辑实录')
    const font = (px: number, weight: number) => weight + ' ' + px + 'px "Microsoft YaHei UI", "Microsoft YaHei", sans-serif'
    c.save()
    c.font = font(74, 900)
    const titleW = c.measureText(title).width
    c.font = font(32, 600)
    const w = Math.min(680, Math.max(340, titleW + 68, c.measureText(detail).width + 68))
    c.translate(Math.min(m.w - scale * w, m.n('leftEdge', 0.045) * m.w), Math.min(m.h - 228 * scale, m.n('topEdge', 0.11) * m.h))
    c.scale(scale, scale)
    c.translate(-48 * (1 - ease(0)), 0)
    c.globalAlpha *= ease(0)
    c.fillStyle = paper
    c.beginPath()
    c.roundRect(0, 0, w, 222, [6, 28, 6, 6])
    c.fill()
    c.fillStyle = accent
    c.fillRect(0, 0, 10, 222 * ease(0))
    for (let i = 0; i < 3; i++) c.fillRect(32 + i * 13, 22, 8, 19 * ease(i * 0.18))
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.font = font(25, 700)
    c.fillText(label, 85, 33, w - 110)
    c.fillStyle = ink
    c.globalAlpha *= ease(0.18)
    c.font = font(74, 900)
    c.fillText(title, 28, 109 + 22 * (1 - ease(0.18)), w - 58)
    c.font = font(32, 600)
    c.globalAlpha *= ease(0.4) * 0.88
    c.fillText(detail, 32, 180, w - 60)
    c.restore()
  }
})
