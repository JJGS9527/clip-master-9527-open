/** 可单独放到动效轨的镜头。与整片共享画法，素材槽只接受当前工程的实际媒体。 */
import { paintFilm19 } from '../editor19Film'
import { filmExamples19 } from '../editor19Film/thumbnails'
import { bold, hand, mono, roman, song, type Tuning } from '../editor19Film/kit'
import { motionPicture } from '../motionImages'
import type { E19Visual, MediaMode } from '../editor19Media'
import { motion, P, type M, type MotionSpec } from './kit'
import type { MotionAssetDef } from '../motion'

const {num:N,text:T,color:C,pick:S}=P
const cue=(t=1.3)=>N('actionSec','触发时刻',t,.05,4.5,.01,'秒','anim')
const pace=N('pace','动作速度',1,.35,2.6,.01,'倍','anim')
const xy=(z=1.12)=>[N('focusX','目标横坐标',.5,.03,.97,.005),N('focusY','目标纵坐标',.45,.03,.97,.005),
  N('magnify','镜头倍率',z,1,3,.01,'倍')]
const fonts:Record<string,string>={bold,song,hand,mono,roman}
const typ=[S('letterFace','字体','original',[['original','本镜字体'],['bold','黑体'],['song','宋体'],['hand','楷体'],['mono','等宽'],['roman','衬线']]),
  N('letterSize','字号倍率',1,.45,1.47,.01,'倍','text')]
type Setup=(m:M)=>[Partial<E19Visual>,Tuning?]
export const E19_FILM_MOTIONS:MotionAssetDef[]=[]
function lens(n:number,mode:MediaMode,take:string,name:string,slots:string[],note:string,fields:NonNullable<MotionSpec['params']>,setup:Setup,sec=4.5){
  const keys=slots.map((_,i)=>i?'img'+(i+1):'img')
  E19_FILM_MOTIONS.push(motion({
    id:'e19-film-'+take,name:'高级口播2 · '+name,cat:'e19',sec,build:.68,exitMode:'self',note:note+' 按顺序给每个素材位绑定独立片段。缺少素材时不覆盖底片。',
    params:[...keys.map((k,i)=>P.image(k,slots[i]!)),...fields],
    draw:m=>{
      const pics=m.b('__filmPanel')?filmExamples19(take):keys.flatMap(k=>{
        const p=motionPicture(m.s(k))
        return p?[{img:p.image,iw:p.width,ih:p.height}]:[]
      })
      if(pics.length!==keys.length)return
      const [v,o]=setup(m)
      const plan={film:n,mode,take,clean:true,count:keys.length,cue:m.n('actionSec',1.3),tempo:m.n('pace',1),...v}
      const look={typeface:fonts[m.s('letterFace')],typeScale:m.n('letterSize',1),...o}
      paintFilm19(m.c,m.w,m.h,m.t,m.D,plan,pics,undefined,look)
    }
  }))
}
const point=(m:M)=>({x:m.n('focusX',.5),y:m.n('focusY',.45),scale:m.n('magnify',1.12)})
const titles=(m:M)=>({caption:m.s('headline'),line:m.s('support')})
const names=(m:M)=>[m.s('firstName'),m.s('secondName')]

lens(2,'world','anchor','现场主讲',['现场环境','透明人物'],'原人物置于实景前，单独控制取景、光色与背景的运动。前景请选带透明通道的视频或图片。',[
  S('setting','布光方式','2',[['2','冷暖反转'],['3','追踪解谜'],['4','分身对谈'],['5','城市画报'],['7','情绪天气'],['8','悬疑变调']]),
  N('speakerSize','人物高度',1.08,.28,2.6,.01,'倍'),N('speakerX','人物中心',.5,0,1,.005),N('speakerBase','人物底边',1,.2,1.8,.005),
  N('focusX','背景取景横坐标',.5,0,1,.005),N('focusY','背景取景纵坐标',.5,0,1,.005),N('sceneZoom','背景倍率',1.26,1,3,.01,'倍'),
  C('fillColor','柔光颜色','#ffc480'),N('fillAlpha','柔光强度',.53,0,1,.01),
  N('diffusion','背景虚化',.011,0,.05,.001),N('backLight','背景明度',.84,.25,1.6,.01),
  N('sceneColor','背景饱和度',.95,0,2,.01),N('lowLight','下沿压暗',.58,0,1,.01),
  N('shift','背景横移',.052,-.35,.35,.002,'','anim'),N('pushIn','人物推近',.042,-.23,.38,.002,'','anim'),pace
],m=>[{film:Number(m.s('setting')),scale:m.n('speakerSize'),x:m.n('focusX'),y:m.n('focusY')},{presenter:{
  subjectX:m.n('speakerX'),subjectY:m.n('speakerBase'),light:m.s('fillColor'),rim:m.n('fillAlpha'),
  softness:m.n('diffusion'),depth:m.n('backLight'),zoom:m.n('sceneZoom'),grade:m.n('sceneColor'),
  falloff:m.n('lowLight'),drift:m.n('pushIn'),pan:m.n('shift')}}])

