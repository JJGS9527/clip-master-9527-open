import { threadworkLayout, threadworkNames } from './threadworkStage'
import type { Rect } from './deckKit'
import { editorCaptionRange, isShortVideoPortrait } from './subtitleLayout'

export type IllustratedKind = 'comic' | 'sketch' | 'color' | 'watercolor' | 'cartoon' | 'risograph' | 'foldout' | 'woodland' | 'threadwork'

export type IllustratedLayout = {
  card: Rect
  host: Rect
  material: Rect
  keyword: Rect
  keypoint: Rect
  subtitle: Rect
  decor: Rect
}

type Lane = 'mast' | 'legend' | 'folio' | 'endnote' | 'inner' | 'left' | 'right' | 'leftFlag' | 'rightFlag' | 'title' | 'plateLead' | 'plateTrail' | 'gatefold' | 'foldback'
type FilmAxis = 'side' | 'stack'
type WindowAlignment = 'flush' | 'air' | 'shelf' | 'stair' | 'inward'
type Order = 'host' | 'material'
type Blueprint = readonly [Lane, FilmAxis, Order, number, WindowAlignment]
type Scene = readonly [name: string, landscape: Blueprint, portrait: Blueprint]

const COMIC: readonly Scene[] = [
  ['跨页对白', ['inner', 'side', 'host', 0.48, 'stair'], ['inner', 'stack', 'host', 0.50, 'stair']],
  ['动作先声', ['mast', 'side', 'material', 0.63, 'shelf'], ['mast', 'stack', 'material', 0.59, 'shelf']],
  ['镜头外反应', ['rightFlag', 'side', 'material', 0.58, 'air'], ['right', 'stack', 'material', 0.54, 'stair']],
  ['问答并列', ['legend', 'side', 'host', 0.50, 'flush'], ['legend', 'side', 'host', 0.50, 'flush']],
  ['对白切页', ['endnote', 'stack', 'host', 0.41, 'inward'], ['endnote', 'stack', 'host', 0.43, 'air']],
  ['旁白入格', ['left', 'side', 'host', 0.47, 'shelf'], ['leftFlag', 'stack', 'host', 0.53, 'inward']],
  ['线索格展开', ['folio', 'side', 'material', 0.57, 'inward'], ['folio', 'stack', 'material', 0.62, 'inward']],
  ['冲击大格', ['title', 'side', 'material', 0.65, 'air'], ['title', 'stack', 'material', 0.61, 'flush']],
  ['来回对话', ['inner', 'side', 'material', 0.52, 'air'], ['inner', 'stack', 'material', 0.41, 'inward']],
  ['反应落版', ['right', 'side', 'host', 0.60, 'stair'], ['mast', 'stack', 'host', 0.60, 'air']],
  ['长镜条漫', ['legend', 'stack', 'material', 0.57, 'flush'], ['legend', 'stack', 'material', 0.64, 'shelf']],
  ['小格前奏', ['leftFlag', 'side', 'host', 0.36, 'inward'], ['rightFlag', 'stack', 'host', 0.40, 'stair']],
  ['回忆双格', ['mast', 'side', 'host', 0.42, 'air'], ['mast', 'side', 'host', 0.45, 'air']],
  ['补帧取证', ['rightFlag', 'stack', 'material', 0.60, 'stair'], ['endnote', 'stack', 'material', 0.55, 'inward']],
  ['线稿原图', ['left', 'stack', 'material', 0.48, 'shelf'], ['title', 'side', 'material', 0.50, 'stair']],
  ['悬念翻牌', ['folio', 'stack', 'host', 0.62, 'stair'], ['folio', 'stack', 'host', 0.56, 'air']],
  ['连环转述', ['leftFlag', 'side', 'material', 0.46, 'flush'], ['leftFlag', 'stack', 'material', 0.46, 'flush']],
  ['第一视角', ['title', 'side', 'host', 0.54, 'shelf'], ['title', 'stack', 'host', 0.54, 'stair']],
  ['逆向分格', ['right', 'side', 'material', 0.45, 'shelf'], ['rightFlag', 'side', 'material', 0.55, 'inward']],
  ['末格定音', ['endnote', 'side', 'material', 0.59, 'flush'], ['legend', 'stack', 'host', 0.61, 'shelf']]
]

