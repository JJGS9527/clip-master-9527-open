/**
 * 视频效果「排版」：照「排版参考1/排版-开发」里的模板合集图逐款复刻的成品排版（做完的放在「排版-开发/已经开发」：
 * P1–P4、P10；P7「20款旅行生活短视频模板合集」、P5「16款美妆时尚生活模板拼贴板」；「排版-开发2」里的
 * P13「生活方式社交媒体模板拼贴合集」、P14「十六款中文社媒模板合集」、P15「元气生活Vlog模板拼贴集」；
 * 「排版-开发」里的 P16「中文短视频字幕模板拼贴合集」、P11「美妆时尚社交媒体模板拼贴合集」、P12「莫兰迪风社交媒体故事模板拼贴板」，
 * 图号见 tmp-audit/split-ref/notes-pb.md）。
 * 里面的元件另外拆成了单独的动效「排版」（motionLib/template.ts）和贴纸「排版元素」（stickerPack/template.ts）。
 * 每个文件一张图，模块加载时 pb() 登记（effects.ts 在 installSplitRef() 之前 import 本文件）。
 * 面板里的顺序 = 这里 import 的顺序。
 */
import './p01'
import './p02'
import './p03'
import './p04'
import './p10'
import './p07'
import './p05'
import './p13'
import './p14'
import './p15'
import './p16'
import './p11'
import './p12'
// 口播出镜（「排版参考1/排版」四张「竖版口播视频布局模板」合集图，每张 9 款，共用 elsTalk.ts）：
// P17 深藏青（Ew7Ot）、P18 浅蓝白（fmoN2）、P19 蓝白（EAdJG）、P20 深蓝发光（eS2Da）
import './p17'
import './p18'
import './p19'
import './p20'
// 口播出镜（「排版参考1/排版」五张口播视频模板图，共用 talkKit.ts）：P21 人物左侧时间轴、P22 浮动关键词气泡、
// P23 浅色美妆九款、P24 浅色学习九款、P25 深蓝商务九款
import './p21'
import './p22'
import './p23'
import './p24'
import './p25'
// 口播出镜第二批（「排版参考1/排版」另外五张，共用 elsTalk.ts）：P26 深蓝护肤（oUQy5）、P27 深蓝学习（PDryQ）、
// P28 全屏人物 + 底部大标题卡（Gk0Zr）、P29 九种遮罩（IOxBS）、P30 十二款深蓝布局（IzfyE）
import './p26'
import './p27'
import './p28'
import './p29'
import './p30'
// 口播出镜第三批（「排版参考1/排版」另外四张，共用 talkKit.ts）：P31 深藏青圆人像十二款（Tnhrq）、
// P32 深底浅卡九款（UzgmJ）、P33 浅蓝白护肤九款（Qdgt8）、P34 深蓝浅蓝产品展示九款（SqV6N）
import './p31'
import './p32'
import './p33'
import './p34'
// 口播出镜第四批（「排版参考1/排版」另外三张，共用 elsTalk.ts）：P35 深蓝护肤九款（vBxkX）、
// P36 1:1 方形九款（WGg72）、P37 9:16 深蓝十二款（wsFJk）
import './p35'
import './p36'
import './p37'
// 口播出镜第五批（「排版参考1/口播」四张，共用 talkKit.ts）：P38 短视频模板布局图集（12 款）、P39 短视频字幕排版模板合集（16 款）、
// P40 抖音口播视频布局模板合集（12 款）、P41 短视频口播画面布局模板合集（16 款）
import './p38'
import './p39'
import './p40'
import './p41'
// 口播出镜第六批（「排版参考1/排版2」六张，共用 talkKit.ts）：P42 短视频布局模板合集、P43 短视频口播模板布局合集-3、
// P44 16格中文短视频模板灵感拼贴、P45 16款短视频模板创意合集、P46 16款社交媒体短视频模板合集、P47 16款中式Vlog缩略图模板合集
import './p42'
import './p43'
import './p44'
import './p45'
import './p46'
import './p47'
// 口播出镜第七批（「排版参考1/排版2」另外六张，共用 talkKit.ts）：P48 短视频模板创意拼贴合集、P49 短视频模板设计合集展板、
// P50 九宫格短视频模板设计合集、P51 短视频口播模板拼贴图、P52 短视频口播模板设计海报-1、P53 短视频口播模板设计合集-2
import './p48'
import './p49'
import './p50'
import './p51'
import './p52'
import './p53'
// 第八批（「排版参考1/排版-开发2」四张）：P54 16款短视频与Vlog模板灵感合集（16 款，带字的口播 / Vlog 版式）、
// P55 极简社交媒体故事模板拼贴板（20 款 pastel 卡片）、P56 极简 pastel 手机模板拼贴板（16 款）、
// P57 极简社交媒体模板拼贴网格（和 P55 大半重复，只做不重复的几款）
import './p54'
import './p55'
import './p56'
import './p57'