lens(1,'world','dolly','暗场实物推轨',['实物或透明模型'],'实物从侧光下向镜头靠近，标题始终位于物件下面。',[
  T('headline','实物题字','特写'),...typ,C('paperInk','题字颜色','#ecfcfe'),C('backDrop','暗场颜色','#040505'),
  N('magnify','物件比例',1,.42,1.68,.01),N('distance','向前推进',1,.01,2.5,.01,'倍','anim')
],m=>[{fit:'contain',caption:m.s('headline'),scale:m.n('magnify')},{ink:m.s('paperInk'),back:m.s('backDrop'),travel:m.n('distance')}])

lens(1,'replay','impact','触发特写',['按键、手势或实拍动作'],'设好动作落点，再对准画面里真正被触碰的部位。',[
  ...xy(),cue(),pace
],m=>[point(m)])

lens(2,'contrast','fold','冷暖折页',['变化前','变化后'],'纸背反光沿裁口卷过，保持同一主体两侧的位置。',[
  S('balance','两面色温','warm',[['warm','冷转暖'],['cool','暖转冷'],['neutral','原色阅读']]),
  N('focusX','取景横坐标',.52,.05,.95,.01),N('focusY','取景纵坐标',.46,.05,.95,.01),
  C('foldLight','纸背亮面','#ffefce'),cue(),pace
],m=>[{x:m.n('focusX'),y:m.n('focusY'),balance:m.s('balance')},{back:m.s('foldLight')}])

lens(2,'contrast','period','两段时间对读',['第一份资料','第二份资料'],'把两个时间段换算到同一单位再分别填入刻度数。标题和刻度均由编辑指定。',[
  T('firstName','项目甲','本期'),T('secondName','项目乙','全年'),T('headline','甲时间','三个月'),T('support','乙时间','一年'),...typ,
  N('arcOne','甲刻度数',3,0,12,1),N('arcTwo','乙刻度数',12,0,12,1),
  N('weight','刻度宽度',.038,.01,.074,.001),
  C('markA','甲刻度','#da5127'),C('markB','乙刻度','#84dcff'),C('warmStock','浅纸色','#ffefce'),C('coldStock','深纸色','#0a2638'),
  cue(.76),N('stagger','两次落点间隔',1.47,.1,3,.01,'秒','anim')
],m=>[{...titles(m),names:names(m),color:m.s('markA')},{shade:m.s('markB'),back:m.s('warmStock'),ink:m.s('coldStock'),
  stroke:m.n('weight'),reveal:m.n('stagger'),arcA:m.n('arcOne')/12,arcB:m.n('arcTwo')/12}],5)

lens(3,'detail','trace','原文铅笔圈证',['原页或证据照片'],'先看全页，再放大与批注同源的位置，圈线始终跟着原图。',[
  T('headline','手写批注','原文'),...typ,...xy(2.15),C('mark','笔迹','#af2d21'),C('paperInk','批注墨色','#ad251c'),C('desk','桌面纸色','#f4e6c7'),
  N('width','笔尖粗细',.0061,.002,.022,.0005),N('lean','纸张倾角',-2.7,-16,16,.1,'°'),cue(.88),pace
],m=>[{...point(m),caption:m.s('headline'),color:m.s('mark')},{ink:m.s('paperInk'),back:m.s('desk'),stroke:m.n('width'),angle:m.n('lean')*Math.PI/180}])