const SKETCH: readonly Scene[] = [
  ['研究页侧签', ['right', 'side', 'material', 0.58, 'shelf'], ['folio', 'stack', 'material', 0.58, 'air']],
  ['石墨双幅', ['folio', 'side', 'host', 0.49, 'air'], ['legend', 'stack', 'host', 0.52, 'stair']],
  ['局部手记', ['leftFlag', 'side', 'material', 0.57, 'stair'], ['leftFlag', 'stack', 'material', 0.53, 'inward']],
  ['描摹前后', ['inner', 'side', 'material', 0.51, 'flush'], ['inner', 'stack', 'material', 0.48, 'flush']],
  ['上缘样本', ['legend', 'stack', 'material', 0.58, 'inward'], ['legend', 'stack', 'material', 0.62, 'inward']],
  ['图边评注', ['left', 'side', 'host', 0.54, 'air'], ['left', 'stack', 'host', 0.51, 'shelf']],
  ['草图图录', ['title', 'side', 'material', 0.62, 'shelf'], ['title', 'stack', 'material', 0.59, 'shelf']],
  ['双段笔势', ['endnote', 'stack', 'host', 0.44, 'shelf'], ['endnote', 'stack', 'host', 0.43, 'inward']],
  ['纹理显影', ['mast', 'side', 'material', 0.61, 'inward'], ['mast', 'stack', 'material', 0.63, 'stair']],
  ['尺规边注', ['rightFlag', 'side', 'host', 0.56, 'inward'], ['rightFlag', 'stack', 'host', 0.52, 'flush']],
  ['透视参照', ['left', 'stack', 'material', 0.52, 'air'], ['left', 'stack', 'material', 0.53, 'air']],
  ['剪裁比较', ['mast', 'side', 'host', 0.50, 'stair'], ['mast', 'side', 'host', 0.50, 'stair']],
  ['边线索引', ['right', 'side', 'host', 0.43, 'inward'], ['right', 'stack', 'material', 0.57, 'air']],
  ['观察格', ['folio', 'stack', 'material', 0.49, 'stair'], ['folio', 'stack', 'host', 0.55, 'shelf']],
  ['转面示教', ['leftFlag', 'stack', 'host', 0.57, 'flush'], ['leftFlag', 'stack', 'host', 0.57, 'flush']],
  ['记录页对照', ['legend', 'side', 'material', 0.46, 'stair'], ['legend', 'side', 'material', 0.47, 'air']],
  ['留白主像', ['title', 'side', 'host', 0.58, 'air'], ['title', 'stack', 'host', 0.62, 'inward']],
  ['引文夹页', ['inner', 'side', 'host', 0.47, 'inward'], ['inner', 'stack', 'host', 0.41, 'stair']],
  ['校对摘页', ['endnote', 'side', 'material', 0.56, 'air'], ['endnote', 'stack', 'material', 0.49, 'flush']],
  ['卷末自检', ['rightFlag', 'stack', 'material', 0.56, 'shelf'], ['rightFlag', 'stack', 'material', 0.63, 'stair']]
]

const COLOR: readonly Scene[] = [
  ['错落色面', ['title', 'side', 'host', 0.56, 'stair'], ['rightFlag', 'stack', 'host', 0.52, 'stair']],
  ['双焦同屏', ['mast', 'side', 'host', 0.50, 'flush'], ['mast', 'side', 'host', 0.50, 'flush']],
  ['色阶转换', ['leftFlag', 'stack', 'material', 0.59, 'inward'], ['inner', 'stack', 'material', 0.58, 'shelf']],
  ['原样大幅', ['left', 'side', 'material', 0.63, 'shelf'], ['left', 'stack', 'material', 0.60, 'flush']],
  ['数字侧座', ['right', 'side', 'host', 0.48, 'flush'], ['right', 'stack', 'host', 0.58, 'inward']],
  ['色条下签', ['legend', 'side', 'material', 0.58, 'air'], ['legend', 'stack', 'material', 0.62, 'air']],
  ['概念对位', ['inner', 'side', 'host', 0.42, 'shelf'], ['inner', 'stack', 'host', 0.42, 'air']],
  ['颜色对照', ['folio', 'side', 'material', 0.51, 'stair'], ['folio', 'side', 'material', 0.51, 'stair']],
  ['四角索引', ['endnote', 'stack', 'host', 0.60, 'flush'], ['endnote', 'stack', 'host', 0.56, 'inward']],
  ['形块轮转', ['rightFlag', 'side', 'material', 0.61, 'air'], ['mast', 'stack', 'material', 0.64, 'shelf']],
  ['上层演示', ['mast', 'stack', 'material', 0.55, 'shelf'], ['title', 'stack', 'material', 0.54, 'flush']],
  ['双面提案', ['right', 'stack', 'material', 0.46, 'air'], ['rightFlag', 'stack', 'material', 0.45, 'flush']],
  ['原理条幅', ['legend', 'stack', 'host', 0.60, 'stair'], ['legend', 'stack', 'host', 0.57, 'stair']],
  ['层叠步骤', ['folio', 'stack', 'host', 0.47, 'air'], ['folio', 'stack', 'host', 0.46, 'inward']],
  ['几何主张', ['title', 'side', 'material', 0.57, 'inward'], ['title', 'stack', 'host', 0.58, 'shelf']],
  ['色块侧题', ['leftFlag', 'side', 'host', 0.39, 'shelf'], ['leftFlag', 'stack', 'host', 0.44, 'stair']],
  ['高低对比', ['endnote', 'side', 'host', 0.53, 'stair'], ['endnote', 'side', 'host', 0.47, 'air']],
  ['并列结论', ['inner', 'side', 'material', 0.48, 'flush'], ['inner', 'side', 'material', 0.48, 'flush']],
  ['字体留白', ['left', 'side', 'host', 0.49, 'air'], ['left', 'stack', 'host', 0.48, 'air']],
  ['斜阶回落', ['rightFlag', 'side', 'host', 0.58, 'stair'], ['rightFlag', 'side', 'material', 0.55, 'inward']]
]

