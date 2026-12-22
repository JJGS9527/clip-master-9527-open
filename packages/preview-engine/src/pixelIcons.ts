/**
 * 像素卡片的 12×12 图标（分区页签、演示卡、素材占位都用）。
 * 一个字符一格：o 描边、a 强调、A 深强调、y 第二强调、Y 深第二强调、w 白、k 浅底、g 灰、r 红、b 蓝、p 肤色、n 棕、. 透明。
 */
import type { Ctx } from './pixelKit'

export type IconPal = Record<'o' | 'a' | 'A' | 'y' | 'Y' | 'w' | 'k' | 'g' | 'r' | 'b' | 'p' | 'n', string>

const ICONS: Record<string, string[]> = {
  camera: ['............', '............', '.oooooooo...', '.oaaaaaao.oo', '.oawwaaaooao', '.oawaaaaoaao', '.oaaaaaaoaao', '.oaaaaaaooao', '.oaaaaaao.oo', '.oooooooo...', '............', '............'],
  tag: ['............', '............', '...oooooooo.', '..oyyyyyyyyo', '.oyyoyyyyyyo', 'oyyyyyyyyyyo', '.oyyyyyyyyyo', '..oyyyyyyyyo', '...oooooooo.', '............', '............', '............'],
  star: ['.....oo.....', '....oyyo....', '....oyyo....', 'oooooyyooooo', 'oyyyyyyyyyyo', '.oyyyyyyyyo.', '..oyyyyyyo..', '..oyyyyyyo..', '.oyyyooyyyo.', '.oyyo..oyyo.', 'oyyo....oyyo', 'ooo......ooo'],
  layers: ['............', '.oooooooooo.', '.oaaaaaaaao.', '.oooooooooo.', '............', '.oooooooooo.', '.oyyyyyyyyo.', '.oooooooooo.', '............', '.oooooooooo.', '.okkkkkkkko.', '.oooooooooo.'],
  image: ['oooooooooooo', 'obbbbbbbbbbo', 'obbbbbbyybbo', 'obbbbbbyybbo', 'obbbbbbbbbbo', 'obbbaabbbbbo', 'obbaaaabbabo', 'obaaaaaaaaao', 'oaaaaaaaaaao', 'oaaaaaaaaaao', 'oooooooooooo', '............'],
  chat: ['............', '.oooooooooo.', 'okkkkkkkkkko', 'okoookkoooko', 'okkkkkkkkkko', 'okookooookko', 'okkkkkkkkkko', '.oooooooooo.', '..oko.......', '..oo........', '............', '............'],
  play: ['...oooooo...', '.ooaaaaaaoo.', '.oaaawaaaao.', 'oaaaawwaaaao', 'oaaaawwwaaao', 'oaaaawwwwaao', 'oaaaawwwwaao', 'oaaaawwwaaao', 'oaaaawwaaaao', '.oaaawaaaao.', '.ooaaaaaaoo.', '...oooooo...'],
  clapper: ['oooooooooooo', 'owwoowwoowwo', 'oooooooooooo', 'oaaaaaaaaaao', 'oaaaawaaaaao', 'oaaaawwaaaao', 'oaaaawwwaaao', 'oaaaawwaaaao', 'oaaaawaaaaao', 'oaaaaaaaaaao', 'oooooooooooo', '............'],
  laptop: ['............', '.oooooooooo.', '.obbbbbbbbo.', '.obbaabbbbo.', '.obbaaabbbo.', '.obbaabbbbo.', '.obbbbbbbbo.', '.oooooooooo.', 'oggggggggggo', 'oooooooooooo', '............', '............'],
  mic: ['....oooo....', '...oaaaao...', '...oayyao...', '...oaaaao...', '...oayyao...', '...oaaaao...', '..o.oooo.o..', '..o......o..', '...oo..oo...', '.....oo.....', '....oooo....', '............'],
  bulb: ['....oooo....', '..ooyyyyoo..', '.oyyyyyyyyo.', '.oyywyyyyyo.', '.oyywyyyyyo.', '.oyyyyyyyyo.', '..oyyyyyyo..', '...oyyyyo...', '...oooooo...', '...oggggo...', '...oooooo...', '....oooo....'],
  clipboard: ['....oooo....', '.oooyyyyooo.', '.owwwwwwwwo.', '.oawwggggwo.', '.owwwwwwwwo.', '.oawwggggwo.', '.owwwwwwwwo.', '.oawwggggwo.', '.owwwwwwwwo.', '.oooooooooo.', '............', '............'],
  monitor: ['oooooooooooo', 'obbbbbbbbbbo', 'obbbbaabbbbo', 'obbbbaaabbbo', 'obbbbaabbbbo', 'obbbbbbbbbbo', 'oooooooooooo', '.....oo.....', '...oooooo...', '............', '............', '............'],
  chart: ['............', '.........oo.', '.........oo.', '......oo.oao', '......oaooao', '...oo.oaooao', '...oaooaooao', 'oo.oaooaooao', 'oaooaooaooao', 'oaooaooaooao', 'oooooooooooo', '............'],
  crown: ['............', 'o....oo....o', 'oo..oyyo..oo', 'oyo.oyyo.oyo', 'oyyooyyooyyo', 'oyyyyyyyyyyo', 'oyyyyyyyyyyo', 'oyyyaayyyyyo', 'oyyyyyyyyyyo', 'oooooooooooo', '............', '............'],
  music: ['......ooooo.', '......oyyyo.', '......oyooo.', '......oyo...', '......oyo...', '......oyo...', '...ooooyo...', '..oyyyyyo...', '..oyyyyyo...', '...ooooo....', '............', '............'],
  book: ['.oooooooooo.', '.oaaaaaaaao.', '.oayyyyyyao.', '.oaaaaaaaao.', '.oaaaaaaaao.', '.oaaaaaaaao.', '.oaaaaaaaao.', '.oaaaaaaaao.', '.owwwwwwwwo.', '.oooooooooo.', '............', '............'],
  search: ['...oooo.....', '..owwwwo....', '.owbwwwwo...', '.owwwwwwo...', '.owwwwwwo...', '.owwwwwwo...', '..owwwwo....', '...oooonno..', '.......onno.', '........onno', '.........oo.', '............'],
  pin: ['....oooo....', '...orrrro...', '...orrrro...', '..oorrrroo..', '.orrrrrrrro.', '.oooooooooo.', '.....oo.....', '.....oo.....', '.....oo.....', '......o.....', '............', '............'],
  target: ['...oooooo...', '.oorrrrrroo.', '.orrwwwwrro.', 'orrwrrrrwrro', 'orwrrwwrrwro', 'orwrwrrwrwro', 'orwrwrrwrwro', 'orwrrwwrrwro', 'orrwrrrrwrro', '.orrwwwwrro.', '.oorrrrrroo.', '...oooooo...'],
  list: ['............', '.aa.oooooooo', '.aa.oooooooo', '............', '.yy.oooooooo', '.yy.oooooooo', '............', '.aa.oooooooo', '.aa.oooooooo', '............', '............', '............'],
  cube: ['....oooo....', '..ooyyyyoo..', 'ooyyyyyyyyoo', 'oaooyyyyooYo', 'oaaaooooYYYo', 'oaaaaoYYYYYo', 'oaaaaoYYYYYo', 'oaaaaoYYYYYo', 'ooaaaoYYYYoo', '..ooaoYYoo..', '....oooo....', '............'],
  film: ['oooooooooooo', 'owoowoowoowo', 'oooooooooooo', 'obbbbbbbbbbo', 'obbbbaabbbbo', 'obbbbaaabbbo', 'obbbbaabbbbo', 'obbbbbbbbbbo', 'oooooooooooo', 'owoowoowoowo', 'oooooooooooo', '............'],
  pencil: ['............', '............', '............', 'oooooooooo..', 'orryyyyyyno.', 'orryyyyyynno', 'orryyyyyyno.', 'oooooooooo..', '............', '............', '............', '............'],
  trophy: ['.oooooooooo.', 'ooyyyyyyyyoo', 'oyoyyyyyyoyo', 'oyoyyyyyyoyo', 'ooyyyyyyyyoo', '.ooyyyyyyoo.', '...oyyyyo...', '....oyyo....', '.....oo.....', '...oooooo...', '...oYYYYo...', '...oooooo...'],
  clock: ['...oooooo...', '.oowwwwwwoo.', '.owwwwowwwo.', 'owwwwwowwwwo', 'owwwwwowwwwo', 'owwwwwowwwwo', 'owwwwwooowwo', 'owwwwwwwwwwo', 'owwwwwwwwwwo', '.owwwwwwwwo.', '.oowwwwwwoo.', '...oooooo...'],
  calendar: ['..o......o..', 'oooooooooooo', 'orrrrrrrrrro', 'oooooooooooo', 'owwwwwwwwwwo', 'owowowowowwo', 'owwwwwwwwwwo', 'owowowowowwo', 'owwwwwwwwwwo', 'owowowaawwwo', 'owwwwwwwwwwo', 'oooooooooooo'],
  folder: ['............', 'ooooo.......', 'oyyyyoooooo.', 'oyyyyyyyyyyo', 'oooooooooooo', 'oyyyyyyyyyyo', 'oyyyyyyyyyyo', 'oyyyyyyyyyyo', 'oyyyyyyyyyyo', 'oyyyyyyyyyyo', 'oooooooooooo', '............'],
  heart: ['............', '.ooo....ooo.', 'orrro..orrro', 'orwrrrorrrro', 'orrrrrrrrrro', '.orrrrrrrro.', '..orrrrrro..', '...orrrro...', '....orro....', '.....oo.....', '............', '............'],
  flag: ['.oo.........', '.oaaaaaao...', '.oaaaaaaao..', '.ooooooooo..', '.oaaaaaaao..', '.oaaaaaao...', '.oaaaaaaao..', '.ooooooooo..', '.o..........', '.o..........', '.o..........', '.oo.........'],
  user: ['....oooo....', '...oppppo...', '...oppppo...', '...oppppo...', '....oooo....', '..oooooooo..', '.oaaaaaaaao.', '.oaaaaaaaao.', '.oaaaaaaaao.', '.oooooooooo.', '............', '............'],
  arrow: ['......o.....', '......oo....', '......oao...', 'ooooooaaao..', 'oaaaaaaaaao.', 'oaaaaaaaaaao', 'oaaaaaaaaao.', 'ooooooaaao..', '......oao...', '......oo....', '......o.....', '............'],
  check: ['............', '..........oo', '.........oao', '........oao.', 'oo.....oao..', 'oao...oao...', '.oao.oao....', '..oaoao.....', '...oaao.....', '....oo......', '............', '............'],
  coin: ['...oooooo...', '.ooyyyyyyoo.', '.oyyYyyYyyo.', 'oyyyYyyYyyyo', 'oyyyyYYyyyyo', 'oyyyYYYYyyyo', 'oyyyyYYyyyyo', 'oyyyYYYYyyyo', 'oyyyyYYyyyyo', '.oyyyyyyyyo.', '.ooyyyyyyoo.', '...oooooo...'],
  bell: ['.....oo.....', '....oyyo....', '...oyyyyo...', '..oyyyyyyo..', '..oyyyyyyo..', '..oyyyyyyo..', '.oyyyyyyyyo.', 'oyyyyyyyyyyo', 'oooooooooooo', '.....oo.....', '............', '............'],
  rocket: ['.....oo.....', '....owwo....', '...owwwwo...', '...owbbwo...', '...owbbwo...', '...owwwwo...', '..oowwwwoo..', '.orowwwwoyo.', '.oo.oyyo.oo.', '.....oo.....', '....oyyo....', '.....oo.....'],
  gear: ['....oooo....', '.oo.oggo.oo.', '.oggoggoggo.', '..oggggggo..', 'oogggooggggo', 'oggggo.oggoo', 'ooggo.ogggo.', '..oggoogggo.', '.oggggggggo.', '.oo.oggo.oo.', '....oooo....', '............']
}
export const PX_ICON_IDS = Object.keys(ICONS)

/** 画一个图标：左上角 (x, y)，每格 cell 像素 */
export function drawPxIcon(g: Ctx, id: string, x: number, y: number, cell: number, pal: IconPal, alpha = 1): void {
  const rows = ICONS[id] ?? ICONS.star!
  g.save()
  if (alpha < 1) g.globalAlpha *= Math.max(0, alpha)
  for (let j = 0; j < rows.length; j += 1) {
    const r = rows[j]!
    for (let i = 0; i < r.length; i += 1) {
      const ch = r[i] as keyof IconPal | '.'
      if (ch === '.') continue
      const c = pal[ch as keyof IconPal]
      if (!c) continue
      g.fillStyle = c
      g.fillRect(Math.round(x + i * cell), Math.round(y + j * cell), Math.ceil(cell), Math.ceil(cell))
    }
  }
  g.restore()
}
/** 以 (cx, cy) 为中心画大约 size 大的图标（格子取整，像素清楚） */
export function drawPxIconC(g: Ctx, id: string, cx: number, cy: number, size: number, pal: IconPal, alpha = 1): number {
  const cell = Math.max(1, Math.round(size / 12))
  drawPxIcon(g, id, cx - cell * 6, cy - cell * 6, cell, pal, alpha)
  return cell * 12
}
