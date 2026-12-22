/**
 * 回忆录（照片幻灯片）的目录（纯数据 + 名字解析，自检直接测）。
 * 引擎是 resources/mg/kit/memoir.js（window.MGMemoir），这里的 key 和引擎的一一对应（自检会比）。
 *
 * ## 参考片里学到的（参考/视频风格/文字动画/3D Picture Gallery Slideshow，25 秒 60fps，逐帧看过）
 *
 * - 暖奶油底 + 软光斑，几十张白边照片散在三维空间不同深度：远的小、虚，近的大、更虚（景深）；照片都正对镜头，几乎不转。
 * - 一次一张主照片对焦、居中、占画面一半高：白边、软阴影，右下角压一句白色手写体（Happy Moments / Best Moments …，横图压在右上角）。
 * - 镜头在主照片之间走：前推 + 横移（上一张变大、虚着滑出画面）、横移、升降；焦点跟着从上一张换到下一张；
 *   前推那几段路上有近处的照片糊着从镜头前扫过去（16 秒那几帧整屏都是糊的照片）。
 * - 开场从黑里淡入，从第一张主照片贴脸（糊的）往后拉开；结尾往最后一张里推、整片淡到奶油底，
 *   正中一行手写体片名（粉红，带几颗描边的心）淡入、停两秒，再淡到白。
 *
 * ## 扩展的五种（同一套「照片 + 一句话 + 片头片尾」）
 *
 * 拍立得叠放、胶片回放、时光轴、老照片推移（Ken Burns）、环形相册 —— 见 MEMOIR_STYLES 的 desc。
 */

export type MemoirStyle = { key: string; name: string; desc: string; theme: string; sec: number; bestFor: string }

export const MEMOIR_STYLES: ReadonlyArray<MemoirStyle> = [
  {
    key: 'gallery3d',
    name: '3D 相册',
    desc: '参考片那种：暖底 + 光斑，几十张白边照片散在三维里（远的小、虚），一次一张主照片对焦居中、右下角一句白色手写体；镜头在主照片之间前推 / 横移 / 升降、焦点跟着换，路上近处的照片糊着扫过去；开场贴脸往后拉开，结尾推进去淡到底色、手写体片名',
    theme: 'cream',
    sec: 2.7,
    bestFor: '情侣 / 纪念日 / 婚礼 / 家庭 / 毕业、照片多（8 张以上更好看）'
  },
  {
    key: 'polaroid',
    name: '拍立得叠放',
    desc: '木桌上一张张拍立得从镜头这边落下来叠成一堆（落下时阴影由大变小），照片从发白慢慢显影，底边马克笔手写一句话；镜头跟着最新那张，最后拉远看整堆',
    theme: 'table',
    sec: 2.5,
    bestFor: '旅行 / 闺蜜 / 生活记录、手作感、温馨'
  },
  {
    key: 'filmstrip',
    name: '胶片回放',
    desc: '一条 35mm 胶片（齿孔、片边字）斜着横过画面，一格一格往前走，正中那格最亮，背后是这张照片放大虚化的投影；下面打字机字幕 + 日期，颗粒、放映闪烁、暗角。竖屏时胶片竖着走',
    theme: 'film',
    sec: 2.5,
    bestFor: '怀旧 / 纪录 / 电影感、年代感的老照片'
  },
  {
    key: 'timeline',
    name: '时光轴',
    desc: '一条线一路画过去，每到一个节点圆点弹出来、照片从节点长出来（上下交替），旁边大号日期 + 一句话，镜头沿着线平移；竖屏时线竖着往下',
    theme: 'paper',
    sec: 2.7,
    bestFor: '成长记录 / 恋爱纪念 / 公司大事记、有日期的照片'
  },
  {
    key: 'kenburns',
    name: '老照片推移',
    desc: '一张一张整屏、慢慢推拉平移（Ken Burns），叠化 + 漏光转场；棕褐调色、颗粒、灰尘划痕、轻微抖动、电影黑边，左下打字机字幕、右下橙色相机日期戳；竖图放横屏整张放进来、背后垫它自己的虚化',
    theme: 'sepia',
    sec: 3.4,
    bestFor: '追忆 / 悼念 / 老家 / 爷爷奶奶、照片少也好看'
  },
  {
    key: 'carousel',
    name: '环形相册',
    desc: '照片围成一圈立在镜面地板上，转一格换一张到正前方（对焦、最亮），两边的往后绕、变小变暗变虚，地上有倒影；下面一句手写体',
    theme: 'nightGold',
    sec: 2.5,
    bestFor: '年会 / 颁奖 / 生日 / 作品集、夜色金色调'
  }
]

export const MEMOIR_THEMES: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  { key: 'cream', name: '暖奶油', desc: '暖奶油底 + 软光斑、暖色褪色调，片名粉红（3D 相册默认，参考片那种）' },
  { key: 'blush', name: '粉色浪漫', desc: '浅粉底、粉色光斑，片尾默认带描边爱心（情人节 / 婚礼 / 求婚）' },
  { key: 'sepia', name: '旧时光', desc: '深棕底、棕褐去色、重颗粒 + 灰尘划痕 + 放映闪烁（老照片推移默认）' },
  { key: 'nightGold', name: '夜色金', desc: '近黑底 + 金色光斑、金色片名，片尾默认星光（环形相册默认）' },
  { key: 'film', name: '胶片暗房', desc: '暗房黑、暖橙高光、颗粒 + 闪烁 + 灰尘（胶片回放默认）' },
  { key: 'paper', name: '纸页', desc: '真实米白纸面照片、深字 + 砖红线和日期（时光轴默认）' },
  { key: 'table', name: '木桌', desc: '真实木桌照片 + 台灯暖光（拍立得叠放默认）' },
  { key: 'mint', name: '清新薄荷', desc: '浅薄荷底、白光斑、墨绿片名，片尾默认星光（毕业 / 青春 / 夏天）' }
]