const WATERCOLOR: readonly Scene[] = [
  ['湿边留白', ['folio', 'side', 'material', 0.62, 'inward'], ['folio', 'stack', 'material', 0.60, 'inward']],
  ['浅滩序章', ['mast', 'side', 'host', 0.54, 'shelf'], ['mast', 'stack', 'host', 0.52, 'air']],
  ['流云换面', ['legend', 'side', 'material', 0.52, 'air'], ['inner', 'stack', 'material', 0.55, 'stair']],
  ['潮汐纵页', ['endnote', 'stack', 'material', 0.59, 'stair'], ['endnote', 'stack', 'material', 0.62, 'stair']],
  ['涂色诗签', ['right', 'side', 'host', 0.47, 'inward'], ['right', 'stack', 'host', 0.48, 'air']],
  ['水缘贴页', ['leftFlag', 'side', 'material', 0.56, 'flush'], ['leftFlag', 'stack', 'material', 0.54, 'flush']],
  ['结晶侧记', ['title', 'stack', 'host', 0.43, 'shelf'], ['title', 'stack', 'host', 0.46, 'shelf']],
  ['等深双窗', ['inner', 'side', 'host', 0.50, 'flush'], ['inner', 'stack', 'host', 0.50, 'flush']],
  ['月白空页', ['legend', 'stack', 'material', 0.47, 'inward'], ['legend', 'stack', 'material', 0.49, 'inward']],
  ['花影旁题', ['rightFlag', 'side', 'material', 0.60, 'stair'], ['rightFlag', 'stack', 'material', 0.58, 'stair']],
  ['颜料小样', ['left', 'side', 'host', 0.56, 'air'], ['mast', 'side', 'host', 0.49, 'shelf']],
  ['云脚延伸', ['mast', 'stack', 'material', 0.56, 'air'], ['mast', 'stack', 'material', 0.57, 'inward']],
  ['水面倒视', ['folio', 'side', 'host', 0.46, 'stair'], ['folio', 'stack', 'host', 0.45, 'stair']],
  ['色晕并肩', ['right', 'side', 'material', 0.49, 'air'], ['legend', 'side', 'material', 0.48, 'inward']],
  ['颜料轨迹', ['leftFlag', 'stack', 'host', 0.57, 'inward'], ['leftFlag', 'stack', 'host', 0.57, 'stair']],
  ['水草底栏', ['endnote', 'side', 'host', 0.56, 'inward'], ['endnote', 'stack', 'host', 0.60, 'air']],
  ['湿纸摘引', ['title', 'side', 'material', 0.60, 'air'], ['title', 'side', 'material', 0.53, 'air']],
  ['露白细节', ['inner', 'side', 'material', 0.60, 'inward'], ['left', 'stack', 'material', 0.63, 'inward']],
  ['晾纸过程', ['rightFlag', 'stack', 'host', 0.53, 'stair'], ['rightFlag', 'stack', 'host', 0.54, 'shelf']],
  ['远岸余韵', ['left', 'side', 'material', 0.59, 'shelf'], ['legend', 'stack', 'host', 0.52, 'shelf']]
]

const CARTOON: readonly Scene[] = [
  ['双人开场', ['legend', 'side', 'host', 0.58, 'shelf'], ['legend', 'stack', 'host', 0.52, 'shelf']],
  ['动作跟拍', ['mast', 'side', 'material', 0.58, 'stair'], ['mast', 'stack', 'material', 0.60, 'stair']],
  ['道具近镜', ['title', 'side', 'material', 0.60, 'inward'], ['title', 'stack', 'material', 0.56, 'inward']],
  ['反应转场', ['rightFlag', 'side', 'host', 0.60, 'air'], ['rightFlag', 'stack', 'host', 0.54, 'air']],
  ['上下接力', ['inner', 'side', 'material', 0.50, 'stair'], ['inner', 'stack', 'material', 0.47, 'stair']],
  ['动线往返', ['leftFlag', 'side', 'host', 0.51, 'stair'], ['leftFlag', 'stack', 'host', 0.55, 'inward']],
  ['角色小剧场', ['folio', 'side', 'host', 0.57, 'air'], ['folio', 'stack', 'host', 0.56, 'air']],
  ['表情双格', ['mast', 'side', 'host', 0.49, 'flush'], ['mast', 'side', 'host', 0.49, 'flush']],
  ['机关开盖', ['endnote', 'stack', 'material', 0.61, 'shelf'], ['endnote', 'stack', 'material', 0.61, 'shelf']],
  ['一主一副', ['left', 'side', 'material', 0.49, 'inward'], ['left', 'stack', 'material', 0.52, 'stair']],
  ['互动旁白', ['right', 'side', 'host', 0.48, 'flush'], ['legend', 'stack', 'material', 0.61, 'inward']],
  ['踩点小栏', ['legend', 'stack', 'material', 0.55, 'stair'], ['legend', 'side', 'material', 0.54, 'stair']],
  ['画册道具墙', ['leftFlag', 'stack', 'material', 0.49, 'shelf'], ['leftFlag', 'stack', 'material', 0.46, 'air']],
  ['动作分解', ['rightFlag', 'stack', 'material', 0.58, 'inward'], ['rightFlag', 'stack', 'material', 0.56, 'flush']],
  ['张力对位', ['inner', 'side', 'host', 0.42, 'air'], ['inner', 'stack', 'host', 0.43, 'inward']],
  ['放学短镜', ['folio', 'stack', 'material', 0.56, 'shelf'], ['folio', 'stack', 'material', 0.58, 'stair']],
  ['物件跑位', ['right', 'side', 'material', 0.57, 'shelf'], ['right', 'stack', 'material', 0.57, 'inward']],
  ['周末副页', ['left', 'side', 'host', 0.44, 'air'], ['left', 'side', 'host', 0.47, 'air']],
  ['结尾回声', ['endnote', 'side', 'host', 0.59, 'stair'], ['endnote', 'stack', 'host', 0.60, 'flush']],
  ['聚拢散场', ['title', 'stack', 'host', 0.57, 'inward'], ['title', 'stack', 'host', 0.57, 'stair']]
]