lens(4,'cast','ticket','票根落桌',['检票现场'],'按动作时刻让票据落在前景，保留背后的实拍。',[
  T('headline','票名','登机牌'),T('support','眉题','BOARDING PASS'),N('letterSize','字号倍率',1,.61,1.3,.01,'倍','text'),
  C('paper','票面','#fff5d9'),C('ticketInk','票面墨色','#092233'),C('mark','票头','#e55022'),...xy(),cue(),pace
],m=>[{...point(m),...titles(m),color:m.s('mark')},{ink:m.s('paper'),shade:m.s('ticketInk')}])

lens(4,'cast','duel','斜切正反打',['第一机位','第二机位'],'双方各用独立镜头，切换说话人时让新机位占据主景。',[
  S('speaker','发言机位','1',[['1','第一机位'],['2','第二机位']]),
  N('focusX','一号机位取景',.5,.01,.99,.01),N('focusY','二号机位取景',.5,.01,.99,.01),
  N('magnify','近景倍率',1.18,1,2.1,.01),N('lean','斜切角度',6,-23,23,.5,'°'),
  N('width','分界宽度',.006,.002,.028,.001),C('seam','分界色','#fff5d9'),C('dim','听者遮色','#0d284e'),
  N('shadePower','听者暗度',.4,.05,.9,.01),pace
],m=>{
  const which=+m.s('speaker')
  return [{...point(m),externalCast:true,phase:1+which,prior:4-which,link:true},{ink:m.s('seam'),stroke:m.n('width'),
    back:m.s('dim')+Math.round(255*m.n('shadePower')).toString(16).padStart(2,'0'),angle:Math.tan(m.n('lean')*Math.PI/180)*.5}]
})

lens(5,'gallery','cover','城市画册封面',['街景或实拍背景','透明主体'],'主体从画报边缘进入，刊头可用空格指定换行。',[
  T('headline','刊头','CITY WALK'),T('support','副标题','沿街漫步'),...typ,...xy(),C('paper','画报纸色','#fff7e3'),
  C('titleInk','横版刊头','#134338'),N('objectWidth','前景倍率',1,.43,1.42,.01),N('baseline','前景上下位置',0,-.26,.2,.01)
],m=>[{...point(m),...titles(m)},{ink:m.s('titleInk'),back:m.s('paper'),strength:m.n('objectWidth'),offset:m.n('baseline')}])

lens(5,'gallery','trip','里程与行程拼贴',['途中的现场','路线图或明细','行程凭据或手机'],'现场、路线和使用记录三路连续播放。数量和单位可留空。',[
  T('headline','里程或次数','128'),T('support','单位','公里'),...typ,C('paper','画报纸色','#fff7e3'),C('unitInk','单位色','#134338'),
  C('mark','数字色','#ec542f'),cue(1.12),pace
],m=>[{...titles(m),color:m.s('mark')},{ink:m.s('unitInk'),back:m.s('paper')}])

lens(5,'gallery','window','透窗转景',['框中画面','窗外现场'],'从局部所见过渡到全景，调整取景孔的中心和角度。',[
  C('paper','画报纸色','#fff7e3'),N('pivotX','开窗横坐标',.5,.26,.74,.01),N('pivotY','开窗纵坐标',.42,.2,.62,.01),
  N('aperture','窗口宽度',1,.75,1.44,.01),N('lean','开窗倾角',24.6,-45,45,.1,'°'),cue(1.67),pace
],m=>[{x:m.n('pivotX'),y:m.n('pivotY')},{back:m.s('paper'),angle:m.n('lean')*Math.PI/180,strength:m.n('aperture')}])

lens(6,'prop','balance','网点漫画变字',['透明卡包或实物'],'实物翻出新答案。重要标记放在物件自身留白区。',[
  T('headline','变化前','去年'),T('support','变化后','$2'),...typ,C('paper','纸张与亮字','#fff9df'),C('spark','星芒','#ffda2c'),
  C('edgeInk','星芒描边','#151618'),N('dots','网点间距',.017,.009,.048,.001),N('objectWidth','物件倍率',1,.45,1.32,.01),
  N('pivotY','题字位置',-.30,-.45,.4,.01),cue(1.46),N('bounce','弹跳速度',1,.32,2.1,.01,'倍','anim')
],m=>[{...titles(m),color:m.s('spark')},{ink:m.s('paper'),shade:m.s('edgeInk'),density:m.n('dots'),travel:m.n('bounce'),
  strength:m.n('objectWidth'),offset:m.n('pivotY')}])