export const MEMOIR_FONTS: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  { key: 'script', name: '手写花体', desc: '参考片那种连笔手写（Windows 上落到 Segoe Script；中文马善政 / 霞鹜文楷 / 楷体），3D 相册 / 环形相册默认' },
  { key: 'marker', name: '马克笔', desc: '写在相纸上的马克笔字（Ink Free / 站酷快乐体），拍立得默认' },
  { key: 'type', name: '打字机', desc: '打字机等宽字（Courier），胶片 / 老照片默认' },
  { key: 'serif', name: '衬线', desc: '书卷衬线（Georgia / 思源宋体），时光轴默认' },
  { key: 'sans', name: '黑体', desc: '干净的无衬线（思源黑体）' }
]

export const MEMOIR_DECOS: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'none', name: '不要点缀' },
  { key: 'hearts', name: '描边爱心（参考片片尾那种）' },
  { key: 'sparkle', name: '闪烁星光' }
]

const norm = (v: unknown): string => (typeof v === 'string' ? v.trim().toLowerCase().replace(/[\s_-]+/g, '') : '')
function resolveIn(list: ReadonlyArray<{ key: string; name: string }>, v: unknown): string | null {
  const s = norm(v)
  if (!s) return null
  const hit = list.find((x) => norm(x.key) === s || norm(x.name) === s) ?? list.find((x) => norm(x.name).includes(s) || s.includes(norm(x.name)))
  return hit ? hit.key : null
}
const STYLE_ALIASES: Record<string, string> = {
  相册: 'gallery3d', '3d相册': 'gallery3d', 立体相册: 'gallery3d', 景深相册: 'gallery3d', 画廊: 'gallery3d', 照片墙: 'gallery3d', gallery: 'gallery3d', '3dgallery': 'gallery3d', 参考片: 'gallery3d',
  拍立得: 'polaroid', 宝丽来: 'polaroid', 相纸: 'polaroid', 照片堆: 'polaroid', 叠照片: 'polaroid', instax: 'polaroid',
  胶片: 'filmstrip', 胶卷: 'filmstrip', 菲林: 'filmstrip', 底片: 'filmstrip', 放映: 'filmstrip', film: 'filmstrip',
  时光轴: 'timeline', 时间轴: 'timeline', 时间线: 'timeline', 编年: 'timeline', 大事记: 'timeline', 成长记录: 'timeline',
  老照片: 'kenburns', 推拉: 'kenburns', 推移: 'kenburns', 怀旧: 'kenburns', 复古: 'kenburns', 幻灯片: 'kenburns', slideshow: 'kenburns', 肯伯恩斯: 'kenburns',
  环形: 'carousel', 转盘: 'carousel', 旋转相册: 'carousel', 圆环: 'carousel', 走马灯: 'carousel', coverflow: 'carousel', ring: 'carousel'
}
const THEME_ALIASES: Record<string, string> = {
  奶油: 'cream', 暖色: 'cream', 暖黄: 'cream', 米色: 'cream',
  粉色: 'blush', 浪漫: 'blush', 情人节: 'blush', 婚礼: 'blush', 粉: 'blush', pink: 'blush',
  怀旧: 'sepia', 棕褐: 'sepia', 老照片: 'sepia', 复古: 'sepia', 旧照片: 'sepia',
  黑金: 'nightGold', 夜色: 'nightGold', 金色: 'nightGold', 夜晚: 'nightGold', gold: 'nightGold', nightgold: 'nightGold',
  暗房: 'film', 胶片黑: 'film', 胶片: 'film',
  纸: 'paper', 纸张: 'paper', 米白纸: 'paper',
  木桌: 'table', 桌面: 'table', 木头: 'table', wood: 'table',
  薄荷: 'mint', 清新: 'mint', 绿色: 'mint', 夏天: 'mint'
}
export const resolveMemoirStyle = (v: unknown): string | null => resolveIn(MEMOIR_STYLES, v) ?? STYLE_ALIASES[norm(v)] ?? null
export const resolveMemoirTheme = (v: unknown): string | null => resolveIn(MEMOIR_THEMES, v) ?? THEME_ALIASES[norm(v)] ?? null
export const resolveMemoirFont = (v: unknown): string | null => resolveIn(MEMOIR_FONTS, v)
export const resolveMemoirDeco = (v: unknown): string | null => {
  const s = norm(v)
  if (!s) return null
  if (['none', 'off', '不要', '无'].includes(s)) return 'none'
  if (['hearts', 'heart', '爱心', '心', '心形'].includes(s)) return 'hearts'
  if (['sparkle', 'sparkles', 'star', 'stars', '星光', '星星', '闪光'].includes(s)) return 'sparkle'
  return null
}

/** 场景页面：回忆录引擎，参数在 MG.params.memoir（照片在 params.__assets） */
export const MEMOIR_SCENE_HTML = ['<script src="kb-mg://lib/mg/kit/memoir.js"></script>', '<script>MGMemoir.mount(MG.params.memoir)</script>', ''].join('\n')

/** 一场回忆录最多放几张照片（再多渲染太慢、也看不过来 —— 分几个场景） */
export const MEMOIR_MAX_PHOTOS = 60