const RISOGRAPH: readonly Scene[] = [
  ['套色起版', ['plateLead', 'side', 'host', 0.55, 'stair'], ['plateLead', 'stack', 'host', 0.52, 'stair']],
  ['双色压样', ['legend', 'side', 'material', 0.56, 'flush'], ['legend', 'stack', 'material', 0.56, 'flush']],
  ['边印校号', ['leftFlag', 'side', 'host', 0.53, 'inward'], ['leftFlag', 'stack', 'host', 0.53, 'inward']],
  ['点阵换版', ['inner', 'side', 'material', 0.48, 'shelf'], ['inner', 'stack', 'material', 0.45, 'shelf']],
  ['叠印右页', ['right', 'side', 'material', 0.50, 'shelf'], ['right', 'stack', 'material', 0.46, 'shelf']],
  ['半调大版', ['title', 'stack', 'material', 0.60, 'stair'], ['title', 'stack', 'material', 0.64, 'stair']],
  ['四色右签', ['rightFlag', 'side', 'host', 0.62, 'inward'], ['rightFlag', 'stack', 'host', 0.62, 'inward']],
  ['滚筒放样', ['mast', 'side', 'material', 0.59, 'air'], ['mast', 'stack', 'material', 0.53, 'air']],
  ['左右检版', ['plateTrail', 'side', 'material', 0.51, 'stair'], ['plateTrail', 'side', 'material', 0.49, 'stair']],
  ['局部校色', ['folio', 'stack', 'host', 0.48, 'air'], ['folio', 'stack', 'host', 0.51, 'air']],
  ['纸边吸墨', ['left', 'side', 'material', 0.53, 'stair'], ['left', 'stack', 'material', 0.55, 'stair']],
  ['冲版条幅', ['legend', 'stack', 'host', 0.62, 'shelf'], ['legend', 'side', 'host', 0.61, 'shelf']],
  ['网点对读', ['inner', 'side', 'host', 0.49, 'air'], ['right', 'side', 'host', 0.48, 'air']],
  ['校准留样', ['endnote', 'side', 'material', 0.58, 'flush'], ['endnote', 'stack', 'material', 0.59, 'flush']],
  ['上下叠压', ['mast', 'stack', 'host', 0.55, 'shelf'], ['mast', 'side', 'host', 0.54, 'shelf']],
  ['双面错位', ['plateLead', 'stack', 'material', 0.60, 'shelf'], ['plateLead', 'side', 'material', 0.60, 'shelf']],
  ['色号换轨', ['leftFlag', 'stack', 'material', 0.54, 'air'], ['leftFlag', 'side', 'material', 0.53, 'air']],
  ['印记落款', ['endnote', 'stack', 'host', 0.54, 'stair'], ['endnote', 'side', 'host', 0.56, 'stair']],
  ['试纸前后', ['title', 'side', 'host', 0.46, 'inward'], ['title', 'side', 'host', 0.47, 'inward']],
  ['末印收版', ['plateTrail', 'stack', 'host', 0.58, 'inward'], ['plateTrail', 'stack', 'host', 0.56, 'inward']]
]