lens(7,'climate','atlas','现场双图观测屏',['观测主图','补充图表','现场环境'],'两路图表完整显示，横版并排、竖版上下对照。背景随实景移动。',[
  N('focusX','背景横坐标',.58,.03,.97,.005),N('focusY','背景纵坐标',.5,.03,.97,.005),
  N('magnify','屏幕倍率',1,.46,1.13,.01),N('lean','屏幕倾角',-2.6,-12,12,.1,'°'),
  N('glare','反射强度',.174,0,.54,.01),C('bezel','屏框','#101e29'),pace
],m=>[point(m),{strength:m.n('magnify'),angle:m.n('lean')*Math.PI/180,offset:m.n('glare'),back:m.s('bezel')}])

lens(7,'climate','front','云带过境投影',['地面实景','云层实景'],'云层和地面独立运动。原地从日照到入阴，光影跟随云带。',[
  ...xy(),cue(1.02),N('power','光影浓度',.94,.1,1,.01),N('crossing','云带速度',1,.37,2.4,.01,'倍','anim'),
  N('skyline','地平线高度',.525,.23,.82,.005),C('shadowInk','云影颜色','#172836')
],m=>[point(m),{strength:m.n('power'),travel:m.n('crossing'),offset:m.n('skyline'),shade:m.s('shadowInk')}])

lens(8,'case','rip','黑胶与撕证物',['第一份证物','第二份证物','第三份证物'],'按实际证据顺序填标题，设定哪张在疑问处被撕走。',[
  T('firstName','第一份标题','原始记录'),T('secondName','第二份标题','核对材料'),T('thirdName','第三份标题','待核实'),
  T('unknown','待查记号','?'),...typ,N('selected','撕掉哪张',3,1,3,1),
  S('surface','桌面道具','vinyl',[['vinyl','黑胶唱片'],['folder','档案夹']]),
  C('paper','票据纸色','#f7ebcd'),C('mark','盘标与印泥','#d53724'),C('ticketInk','票据墨色','#201717'),C('velvet','桌面底色','#341613'),
  {...N('grooves','唱片沟纹数',62,15,92,1),when:[{key:'surface',is:['vinyl']}]},
  {...N('spin','唱片转速',.46,-3,3,.02,'弧度/秒','anim'),when:[{key:'surface',is:['vinyl']}]},
  N('tearLength','锯齿深度',.081,.01,.12,.001),
  cue(1.32),N('fall','撕落速度',1,.3,1.8,.01,'倍','anim')
],m=>[{names:[...names(m),m.s('thirdName')],color:m.s('mark'),phase:m.n('selected'),unknownIndex:m.n('selected'),
  caseTheme:m.s('surface')==='vinyl'?'vinyl':'folder'},
  {ink:m.s('paper'),shade:m.s('ticketInk'),back:m.s('velvet'),density:m.n('grooves'),offset:m.n('spin'),travel:m.n('fall'),
    glyph:m.s('unknown'),strength:m.n('tearLength')}])

lens(9,'screen','erase','点走实物留下投影',['空桌或实景','透明实物'],'把实物放到接触面，角度和影长依现场光线调整，点掉物件后保留投影。',[
  N('baseX','物件落点横坐标',.5,.16,.83,.01),N('baseY','物件落点纵坐标',.64,.31,.88,.01),
  N('objectWidth','物件倍率',1,.4,1.65,.01),
  S('projection','投影模型','alpha',[['alpha','透明物件轮廓'],['cup','带把杯子'],['none','素材已有影子']]),
  {...N('direction','投影角度',10.4,-178,178,.1,'°'),when:[{key:'projection',not:['none']}]},
  {...N('shadePower','投影暗度',.94,.05,1,.01),when:[{key:'projection',not:['none']}]},
  {...N('reach','投影长度',1,.32,1.97,.01),when:[{key:'projection',not:['none']}]},
  S('feedback','触发方式','click',[['click','点击消失'],['echo','直接回放']]),
  {...C('clickInk','点击反馈','#fff4d9'),when:[{key:'feedback',is:['click']}]},cue(1.58),pace
],m=>[{take:m.s('feedback')==='echo'?'echo':'erase',action:'click',color:m.s('clickInk'),
  object:{projection:m.s('projection') as 'alpha'|'cup'|'none'}},{propX:m.n('baseX'),propY:m.n('baseY'),strength:m.n('objectWidth'),
  angle:m.n('direction')*Math.PI/180,offset:m.n('shadePower'),travel:m.n('reach')}])

