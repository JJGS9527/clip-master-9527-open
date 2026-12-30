import {
  clipDurationFrames,
  clipEndFrame,
  isEffectChainAsset,
  TRANSITION_PATH_PREFIX,
  type Asset,
  type Clip,
  type ClipTransitionEdge,
  type TransitionAlign
} from '@kb/project-schema'
import { type MotionParamDef, type MotionParamGroup, type MotionValues } from './motionParams'
import { paintMaterialTransition } from './transitionOverlays'
import { paintMotionTransition } from './transitionMotion'
import { paintEb1Transition } from './transitionEb1'
import { TEXT_MASK_TRANSITION_PARAMS, paintTextMaskTransition } from './fxKnockout'
import { isPluginEffectId } from './plugins/pluginIds'
import { paintPluginTransition, pluginTransitionAssets, pluginTransitionDef } from './plugins/pluginTransitions'

export { TRANSITION_PATH_PREFIX }

/**
 * 清单里 `durationFrames` 的基准帧率。
 *
 * 转场清单是按 30fps 写的（默认 18 帧 = 0.6 秒），工程帧率不一定是 30，
 * 所以取默认时长时要换算一次，否则 60fps 的工程里转场只有 0.3 秒。
 */
export const TRANSITION_DEF_FPS = 30

/** 某个转场预设在当前帧率下的默认过渡长度（帧）。 */
export function transitionDefaultFrames(def: TransitionAssetDef, fps: number): number {
  return Math.max(2, Math.round((def.durationFrames / TRANSITION_DEF_FPS) * Math.max(1, fps)))
}

export type TransitionCategory =
  | 'whip'
  | 'zoom'
  | 'flash'
  | 'slide'
  | 'wipe'
  | 'spin'
  | 'glitch'
  | 'light'
  | 'page'
  | 'fold3d'
  | 'overlay'
  /** 配套的转场（transitionEb1.ts，tr-eb1-：遮挡 / 四格切换 / 回忆白光 / 倒带 / 圆角窗展开 / 蜡笔涂满 / 漏光） */
  | 'eb1'
  /** 第三方插件提供的着色器转场（不在 TRANSITION_CATEGORIES 里：效果面板有插件转场时才多一栏） */
  | 'plugin'

export type TransitionAssetDef = {
  id: string
  name: string
  category: TransitionCategory
  durationFrames: number
  params: MotionParamDef[]
}

export const TRANSITION_CATEGORIES: Array<{ id: TransitionCategory | 'all'; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'eb1', label: '人物聚焦' },
  { id: 'whip', label: '甩镜' },
  { id: 'zoom', label: '推拉' },
  { id: 'flash', label: '闪白' },
  { id: 'slide', label: '滑动' },
  { id: 'wipe', label: '擦除' },
  { id: 'spin', label: '旋转' },
  { id: 'page', label: '翻页' },
  { id: 'fold3d', label: '立体' },
  { id: 'glitch', label: '故障' },
  { id: 'light', label: '光影' },
  { id: 'overlay', label: '叠加' }
]

export const TRANSITION_PARAM_GROUPS: Array<{ id: MotionParamGroup; label: string }> = [
  { id: 'look', label: '外观' }
]

function range(
  key: string,
  label: string,
  group: MotionParamGroup,
  min: number,
  max: number,
  step: number,
  fallback: number
): MotionParamDef {
  return { key, label, type: 'range', group, min, max, step, default: fallback }
}

const PARAMS: MotionParamDef[] = [range('amount', '强度', 'look', 0.3, 1.6, 0.01, 1)]

function item(id: string, name: string, category: TransitionCategory, durationFrames = 18): TransitionAssetDef {
  return { id, name, category, durationFrames, params: PARAMS }
}