const FOLDOUT: readonly Scene[] = [
  ['左右开页', ['gatefold', 'side', 'host', 0.52, 'inward'], ['gatefold', 'stack', 'host', 0.52, 'inward']],
  ['封面侧袋', ['leftFlag', 'side', 'material', 0.60, 'stair'], ['leftFlag', 'stack', 'material', 0.57, 'stair']],
  ['转角回折', ['foldback', 'side', 'material', 0.44, 'shelf'], ['foldback', 'stack', 'material', 0.46, 'shelf']],
  ['窄页看景', ['left', 'side', 'host', 0.40, 'air'], ['left', 'stack', 'host', 0.43, 'air']],
  ['路签在前', ['title', 'side', 'material', 0.62, 'stair'], ['title', 'stack', 'material', 0.59, 'stair']],
  ['对页入场', ['inner', 'side', 'material', 0.55, 'inward'], ['inner', 'stack', 'material', 0.53, 'inward']],
  ['长页垂开', ['gatefold', 'stack', 'material', 0.55, 'stair'], ['right', 'side', 'material', 0.59, 'stair']],
  ['后页便签', ['endnote', 'side', 'host', 0.53, 'air'], ['endnote', 'stack', 'host', 0.55, 'air']],
  ['外沿旁白', ['right', 'side', 'host', 0.58, 'shelf'], ['right', 'stack', 'host', 0.54, 'shelf']],
  ['页签折回', ['foldback', 'stack', 'host', 0.59, 'inward'], ['rightFlag', 'side', 'host', 0.57, 'inward']],
  ['景宽边窄', ['folio', 'side', 'material', 0.63, 'air'], ['folio', 'stack', 'material', 0.59, 'air']],
  ['页角收纳', ['rightFlag', 'stack', 'material', 0.48, 'shelf'], ['left', 'stack', 'material', 0.49, 'shelf']],
  ['翻页回看', ['gatefold', 'side', 'material', 0.62, 'air'], ['gatefold', 'stack', 'material', 0.63, 'air']],
  ['前后相照', ['legend', 'side', 'host', 0.50, 'inward'], ['legend', 'stack', 'host', 0.50, 'inward']],
  ['引路夹页', ['mast', 'side', 'host', 0.58, 'flush'], ['mast', 'stack', 'host', 0.58, 'flush']],
  ['展开副章', ['inner', 'stack', 'host', 0.44, 'shelf'], ['inner', 'side', 'host', 0.46, 'shelf']],
  ['夹带一景', ['foldback', 'side', 'host', 0.41, 'stair'], ['foldback', 'stack', 'host', 0.43, 'stair']],
  ['后折留白', ['folio', 'stack', 'host', 0.64, 'shelf'], ['folio', 'side', 'host', 0.52, 'shelf']],
  ['末页贴签', ['legend', 'stack', 'material', 0.63, 'stair'], ['legend', 'side', 'material', 0.58, 'stair']],
  ['合页收束', ['endnote', 'side', 'material', 0.54, 'flush'], ['endnote', 'side', 'material', 0.56, 'flush']]
]

type Artboard = {
  scenes: readonly Scene[]
  card: readonly [horizontal: Rect, vertical: Rect]
  gap: readonly [horizontal: number, vertical: number]
  padding: readonly [horizontal: number, vertical: number]
  textHeight: readonly [horizontal: number, vertical: number]
  railWidth: readonly [horizontal: number, vertical: number]
}

const WOODLAND: readonly Scene[] = [
  ['风从坡下起', ['gatefold', 'side', 'material', .64, 'shelf'], ['folio', 'stack', 'host', .46, 'stair']],
  ['听见第一声', ['mast', 'side', 'host', .56, 'air'], ['leftFlag', 'side', 'host', .43, 'inward']],
  ['枝叶间的山', ['leftFlag', 'side', 'material', .62, 'inward'], ['title', 'side', 'material', .72, 'inward']],
  ['山路回身', ['rightFlag', 'side', 'host', .43, 'stair'], ['rightFlag', 'stack', 'material', .55, 'stair']],
  ['茶坡上行', ['legend', 'side', 'material', .68, 'shelf'], ['legend', 'side', 'material', .71, 'shelf']],
  ['树影移窗', ['inner', 'side', 'material', .57, 'air'], ['inner', 'side', 'host', .58, 'air']],
  ['山脚静处', ['left', 'stack', 'host', .52, 'shelf'], ['left', 'stack', 'host', .61, 'shelf']],
  ['近草贴镜', ['plateLead', 'side', 'material', .63, 'stair'], ['plateLead', 'side', 'material', .63, 'flush']],
  ['穿过矮篱', ['plateTrail', 'side', 'host', .48, 'shelf'], ['plateTrail', 'stack', 'material', .68, 'stair']],
  ['叶尖停留', ['folio', 'stack', 'material', .57, 'inward'], ['endnote', 'stack', 'host', .49, 'inward']],
  ['旧木窗旁', ['endnote', 'side', 'host', .38, 'stair'], ['right', 'stack', 'host', .52, 'air']],
  ['风扯布帘', ['leftFlag', 'stack', 'material', .54, 'air'], ['mast', 'side', 'material', .60, 'shelf']],
  ['屋檐下望', ['foldback', 'side', 'material', .66, 'flush'], ['foldback', 'stack', 'host', .52, 'flush']],
  ['浅金转身', ['right', 'side', 'host', .48, 'inward'], ['folio', 'side', 'material', .69, 'stair']],
  ['远处炊烟', ['legend', 'stack', 'material', .61, 'air'], ['legend', 'stack', 'host', .58, 'air']],
  ['暮色过脊', ['gatefold', 'stack', 'host', .44, 'stair'], ['gatefold', 'side', 'material', .65, 'shelf']],
  ['山谷亮灯', ['mast', 'side', 'material', .70, 'inward'], ['rightFlag', 'stack', 'host', .54, 'inward']],
  ['沿溪回望', ['left', 'side', 'host', .49, 'air'], ['title', 'side', 'host', .47, 'stair']],
  ['夜风掠过', ['inner', 'stack', 'material', .62, 'flush'], ['inner', 'stack', 'host', .51, 'stair']],
  ['留下最后一盏', ['title', 'side', 'material', .72, 'shelf'], ['mast', 'stack', 'host', .63, 'inward']]
]