lens(1,'screen','page','阅读长页原文',['真实网页长图或原页'],'从页首滑向原文对应位置。决定停留时间和字块中心。',[
  ...xy(1.18),C('surround','页边色','#0d191a'),N('wait','页首停留比例',.18,.01,.39,.01,'','anim'),pace
],m=>[{...point(m),action:'read'},{back:m.s('surround'),offset:m.n('wait')}])

lens(2,'screen','ledger','原页与指标同框',['原始资料'],'指标与实际页面同时出现。指标和口径需要独立核实。',[
  T('headline','指标','本期'),T('support','指标说明','统计口径'),...typ,
  C('signal','指标颜色','#ff642b'),C('labelInk','说明文字','#092936'),C('paper','背景颜色','#ffefce'),...xy(1.03)
],m=>[{...point(m),...titles(m),action:'read',color:m.s('signal')},{ink:m.s('labelInk'),back:m.s('paper')}])

lens(2,'contrast','pair','冷暖对照同场',['暖面实景','冷面实景'],'两个实际状态在不同画幅中并排或上下排列。',[
  T('firstName','暖面题字','此前'),T('secondName','冷面题字','此刻'),...typ,
  N('focusX','暖面取景横坐标',.5,.02,.98,.01),N('focusY','冷面取景横坐标',.5,.02,.98,.01),N('magnify','取景倍率',1.07,1,2,.01),
  C('paper','题字颜色','#ffefce'),N('fadeShade','下沿暗度',.66,.1,.99,.01)
],m=>[{...point(m),names:names(m)},{back:m.s('paper'),strength:m.n('fadeShade')}])

lens(3,'detail','paper','现场抽出原件',['原页','桌面或现场视频'],'从现场提起带别针的原件。按桌面角度和文档比例放置。',[
  C('binder','别针颜色','#c72f1a'),C('paper','衬纸','#fdfbf1'),N('pinWidth','别针粗细',.006,.002,.018,.001),
  N('lean','纸张倾角',-5.4,-23,23,.1,'°'),N('pageWidth','纸张倍率',.91,.44,1.23,.01),
  N('pivotX','纸张横坐标',.431,.17,.82,.01),N('pivotY','纸张纵坐标',.435,.17,.82,.01),pace
],m=>[{color:m.s('binder')},{ink:m.s('paper'),stroke:m.n('pinWidth'),strength:m.n('pageWidth'),angle:m.n('lean')*Math.PI/180,
  propX:m.n('pivotX'),propY:m.n('pivotY')}])

lens(3,'detail','compare','原句并读手批',['甲处原页','乙处原页'],'两份原文保留同一阅读高度，在纸张下方写手批。',[
  T('firstName','第一处批注','原句'),T('secondName','第二处批注','参看'),...typ,
  N('focusX','甲处横坐标',.5,.02,.98,.01),N('secondX','乙处横坐标',.432,.02,.98,.01),
  N('focusY','对读高度',.445,.02,.98,.01),N('magnify','原文倍率',1.31,1,2.7,.01),C('paper','衬纸','#fffdf3'),C('mark','手批墨色','#c72f1a'),
  C('desk','桌面底色','#f0e6d1'),cue(.58),pace
],m=>[{...point(m),names:names(m),color:m.s('mark')},{back:m.s('desk'),ink:m.s('paper'),offset:m.n('secondX')}])