export const TRANSITION_ASSETS: TransitionAssetDef[] = [
  // 配套（画法在 transitionEb1.ts）：只放在场景 / 情绪切换处，全片用同一类
  item('tr-eb1-occlude', '遮挡转场', 'eb1', 16),
  item('tr-eb1-quad', '四格切换', 'eb1', 30),
  item('tr-eb1-memory', '回忆白光', 'eb1', 24),
  item('tr-eb1-rewind', '倒带', 'eb1', 24),
  item('tr-eb1-window', '圆角窗展开', 'eb1', 20),
  item('tr-eb1-scribble', '蜡笔涂满', 'eb1', 30),
  item('tr-eb1-leak', '漏光转场', 'eb1', 20),
  item('tr-whip-left', '左甩', 'whip'),
  item('tr-whip-right', '右甩', 'whip'),
  item('tr-whip-up', '上甩', 'whip'),
  item('tr-whip-down', '下甩', 'whip'),
  item('tr-whip-diag', '对角甩', 'whip'),
  item('tr-blur-whip', '模糊甩镜', 'whip'),
  item('tr-shake-cut', '抖动切', 'whip'),
  item('tr-slam', '撞击切', 'whip'),
  item('tr-tilt-whip', '倾斜甩', 'whip'),
  item('tr-whoosh', '呼啸带过', 'whip'),
  item('tr-swipe-blur', '擦镜模糊', 'whip'),
  item('tr-roll-whip', '横摇甩', 'whip'),
  item('tr-zoom-in', '推镜', 'zoom'),
  item('tr-zoom-out', '拉镜', 'zoom'),
  item('tr-punch', '冲击变焦', 'zoom'),
  item('tr-zoom-rotate', '旋转推镜', 'zoom'),
  item('tr-dolly', '轨道推进', 'zoom'),
  item('tr-crash-zoom', '暴风变焦', 'zoom'),
  item('tr-match-zoom', '对位变焦', 'zoom'),
  item('tr-inout', '推拉对切', 'zoom'),
  item('tr-snap-zoom', '卡点放大', 'zoom'),
  item('tr-lens-push', '镜头前推', 'zoom'),
  item('tr-flash-white', '闪白', 'flash'),
  item('tr-flash-black', '闪黑', 'flash'),
  item('tr-flash-double', '双闪', 'flash'),
  item('tr-strobe', '频闪切', 'flash'),
  item('tr-fade-white', '白场', 'flash'),
  item('tr-fade-black', '黑场', 'flash'),
  item('tr-light-leak', '漏光转场', 'light'),
  item('tr-film-burn', '胶片烧灼', 'light'),
  item('tr-slide-left', '左滑', 'slide'),
  item('tr-slide-right', '右滑', 'slide'),
  item('tr-slide-up', '上滑', 'slide'),
  item('tr-slide-down', '下滑', 'slide'),
  item('tr-push-left', '左推', 'slide'),
  item('tr-push-up', '上推', 'slide'),
  item('tr-cover', '覆盖滑入', 'slide'),
  item('tr-uncover', '揭开滑出', 'slide'),
  item('tr-wipe-left', '左擦', 'wipe'),
  item('tr-wipe-right', '右擦', 'wipe'),
  item('tr-wipe-up', '上擦', 'wipe'),
  item('tr-iris', '圆形睁开', 'wipe'),
  item('tr-iris-close', '圆形闭上', 'wipe'),
  item('tr-clock', '时钟擦除', 'wipe'),
  item('tr-barn', '开合门', 'wipe'),
  item('tr-diag-wipe', '对角擦', 'wipe'),
  item('tr-blinds', '百叶窗', 'wipe'),
  item('tr-diamond', '菱形擦', 'wipe'),
  // 文字遮罩转场：下一段从大字里透出来、推进穿过字（排字和蒙版在 fxKnockout.ts，参数里能改字）
  { id: 'tr-text-mask', name: '文字遮罩（下一段从字里出来）', category: 'wipe', durationFrames: 30, params: TEXT_MASK_TRANSITION_PARAMS },
  item('tr-spin', '旋转', 'spin'),
  item('tr-spin-blur', '模糊旋转', 'spin'),
  item('tr-flip-h', '水平翻转', 'spin'),
  item('tr-flip-v', '垂直翻转', 'spin'),
  item('tr-cube', '立方体', 'spin'),
  item('tr-swirl', '漩涡', 'spin'),
  item('tr-glitch', '故障切', 'glitch'),
  item('tr-rgb', '色差切', 'glitch'),
  item('tr-pixel', '像素化', 'glitch'),
  item('tr-tv', '显像管', 'glitch'),
  item('tr-ripple', '水波', 'glitch'),
  item('tr-dissolve', '叠化', 'light'),
  item('tr-crosszoom', '交叉变焦', 'zoom'),
  item('tr-morph-blur', '模糊溶解', 'light'),
  item('tr-page-turn', '翻页', 'page'),
  item('tr-page-peel', '揭页', 'page'),
  item('tr-page-curl', '卷页', 'page'),
  item('tr-page-roll', '滚页', 'page'),
  item('tr-page-left', '左翻页', 'page'),
  item('tr-page-right', '右翻页', 'page'),
  item('tr-page-up', '上翻页', 'page'),
  item('tr-center-peel', '中缝揭开', 'page'),
  item('tr-peel-back', '回揭', 'page'),
  item('tr-corner-peel', '折角', 'page'),
  item('tr-book3d', '书本翻转', 'page'),
  item('tr-fold-up', '折起', 'page'),
  item('tr-fold-left', '左折叠', 'page'),
  item('tr-map-fold', '地图折', 'page'),
  item('tr-accordion', '手风琴折', 'page'),
  item('tr-cube-left', '立方左旋', 'fold3d'),
  item('tr-cube-right', '立方右旋', 'fold3d'),
  item('tr-cube-up', '立方上旋', 'fold3d'),
  item('tr-cube-down', '立方下旋', 'fold3d'),
  item('tr-card-flip', '卡片翻转', 'fold3d'),
  item('tr-card-h', '横卡翻转', 'fold3d'),
  item('tr-flip-over', '翻面', 'fold3d'),
  item('tr-swivel', '回旋', 'fold3d'),
  item('tr-spin-3d', '3D自旋', 'fold3d'),
  item('tr-tumble', '翻滚', 'fold3d'),
  item('tr-hinge-left', '左铰链', 'fold3d'),
  item('tr-hinge-right', '右铰链', 'fold3d'),
  item('tr-door-3d', '3D开门', 'fold3d'),
  item('tr-room', '房间转向', 'fold3d'),
  item('tr-coverflow', '封面流', 'fold3d'),
  item('tr-carousel', '旋转木马', 'fold3d'),
  item('tr-cylinder', '圆柱滚', 'fold3d'),
  item('tr-tunnel', '隧道穿入', 'fold3d'),
  item('tr-box-3d', '盒子推进', 'fold3d'),
  item('tr-tilt-3d', '透视倾倒', 'fold3d'),
  item('tr-swap-3d', '换位', 'fold3d'),
  item('tr-grid-flip', '宫格翻转', 'fold3d'),
  item('tr-tiles-flip', '瓷砖翻', 'fold3d'),
  item('tr-fan-3d', '扇形展开', 'fold3d'),
  item('tr-bounce-in', '弹入', 'slide'),
  item('tr-grid-slide', '九宫滑回', 'slide', 48),
  item('tr-wind', '风向擦', 'wipe'),
  item('tr-window-blinds', '窗口百叶', 'wipe'),
  item('tr-window-slice', '窗口切片', 'wipe'),
  item('tr-doom', '坠落条', 'wipe'),
  item('tr-tiles-wave', '波纹瓷砖', 'wipe'),
  item('tr-bowtie-h', '领结横', 'wipe'),
  item('tr-bowtie-v', '领结竖', 'wipe'),
  item('tr-circle-crop', '圆裁切', 'wipe'),
  item('tr-water-drop', '水滴开', 'wipe'),
  item('tr-box-wipe', '方框擦', 'wipe'),
  item('tr-iris-box', '方框睁开', 'wipe'),
  item('tr-iris-cross', '十字睁开', 'wipe'),
  item('tr-inset', '嵌入', 'wipe'),
  item('tr-mosaic-blocks', '马赛克块', 'wipe'),
  item('tr-random-sq', '随机方块', 'wipe'),
  item('tr-hex-tiles', '蜂窝块', 'wipe'),
  item('tr-checker', '棋盘', 'wipe'),
  item('tr-band-wipe', '条带擦', 'wipe'),
  item('tr-band-slide', '条带滑', 'slide'),
  item('tr-center-split', '中分', 'slide'),
  item('tr-split-h', '左右分开', 'slide'),
  item('tr-split-v', '上下分开', 'slide'),
  item('tr-squeeze-h', '横向挤压', 'slide'),
  item('tr-squeeze-v', '纵向挤压', 'slide'),
  item('tr-radial-wipe', '径向擦', 'wipe'),
  item('tr-angular', '扇角擦', 'wipe'),
  item('tr-pinwheel-wipe', '风车擦', 'wipe'),
  item('tr-wedge', '楔形擦', 'wipe'),
  item('tr-zigzag', '折线块', 'wipe'),
  item('tr-spiral-box', '螺旋盒', 'wipe'),
  item('tr-rotate-vanish', '旋消', 'spin'),
  item('tr-scale-in', '缩放进入', 'zoom'),
  item('tr-dir-warp', '定向扭曲', 'glitch'),
  item('tr-crosswarp', '交叉扭曲', 'glitch'),
  item('tr-morph-geo', '形态融合', 'light'),
  item('tr-linear-blur', '线性模糊', 'zoom'),
  item('tr-dreamy-zoom', '梦幻变焦', 'zoom'),
  item('tr-polka', '圆点幕', 'wipe'),
  item('tr-stereo', '立体对切', 'slide'),
  item('tr-whip-diag2', '对角甩反', 'whip'),
  item('tr-smash-down', '砸下', 'whip'),
  item('tr-dutch', '荷兰角甩', 'whip'),
  item('tr-blur-roll', '模糊横滚', 'whip'),
  item('tr-warp-zoom', '虫洞变焦', 'zoom'),
  item('tr-wormhole', '虫洞吸入', 'zoom'),
  item('tr-zoom-shake', '变焦抖动', 'zoom'),
  item('tr-zoom-spin-out', '旋出变焦', 'zoom'),
  item('tr-rack-focus', '焦点切换', 'zoom'),
  item('tr-stretch-v', '纵向拉伸', 'zoom'),
  item('tr-stretch-h', '横向拉伸', 'zoom'),
  item('tr-fade-gray', '灰场', 'flash'),
  item('tr-additive', '加色叠化', 'light'),
  item('tr-color-dip', '色浸', 'light'),
  item('tr-push-right', '右推', 'slide'),
  item('tr-push-down', '下推', 'slide'),
  item('tr-cover-up', '上覆盖', 'slide'),
  item('tr-cover-down', '下覆盖', 'slide'),
  item('tr-diag-slide', '对角滑', 'slide'),
  item('tr-conveyor', '传送带', 'slide'),
  item('tr-pan-left', '左摇移', 'slide'),
  item('tr-elastic', '弹性滑入', 'slide'),
  item('tr-bounce-left', '左弹入', 'slide'),
  item('tr-wipe-down', '下擦', 'wipe'),
  item('tr-barn-v', '上下开合', 'wipe'),
  item('tr-triangle', '三角擦', 'wipe'),
  item('tr-clock-rev', '逆时钟', 'wipe'),
  item('tr-comb-h', '梳状横', 'wipe'),
  item('tr-comb-v', '梳状竖', 'wipe'),
  item('tr-shred', '碎条', 'wipe'),
  item('tr-random-bars', '随机条', 'wipe'),
  item('tr-honeycomb', '蜂巢开', 'wipe'),
  item('tr-star-geo', '星形几何', 'wipe'),
  item('tr-puzzle', '拼图', 'wipe'),
  item('tr-circle-out', '圆关', 'wipe'),
  item('tr-spin-180', '半圈转', 'spin'),
  item('tr-spin-360', '整圈转', 'spin'),
  item('tr-vortex', '强漩涡', 'spin'),
  item('tr-orbit', '环绕', 'fold3d'),
  item('tr-ferris', '摩天轮', 'fold3d'),
  item('tr-gallery', '画廊', 'fold3d'),
  item('tr-airplane', '飞走', 'fold3d'),
  item('tr-fall-over', '摔倒', 'fold3d'),
  item('tr-switch', '对调转', 'fold3d'),
  item('tr-crush', '压扁', 'fold3d'),
  item('tr-fracture', '碎裂块', 'wipe'),
  item('tr-origami', '折纸', 'page'),
  item('tr-drape', '垂帘', 'page'),
  item('tr-window-3d', '3D窗', 'fold3d'),
  item('tr-doors-h', '上下门', 'fold3d'),
  item('tr-cards-cascade', '叠卡落下', 'fold3d'),
  item('tr-fly-through', '穿越', 'fold3d'),
  item('tr-box-unfold', '盒子展开', 'fold3d'),
  item('tr-prestige', '威望缩放', 'zoom'),
  item('tr-glitch-block', '块故障', 'glitch'),
  item('tr-slice-h', '横切错位', 'glitch'),
  item('tr-datamosh', '数据马赛克', 'glitch'),
  item('tr-skew', '斜切扭曲', 'glitch'),
  item('tr-wave', '波浪', 'glitch'),
  item('tr-twist', '扭转', 'spin'),
  item('tr-melt', '熔解', 'wipe'),
  item('tr-mirror', '镜像对切', 'slide'),
  item('tr-kaleido-spin', '万花筒转', 'spin'),
  item('tr-rotate-scale-fade', '旋缩淡', 'spin'),
  item('tr-simple-zoom-out', '简拉', 'zoom'),
  item('tr-left-right', '左右对进', 'slide'),
  item('tr-top-bottom', '上下对进', 'slide'),
  item('tr-rolls', '卷帘', 'wipe'),
  item('tr-whip-circle', '环甩', 'whip'),
  item('tr-recoil', '回弹甩', 'whip'),
  item('tr-snap-cut', '卡点切', 'whip'),
  item('tr-impact', '冲击切', 'whip'),
  item('tr-sway', '摇摆甩', 'whip'),
  item('tr-zoom-blur-in', '模糊推进', 'zoom'),
  item('tr-macro-zoom', '微距推进', 'zoom'),
  item('tr-kenburns', '缓推', 'zoom'),
  item('tr-punch-out', '冲击拉出', 'zoom'),
  item('tr-fish-eye', '鱼眼切', 'zoom'),
  item('tr-tiny-planet', '小行星', 'zoom'),
  item('tr-flash-warm', '暖闪', 'flash'),
  item('tr-flash-cool', '冷闪', 'flash'),
  item('tr-dip-blue', '蓝浸', 'flash'),
  item('tr-dip-orange', '橙浸', 'flash'),
  item('tr-cover-left', '左覆盖', 'slide'),
  item('tr-cover-right', '右覆盖', 'slide'),
  item('tr-uncover-up', '上揭开', 'slide'),
  item('tr-uncover-down', '下揭开', 'slide'),
  item('tr-slide-rotate', '滑转', 'slide'),
  item('tr-stack-slide', '叠滑', 'slide'),
  item('tr-parallax', '视差滑', 'slide'),
  item('tr-overshoot', '过冲滑', 'slide'),
  item('tr-bounce-up', '上弹入', 'slide'),
  item('tr-push-diag', '对角推', 'slide'),
  item('tr-wipe-diag2', '对角擦反', 'wipe'),
  item('tr-iris-diamond', '菱形睁开', 'wipe'),
  item('tr-iris-oval', '椭圆睁开', 'wipe'),
  item('tr-venetian-h', '横百叶', 'wipe'),
  item('tr-clock-half', '半时钟', 'wipe'),
  item('tr-barndoor-diag', '斜开合', 'wipe'),
  item('tr-plus-wipe', '十字擦', 'wipe'),
  item('tr-ring-wipe', '圆环擦', 'wipe'),
  item('tr-slot', '狭缝擦', 'wipe'),
  item('tr-pixel-wipe', '像素擦', 'wipe'),
  item('tr-slash-wipe', '斜斩擦', 'wipe'),
  item('tr-corner-wipe', '四角擦', 'wipe'),
  item('tr-center-out', '中心扩', 'wipe'),
  item('tr-edges-in', '四边收', 'wipe'),
  item('tr-split-diag', '对角分开', 'wipe'),
  item('tr-spin-ccw', '逆旋', 'spin'),
  item('tr-tilt-spin', '倾旋', 'spin'),
  item('tr-wheel', '轮转', 'spin'),
  item('tr-helix', '螺旋转', 'spin'),
  item('tr-roll-360', '横滚圈', 'spin'),
  item('tr-zoom-rotate-ccw', '逆旋推镜', 'zoom'),
  item('tr-cube-spin2', '立方连转', 'fold3d'),
  item('tr-prism-3d', '三棱柱', 'fold3d'),
  item('tr-flip-diag', '对角翻', 'fold3d'),
  item('tr-billboard', '广告牌', 'fold3d'),
  item('tr-turntable', '转盘', 'fold3d'),
  item('tr-swing', '秋千', 'fold3d'),
  item('tr-gate', '闸门', 'fold3d'),
  item('tr-louver', '百叶翻', 'fold3d'),
  item('tr-stack-3d', '层叠3D', 'fold3d'),
  item('tr-card-throw', '甩卡', 'fold3d'),
  item('tr-page-down', '下翻页', 'page'),
  item('tr-scroll', '卷轴', 'page'),
  item('tr-fold-diag', '对角折', 'page'),
  item('tr-leaflet', '折页册', 'page'),
  item('tr-peel-bottom', '底揭', 'page'),
  item('tr-door-slide', '移门', 'slide'),
  item('tr-scale-snap', '卡点缩放', 'zoom'),
  item('tr-slice-v', '竖切错位', 'glitch'),
  item('tr-rgb-zoom', '色差变焦', 'glitch'),
  item('tr-jitter', '抖动错帧', 'glitch'),
  item('tr-scan-wipe', '扫描擦', 'glitch'),
  item('tr-block-drop', '块坠落', 'glitch'),
  item('tr-invert-cut', '反相切', 'glitch'),
  item('tr-posterize', '色阶切', 'glitch'),
  item('tr-chromatic', '色散', 'glitch'),
  item('tr-ink-burst', '墨水爆开', 'overlay'),
  item('tr-ink-wipe', '墨迹擦过', 'overlay'),
  item('tr-ink-drop', '墨滴晕开', 'overlay'),
  item('tr-brush-left', '笔刷左扫', 'overlay'),
  item('tr-brush-right', '笔刷右扫', 'overlay'),
  item('tr-watercolor', '水彩晕染', 'overlay'),
  item('tr-graffiti', '喷漆扫过', 'overlay'),
  item('tr-paint-splash', '颜料泼溅', 'overlay'),
  item('tr-leak-burst', '漏光爆发', 'overlay'),
  item('tr-leak-warm', '暖调漏光', 'overlay'),
  item('tr-leak-cool', '冷调漏光', 'overlay'),
  item('tr-flare-swipe', '光斑扫过', 'overlay'),
  item('tr-anamorphic', '变形光斑', 'overlay'),
  item('tr-bokeh-flash', '散景闪切', 'overlay'),
  item('tr-bloom', '光晕爆闪', 'overlay'),
  item('tr-lens-dirt', '镜头污渍', 'overlay'),
  item('tr-sparkle', '碎钻闪', 'overlay'),
  item('tr-glitter', '金粉闪', 'overlay'),
  item('tr-confetti', '碎纸花', 'overlay'),
  item('tr-heart-rain', '爱心雨', 'overlay'),
  item('tr-star-rain', '星星雨', 'overlay'),
  item('tr-speed-lines', '速度线', 'overlay'),
  item('tr-comic-burst', '漫画爆炸', 'overlay'),
  item('tr-smoke', '烟雾弹', 'overlay'),
  item('tr-fire-wipe', '火焰擦', 'overlay'),
  item('tr-ember', '火星粒子', 'overlay'),
  item('tr-lightning', '闪电切', 'overlay'),
  item('tr-neon-slash', '霓虹斩', 'overlay'),
  item('tr-tape-peel', '胶带撕开', 'overlay'),
  item('tr-polaroid', '拍立得拍上', 'overlay'),
  item('tr-film-count', '胶片倒计时', 'overlay'),
  item('tr-vhs-track', '跟踪带', 'overlay'),
  item('tr-film-grain', '胶片颗粒', 'overlay'),
  item('tr-scratch', '刮痕闪', 'overlay'),
  item('tr-shutter', '快门切', 'overlay'),
  item('tr-flash-bulb', '闪光灯', 'overlay'),
  item('tr-static', '雪花噪点', 'overlay'),
  item('tr-scanlines', '扫描线', 'overlay'),
  item('tr-stamp', '印章砸下', 'overlay'),
  item('tr-sticker-slap', '贴纸拍上', 'overlay'),
  item('tr-heart-iris', '爱心睁开', 'overlay'),
  item('tr-star-wipe', '星形擦', 'overlay'),
  item('tr-butterfly', '蝴蝶开', 'overlay'),
  item('tr-pinwheel', '风车', 'overlay'),
  item('tr-kaleido', '万花筒', 'overlay'),
  item('tr-flyeye', '复眼', 'overlay'),
  item('tr-doorway', '门廊', 'overlay'),
  item('tr-polar', '极坐标', 'overlay'),
  item('tr-squeeze', '挤压', 'overlay'),
  item('tr-hatch', '交叉线', 'overlay'),
  item('tr-book', '翻书', 'overlay'),
  item('tr-grid-boom', '宫格炸开', 'overlay'),
  item('tr-page-tear', '撕页', 'overlay'),
  item('tr-paper', '撕纸', 'overlay'),
  item('tr-curtain', '幕布', 'overlay'),
  item('tr-spotlight', '追光', 'overlay'),
  item('tr-hex', '六边形', 'overlay'),
  item('tr-shatter', '碎玻璃', 'overlay'),
  item('tr-water-splash', '水花', 'overlay'),
  item('tr-ice-crack', '冰裂', 'overlay'),
  item('tr-prism', '棱镜', 'overlay'),
  item('tr-rainbow', '彩虹扫', 'overlay'),
  item('tr-glow-x', '柔光叠化', 'overlay'),
  item('tr-camera', '相机闪', 'overlay'),
  item('tr-like-flood', '点赞爆炸', 'overlay'),
  item('tr-money', '红包雨', 'overlay'),
  item('tr-ribbon', '彩带', 'overlay'),
  item('tr-whoosh-lines', '呼啸线', 'overlay')
]

