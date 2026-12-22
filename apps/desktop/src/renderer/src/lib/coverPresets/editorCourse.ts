/** 剪辑高手系列课。横竖构图分别排版，标题、集号与截图均为原生封面字段。 */
import appIcon from '../../../../../build/icon.svg?raw'
import { svgUrl } from './art'
import { cellArt, editorUi } from './ldh'
import { NOTE, board, fullImage, makeSpec, path, photo, rect, text, type Board, type CoverPresetDef } from './kit'

/** 装饰不占用模板填空的图片格。背景随画幅延展，图标使用软件内置的矢量图。 */
function backdrop(b: Board): string {
  const h = Math.round(16 * b.H)
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="${h}" viewBox="0 0 1600 ${h}">
    <defs>
      <linearGradient id="ink" x2=".81" y2="1"><stop stop-color="#1b1c29"/><stop offset=".6" stop-color="#0d0c15"/><stop offset="1" stop-color="#170913"/></linearGradient>
      <radialGradient id="red"><stop stop-color="#ff2459"/><stop offset=".38" stop-color="#a20937" stop-opacity=".91"/><stop offset="1" stop-color="#451126" stop-opacity="0"/></radialGradient>
      <linearGradient id="shine" x2="0" y2="1"><stop stop-color="#f71952" stop-opacity="0"/><stop offset=".58" stop-color="#ff4c75" stop-opacity=".64"/><stop offset="1" stop-color="#cf0031" stop-opacity="0"/></linearGradient>
      <pattern id="texture" width="17" height="17" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2.2" fill="#ff96a8" opacity=".32"/></pattern>
      <radialGradient id="fade"><stop stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient>
      <mask id="soft"><ellipse cx="1190" cy="${h * .36}" rx="820" ry="${h * .5}" fill="url(#fade)"/></mask>
    </defs>
    <rect width="100%" height="100%" fill="url(#ink)"/>
    <ellipse cx="1610" cy="${h * .64}" rx="1050" ry="${h * .72}" fill="url(#red)"/>
    <ellipse cx="-130" cy="${h * .91}" rx="940" ry="${h * .48}" fill="url(#red)" opacity=".46"/>
    <g transform="translate(${h * .25} 0) skewX(-25)" fill="url(#shine)">
      <rect x="990" width="245" height="${h}" opacity=".24"/><rect x="1280" width="50" height="${h}" opacity=".44"/>
      <rect x="1400" width="132" height="${h}" opacity=".55"/><rect x="1565" width="15" height="${h}"/>
    </g>
    <rect width="100%" height="100%" fill="url(#texture)" mask="url(#soft)"/>
  </svg>`)
}

const pointer = svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">
  <defs><linearGradient id="p" x2=".7" y2="1"><stop stop-color="#fff"/><stop offset=".65" stop-color="#fffaf8"/><stop offset="1" stop-color="#ccc5e8"/></linearGradient></defs>
  <g stroke-linejoin="round" stroke-linecap="round">
    <path d="M85 85 L132 246 L164 195 L207 261 L242 236 L198 175 L258 158 Z" fill="#100c1a" stroke="#100c1a" stroke-width="18"/>
    <path d="M85 76 L132 237 L164 186 L207 252 L242 227 L198 166 L258 149 Z" fill="url(#p)" stroke="#121220" stroke-width="10"/>
    <path d="M42 92 L13 93 M54 51 L29 27 M100 44 L105 12" fill="none" stroke="#ff315f" stroke-width="13"/>
  </g>
</svg>`)