const ARTBOARDS: Record<Exclude<IllustratedKind, 'threadwork'>, Artboard> = {
  comic: { scenes: COMIC, card: [[.028, .054, .972, .784], [.047, .045, .953, .787]], gap: [.013, .012], padding: [.019, .020], textHeight: [.155, .116], railWidth: [.247, .293] },
  sketch: { scenes: SKETCH, card: [[.049, .041, .946, .790], [.059, .042, .950, .784]], gap: [.021, .012], padding: [.025, .018], textHeight: [.133, .102], railWidth: [.262, .299] },
  color: { scenes: COLOR, card: [[.031, .041, .969, .790], [.035, .041, .965, .790]], gap: [.017, .013], padding: [.016, .017], textHeight: [.167, .134], railWidth: [.273, .297] },
  watercolor: { scenes: WATERCOLOR, card: [[.056, .036, .948, .785], [.048, .038, .952, .785]], gap: [.026, .018], padding: [.027, .023], textHeight: [.137, .112], railWidth: [.249, .289] },
  cartoon: { scenes: CARTOON, card: [[.041, .045, .959, .785], [.042, .047, .958, .789]], gap: [.020, .013], padding: [.023, .021], textHeight: [.163, .126], railWidth: [.280, .315] },
  risograph: { scenes: RISOGRAPH, card: [[.046, .049, .965, .790], [.043, .051, .955, .790]], gap: [.018, .015], padding: [.019, .019], textHeight: [.166, .129], railWidth: [.265, .285] },
  foldout: { scenes: FOLDOUT, card: [[.037, .038, .961, .790], [.047, .042, .951, .790]], gap: [.024, .018], padding: [.021, .018], textHeight: [.165, .137], railWidth: [.250, .280] },
  woodland: { scenes: WOODLAND, card: [[.028, .031, .970, .792], [.033, .031, .965, .792]], gap: [.019, .018], padding: [.018, .017], textHeight: [.144, .132], railWidth: [.252, .268] }
}

const H = 0
const V = 1
type Axis = typeof H | typeof V

/** Shared baseline and positive gutters for all of the two- and three-pane compositions. */
function partition(region: Rect, axis: Axis, factors: readonly [number, number], gutter: number): [Rect, Rect]
function partition(region: Rect, axis: Axis, factors: readonly [number, number, number], gutter: number): [Rect, Rect, Rect]
function partition(region: Rect, axis: Axis, factors: readonly number[], gutter: number): Rect[] {
  const length = region[axis + 2] - region[axis] - gutter * (factors.length - 1)
  const sum = factors.reduce((a, b) => a + b, 0)
  let start = region[axis]
  return factors.map((factor, index) => {
    const end = index === factors.length - 1 ? region[axis + 2] : start + length * factor / sum
    const segment: Rect = [...region]
    segment[axis] = start
    segment[axis + 2] = end
    start = end + gutter
    return segment
  })
}

function offset(region: Rect, axis: Axis, leading: number, trailing: number): Rect {
  const r: Rect = [...region]
  const span = region[axis + 2] - region[axis]
  r[axis] += span * leading
  r[axis + 2] -= span * trailing
  return r
}

function stagger(first: Rect, second: Rect, alignment: WindowAlignment, axis: Axis): [Rect, Rect] {
  const across = axis === H ? V : H
  switch (alignment) {
    case 'flush': return [first, second]
    case 'air': return [offset(first, across, .047, .14), offset(second, across, .138, .042)]
    case 'shelf': return [offset(first, across, 0, .047), offset(second, across, .231, 0)]
    case 'stair': return [offset(first, across, 0, .19), offset(second, across, .15, 0)]
    case 'inward': return [offset(first, across, .11, .018), offset(second, across, .016, .12)]
  }
}

type Lanes = { films: Rect; keyword: Rect; keypoint: Rect; decor: Rect }