/** 先查内置，再查插件转场（`<插件 id>/<转场 id>`，见 plugins/pluginTransitions.ts） */
export function transitionAssetById(id: string): TransitionAssetDef | undefined {
  return TRANSITION_ASSETS.find((item) => item.id === id) ?? pluginTransitionDef(id)
}

/** 内置 + 已加载的插件转场（列表、面板用；插件重载后再调一次拿新的） */
export function allTransitionAssets(): TransitionAssetDef[] {
  const plugins = pluginTransitionAssets()
  return plugins.length ? [...TRANSITION_ASSETS, ...plugins] : TRANSITION_ASSETS
}

/** @deprecated 只用于识别老工程里的 `kb-transition:` 素材，新结构下转场不再是素材。 */
export function transitionIdFromPath(path: string): string | null {
  return path.startsWith(TRANSITION_PATH_PREFIX) ? path.slice(TRANSITION_PATH_PREFIX.length) : null
}

export function isTransitionId(id: string): boolean {
  return id.startsWith('tr-') || Boolean(pluginTransitionDef(id))
}

export function transitionControls(def: TransitionAssetDef): MotionParamDef[] {
  return def.params
}

export function mergeTransitionParams(def: TransitionAssetDef, stored?: MotionValues | null): MotionValues {
  return Object.fromEntries(def.params.map((item) => [item.key, stored?.[item.key] ?? item.default]))
}

