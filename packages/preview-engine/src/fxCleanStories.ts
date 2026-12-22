import { drawLine, easeInOut, fillRR, fitText, prog, rgba, soft, type Box, type Env } from './fxCleanKit'
import { noteDemo } from './fxNoteDemo'

type Story = { title: string; note: string; items: string[]; age: number; life: number; box: Box }

export const storyItems = (raw: string): string[] => raw.split(/[；;\n]/).map((s) => s.trim()).filter(Boolean).slice(0, 6)

export function drawCleanStory(e: Env, look: string, story: Story): void {
  const { ctx, pal, S } = e
  const { title, note, items, age, life } = story
  const enter = easeInOut(prog(age, 0, Math.min(0.45, life * 0.25)))
  const b = { ...story.box, y: story.box.y + (1 - enter) * S * 0.025 }
  const u = Math.min(b.w, b.h)
  ctx.save()
  ctx.globalAlpha *= enter
  const demo = noteDemo(look)
  if (demo) {
    demo.draw({
      ...e,
      S: Math.min(S, b.w),
      pal: {
        id: pal.id, name: pal.name, dark: pal.dark, ink: pal.ink, soft: pal.soft,
        red: pal.accent2, blue: pal.accent, green: pal.accent2, hl: pal.bg2,
        hl2: pal.bg2, note: pal.bg2, note2: pal.light, note3: pal.bg2, tape: pal.bg2, card: pal.light
      }
    }, { ...story, box: b, idx: 0, picts: [] })
    ctx.restore()
    return
  }

  soft(ctx, u * 0.045, 0.14, u * 0.017, () => fillRR(ctx, b, u * 0.055, pal.light))
  const pad = u * 0.08
  const width = b.w - pad * 2
  const left = b.x + pad
  const label = (text: string, x: number, y: number, max: number, size: number, color: string, weight: number): void => {
    const opts = { size, color, weight }
    drawLine(ctx, text, x, y, 'left', { ...opts, size: fitText(ctx, [text], opts, max) })
  }
  // 标题上面不加短横 / 竖条：单独一小道强调色像文字光标（用户反馈）
  label(title, left, b.y + b.h * (items.length ? 0.23 : 0.46), width, u * 0.103, pal.ink, 700)
  if (note) label(note, left, b.y + b.h * (items.length ? 0.33 : 0.62), width, u * 0.05, pal.soft, 500)

  const compare = look === 'c02' && items.length === 2
  const gap = u * 0.026
  const step = Math.min(u * 0.154, b.h * 0.46 / Math.max(1, items.length))
  items.forEach((item, i) => {
    const gain = easeInOut(prog(age, Math.min(life * 0.48, 1.6) * i / items.length, Math.min(life * 0.25, 0.44)))
    const w = compare ? (width - gap) / 2 : width
    const h = compare ? b.h * 0.37 : step * 0.83
    const x = left + (compare ? (w + gap) * i : 0)
    const y = b.y + b.h * 0.42 + (compare ? 0 : step * i) + (1 - gain) * u * 0.04
    ctx.save()
    ctx.globalAlpha *= gain
    fillRR(ctx, { x, y, w, h }, Math.min(h * 0.24, u * 0.028), rgba(i % 2 ? pal.accent2 : pal.accent, 0.13))
    const inset = u * 0.033
    const valueAt = look === 'c03' ? item.indexOf('=') : -1
    if (valueAt > 0) {
      label(item.slice(0, valueAt), x + inset, y + h / 2, w * 0.53, Math.min(h * 0.53, u * 0.055), pal.ink, 600)
      label(item.slice(valueAt + 1), x + w * 0.61, y + h / 2, w * 0.35, Math.min(h * 0.64, u * 0.068), pal.ink, 700)
    } else {
      label(item, x + inset, y + h / 2, w - inset * 2, Math.min(h * 0.54, u * 0.062), pal.ink, 600)
    }
    ctx.restore()
  })
  ctx.restore()
}
