/**
 * Reusing one HTMLImageElement directly at thumbnail and compositor scales can
 * select different decoder mip levels after seeking. Freeze the decoded pixels
 * at the natural size first. This is only for stills entering an effect, never
 * for animated images or decoded video. Limit storage per preview/export.
 */
export class EffectStills {
  private readonly entries = new Map<HTMLImageElement, HTMLCanvasElement>()
  private pixels = 0
  private static readonly maxPixels = 12 * 1024 * 1024

  get(source: CanvasImageSource): CanvasImageSource {
    if (!(source instanceof HTMLImageElement)) return source
    const w = source.naturalWidth, h = source.naturalHeight
    if (!w || !h || w * h > EffectStills.maxPixels ||
        !/\.(?:png|jpe?g|bmp)(?:[?#]|$)/i.test(source.currentSrc || source.src)) return source
    const cached = this.entries.get(source)
    if (cached) {
      this.entries.delete(source)
      this.entries.set(source, cached)
      return cached
    }
    while (this.entries.size && (this.pixels + w * h > EffectStills.maxPixels || this.entries.size >= 16)) {
      const oldest = this.entries.entries().next().value!
      this.entries.delete(oldest[0])
      this.pixels -= oldest[1].width * oldest[1].height
      // A draw queued in the current frame may still reference this bitmap.
    }
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return source
    ctx.drawImage(source, 0, 0)
    this.entries.set(source, canvas)
    this.pixels += w * h
    return canvas
  }

  clear(): void {
    for (const canvas of this.entries.values()) canvas.width = canvas.height = 0
    this.entries.clear()
    this.pixels = 0
  }
}