export function compactTransitionParams(def: TransitionAssetDef, values: MotionValues): MotionValues {
  const next: MotionValues = {}
  for (const spec of def.params) {
    const value = values[spec.key]
    if (value === undefined || value === spec.default) continue
    next[spec.key] = value
  }
  return next
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function ease(t: number): number {
  const p = clamp(t, 0, 1)
  return p * p * (3 - 2 * p)
}

function isPicture(asset?: Asset): boolean {
  return Boolean(
    asset &&
    asset.kind !== 'audio' &&
    asset.kind !== 'effect' &&
    asset.kind !== 'sticker' &&
    asset.kind !== 'transition' &&
    // 效果链复合片段是效果，不是画面，不能当转场的一侧
    !isEffectChainAsset(asset)
  )
}

export type TransitionSide = {
  clip: Clip
  asset: Asset
  sourceTimeSec: number
  /**
   * 这一帧这一侧越过了素材边界，`sourceTimeSec` 是被 clamp 出来的**重复帧**（定格）。
   *
   * 引擎必须据此把这一侧的解码器**按住不播**。让它继续 `play()` 的后果是一个高频抽动循环：
   * 解码器往前跑 → 漂移超过容差 → 被 `syncExtra` seek 回定格点 → seek 使 readyState
   * 掉到 1 → `paintTransitionSide` 取不到源、返回 false → `drawPlate` 把这一侧的 plate
   * 清空（整侧画面消失几帧）→ 就绪后又出现 → 继续往前跑。
   * 0.12 秒容差下这个循环约 7Hz，比一张干净的静帧难看得多。
   */
  stalled: boolean
}

export type TransitionPair = {
  /** 出场侧；进场（片段头部）时为 null，表示从下层画面 / 黑场过来 */
  out: TransitionSide | null
  /** 入场侧；出场（片段尾部）时为 null，表示淡向下层画面 / 黑场 */
  inn: TransitionSide | null
  /**
   * 真正参与过渡的帧区间。
   * 这条轨道上片段不能重叠，所以过渡必须靠「余量」（handles）——出场侧 out 点之后、
   * 入场侧 in 点之前的那些没被用到的源帧。余量不够时窗口会被平移/收窄，
   * 宁可过渡短一点，也不要让某一侧卡成静帧。
   */
  window: { startFrame: number; endFrame: number }
}

function mediaLastFrame(asset: Asset, fps: number): number {
  if (asset.durationFrames > 0) return Math.max(0, asset.durationFrames - 1)
  return Math.max(0, Math.floor(asset.durationSec * Math.max(1, fps)) - 1)
}

/**
 * 某一侧在 frame 这一刻该取源里的哪个时间。
 * 两侧都用「片段自己的时间轴」= inFrame + (frame - startFrame)，
 * 这样和它正常播放时完全连续：出场侧越过 out 点继续往后取，
 * 入场侧在 in 点之前往前取，都是取余量，不会在过渡结束时跳帧。
 *
 * `stalled` 表示这一帧越过了素材边界、给出的是 clamp 出来的重复帧 ——
 * 调用方（引擎）要用它决定「这一侧的解码器该播还是该按住」，见 TransitionSide.stalled。
 */
function sideSource(
  clip: Clip,
  asset: Asset,
  frame: number,
  fps: number
): { sec: number; stalled: boolean } {
  const last = mediaLastFrame(asset, fps)
  const want = clip.inFrame + (frame - clip.startFrame)
  const used = clamp(want, 0, last)
  return { sec: used / Math.max(1, fps), stalled: used !== want }
}

/* ------------------------------------------------------------------------- *
 * 交接点（edit point）模型
 *
 * 转场不是轨道上的一段内容，而是标在**两个相邻片段的交接点**上的过渡方式 ——
 * 和 Premiere / DaVinci / FCP 以及 OpenTimelineIO 的 Transition 一样：
 * 它不占时间线长度，时长靠向两侧片段借帧（handles）。
 *
 * 一个交接点由「载体片段 + 哪一端」唯一确定，转场数据就存在载体片段的
 * `transitionOut` / `transitionIn` 上（见 project-schema 的 ClipTransitionEdgeSchema）：
 * - 出点交接：后面紧邻着同轨画面 → 两段交叉过渡；后面没有 → 淡出（另一侧是下层画面/黑场）
 * - 入点交接：只在前面没有紧邻画面时成立 → 淡入
 * 这样一个剪切点最多挂一条转场，不会出现「两条转场压在同一个剪切点上」。
 * ------------------------------------------------------------------------- */

/** 交接点在载体片段的哪一端。 */
export type TransitionEdge = 'in' | 'out'

/** 定位一条交接点转场：载体片段 + 哪一端。 */
export type TransitionSlot = { clipId: string; edge: TransitionEdge }

/** 一个可以放转场的交接点。 */
export type TransitionJunction = {
  /** 载体片段 id：转场存在它的 transitionOut / transitionIn 上 */
  clipId: string
  edge: TransitionEdge
  trackId: string
  /** 剪切点（时间线帧） */
  cutFrame: number
  /** 剪切点之前的画面，null = 从下层画面 / 黑场进来 */
  out: { clip: Clip; asset: Asset } | null
  /** 剪切点之后的画面，null = 淡向下层画面 / 黑场 */
  inn: { clip: Clip; asset: Asset } | null
  /**
   * 出场侧片段**头部**已经被另一条转场占掉的帧数。
   *
   * 这个交接点的窗口不能吃进去，否则同一段画面上两条转场的窗口会重叠 ——
   * 重叠时引擎只画得出一条，另一条一帧都不出现，而时间线上看起来两条都在。
   * 求解（resolveJunctionPlan）和上限（transitionCapacityFrames）都按它收口，
   * 所以片段被裁短、被挪动之后也不会叠在一起。
   */
  outHeadClaim: number
  /** 入场侧片段**尾部**已经被另一条转场占掉的帧数。 */
  innTailClaim: number
}

export function transitionSlotKey(slot: TransitionSlot): string {
  return `${slot.clipId}:${slot.edge}`
}

export function sameTransitionSlot(a: TransitionSlot | null, b: TransitionSlot | null): boolean {
  return Boolean(a && b && a.clipId === b.clipId && a.edge === b.edge)
}

/** 取挂在片段某一端的转场。 */
export function attachedTransition(clip: Clip, edge: TransitionEdge): ClipTransitionEdge | undefined {
  return edge === 'out' ? clip.transitionOut : clip.transitionIn
}

/**
 * 这条转场是不是失去了它创建时的另一半。
 *
 * 加在两段之间的交叉过渡（paired），在其中一段被删掉 / 挪走 / 裁开之后就没有意义了 ——
 * 和常规剪辑软件一样，这时候该把它删掉，而不是悄悄退化成「淡向下层画面 / 黑场」
 * （那是改变成品画面，而且用户不会知道）。
 * 本来就只有一侧的进场 / 出场转场永远不算失去另一半。
 */
export function transitionLostPartner(
  junction: TransitionJunction,
  transition: ClipTransitionEdge
): boolean {
  if (!transition.paired) return false
  return !junction.out || !junction.inn
}

/** 同一条轨道上按起点排好的画面片段（转场只作用于画面，不作用于叠加层）。 */
function trackPictures(
  clips: Clip[],
  assets: Asset[],
  trackId: string
): Array<{ clip: Clip; asset: Asset }> {
  const list: Array<{ clip: Clip; asset: Asset }> = []
  for (const clip of clips) {
    if (clip.trackId !== trackId || !clip.hasVideo) continue
    const asset = assets.find((item) => item.id === clip.assetId)
    if (!asset || !isPicture(asset)) continue
    list.push({ clip, asset })
  }
  return list.sort(
    (a, b) => a.clip.startFrame - b.clip.startFrame || a.clip.id.localeCompare(b.clip.id)
  )
}

function junctionsOfTrack(
  pictures: Array<{ clip: Clip; asset: Asset }>,
  trackId: string
): TransitionJunction[] {
  /**
   * 每段画面的头 / 尾各被转场占掉多少帧。
   * 算在这里是因为这里才看得到邻居：一个剪切点上的转场可能存在前一段的 transitionOut 上，
   * 从单个片段身上是看不出来的。
   */
  const claims = pictures.map((item, i) => {
    const current = item.clip
    const prev = i > 0 ? pictures[i - 1].clip : null
    const next = i + 1 < pictures.length ? pictures[i + 1].clip : null
    const headAdjacent = Boolean(prev && clipEndFrame(prev) === current.startFrame)
    const tailAdjacent = Boolean(next && next.startFrame === clipEndFrame(current))
    // 头部那条转场：前面紧邻时它在前一段的出点上，否则就是本段的入点转场
    const headEdge = headAdjacent ? prev?.transitionOut : current.transitionIn
    const length = clipDurationFrames(current)
    return {
      head: Math.min(length, headEdge ? framesAfterCut(headEdge, headAdjacent) : 0),
      tail: Math.min(length, current.transitionOut ? framesBeforeCut(current.transitionOut, tailAdjacent) : 0)
    }
  })
  const out: TransitionJunction[] = []
  for (let i = 0; i < pictures.length; i += 1) {
    const current = pictures[i]
    const prev = i > 0 ? pictures[i - 1] : null
    const next = i + 1 < pictures.length ? pictures[i + 1] : null
    const end = clipEndFrame(current.clip)
    // 入点：前面有紧邻画面时，那个交接点归前一段的出点，这里不重复算
    if (!prev || clipEndFrame(prev.clip) !== current.clip.startFrame) {
      out.push({
        clipId: current.clip.id,
        edge: 'in',
        trackId,
        cutFrame: current.clip.startFrame,
        out: null,
        inn: current,
        outHeadClaim: 0,
        // 这个交接点自己的转场记在 claims[i].head 里，所以只能看对面那头
        innTailClaim: claims[i].tail
      })
    }
    const adjacent = next && next.clip.startFrame === end ? next : null
    out.push({
      clipId: current.clip.id,
      edge: 'out',
      trackId,
      cutFrame: end,
      out: current,
      inn: adjacent,
      outHeadClaim: claims[i].head,
      innTailClaim: adjacent ? claims[i + 1].tail : 0
    })
  }
  return out
}

/** 枚举时间线上所有能放转场的交接点（可限定一条轨道）。 */
export function listTransitionJunctions(
  clips: Clip[],
  assets: Asset[],
  trackId?: string
): TransitionJunction[] {
  if (trackId) return junctionsOfTrack(trackPictures(clips, assets, trackId), trackId)
  const byId = new Map(assets.map(asset => [asset.id, asset]))
  const tracks = new Map<string, Array<{ clip: Clip; asset: Asset }>>()
  for (const clip of clips) {
    if (!clip.hasVideo) continue
    let pictures = tracks.get(clip.trackId)
    if (!pictures) tracks.set(clip.trackId, pictures = [])
    const asset = byId.get(clip.assetId)
    if (asset && isPicture(asset)) pictures.push({ clip, asset })
  }
  const result: TransitionJunction[] = []
  for (const [id, pictures] of tracks) {
    if (!pictures.length) continue
    pictures.sort((a,b) => a.clip.startFrame - b.clip.startFrame || a.clip.id.localeCompare(b.clip.id))
    for (const junction of junctionsOfTrack(pictures, id)) result.push(junction)
  }
  return result
}

/** 按「载体片段 + 哪一端」找回交接点（片段被挪走 / 删掉后返回 null）。 */
export function findTransitionJunction(
  clips: Clip[],
  assets: Asset[],
  slot: TransitionSlot
): TransitionJunction | null {
  const carrier = clips.find((clip) => clip.id === slot.clipId)
  if (!carrier) return null
  const junctions = junctionsOfTrack(trackPictures(clips, assets, carrier.trackId), carrier.trackId)
  return junctions.find((item) => item.clipId === slot.clipId && item.edge === slot.edge) ?? null
}

/** 离 frame 最近的交接点（用于拖放落位）。 */
export function nearestTransitionJunction(
  clips: Clip[],
  assets: Asset[],
  trackId: string,
  frame: number
): TransitionJunction | null {
  let best: TransitionJunction | null = null
  let bestDist = Number.POSITIVE_INFINITY
  for (const junction of listTransitionJunctions(clips, assets, trackId)) {
    const dist = Math.abs(junction.cutFrame - frame)
    // 同一个剪切点上「出点交接」优先（它才是两段之间的那个位置）
    if (dist < bestDist || (dist === bestDist && junction.edge === 'out')) {
      bestDist = dist
      best = junction
    }
  }
  return best
}

/** 与当前帧无关的转场方案：两侧是谁 + 实际参与过渡的帧区间。 */
export type TransitionPlan = {
  out: { clip: Clip; asset: Asset } | null
  inn: { clip: Clip; asset: Asset } | null
  window: { startFrame: number; endFrame: number }
  /**
   * 窗口里有帧越过了素材余量，那一侧在过渡中会重复边界帧（定格）。
   * 只有「两侧余量加起来都撑不住这个长度」时才会这样 —— 这时无论把窗口摆在哪儿
   * 都必然有定格帧（见 resolveJunctionPlan 的证明）。UI 拿它提示用户裁出余量。
   */
  stalled: boolean
  /** 用户想要的过渡长度（帧）。window 可能因为两侧片段太短而比它短。 */
  wanted: number
  cutFrame: number
  /**
   * 窗口相对 `align` 的名义位置被平移了多少帧（负 = 往前一段那边挪）。
   *
   * 0 表示正好落在用户选的对齐位置上。非 0 表示**为了让两侧都用真实帧**而挪了位置 ——
   * 最典型的就是前一段用到素材末尾（尾部余量 0），居中窗口只能整体滑到剪切点之前。
   * UI 必须如实呈现这件事：条子画在真实位置，并说明为什么不居中。
   */
  shift: number
}

/**
 * 求一个交接点转场实际参与过渡的帧区间。
 *
 * 顺序是：按 `align` 摆好名义窗口 → **在保长度的前提下平移进可用余量里** →
 * 余量真的撑不住时就摆在名义位置上（越界帧定格，置 `stalled`）。
 * 平移量记在 `plan.shift` 上，UI 必须如实呈现（条子画在真实位置 + 说明为什么不居中）。
 *
 * ## 为什么必须平移：一个不能绕开的约束
 *
 * 窗口内出场侧的源帧必须**连续**（否则就是跳帧），即 `aSrc(f) = c + f`；连续性要求它
 * 接上剪切点之前的正常播放，所以 `aSrc(cut) = outFrame`。窗口末端 `f = cut + aw` 因此
 * 需要源帧 `outFrame + aw`，也就是 `aw` 帧尾部余量。余量为 0 时只有两条路：
 * 重复 `outFrame - 1`（定格），或者把 `c` 调小 `aw`（整个窗口的出场侧提前 aw 帧）——
 * 后者会在窗口入口处向后跳 `aw` 帧。**二者必有一个。**
 *
 * 推论：要「不改片段长度 + 零重复帧 + 零跳帧」，必须 `aw ≤ tailRoom`。
 * 前一段用到素材末尾（tailRoom = 0，最常见的摆法）时 `aw = 0`，
 * 也就是窗口只能整段落在剪切点之前。这不是 bug，是物理约束。
 *
 * 所以这里选择：**优先保证帧是真的**（平移），把「窗口没落在你选的位置上」这件事
 * 如实告诉用户，并提供一个显式的「裁出余量让它居中」操作（那才会改片段长度）。
 * 反过来的选择（硬居中 + 重复边界帧）试过，结果是过渡里出现定格，
 * 而且播放中定格侧的解码器会被反复拉回定格点、画面高频抽动。
 *
 * ## 和旧版平移逻辑的区别
 *
 * 旧版在平移放不下时会先把窗口**收窄**到 `[cut-headRoom, cut+tailRoom]`，再用一个
 * 「长度不够就强行撑开」的分支补回来 —— 而 `ws` 此时已经比需要的更靠左，
 * 撑开时取 max/min 会**超出**用户设定的长度（实测设 2.57 秒、实际做 2.8 秒）。
 * 现在不收窄也不撑开：窗口长度恒等于 `wanted`（除非两段片段本身摆不下），
 * 只有位置会动，而位置动了多少是可查询的（`plan.shift`）。
 */
export function resolveJunctionPlan(
  junction: TransitionJunction,
  transition: ClipTransitionEdge,
  fps: number
): TransitionPlan | null {
  const wanted = Math.max(1, Math.round(transition.durationFrames))
  const align: TransitionAlign = transition.align ?? 'center'
  const cut = junction.cutFrame
  const { out, inn } = junction

  // 只有一侧（淡入 / 淡出）：用的是这段自己的真实帧，不需要余量，窗口贴着头 / 尾
  if (!out || !inn) {
    const side = out ?? inn
    if (!side) return null
    // 这一段另一头挂着的转场已经占掉的帧不能再吃（两条窗口重叠时只画得出一条）
    const window = inn
      ? {
        startFrame: cut,
        endFrame: Math.min(clipEndFrame(side.clip) - junction.innTailClaim, cut + wanted)
      }
      : {
        startFrame: Math.max(side.clip.startFrame + junction.outHeadClaim, cut - wanted),
        endFrame: cut
      }
    if (window.endFrame - window.startFrame < 1) return null
    return { out, inn, window, stalled: false, wanted, cutFrame: cut, shift: 0 }
  }

  const tailRoom = Math.max(0, mediaLastFrame(out.asset, fps) - (out.clip.outFrame - 1))
  const headRoom = Math.max(0, inn.clip.inFrame)
  // 名义窗口：center 横跨剪切点，start 全在后一段里，end 全在前一段里
  const before = align === 'start' ? 0 : align === 'end' ? wanted : Math.floor(wanted / 2)
  const nominalStart = cut - before
  /**
   * 平移量的可行区间。
   *
   * 两条约束：入场侧最多往剪切点**之前**伸 `headRoom` 帧 → `ws + s >= cut - headRoom`；
   * 出场侧最多往剪切点**之后**伸 `tailRoom` 帧 → `we + s <= cut + tailRoom`。
   * 于是 `s ∈ [lo, hi]`。
   *
   * `lo <= hi`（余量够）时这是个真正的可行区间，取其中**最接近 0** 的那个 s ——
   * 也就是尽量不动，能不动就落在用户选的对齐位置上。
   *
   * `lo > hi`（两侧余量加起来撑不住 wanted 帧）时区间是空的，怎么摆都会有定格帧。
   * 此时取 `[hi, lo]` 里最接近 0 的 s：可以证明这个区间里的任何 s 都让定格帧总数
   * 取到最小值 `wanted - headRoom - tailRoom`，所以在其中选最接近名义位置的那个。
   *
   * 两种情况都是「把 0 夹进区间」，所以用同一行代码写。
   */
  const lo = cut - headRoom - nominalStart
  const hi = cut + tailRoom - (nominalStart + wanted)
  const shift = Math.round(Math.min(Math.max(0, Math.min(lo, hi)), Math.max(lo, hi)))
  let ws = nominalStart + shift
  let we = ws + wanted
  /**
   * 窗口必须落在两段的并集里：剪切点之前的部分由前一段出画面，之后的部分由后一段出画面。
   * 同时避开两段另一头已经被别的转场占掉的帧 —— 片段被裁短 / 挪动之后，
   * 光靠写入时的上限（transitionCapacityFrames）不足以保证不重叠，这里再收一次口。
   *
   * 注意这里夹的是**片段范围**，不是素材余量：素材余量已经在上面的平移里算过了。
   */
  ws = Math.max(out.clip.startFrame + junction.outHeadClaim, ws)
  we = Math.min(clipEndFrame(inn.clip) - junction.innTailClaim, we)
  // 连两帧都摆不下（两侧片段本身太短）→ 真的做不出过渡，退化成硬切
  if (we - ws < 2) return null
  return {
    out,
    inn,
    window: { startFrame: ws, endFrame: we },
    // 入场侧在 cut - headRoom 之前没有真实帧，出场侧在 cut + tailRoom 之后也没有
    stalled: ws < cut - headRoom || we > cut + tailRoom,
    wanted,
    cutFrame: cut,
    // 真实落位相对名义位置差了多少（含片段范围收口造成的那部分）
    shift: ws - nominalStart
  }
}

export function resolveJunctionPair(
  junction: TransitionJunction,
  transition: ClipTransitionEdge,
  frame: number,
  fps: number
): TransitionPair | null {
  const plan = resolveJunctionPlan(junction, transition, fps)
  if (!plan) return null
  return pairFromPlan(plan, frame, fps)
}

export function pairFromPlan(plan: TransitionPlan, frame: number, fps: number): TransitionPair | null {
  if (frame < plan.window.startFrame || frame >= plan.window.endFrame) return null
  const side = (entry: { clip: Clip; asset: Asset } | null): TransitionSide | null => {
    if (!entry) return null
    const { sec, stalled } = sideSource(entry.clip, entry.asset, frame, fps)
    return { ...entry, sourceTimeSec: sec, stalled }
  }
  return { out: side(plan.out), inn: side(plan.inn), window: plan.window }
}

/** 窗口内的过渡进度：首帧 0（接上前一段），末帧 1（接上后一段）。 */
export function transitionProgressAt(
  window: { startFrame: number; endFrame: number },
  frame: number
): number {
  const span = Math.max(1, window.endFrame - window.startFrame)
  return clamp((frame - window.startFrame) / Math.max(1, span - 1), 0, 1)
}

/** 时间线上所有已挂好的交接点转场（含求解结果）。 */
export type AttachedTransition = {
  strip?: Clip
  junction: TransitionJunction
  slot: TransitionSlot
  transition: ClipTransitionEdge
  plan: TransitionPlan | null
}

/**
 * Detached transitions keep the editor's normal clip clock and track. A move
 * across another cut on the same picture track binds to that cut. Trimming
 * either end only changes the blend window, never the source edits.
 */
function transitionFromStrip(clip:Clip,junctions:TransitionJunction[],fps:number):AttachedTransition|undefined{
  const strip=clip.transitionStrip
  if(!strip||clip.hidden||!clip.hasVideo)return
  const start=clip.startFrame,end=clipEndFrame(clip)
  if(end<=start)return
  const aim=start+strip.offset-clip.inFrame
  const match=junctions.filter(j=>j.trackId===strip.targetTrackId&&
    (strip.paired?!!j.out&&!!j.inn:(!j.out||!j.inn)&&j.edge===strip.edge))
  // Restrict to the original picture track. No junction must ever steal
  // frames outside its two source clips, even when the strip is dragged.
  const candidates=match.filter(j=>j.cutFrame>=start&&j.cutFrame<=end)
  const score=(j:TransitionJunction)=>Math.abs(aim-j.cutFrame)+(j.clipId===strip.anchorId?0:.1)
  const junction=candidates.sort((a,b)=>score(a)-score(b))[0]??match.find(j=>j.clipId===strip.anchorId)
  if(!junction)return
  const {out,inn,cutFrame}=junction
  if(out?.clip.hidden||inn?.clip.hidden)return
  const window={
    startFrame:Math.max(start,out?out.clip.startFrame+junction.outHeadClaim:cutFrame),
    endFrame:Math.min(end,inn?clipEndFrame(inn.clip)-junction.innTailClaim:cutFrame)
  }
  if(window.endFrame<=window.startFrame)return
  const stalled=Boolean((out&&sideSource(out.clip,out.asset,window.endFrame-1,fps).stalled)||
    (inn&&sideSource(inn.clip,inn.asset,window.startFrame,fps).stalled))
  return {junction,slot:{clipId:clip.id,edge:strip.edge},strip:clip,
    transition:{id:strip.id,paired:strip.paired,durationFrames:end-start,params:clip.effect?.params},
    plan:{out,inn,window,stalled,wanted:end-start,cutFrame,shift:0}}
}

export function stripControls(clip:Clip):MotionParamDef[] {
  if(!clip.transitionStrip)return []
  const def=transitionAssetById(clip.transitionStrip.id)
  return [{key:'blendBias',label:'过渡快慢',type:'range',group:'mods',default:0,min:-1,max:1,step:.01},
    ...(def?transitionControls(def):[])]
}

/**
 * 结果缓存。
 *
 * 预览每一帧都要问「这一帧有没有转场」，而答案只跟 clips / assets 这两个数组有关
 * （工程是不可变更新的，所以引用相等就等于内容没变）。不缓存的话每帧都要重扫一遍
 * 全部轨道 + 对每个片段做一次 assets.find，是白烧的 CPU。
 *
 * 用 WeakMap 按 clips 数组挂，而不是一个模块级单槽：复合片段是递归渲染的，
 * 一帧里父引擎和每个子引擎各用自己那条时间线的 clips 调一次，单槽会被互相挤掉、
 * 命中率归零，而且会永久持有最后一次调用的数组不放。
 */
const attachedCache = new WeakMap<Clip[], WeakMap<Asset[], Map<string, AttachedTransition[]>>>()

export function listAttachedTransitions(
  clips: Clip[],
  assets: Asset[],
  fps: number,
  trackId?: string
): AttachedTransition[] {
  const byAssets = attachedCache.get(clips) ?? new WeakMap<Asset[], Map<string, AttachedTransition[]>>()
  attachedCache.set(clips, byAssets)
  const byKey = byAssets.get(assets) ?? new Map<string, AttachedTransition[]>()
  byAssets.set(assets, byKey)
  const key = `${fps}|${trackId ?? ''}`
  const cached = byKey.get(key)
  if (cached) return cached
  const out: AttachedTransition[] = []
  const junctions=listTransitionJunctions(clips, assets, trackId)
  for(const clip of clips){
    if(!clip.transitionStrip)continue
    const item=transitionFromStrip(clip,junctions,fps)
    if(item)out.push(item)
  }
  for (const junction of junctions) {
    const carrier = junction.edge === 'out' ? junction.out?.clip : junction.inn?.clip
    if (!carrier) continue
    const transition = attachedTransition(carrier, junction.edge)
    if (!transition) continue
    out.push({
      junction,
      slot: { clipId: junction.clipId, edge: junction.edge },
      transition,
      plan: resolveJunctionPlan(junction, transition, fps)
    })
  }
  byKey.set(key, out)
  return out
}

/** 一条转场落在剪切点**之后**（后一段里）的帧数。 */
function framesAfterCut(edge: ClipTransitionEdge, bothSides: boolean): number {
  const span = Math.max(1, edge.durationFrames)
  if (!bothSides) return span
  const align = edge.align ?? 'center'
  return align === 'start' ? span : align === 'end' ? 0 : Math.ceil(span / 2)
}

/** 一条转场落在剪切点**之前**（前一段里）的帧数。 */
function framesBeforeCut(edge: ClipTransitionEdge, bothSides: boolean): number {
  const span = Math.max(1, edge.durationFrames)
  if (!bothSides) return span
  const align = edge.align ?? 'center'
  return align === 'start' ? 0 : align === 'end' ? span : Math.ceil(span / 2)
}

/**
 * 这个交接点最多能放多长的转场（帧）。
 *
 * 上限来自「转场不能吃超过片段本身的长度，也不能和这段另一端的转场重叠」，
 * 两者都已经算进 junction 的 outHeadClaim / innTailClaim 里。
 * 素材余量（handles）不参与上限 —— 余量不够只是会定格，不该阻止用户把转场做长，
 * 这和常规剪辑软件一致。
 */
export function transitionCapacityFrames(
  junction: TransitionJunction,
  align: TransitionAlign = 'center'
): number {
  // before = 从前一段的尾巴往前能用多少帧；after = 从后一段的头往后能用多少帧
  const before = junction.out
    ? Math.max(1, clipDurationFrames(junction.out.clip) - junction.outHeadClaim)
    : 0
  const after = junction.inn
    ? Math.max(1, clipDurationFrames(junction.inn.clip) - junction.innTailClaim)
    : 0
  if (!junction.out) return Math.max(2, after)
  if (!junction.inn) return Math.max(2, before)
  if (align === 'start') return Math.max(2, after)
  if (align === 'end') return Math.max(2, before)
  return Math.max(2, 2 * Math.min(before, after))
}

/** 转场能不能做满：给 UI 用，提示用户某一侧余量不够。 */
export function transitionRoom(
  junction: TransitionJunction,
  transition: ClipTransitionEdge,
  fps: number
): {
  headRoom: number
  tailRoom: number
  wanted: number
  effective: number
  stalled: boolean
  bothSides: boolean
  /** 窗口为了拿到真实帧被挪了多少帧（负 = 往前一段那边挪）。0 = 正好落在选的对齐位置上。 */
  shift: number
  /** 窗口实际落在剪切点之前 / 之后各多少帧（UI 直接拿去显示，不用再算）。 */
  beforeCut: number
  afterCut: number
} {
  const wanted = Math.max(1, Math.round(transition.durationFrames))
  const bothSides = Boolean(junction.out && junction.inn)
  const plan = resolveJunctionPlan(junction, transition, fps)
  const idle = {
    headRoom: 0,
    tailRoom: 0,
    wanted,
    effective: 0,
    stalled: false,
    bothSides,
    shift: 0,
    beforeCut: 0,
    afterCut: 0
  }
  if (!plan) return idle
  const effective = plan.window.endFrame - plan.window.startFrame
  const beforeCut = Math.max(0, plan.cutFrame - plan.window.startFrame)
  const afterCut = Math.max(0, plan.window.endFrame - plan.cutFrame)
  if (!plan.out || !plan.inn) {
    return { ...idle, effective, stalled: plan.stalled, shift: plan.shift, beforeCut, afterCut }
  }
  return {
    headRoom: Math.max(0, plan.inn.clip.inFrame),
    tailRoom: Math.max(0, mediaLastFrame(plan.out.asset, fps) - (plan.out.clip.outFrame - 1)),
    wanted,
    effective,
    stalled: plan.stalled,
    bothSides,
    shift: plan.shift,
    beforeCut,
    afterCut
  }
}

let plateA: HTMLCanvasElement | null = null
let plateB: HTMLCanvasElement | null = null
let plateScratch: HTMLCanvasElement | null = null
let plateMix: HTMLCanvasElement | null = null

/**
 * 交叉淡化的「配对」状态：mix plate 上最近一次 drawImage 画的是谁、用的什么不透明度。
 * 见 `pairAwareContext`。
 */
const pairState: {
  a: CanvasImageSource | null
  b: CanvasImageSource | null
  lastSrc: CanvasImageSource | null
  lastAlpha: number
} = { a: null, b: null, lastSrc: null, lastAlpha: 1 }

const pairAware = new WeakSet<CanvasRenderingContext2D>()

/**
 * 让 mix plate 的上下文把「A 以 α 画、紧接着 B 以 1-α 画」改成**加法**合成。
 *
 * ## 为什么需要
 *
 * 一百多个转场的写法都是 `blit(a, alpha = 1 - t)` 再 `blit(b, alpha = t)`，两次都是普通叠加
 * （source-over）。叠出来是 `B·t + A·(1-t)² + 底·t(1-t)`：t = 0.5 时只有 75% 是 A/B，
 * **另外 25% 是底下的东西**（黑场或者下层轨道）—— 叠化、甩镜、推拉、旋转在过渡正中间都会
 * 发暗 / 透出下层画面，这就是「转场在过渡时画面不对」。
 *
 * 正确的交叉淡化是 `A·(1-t) + B·t`。在一张**透明**的 mix plate 上，A 正常画、B 用 `lighter`
 * （预乘加法）画，两侧重叠处恰好得到它，alpha = 1；只有一侧盖住的地方仍是那一侧自己的淡入淡出
 * （甩镜、推拉里画面没盖满时，露出的就是那一侧该有的透明度，而不是被平方衰减）。
 *
 * ## 为什么在上下文层面做而不是逐个改转场
 *
 * 这个写法分散在三个文件的一百多处（blit / face / 直接设 globalAlpha），逐个改既容易漏，
 * 以后新写的转场也会再犯。判据收在这一处：**A 刚画完、紧接着画 B、两次不透明度互补、
 * 都是普通叠加** —— 只有这种组合会被改成加法，其它画法（B 不透明地盖在 A 上、带遮罩的擦除、
 * 先画 B 再画 A 的翻页…）一律原样。
 */
function pairAwareContext(ctx: CanvasRenderingContext2D): CanvasRenderingContext2D {
  if (pairAware.has(ctx)) return ctx
  pairAware.add(ctx)
  const rawDraw = ctx.drawImage.bind(ctx) as (...args: unknown[]) => void
  const drawImage = (src: CanvasImageSource, ...rest: number[]): void => {
    const alpha = ctx.globalAlpha
    const complementary =
      pairState.b !== null &&
      src === pairState.b &&
      pairState.lastSrc === pairState.a &&
      alpha < 0.999 &&
      pairState.lastAlpha < 0.999 &&
      Math.abs(pairState.lastAlpha + alpha - 1) < 0.02 &&
      ctx.globalCompositeOperation === 'source-over'
    if (complementary) {
      ctx.globalCompositeOperation = 'lighter'
      rawDraw(src, ...rest)
      ctx.globalCompositeOperation = 'source-over'
    } else {
      rawDraw(src, ...rest)
    }
    pairState.lastSrc = src
    pairState.lastAlpha = alpha
  }
  ctx.drawImage = drawImage as CanvasRenderingContext2D['drawImage']
  // 其它任何着色操作都打断「A 紧接着 B」的配对
  for (const name of ['fillRect', 'fill', 'stroke', 'strokeRect', 'fillText', 'strokeText', 'putImageData'] as const) {
    const raw = (ctx[name] as (...args: unknown[]) => void).bind(ctx)
      ; (ctx as unknown as Record<string, unknown>)[name] = (...args: unknown[]): void => {
        pairState.lastSrc = null
        raw(...args)
      }
  }
  return ctx
}

/**
 * 每块 plate 当前装的是**谁的**内容（`holdKey`，由调用方给出，标识引擎实例 + 这条转场）。
 *
 * plateA / plateB 是模块级全局，主引擎和所有复合片段子引擎共用同一对画布。
 * 有了归属标记，取不到源的那一帧就能区分两种情况：
 * - plate 里装的还是同一条转场同一侧的上一帧 → **保留**（画面停一帧，看不出来）
 * - plate 里装的是别人的内容 → 必须清掉（否则会闪出无关画面）
 */
const plateOwner: { a: string; b: string } = { a: '', b: '' }

function plate(which: 'a' | 'b' | 'scratch' | 'mix', width: number, height: number): HTMLCanvasElement {
  const prev = which === 'a' ? plateA : which === 'b' ? plateB : which === 'mix' ? plateMix : plateScratch
  if (!prev || prev.width !== width || prev.height !== height) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    if (which === 'a') {
      plateA = canvas
      // 换了画布，里面什么都没有：归属必须一起失效，否则会「保留」一张空白
      plateOwner.a = ''
    } else if (which === 'b') {
      plateB = canvas
      plateOwner.b = ''
    } else if (which === 'mix') plateMix = canvas
    else plateScratch = canvas
    return canvas
  }
  return prev
}