function composeLanes(main: Rect, rule: Exclude<Lane, 'inner'>, gap: number, band: number, railWidth: number): Lanes {
  if (rule === 'plateLead' || rule === 'plateTrail') {
    const leading = rule === 'plateLead'
    const railShare = railWidth * .82
    const [left, right] = partition(main, H, leading ? [railShare, 1 - railShare] : [1 - railShare, railShare], gap)
    const [rail, page] = leading ? [left, right] : [right, left]
    const [imprint, stamp] = partition(offset(rail, V, .04, .045), V, leading ? [.34, .66] : [.54, .46], gap)
    const [upper, lower] = partition(page, V, leading ? [1 - band, band] : [band, 1 - band], gap)
    return {
      films: leading ? upper : lower,
      keyword: leading ? imprint : stamp,
      keypoint: leading ? lower : upper,
      decor: leading ? stamp : imprint
    }
  }
  if (rule === 'gatefold' || rule === 'foldback') {
    const opening = rule === 'gatefold'
    const header = band * (opening ? 1.07 : .89)
    const [top, films, bottom] = partition(main, V, [header, 1 - header * 2, header], gap)
    const [label, decor] = partition(offset(opening ? top : bottom, H, opening ? .33 : .24, opening ? .04 : .025), H, [.73, .27], gap)
    return { films, keyword: label, decor, keypoint: offset(opening ? bottom : top, H, opening ? .035 : .015, opening ? .22 : .16) }
  }
  if (rule === 'mast' || rule === 'legend') {
    const [top, bottom] = partition(main, V, rule === 'mast' ? [band, 1 - band] : [1 - band, band], gap)
    const strip = rule === 'mast' ? top : bottom
    const [keyword, keypoint, decor] = partition(strip, H, rule === 'mast' ? [.30, .58, .12] : [.26, .59, .15], gap)
    return { films: rule === 'mast' ? bottom : top, keyword, keypoint, decor }
  }
  if (rule === 'folio' || rule === 'endnote' || rule === 'title') {
    const titleAtTop = rule === 'title'
    const half = band * (rule === 'folio' ? .68 : .77)
    const [top, films, bottom] = partition(main, V, [half, 1 - 2 * half, half], gap)
    if (titleAtTop) {
      const [keypoint, decor] = partition(top, H, [.87, .13], gap)
      return { films, keypoint, decor, keyword: offset(bottom, H, 0, .55) }
    }
    if (rule === 'endnote') {
      const [keypoint, decor] = partition(bottom, H, [.82, .18], gap)
      return { films, keypoint, decor, keyword: offset(top, H, .43, 0) }
    }
    const [keyword, decor] = partition(offset(top, H, 0, .17), H, [.84, .16], gap)
    return { films, keyword, decor, keypoint: offset(bottom, H, .19, 0) }
  }
  const left = rule === 'left' || rule === 'leftFlag'
  const hasFlag = rule === 'leftFlag' || rule === 'rightFlag'
  const [rail, films] = (() => {
    const [a, b] = partition(main, H, left ? [railWidth, 1 - railWidth] : [1 - railWidth, railWidth], gap)
    return left ? [a, b] : [b, a]
  })()
  if (hasFlag) {
    const [header, clipSpace] = partition(films, V, [band, 1 - band], gap)
    const guides = offset(rail, V, .13, 0)
    const [keypoint, decor] = partition(guides, V, [.76, .24], gap)
    return { films: clipSpace, keyword: header, keypoint, decor }
  }
  const [keyword, keypoint, decor] = partition(offset(rail, V, .02, .045), V, [.23, .54, .23], gap)
  return { films, keyword, keypoint, decor }
}

function innerStrip(main: Rect, axis: Axis, hero: number, strip: number, gap: number): [Rect, Rect, Rect] {
  return partition(main, axis, [hero * (1 - strip), strip, (1 - hero) * (1 - strip)], gap)
}

/** The two leaves carry their own text rails on opposite sides of the fold. */
function composeFold(main: Rect, lane: 'gatefold' | 'foldback', axis: Axis, hero: number, gap: number): {
  rooms: [Rect, Rect]
  words: Omit<Lanes, 'films'>
} {
  const opening = lane === 'gatefold'
  const cross = axis === H ? V : H
  const crossShare = axis === H ? .19 : .25
  const [a, b] = partition(main, axis, [hero, 1 - hero], gap * 1.32)
  const [aTop, aBottom] = partition(a, cross, opening ? [crossShare, 1 - crossShare] : [1 - crossShare, crossShare], gap)
  const [bTop, bBottom] = partition(b, cross, opening ? [1 - crossShare, crossShare] : [crossShare, 1 - crossShare], gap)
  const [label, decor] = partition(opening ? aTop : aBottom, axis, opening ? [.72, .28] : [.56, .44], gap)
  const keypoint = opening ? bBottom : bTop
  return { rooms: opening ? [aBottom, bTop] : [aTop, bBottom], words: { keyword: label, keypoint, decor } }
}