lens(5,'gallery','spread','三张相片依次叠放',['中层原页','前景物件','底层现场'],'从底层实拍开始，一张从上方落下，再从侧面递入特写。',[
  C('desk','画册底色','#e6d6b4'),C('middle','中心反光','#fff5db'),C('paper','相纸','#fff7e3'),
  N('borderWidth','相纸留边',.016,.004,.048,.001),N('lean','特写角度',-6.8,-21,21,.1,'°'),
  N('magnify','前景倍率',1,.52,1.38,.01),N('firstIn','中层入场比例',.275,.04,.4,.005,'','anim'),
  N('secondIn','前景入场比例',.685,.41,.77,.005,'','anim'),pace
],m=>[{},{ink:m.s('middle'),shade:m.s('desk'),back:m.s('paper'),stroke:m.n('borderWidth'),strength:m.n('magnify'),
  angle:m.n('lean')*Math.PI/180,offset:m.n('firstIn'),reveal:m.n('secondIn')}])

lens(5,'gallery','closeBook','画册反向收页',['合页前','合页后'],'让现场沿翻动书脊铺满，收束一组画面。',[
  C('paper','书脊边缘','#fff7e3'),C('shine','纸背反光','#fff0d9'),
  N('firstX','首页取景横坐标',.55,.02,.98,.005),N('secondX','尾页取景横坐标',.5,.02,.98,.005),
  N('crease','卷边宽度',.172,.045,.42,.005),cue(1.86),N('turnSec','翻页时长',1.15,.22,2.8,.01,'秒','anim')
],m=>[{x:m.n('secondX'),y:m.n('firstX')},{back:m.s('paper'),ink:m.s('shine'),stroke:m.n('crease'),reveal:m.n('turnSec')}])

lens(6,'prop','flip','实物正反面翻转',['揭晓时的背面','翻转前的正面'],'从正面翻到背面。两路实物分别替换，题字落在背面。',[
  T('headline','背面短字','揭晓'),...typ,C('backInk','背面文字颜色','#fff9df'),C('paper','印刷底色','#ffda2c'),
  N('dots','网点间距',.017,.009,.048,.001),N('pageWidth','物件倍率',.91,.4,1.3,.01),
  N('pivotY','题字位置',-.30,-.45,.4,.01),cue(1.53),N('turn','翻转速度',1,.32,2.1,.01,'倍','anim')
],m=>[{caption:m.s('headline'),color:m.s('paper')},{ink:m.s('backInk'),density:m.n('dots'),travel:m.n('turn'),
  strength:m.n('pageWidth'),offset:m.n('pivotY')}])

lens(7,'climate','clouds','天气远近景溶接',['远处全景','云层近景'],'前景推近时让后景拉远，指定交汇时间和两幅画面的中心。',[
  N('firstX','远景横坐标',.5,.015,.985,.005),N('secondX','近景横坐标',.5,.015,.985,.005),
  N('firstZoom','远景起始倍率',1.12,1,2.3,.01),N('secondZoom','近景起始倍率',1.29,1.16,2.5,.01),
  N('fadeShade','下方暗度',.59,.03,.97,.01),cue(1.95),N('blendTime','交叠时长',1.74,.2,3.4,.01,'秒','anim')
],m=>[{x:m.n('firstX'),y:m.n('secondX'),scale:m.n('firstZoom')},{strength:m.n('secondZoom'),offset:m.n('fadeShade'),reveal:m.n('blendTime')}])

lens(8,'case','receipt','档案夹逐张核对',['第一份原物','第二份原物','第三份原物'],'将三份材料摆开、抽出一份细看，或让缺失的一份留下空位。',[
  S('step','核对阶段','receipt',[['sleeve','入桌'],['receipt','抽出核对'],['missing','留空复查']]),
  T('firstName','第一份标题','原始记录'),T('secondName','第二份标题','核对材料'),T('thirdName','第三份标题','待核实'),
  T('unknown','待查记号','?'),...typ,
  {...N('picked','抽出第几份',1,1,3,1),when:[{key:'step',is:['receipt']} ]},N('absent','未知项序位',3,1,3,1),
  C('paper','票面纸色','#f7ebcd'),C('mark','印泥颜色','#d53724'),C('ticketInk','标题墨色','#201717'),C('velvet','桌面底色','#341613')
],m=>[{take:m.s('step'),names:[...names(m),m.s('thirdName')],color:m.s('mark'),phase:m.n('picked'),
  caseTheme:'folder',unknownIndex:m.n('absent')},{ink:m.s('paper'),shade:m.s('ticketInk'),back:m.s('velvet'),glyph:m.s('unknown')}])