/**
 * 把一侧画面画到它自己的 plate 上。
 *
 * `paint` 返回 false 表示「这一侧这一帧画不出来」，有两种完全不同的原因：
 * 1. **黑场侧**（进场/出场转场的另一头本来就没有画面）—— 它永远画不出来。
 * 2. **暂时取不到源**（解码器正在 seek、readyState 还没到 2）—— 下一帧就好了。
 *
 * 原来这两种情况都走 `clearRect`，于是第 2 种被放大成了灾难：解码器抖动一下，
 * 这一侧整片消失若干帧，再出现 —— 这是「过渡时画面抽搐」里最刺眼的那一部分。
 * 现在按 `holdKey` 区分：plate 里装的还是同一条转场同一侧的上一帧就保留
 * （画面停一帧，混合里看不出来）；装的是别人的内容才清掉
 * （黑场侧从未成功画过，所以它的槽位归属永远不会等于自己的 holdKey，照旧被清空 ——
 * 这条保证了当初那个「进场转场的黑场侧闪出一帧无关画面」的 bug 不会回来）。
 *
 * `holdKey` 为空串时退化成旧行为（一律清空），给缩略图这类一次性绘制用。
 */
function drawPlate(
  canvas: HTMLCanvasElement,
  paint: (ctx: CanvasRenderingContext2D) => boolean | void,
  slot: 'a' | 'b',
  holdKey: string
): boolean {
  const scratch = plate('scratch', canvas.width, canvas.height)
  const sctx = scratch.getContext('2d')
  const ctx = canvas.getContext('2d')
  if (!sctx || !ctx) return false
  sctx.setTransform(1, 0, 0, 1, 0, 0)
  sctx.clearRect(0, 0, scratch.width, scratch.height)
  const painted = paint(sctx) !== false
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (painted) {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(scratch, 0, 0)
    plateOwner[slot] = holdKey
    return true
  }
  // 还是自己上一帧的内容 → 留着顶一帧，不要把这一侧挖空
  if (holdKey && plateOwner[slot] === holdKey) return true
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  plateOwner[slot] = ''
  return false
}

