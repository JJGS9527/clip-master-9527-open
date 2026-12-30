import type { BallCuePlan, BallCueReport } from './ballCuePlan'
/** Blender assets and precomposed cartoons are deliberately separate from scene3d. */
export const ballStyles = [
  { id:3, name:'互动猜谜', example:'别跟丢猫耳朵', intro:'先给规则，空出辨音或观察时间，最后回放证据与答案。', recipe:'先说观察对象，给问题和可选答案。听觉题在关键拟音前收人声，揭晓前别念出答案。可选哪颗球最重、暂停帮我戴眼镜、红球跳了几次、哪趟滑得更快、别念字喊颜色、拉哪根有甜甜圈、哪颗红球更大、哪一下没声音。' },
  { id:4, name:'反转小剧场', example:'电梯里的社死现场', intro:'身边小事做铺垫，用角色停顿、表情和拟音落反转。', recipe:'先立目标，再让一件小事打断它。用动作先交代笑点，半拍后给反应。十个故事覆盖拇指互动、鲸鱼、剪月球、早餐打鼓、镜子和纸飞机等。' },
  { id:5, name:'创意卡点', example:'空心球落在重拍上', intro:'动作预备、落点拟音、下一拍变形，随配乐完成匹配剪辑。', recipe:'找一个重复动作当节拍器。重拍前收力，重拍出动作和拟音，弱拍留余韵。可选最终版又改了一版、快门一响就变装、雨把杯子弹成了琴、铁轨上的日出。保留原落点，整组统一变速。' },
  { id:6, name:'猫耳追踪挑战', example:'别跟丢猫耳朵之假动作', intro:'藏起标记、弧线换位、停顿竞猜，再放慢回看关键一步。', recipe:'开头只说目标。追踪时不报位置，停住再问编号。看完重放再揭晓。十条路线包含假动作、三角、双目标、长耳兔、摩天轮反转、十字、六选一等。配音改写保留原目标与编号。' },
  { id:7, name:'Blender 五球 Beatbox', example:'一开口就合拍', intro:'五只表情球分声部接力，停拍对视、弹舌回应、合奏收尾。', recipe:'红球底鼓、黄球踩镲、紫球军鼓、绿球人声贝斯、蓝球弹舌。原速 112.5 BPM，30 fps 每拍 16 帧。可按 64 帧小节截取、统一变速和分轨混音。项目目录提供原速 Blender 源舞台与五轨。新配器需同步改舞台关键帧。' },
  { id:8, name:'Blender 表情球口播', example:'表情球口播', intro:'用新台词或自己的音频驱动立体角色，自动生成可编辑的 Blender 表演。', recipe:'传 text 或 audioAssetId，role 选 red/yellow/purple/green/blue。开头短问句，句间留白。按语音能量和频谱做张嘴、圆嘴、鼓腮和点头，配合眨眼与转头。语音驱动不做逐音素识别。需本地 Blender 5.3+。' }
] as const
export type BallStyle = (typeof ballStyles)[number]['id']
export type BallAction = 'cast'|'glasses'|'stage'|'performance'|'addon'|'samples'
export type BallRequest = {
  style: BallStyle; variant?: string; wide?: boolean; rate?: number; dryRun?: boolean
  startBar?: number; bars?: number; role?: string; emotion?: string; audioPath?: string
  autoAudio?: boolean; listeningFrames?: number[]; gains?: number[]; muteVoice?: boolean
}
export type BallRecipe = { title:string; style:number; frames:number; cuts:number[]; lines:[number,number,string][] }
export type BallResult = BallRecipe & {
  variants:string[]; tracks:string[]; paths?:string[]; rigRef?:string; project?:string; sources?:string; fps:number
  cuePlan?: BallCuePlan; cueReport?: BallCueReport
}
export const ballMethod = (style: number):string => 'make_glasses_ball_style' + style
export const ballTools = ballStyles.map(s => ({
  name: ballMethod(s.id),
  description: '黑框眼镜球 · '+s.name+'。'+s.intro+' dryRun 列出可用题目、台词时间窗、镜头和分轨。实际执行新建时间线。'+
    (s.id>=7?'在设置 → 实验功能开启 Blender 播客表情球。模型、摄影机和灯光独立入轨，展开角色可编辑零件。修改后使用本机 Blender 实时取帧。':'每个镜头的角色、布景、文字和绘制层独立入轨，可继续展开图形集合。配音、动作、音乐、提示分轨。'),
  parameters:{type:'object' as const,properties:{
    dryRun:{type:'boolean',description:'预览方案，不合成、不改工程'},
    title:{type:'string',description:'时间线名称'},
    ...(s.id<=6 ? {
      variant:{type:'string',description:'可选动画题目，例如 '+s.example+'。dryRun 可查全表'},
      autoAudio:{type:'boolean',description:'默认按题目检查听辨声、节拍和台词遮挡。false 保留原始分轨。'},
      listeningFrames:{type:'array',items:{type:'number',minimum:0},description:'可选，手动指定要听清的原动画帧号，30 fps、从 0 起。含回放，不含故意静音。变速自动换算。'},
      lines:{type:'array',items:{type:'string'},description:'按原句数替换配音，时间窗固定。留空字符串表示本句静音，保留题目答案。'},
      muteVoice:{type:'boolean',description:'去掉原配音，保留动作、音乐、提示'}
    }:{}),
    ...(s.id!==7?{voice:{type:'string',description:'使用软件配音时选声音'}, audioAssetId:{type:'string',description:'素材库中的现成录音，替换口播。旧动画请按时间窗录制。'}}:{}),
    ...(s.id===8?{
      text:{type:'string',description:'新口播文案，或给 audioAssetId。最长 60 秒'},
      role:{type:'string',enum:['red','yellow','purple','green','blue']},
      emotion:{type:'string',enum:['smug','smile','happy','surprised','angry','laugh','neutral','wink','thinking']}
    }:{rate:{type:'number',minimum:0.8,maximum:1.25,description:'同步调整动画、拟音和音乐节奏，默认 1'}}),
    ...(s.id===7?{startBar:{type:'integer',minimum:1,maximum:16},bars:{type:'integer',minimum:1,maximum:16}}:{}),
    gains:{type:'array',items:{type:'number'},description:'按 dryRun 给出的声部顺序设音量倍率，0 至 2，默认 1'}
  }}
}))