export const EDITOR_COURSE: CoverPresetDef = {
  id: 'cv-editor-course',
  name: '剪辑高手系列课',
  style: '玫红大字 · 课号与软件实录',
  tags: ['know', 'note', 'wide'],
  ref: NOTE,
  build: ({ aspect, H }) => {
    // 每种比例使用完整宽度。单位均为画宽的 1%，不再叠加竖卡转横卡的自动缩放。
    const b = board(aspect, H)
    const portrait = H > 100
    const tall = aspect === '9:16'
    const wide = aspect === '16:9'
    const y = (v: number, p: number, l: number, w: number): number => tall ? v : portrait ? p : wide ? w : l
    const top = y(11, 8.4, 6.2, 4.8)
    const red = '#ff315e'
    const white = '#fffdfa'
    const bold = { font: 'douyin', weight: 700, italic: true, shadow: 0.6, sy: 0.32, shadowColor: '#170817' }
    const screen = {
      x: y(5, 5, 27, 40), y: y(104, 79, 34.7, 23.6),
      w: y(130, 104, 79, 60), h: y(68, 54, 41, 31.2), rot: -6, keep: true
    }
    const logo = { x: y(63, 62, 6.6, 12), y: y(24, 14.9, 40.6, 28.9), w: y(25, 23, 26, 21.5), rot: portrait ? 12 : 10 }
    const end = portrait ? 84.6 : 87.4
    const first = y(37, 29, 20.7, 14.9)
    const hero = portrait ? 22.5 : wide ? 12 : 14.6
    const mouseSize = portrait ? 15.6 : wide ? 8.6 : 10.7
    return makeSpec(b, {
      bg: '#100d17',
      layers: [
        fullImage(backdrop(b), { name: '玫红光带' }),
        rect(b, { name: '屏幕边框', ...screen, r: 2.1, sw: .31, stroke: '#c896ac', fill: '#574051', fill2: '#140e20', shadow: 3, sy: 1.4, shadowColor: '#080711' }),
        cellArt(b, '软件实录截图', screen, [editorUi(47, 0, 0, screen.w, screen.h, { clips: ['#dc355a', '#4d79a4', '#7852c7'] })], { r: 1.9, stroke: '#a2849a', sw: .23 }),
        photo(b, pointer, { name: '操作光标', x: screen.x + screen.w * .26, y: screen.y + screen.h * .68, w: mouseSize, shadow: .8, deco: true }),
        rect(b, { name: '图标侧边', ...logo, x: logo.x - .65, y: logo.y + 1.05, r: logo.w * .235, fill: '#6b637c', fill2: '#ff4168', angle: 120, shadow: 2.5, sy: 1.4, shadowColor: '#0b0616' }),
        photo(b, svgUrl(appIcon), { ...logo, name: '剪辑高手图标', fit: 'contain', deco: true, r: logo.w * .23, stroke: '#85637d', sw: .15 }),
        path(b, 'M0 10L4 0H7L3 10Z M5 10L9 0H12L8 10Z M10 10L14 0H17L13 10Z', {
          name: '系列标记', x: 6, y: top - (portrait ? 1.4 : 1.05), w: portrait ? 4.76 : 3.57, h: portrait ? 2.8 : 2.1,
          vb: [17, 10], fill: '#83203f', fill2: red, angle: 90
        }),
        text(b, '从第一刀到交片', { name: '系列名', x: portrait ? 12 : 10.5, y: top, size: portrait ? 3.4 : 2.6, pin: 'left', color: '#f2eaf0', weight: 700, ls: .22 }),
        rect(b, { name: '分隔线', x: portrait ? 42 : 33, y: top, w: portrait ? 30 : 44, h: .12, fill: '#ffffff', opacity: .27 }),
        text(b, '01', { name: '课号', x: end - 1.25, y: top, size: portrait ? 6.1 : 4.6, color: white, pin: 'right', weight: 800, font: 'unbounded', italic: true, ls: -.19 }),
        path(b, 'M0 10L4 0H5.5L1.5 10Z', {name: '课号斜线', vb: [5.5, 10], x: end - .8, y: top - 1.9, w: 2.1, h: 3.8, fill: red }),
        text(b, '60', { name: '总课数', x: end + 1.59, y: top + .63, pin: 'left', size: portrait ? 3.05 : 2.5, color: '#f3dbe4', italic: true, font: 'unbounded', weight: 800 }),
        text(b, '认识', { name: '标题前半', ...bold, x: portrait ? 5.65 : 5.25, y: first, pin: 'left', size: hero, color: white, ls: -.52 }),
        text(b, '剪辑高手', { name: '标题后半', ...bold, x: y(4.85, 4.85, 36.35, 31.15), y: y(64, 52.7, 20.7, 14.9), size: hero, pin: 'left', color: '#ff7387', color2: '#ff144e', ls: portrait ? -.54 : -.35 }),
        path(b, 'M0 1L.4 0H6.4L6 1Z', { name: '副标题引线', x: 6.8, y: y(84, 70, 31.3, 23.3), w: portrait ? 6 : 4, h: .6, vb: [6.4, 1], fill: red }),
        text(b, '看懂 4 个核心面板', { name: '本课要点', x: portrait ? 14 : 12, y: y(84.35, 70.35, 31.65, 23.65), pin: 'left', size: y(5.25, 5, 3.7, 2.75), color: white, weight: 700, ls: .16 })
      ]
    })
  }
}