/**
 * 两侧都有画面的交叉过渡：把 mix plate 里「被冲淡的」像素补成不透明，空出来的地方垫黑，
 * 最后按两侧原始画面的覆盖范围裁回去。
 *
 * ## 为什么
 *
 * 甩镜 / 旋转 / 3D 翻转这类转场里，两侧一边移动一边各自淡出淡入，画面中间会出现「只有一侧、
 * 而且只有一半不透明度」甚至「两侧都没盖住」的区域。它们直接叠到目标上，透出来的就是
 * **下层轨道**（或者黑底）—— 同一条轨道上两段之间的过渡，中途看到别的轨道的画面是错的
 * （常规剪辑软件里两段都不透明时，过渡结果也是不透明的）。
 *
 * ## 怎么做（全在 GPU 上，不读回像素）
 *
 * 1. 自己叠自己：source-over 把 X 叠到 X 上，预乘颜色变成 c(2-a)、alpha 变成 a(2-a)，
 *    **颜色比例不变、alpha 趋向 1**。叠四次 alpha 0.5 → 0.996。等价于「按 alpha 反预乘」。
 * 2. 垫黑（destination-over）：两侧都没盖住的缝隙是黑的，而不是下层轨道。
 * 3. 按覆盖范围裁（destination-in）：覆盖范围 = 两侧 plate 原样叠起来的 alpha。
 *    竖屏素材在横屏工程里的黑边、画中画片段的空白处，本来就该透出下层，裁完照旧透明。
 *
 * 只有一侧的进场 / 出场转场不走这里：那时「另一侧」本来就是下层画面。
 */