/** Input aspect ratio is width / height. Indices refer to the matching numbered skill catalogue. */
export function illustratedLayout(kind: IllustratedKind, index: number, aspect: number, materialActive = true, nativeReading = false): IllustratedLayout {
  if (kind === 'threadwork') {
    const page=threadworkLayout(index, aspect)
    if (!nativeReading || !isShortVideoPortrait(aspect)) return page
    const [left,top,right,bottom]=page.material
    const [label,decor]=partition([page.keyword[0],page.keyword[1],page.decor[2],page.decor[3]],H,[.79,.21],.016)
    const [point,face]=partition([left,top,right,bottom],H,[.515,.485],.021)
    // Threaded cloth keeps its stitched header. Only the relationship
    // between its two windows and its note changes in the new mode.
    return {...page,keyword:label,decor,keypoint:point,
      host:materialActive?face:page.host,material:materialActive?page.host:face}
  }
  const artboard = ARTBOARDS[kind]
  const slot = Math.max(0, Math.min(artboard.scenes.length - 1, Number.isFinite(index) ? Math.trunc(index) : 0))
  const portrait = aspect < 1
  const orientation = portrait ? V : H
  const scene = artboard.scenes[slot]
  const [lane, filmAxis, order, hero, alignment] = scene[portrait ? 2 : 1]
  const axis = filmAxis === 'side' ? H : V
  const card: Rect = [...artboard.card[orientation]]
  card[3] = .982
  const gap = artboard.gap[orientation]
  const padding = artboard.padding[orientation]
  const band = artboard.textHeight[orientation]
  const main: Rect = [card[0] + padding, card[1] + padding * (portrait ? .64 : 1), card[2] - padding, card[3] - padding * .75]
  const [subTop, subBottom] = editorCaptionRange(aspect)
  const subtitle: Rect = [main[0], subTop, main[2], subBottom]
  main[3] = subtitle[1] - gap
  if (isShortVideoPortrait(aspect)) {
    const headline = band * (.8 + hero * .55)
    const topContent = lane === 'inner'
      ? composeLanes(main, order === 'host' ? 'leftFlag' : 'rightFlag', gap, headline, artboard.railWidth[V] * .76)
      : composeLanes(main, lane, gap, headline, artboard.railWidth[V])
    const { films, ...words } = topContent
    const broad: Rect = [main[0], subtitle[3] + gap, main[2], card[3] - padding * .75]
    if(nativeReading) {
      // Keep each artboard's paper, caption strip, headline and cut. A
      // shot change must not throw the presenter across the reading band.
      const nearLeft=kind==='sketch'||kind==='cartoon'||kind==='foldout'
      const leftRail=lane==='left'||lane==='leftFlag'||lane==='plateLead'
      const rightRail=lane==='right'||lane==='rightFlag'||lane==='plateTrail'
      const mast=leftRail||rightRail ? .245 : .136
      const side=(leftRail||rightRail)&&filmAxis==='side'
      const flip=side?rightRail:order==='host'
      const [a,b]=partition(main,side?H:V,side && flip?[1-mast,mast]:[mast,1-mast],gap)
      const [strip,subject]=side && flip?[b,a]:[a,b]
      const weight=kind==='comic'||kind==='color'?.75:kind==='woodland'?.72:.81
      const [first,last]=partition(strip,side?V:H,flip&&!side?[1-weight,weight]:[weight,1-weight],gap)
      const [keyword,decor]=flip&&!side?[last,first]:[first,last]
      const lower:Rect=[broad[0],broad[1]+.006,broad[2],Math.min(.951,broad[3])]
      const [l,r]=partition(lower,H,nearLeft?[.454,.546]:[.546,.454],gap*1.24)
      const [face,point]=nearLeft?[l,r]:[r,l]
      if(!materialActive) {
        const [note,art]=partition(lower,H,nearLeft?[.38,.62]:[.62,.38],gap)
        return {card,keyword:strip,decor:nearLeft?note:art,subtitle,host:subject,
          keypoint:nearLeft?art:note,material:face}
      }
      return {card,keyword,decor,subtitle,host:face,keypoint:point,material:subject}
    }
    const step = (1 - hero) * .25
    const lowerInsets: Record<WindowAlignment, [number, number]> = {
      flush: [0, 0], air: [step * .45, step * .45], shelf: [0, step * 1.45],
      stair: [step * 1.45, 0], inward: [step, step * .25]
    }
    const [lead, trail] = lowerInsets[alignment]
    const upper = filmAxis === 'side'
      ? offset(films, H, order === 'material' ? step * 1.85 : 0, order === 'host' ? step * 1.65 : 0)
      : offset(films, H, lead * .45, trail * .45)
    const portraits: [Rect, Rect] = [upper, offset(broad, H, lead, trail)]
    if (!materialActive) {
      // 没有素材时：真人只占字幕位上面那扇窗（不竖跨字幕带，人不会被字幕带横切一刀，也不在下格放第二个真人）；
      // 字幕位下面那格改放重点句签和这一款的装饰元素，不留空框。
      const lower = portraits[1]
      const [keypoint, decor] = partition(lower, H, [.64, .36], gap)
      return { card, keyword: words.keyword, keypoint, decor, subtitle, host: upper, material: lower }
    }
    return {
      card, ...words, subtitle,
      host: portraits[!materialActive || order === 'host' ? 0 : 1],
      material: portraits[!materialActive || order === 'host' ? 1 : 0]
    }
  }

  if (kind === 'woodland' && !materialActive) {
    const singleLane = lane === 'inner' || lane === 'gatefold' || lane === 'foldback' ? 'mast' : lane
    const { films, ...words } = composeLanes(main, singleLane, gap, band, artboard.railWidth[orientation])
    return { card, host: films, material: films, ...words, subtitle }
  }

  let rooms: [Rect, Rect]
  let words: Omit<Lanes, 'films'>
  if (lane === 'inner') {
    const stripShare = axis === H ? .24 : band
    const [first, seam, second] = innerStrip(main, axis, hero, stripShare, gap)
    const [keyword, keypoint, decor] = axis === H
      ? partition(offset(seam, V, .04, .05), V, [.22, .57, .21], gap)
      : partition(seam, H, [.28, .56, .16], gap)
    words = { keyword, keypoint, decor }
    rooms = [first, second]
  } else if (lane === 'gatefold' || lane === 'foldback') {
    ({ rooms, words } = composeFold(main, lane, axis, hero, gap))
  } else {
    const { films, ...lanes } = composeLanes(main, lane, gap, band, artboard.railWidth[orientation])
    rooms = partition(films, axis, [hero, 1 - hero], gap)
    words = lanes
  }
  const [first, second] = stagger(rooms[0], rooms[1], alignment, axis)
  const host = order === 'host' ? first : second
  const material = order === 'material' ? first : second
  return { card, host, material, ...words, subtitle }
}

export function illustratedLayoutNames(kind: IllustratedKind): readonly string[] {
  if (kind === 'threadwork') return threadworkNames()
  return ARTBOARDS[kind].scenes.map(([name]) => name)
}

