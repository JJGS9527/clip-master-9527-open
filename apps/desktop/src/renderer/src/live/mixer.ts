import { blend, fit, intersect, layout, lens, type Box, type Feed, type LiveSettings, type Shot } from './director'
import { crop, picture, type Picture } from './capture'

const lake = new Image()
lake.src = new URL('./lake.png', import.meta.url).href
const slate = '#102031'
const white = '#eff6ff'
export class Mixer {
  private g: CanvasRenderingContext2D
  private camera?: Box
  private last = 0
  private current?: ReturnType<typeof layout>
  private k = 1
  private phase = 0
  private accent = '#54ecc5'
  private custom?: HTMLImageElement
  constructor(canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d', { alpha: false })!
    this.resize(540)
  }
  // 按输出窗口的像素尺寸合成，构图仍使用统一的竖屏坐标。540 档只传 1/4 的像素。
  resize(width: number) {
    const canvas = this.g.canvas
    canvas.width = width
    canvas.height = (width * 16) / 9
    this.g.setTransform(width / 1080, 0, 0, width / 1080, 0, 0)
    this.g.imageSmoothingQuality = 'medium'
  }
  async background(file: File) {
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      this.custom = img
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  private rect(b: Box, r = 11, fill = '', stroke = '', line = 1.5) {
    const g = this.g
    g.beginPath()
    g.roundRect(b.x, b.y, b.w, b.h, r)
    if (fill) {
      g.fillStyle = fill
      g.fill()
    }
    if (stroke) {
      g.lineWidth = line
      g.strokeStyle = stroke
      g.stroke()
    }
  }
  private text(s: string, x: number, y: number, size = 30, align: CanvasTextAlign = 'left', color = white, max = 820) {
    const g = this.g
    g.fillStyle = color
    g.textAlign = align
    g.textBaseline = 'middle'
    g.font = '600 ' + Math.round(size * this.k) + 'px "HarmonyOS Sans SC","Microsoft YaHei",sans-serif'
    g.fillText(s, x, y, max * this.k)
  }
  private panel(b: Box, p: Picture | undefined, empty: string) {
    const g = this.g
    g.save()
    this.rect(b, 11, slate)
    g.clip()
    if (p) {
      const { x, y, w, h } = p.rect
      const d = fit(p.rect, b)
      g.drawImage(p.media, x, y, w, h, d.x, d.y, d.w, d.h)
    } else this.text(empty, b.x + b.w / 2, b.y + b.h / 2, 26, 'center', '#a8bfce')
    g.restore()
    this.rect(b, 11, '', '#d4edff42')
    return p ? fit(p.rect, b) : b
  }
  draw(
    now: number,
    s: LiveSettings,
    shot: Shot,
    data: Feed | undefined,
    screen: Picture | undefined,
    chat: Picture | undefined
  ) {
    const g = this.g
    const step = Math.min(100, now - this.last)
    this.last = now
    const fraction = s.speed === 0 ? 1 : 1 - Math.exp((-step * 4) / s.speed)
    const t = layout(shot, s)
    const prev = this.current
    const f = prev ? fraction : 1
    const b = (this.current = {
      preview: blend(prev?.preview ?? t.preview, t.preview, f),
      editor: blend(prev?.editor ?? t.editor, t.editor, f),
      chat: blend(prev?.chat ?? t.chat, t.chat, f),
      lane: blend(prev?.lane ?? t.lane, t.lane, f),
      review: t.review,
      k: t.k
    })
    this.phase += ((shot === 'review' ? 1 : 0) - this.phase) * f
    if (this.phase > 0.997) this.phase = 1
    if (this.phase < 0.003) this.phase = 0
    const k = (this.k = t.k)
    this.accent = s.tint
    g.fillStyle = '#08121e'
    g.fillRect(0, 0, 1080, 1920)
    const bg = s.background === 'custom' ? this.custom : s.background === 'lake' ? lake : undefined
    if (bg?.naturalWidth) {
      const scale = Math.max(1080 / bg.naturalWidth, 1920 / bg.naturalHeight)
      const w = bg.naturalWidth * scale,
        h = bg.naturalHeight * scale
      g.drawImage(bg, (1080 - w) / 2, (1920 - h) / 2, w, h)
    }
    if (s.privacy || !data) {
      this.text(s.title, 540, 806, 46, 'center')
      this.text(s.privacy ? '稍后继续' : '正在连接剪辑窗口', 540, 876, 30, 'center', this.accent)
      return
    }
    const program = data.image && picture(data.image, data.image.width, data.image.height)
    const { editor, lane, preview } = b
    if (this.phase < 1) {
      g.save()
      g.globalAlpha = 1 - this.phase
      const titleY = preview.y - 31 * k
      this.text('▶', preview.x + 3 * k, titleY, 24, 'left', this.accent)
      this.text('节目预览', preview.x + 36 * k, titleY, 31)
      this.text(data.time.toFixed(2) + ' s', preview.x + preview.w, titleY, 24, 'right', this.accent, 150)
      g.save()
      g.translate(editor.x + 20 * k, titleY)
      g.transform(1, 0, -0.54, 1, 0, 0)
      g.fillStyle = this.accent
      for (const x of [0, 21]) g.fillRect(x * k, -15 * k, 14 * k, 30 * k)
      g.restore()
      this.text(s.title, editor.x + 70 * k, titleY, 36, 'left', white, 168)
      this.text(s.caption, editor.x + 6 * k, titleY + 61 * k, 27, 'left', '#cee2f2', 224)
      const full = this.panel(editor, screen, '等待剪辑全窗')
      const target = data.clip
      if (screen && target && s.follow) {
        const q = full.w / data.width,
          v = full.h / data.height
        this.rect(
          { x: full.x + target.x * q - 2, y: full.y + target.y * v - 2, w: target.w * q + 4, h: target.h * v + 4 },
          4,
          '',
          this.accent,
          2
        )
      }
      this.text('▥', lane.x, lane.y - 30 * k, 33, 'left', this.accent)
      this.text('时间线', lane.x + 41 * k, lane.y - 30 * k, 31)
      this.text(
        data.track + '   ' + data.start.toFixed(2) + ' s',
        lane.x + lane.w,
        lane.y - 30 * k,
        23,
        'right',
        this.accent,
        lane.w / k - 148
      )
      const area = data.lanes
      if (area && screen) {
        const to = lens(area, s.follow ? target : undefined, s.zoom, lane.w / lane.h)
        this.camera = blend(this.camera ?? to, to, fraction)
        const source = intersect(this.camera, area) ?? to
        const drawn = this.panel(lane, crop(screen, source, data.width, data.height), '')
        const mark = target && intersect(target, source)
        if (mark && s.follow) {
          const u = drawn.w / source.w,
            v = drawn.h / source.h
          g.save()
          this.rect(lane)
          g.clip()
          this.rect(
            {
              x: drawn.x + (mark.x - source.x) * u - 3,
              y: drawn.y + (mark.y - source.y) * v - 3,
              w: mark.w * u + 6,
              h: mark.h * v + 6
            },
            7,
            '',
            this.accent,
            3.5
          )
          g.restore()
        }
      } else this.panel(lane, undefined, '请展开时间线')
      this.rect({ x: b.chat.x + 3 * k, y: b.chat.y - 46 * k, w: 36 * k, h: 27 * k }, 8, '', this.accent, 3)
      this.text('···', b.chat.x + 21 * k, b.chat.y - 34 * k, 23, 'center', this.accent)
      this.text('剪辑对话', b.chat.x + 55 * k, b.chat.y - 34 * k, 31)
      this.panel(b.chat, chat, s.source === 'none' ? '对话暂未展示' : '等待对话画面')
      if (shot === 'talk' && chat) this.rect(b.chat, 11, '', this.accent, 2.5)
      g.restore()
    }
    if (this.phase > 0) {
      g.save()
      g.globalAlpha = this.phase
      this.text(data.reviewing && s.sound ? '原声回看' : '节目预览', 540, b.review.y - 51 * k, 36, 'center')
      g.restore()
    }
    const rect = blend(preview, b.review, this.phase)
    this.panel(rect, program, '等待节目')
  }
}