function settlePairedMix(mix: HTMLCanvasElement, a: HTMLCanvasElement, b: HTMLCanvasElement): void {
  const ctx = mix.getContext('2d')
  const cover = plate('scratch', mix.width, mix.height)
  const cctx = cover.getContext('2d')
  if (!ctx || !cctx) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.filter = 'none'
  ctx.globalCompositeOperation = 'source-over'
  for (let i = 0; i < 4; i += 1) ctx.drawImage(mix, 0, 0)
  ctx.globalCompositeOperation = 'destination-over'
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, mix.width, mix.height)
  cctx.setTransform(1, 0, 0, 1, 0, 0)
  cctx.globalAlpha = 1
  cctx.globalCompositeOperation = 'copy'
  cctx.drawImage(a, 0, 0)
  cctx.globalCompositeOperation = 'source-over'
  cctx.drawImage(b, 0, 0)
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(cover, 0, 0)
  ctx.restore()
}

function blit(
  dest: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  x: number,
  y: number,
  scale = 1,
  rotate = 0,
  alpha = 1,
  blur = 0
): void {
  dest.save()
  dest.globalAlpha = clamp(alpha, 0, 1)
  dest.filter = blur > 1.2 ? `blur(${blur}px)` : 'none'
  dest.translate(src.width / 2 + x, src.height / 2 + y)
  dest.rotate(rotate)
  dest.scale(scale, scale)
  dest.drawImage(src, -src.width / 2, -src.height / 2)
  dest.restore()
}

function flashPeak(t: number): number {
  return Math.exp(-((t - 0.5) ** 2) / 0.02)
}

