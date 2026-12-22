import type { Rect } from './deckKit'

// Shared by the planner, subtitle fit and preview. Keep pre-existing projects opt-in.
export const portraitReading = {
  accepts: (a:number) => Math.abs(a - 9/16) <= .014,
  band: [.532, .647] as const,
  box(left:boolean, width=.416) {
    const w=Math.min(.44,Math.max(.36,width))
    const place=([x,y,r,b]: Rect): Rect => left ? [1-r,y,1-x,b] : [x,y,r,b]
    const end=.94-w-.035
    return {
      mat: [.06,.038,.94,.532] as Rect,
      host: place([.94-w,.648,.94,.946]),
      caption: place([.064,.663,end,.75]),
      art: place([.042,.756,end+.008,.952]),
      subBand: [.04,.532,.96,.647] as Rect
    }
  }
}