export function paintTransition(
  target: CanvasRenderingContext2D,
  width: number,
  height: number,
  id: string,
  progress: number,
  amount: number,
  paintOut: (ctx: CanvasRenderingContext2D) => boolean | void,
  paintIn: (ctx: CanvasRenderingContext2D) => boolean | void,
  /**
   * 标识「哪个引擎实例的哪一条转场」。传了它，某一侧暂时取不到源时就保留它
   * 上一帧的内容而不是挖空（见 `drawPlate`）。缩略图这类一次性绘制传空串即可。
   */
  holdKey = '',
  /** 这条转场的全部参数（大多数转场只认 amount；文字遮罩要文字 / 字体 / 字号） */
  params?: MotionValues
): void {
  const a = plate('a', width, height)
  const b = plate('b', width, height)
  const hasA = drawPlate(a, paintOut, 'a', holdKey)
  const hasB = drawPlate(b, paintIn, 'b', holdKey)
  /**
   * 转场画在一张**透明**的 mix plate 上，画完再整张叠到目标上。
   * 交叉淡化要在隔离的画布上做加法才能得到 A·(1-t) + B·t（见 pairAwareContext）；
   * 直接画在目标上，两侧都没盖住的地方本来就该露出下层，这一点叠上去之后照旧成立。
   */
  const mixCanvas = plate('mix', width, height)
  const mixCtx = mixCanvas.getContext('2d')
  if (!mixCtx) return
  const dest = pairAwareContext(mixCtx)
  dest.setTransform(1, 0, 0, 1, 0, 0)
  dest.globalAlpha = 1
  dest.globalCompositeOperation = 'source-over'
  dest.filter = 'none'
  dest.clearRect(0, 0, width, height)
  pairState.a = a
  pairState.b = b
  pairState.lastSrc = null
  pairState.lastAlpha = 1
  const t = ease(progress)
  const amp = clamp(amount, 0.3, 1.8)
  dest.save()
  dest.setTransform(1, 0, 0, 1, 0, 0)
  dest.globalCompositeOperation = 'source-over'
  dest.filter = 'none'
  dest.globalAlpha = 1

  const whip = (dx: number, dy: number, extraBlur = 10): void => {
    const dist = 1.05 * amp
    blit(dest, a, -dx * t * width * dist, -dy * t * height * dist, 1 + t * 0.08, 0, 1 - t, extraBlur * t * amp)
    blit(dest, b, dx * (1 - t) * width * dist, dy * (1 - t) * height * dist, 1.08 - t * 0.08, 0, t, extraBlur * (1 - t) * amp)
  }

  // 插件转场（gl-transitions 着色器）：进度用线性的 progress（着色器自己做缓动）；画不了就落到最后的叠化
  if (isPluginEffectId(id) && paintPluginTransition(dest, a, b, width, height, id, progress, params)) {
    /* plugin shader */
  } else if (id === 'tr-text-mask') paintTextMaskTransition(dest, a, b, width, height, t, { ...(params ?? {}), amount: amp })
  else if (id === 'tr-whip-left') whip(1, 0, 14)
  else if (id === 'tr-whip-right') whip(-1, 0, 14)
  else if (id === 'tr-whip-up') whip(0, 1, 14)
  else if (id === 'tr-whip-down') whip(0, -1, 14)
  else if (id === 'tr-whip-diag') whip(0.85, 0.65, 16)
  else if (id === 'tr-blur-whip') whip(1, 0, 28)
  else if (id === 'tr-swipe-blur') whip(0.7, 0, 22)
  else if (id === 'tr-whoosh') whip(1.15, 0.15, 18)
  else if (id === 'tr-roll-whip') {
    blit(dest, a, -t * width * 0.9 * amp, 0, 1, t * 0.18, 1 - t, 12 * t)
    blit(dest, b, (1 - t) * width * 0.9 * amp, 0, 1, (t - 1) * 0.18, t, 12 * (1 - t))
  } else if (id === 'tr-tilt-whip') {
    blit(dest, a, -t * width * amp, 0, 1.05, -t * 0.28, 1 - t, 10 * t)
    blit(dest, b, (1 - t) * width * amp, 0, 1.05, (1 - t) * 0.28, t, 10 * (1 - t))
  } else if (id === 'tr-shake-cut') {
    const j = (1 - Math.abs(t - 0.5) * 2) * 18 * amp
    const src = t < 0.5 ? a : b
    blit(dest, src, Math.sin(progress * 40) * j, Math.cos(progress * 36) * j * 0.6, 1.04)
  } else if (id === 'tr-slam') {
    const hit = t < 0.45 ? 1 + t * 0.7 * amp : 1.3 - (t - 0.45) * 0.55
    blit(dest, t < 0.5 ? a : b, 0, 0, hit, 0, 1, t < 0.55 ? 8 : 0)
  } else if (id === 'tr-zoom-in' || id === 'tr-lens-push' || id === 'tr-dolly') {
    blit(dest, a, 0, 0, 1 + t * 0.55 * amp, 0, 1 - t, 6 * t)
    blit(dest, b, 0, 0, 1.45 * amp - t * 0.45 * amp, 0, t, 6 * (1 - t))
  } else if (id === 'tr-zoom-out') {
    blit(dest, a, 0, 0, 1 - t * 0.35 * amp, 0, 1 - t)
    blit(dest, b, 0, 0, 0.7 + t * 0.3, 0, t)
  } else if (id === 'tr-punch' || id === 'tr-crash-zoom' || id === 'tr-snap-zoom') {
    const punch = 1 + Math.sin(t * Math.PI) * 0.42 * amp
    blit(dest, a, 0, 0, punch, 0, 1 - t, 8 * t)
    blit(dest, b, 0, 0, punch, 0, t)
  } else if (id === 'tr-zoom-rotate') {
    blit(dest, a, 0, 0, 1 + t * 0.6 * amp, t * 0.7, 1 - t, 8 * t)
    blit(dest, b, 0, 0, 1.5 - t * 0.5, (t - 1) * 0.7, t)
  } else if (id === 'tr-match-zoom' || id === 'tr-inout' || id === 'tr-crosszoom') {
    blit(dest, a, 0, 0, 1 + t * 0.8 * amp, 0, 1 - t, 10 * t)
    blit(dest, b, 0, 0, 1.7 * amp - t * 0.7 * amp, 0, t, 10 * (1 - t))
  } else if (id === 'tr-flash-white' || id === 'tr-flash-double') {
    blit(dest, t < 0.5 ? a : b, 0, 0, 1 + flashPeak(t) * 0.06)
    dest.fillStyle = `rgba(255,255,255,${flashPeak(t) * (id === 'tr-flash-double' ? 1 : 0.92)})`
    dest.fillRect(0, 0, width, height)
    if (id === 'tr-flash-double') {
      dest.fillStyle = `rgba(255,255,255,${flashPeak(t * 1.4 + 0.1) * 0.55})`
      dest.fillRect(0, 0, width, height)
    }
  } else if (id === 'tr-flash-black' || id === 'tr-strobe') {
    blit(dest, t < 0.5 ? a : b, 0, 0, 1)
    const black = id === 'tr-strobe' ? (Math.sin(progress * 28) > 0 ? 0.75 : 0) : flashPeak(t)
    dest.fillStyle = `rgba(0,0,0,${black})`
    dest.fillRect(0, 0, width, height)
  } else if (id === 'tr-fade-white') {
    blit(dest, a, 0, 0, 1, 0, 1 - t)
    dest.fillStyle = `rgba(255,255,255,${t < 0.5 ? t * 2 : 2 - t * 2})`
    dest.fillRect(0, 0, width, height)
    blit(dest, b, 0, 0, 1, 0, Math.max(0, t * 2 - 1))
  } else if (id === 'tr-fade-black') {
    blit(dest, a, 0, 0, 1, 0, 1 - t)
    dest.fillStyle = `rgba(0,0,0,${t < 0.5 ? t * 2 : 2 - t * 2})`
    dest.fillRect(0, 0, width, height)
    blit(dest, b, 0, 0, 1, 0, Math.max(0, t * 2 - 1))
  } else if (id === 'tr-light-leak') {
    blit(dest, a, 0, 0, 1, 0, 1 - t)
    blit(dest, b, 0, 0, 1, 0, t)
    const g = dest.createLinearGradient(t * width, 0, t * width + width * 0.35, 0)
    g.addColorStop(0, 'rgba(255,180,80,0)')
    g.addColorStop(0.5, `rgba(255,220,140,${0.55 * amp})`)
    g.addColorStop(1, 'rgba(255,80,40,0)')
    dest.fillStyle = g
    dest.fillRect(0, 0, width, height)
  } else if (id === 'tr-film-burn') {
    blit(dest, a, 0, 0, 1, 0, 1 - t)
    blit(dest, b, 0, 0, 1, 0, t)
    dest.fillStyle = `rgba(255,90,20,${flashPeak(t) * 0.55 * amp})`
    dest.fillRect(0, 0, width, height)
  } else if (id === 'tr-slide-left' || id === 'tr-push-left') {
    blit(dest, a, -t * width, 0, 1, 0, 1)
    blit(dest, b, (1 - t) * width, 0, 1, 0, 1)
  } else if (id === 'tr-slide-right') {
    blit(dest, a, t * width, 0, 1, 0, 1)
    blit(dest, b, (t - 1) * width, 0, 1, 0, 1)
  } else if (id === 'tr-slide-up' || id === 'tr-push-up') {
    blit(dest, a, 0, -t * height, 1, 0, 1)
    blit(dest, b, 0, (1 - t) * height, 1, 0, 1)
  } else if (id === 'tr-slide-down') {
    blit(dest, a, 0, t * height, 1, 0, 1)
    blit(dest, b, 0, (t - 1) * height, 1, 0, 1)
  } else if (id === 'tr-cover') {
    blit(dest, a, 0, 0, 1)
    blit(dest, b, (1 - t) * width, 0, 1)
  } else if (id === 'tr-uncover') {
    blit(dest, b, 0, 0, 1)
    blit(dest, a, -t * width, 0, 1)
  } else if (id === 'tr-wipe-left' || id === 'tr-wipe-right' || id === 'tr-wipe-up' || id === 'tr-diag-wipe') {
    blit(dest, a, 0, 0, 1)
    dest.save()
    dest.beginPath()
    if (id === 'tr-wipe-left') dest.rect(0, 0, width * t, height)
    else if (id === 'tr-wipe-right') dest.rect(width * (1 - t), 0, width * t, height)
    else if (id === 'tr-wipe-up') dest.rect(0, 0, width, height * t)
    else {
      dest.moveTo(0, 0)
      dest.lineTo(width * t * 1.4, 0)
      dest.lineTo(0, height * t * 1.4)
      dest.closePath()
    }
    dest.clip()
    dest.drawImage(b, 0, 0)
    dest.restore()
  } else if (id === 'tr-iris' || id === 'tr-iris-close') {
    const open = id === 'tr-iris' ? t : 1 - t
    blit(dest, id === 'tr-iris' ? a : b, 0, 0, 1)
    dest.save()
    dest.beginPath()
    dest.arc(width / 2, height / 2, Math.hypot(width, height) * 0.6 * open, 0, Math.PI * 2)
    dest.clip()
    dest.drawImage(id === 'tr-iris' ? b : a, 0, 0)
    dest.restore()
  } else if (id === 'tr-clock') {
    blit(dest, a, 0, 0, 1)
    dest.save()
    dest.beginPath()
    dest.moveTo(width / 2, height / 2)
    dest.arc(width / 2, height / 2, Math.hypot(width, height), -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2)
    dest.closePath()
    dest.clip()
    dest.drawImage(b, 0, 0)
    dest.restore()
  } else if (id === 'tr-barn') {
    blit(dest, a, 0, 0, 1)
    dest.save()
    dest.beginPath()
    dest.rect(0, 0, (width / 2) * t, height)
    dest.rect(width - (width / 2) * t, 0, (width / 2) * t, height)
    dest.clip()
    dest.drawImage(b, 0, 0)
    dest.restore()
  } else if (id === 'tr-blinds') {
    blit(dest, a, 0, 0, 1)
    dest.save()
    const slats = 10
    dest.beginPath()
    for (let i = 0; i < slats; i += 1) {
      dest.rect(0, (i / slats) * height, width, (height / slats) * t)
    }
    dest.clip()
    dest.drawImage(b, 0, 0)
    dest.restore()
  } else if (id === 'tr-diamond') {
    blit(dest, a, 0, 0, 1)
    dest.save()
    const r = Math.max(width, height) * t
    dest.beginPath()
    dest.moveTo(width / 2, height / 2 - r)
    dest.lineTo(width / 2 + r, height / 2)
    dest.lineTo(width / 2, height / 2 + r)
    dest.lineTo(width / 2 - r, height / 2)
    dest.closePath()
    dest.clip()
    dest.drawImage(b, 0, 0)
    dest.restore()
  } else if (id === 'tr-spin' || id === 'tr-spin-blur') {
    const blur = id === 'tr-spin-blur' ? 14 * Math.sin(t * Math.PI) : 0
    blit(dest, a, 0, 0, 1 - t * 0.15, t * Math.PI, 1 - t, blur)
    blit(dest, b, 0, 0, 0.85 + t * 0.15, (t - 1) * Math.PI, t, blur)
  } else if (id === 'tr-flip-h') {
    const mid = t < 0.5
    const sx = mid ? 1 - t * 2 : (t - 0.5) * 2
    blit(dest, mid ? a : b, 0, 0, 1, 0, 1)
    dest.save()
    dest.translate(width / 2, height / 2)
    dest.scale(Math.max(0.02, sx), 1)
    dest.drawImage(mid ? a : b, -width / 2, -height / 2)
    dest.restore()
  } else if (id === 'tr-flip-v') {
    const mid = t < 0.5
    const sy = mid ? 1 - t * 2 : (t - 0.5) * 2
    dest.save()
    dest.translate(width / 2, height / 2)
    dest.scale(1, Math.max(0.02, sy))
    dest.drawImage(mid ? a : b, -width / 2, -height / 2)
    dest.restore()
  } else if (id === 'tr-cube') {
    const ang = t * Math.PI * 0.5
    dest.save()
    dest.translate(width / 2, height / 2)
    dest.save()
    dest.translate(-Math.sin(ang) * width * 0.5, 0)
    dest.scale(Math.cos(ang), 1)
    dest.drawImage(a, -width / 2, -height / 2)
    dest.restore()
    dest.save()
    dest.translate(Math.cos(ang) * width * 0.5, 0)
    dest.scale(Math.sin(ang), 1)
    dest.drawImage(b, -width / 2, -height / 2)
    dest.restore()
    dest.restore()
  } else if (id === 'tr-swirl') {
    blit(dest, a, 0, 0, 1 + t * 0.2, t * 1.2, 1 - t, 10 * t)
    blit(dest, b, 0, 0, 1.2 - t * 0.2, (t - 1) * 1.2, t, 10 * (1 - t))
  } else if (id === 'tr-glitch' || id === 'tr-tv') {
    const src = t < 0.5 ? a : b
    dest.drawImage(src, 0, 0)
    dest.save()
    dest.globalCompositeOperation = 'screen'
    dest.globalAlpha = 0.45 * amp
    dest.drawImage(src, Math.sin(progress * 30) * 12 * amp, 0)
    dest.restore()
    for (let i = 0; i < 6; i += 1) {
      const y = ((i * 67 + progress * 180) % 1) * height
      dest.drawImage(src, 0, y, width, 12, Math.sin(progress * 20 + i) * 20 * amp, y, width, 12)
    }
  } else if (id === 'tr-rgb') {
    const src = t < 0.5 ? a : b
    const s = 10 * amp * Math.sin(t * Math.PI)
    dest.save()
    dest.globalCompositeOperation = 'screen'
    dest.drawImage(src, -s, 0)
    dest.drawImage(src, s, 0)
    dest.restore()
    dest.globalAlpha = 0.65
    dest.drawImage(src, 0, 0)
  } else if (id === 'tr-pixel') {
    const src = t < 0.5 ? a : b
    const cells = Math.max(6, Math.round(80 - Math.sin(t * Math.PI) * 70))
    dest.imageSmoothingEnabled = false
    dest.drawImage(src, 0, 0, cells, Math.max(4, Math.round(cells * (height / width))), 0, 0, width, height)
    dest.imageSmoothingEnabled = true
  } else if (id === 'tr-ripple') {
    blit(dest, a, 0, 0, 1 + Math.sin(t * Math.PI) * 0.06, 0, 1 - t)
    blit(dest, b, 0, 0, 1 + Math.sin(t * Math.PI) * 0.06, 0, t)
  } else if (id === 'tr-dissolve' || id === 'tr-morph-blur') {
    blit(dest, a, 0, 0, 1, 0, 1 - t, id === 'tr-morph-blur' ? 16 * Math.sin(t * Math.PI) : 0)
    blit(dest, b, 0, 0, 1, 0, t, id === 'tr-morph-blur' ? 16 * Math.sin(t * Math.PI) : 0)
  } else if (paintEb1Transition(dest, a, b, width, height, id, t, progress, amp)) {
    /* 人物聚焦 */
  } else if (paintMotionTransition(dest, a, b, width, height, id, t, progress, amp)) {
    /* page / 3d / geometric */
  } else if (paintMaterialTransition(dest, a, b, width, height, id, t, progress, amp)) {
    /* overlay / material */
  } else {
    blit(dest, a, 0, 0, 1, 0, 1 - t)
    blit(dest, b, 0, 0, 1, 0, t)
  }
  dest.restore()
  pairState.a = null
  pairState.b = null
  pairState.lastSrc = null
  if (hasA && hasB) settlePairedMix(mixCanvas, a, b)
  target.save()
  target.setTransform(1, 0, 0, 1, 0, 0)
  target.globalAlpha = 1
  target.globalCompositeOperation = 'source-over'
  target.filter = 'none'
  target.drawImage(mixCanvas, 0, 0)
  target.restore()
}

export function paintTransitionThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): void {
  const def = transitionAssetById(id)
  paintTransition(
    ctx,
    width,
    height,
    id,
    0.48,
    1,
    (layer) => {
      layer.fillStyle = '#1d4ed8'
      layer.fillRect(0, 0, width, height)
      layer.fillStyle = '#93c5fd'
      layer.fillRect(width * 0.18, height * 0.22, width * 0.28, height * 0.56)
    },
    (layer) => {
      layer.fillStyle = '#9f1239'
      layer.fillRect(0, 0, width, height)
      layer.fillStyle = '#fda4af'
      layer.fillRect(width * 0.52, height * 0.22, width * 0.28, height * 0.56)
    }
  )
  ctx.fillStyle = 'rgba(15,15,18,0.55)'
  ctx.fillRect(0, height - 18, width, 18)
  ctx.fillStyle = '#f8fafc'
  ctx.font = `700 ${Math.max(9, Math.round(height * 0.11))}px sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(def?.name ?? '转场', 6, height - 9)
}
