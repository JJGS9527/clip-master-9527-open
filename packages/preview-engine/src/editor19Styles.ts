/** 每一行对应一条指定成片。动作固定语义，字、位置、节拍和数据来自当前工程。 */
import { TRACK_STYLES, style, kwTable, flowListTable, subTable, zoomTable, transTable, type TrackStyle } from './trackStyles'
import { FIGURES } from './editor19Art'

export const ACTS = [
  ['沉浸换景', '把人物送进原话里的实景，揭开做法，再回到起点', '星球视差', '远山晨曦', '都市夜色', '#ffda32', '#0d213c'],
  ['冷暖反转', '同一对象先后呈现两种解释，声音先变，画面再翻转', '冷色悬停', '暖调回响', '明暗对照', '#ffcd7c', '#382124'],
  ['追踪解谜', '先藏破绽，再跟着局部证据找答案', '眼部放大', '圈注追踪', '双焦揭晓', '#ffdd51', '#232626'],
  ['分身对谈', '不同角色接话，镜头交给实际发言的人', '双人对谈', '四方讨论', '九宫合声', '#96ffbc', '#102729'],
  ['城市画报', '让同一件物品穿过不同展示空间，最后回到主人身边', '杂志封面', '城市大牌', '画廊展墙', '#ffb1bc', '#321b2a'],
  ['表情重音', '台词驱动道具和人物的反应，夸张只落在矛盾处', '惊讶重音', '豁然开朗', '疑问回弹', '#ffe581', '#3a2447'],
  ['情绪天气', '让真实环境随事件改变，回暖时兑现变化', '风雨', '飘雪', '放晴', '#a0edff', '#10273a'],
  ['悬疑变调', '摆出候选证物，逐一排除，放大关键细节后揭晓', '黑白取证', '蓝调追问', '金色揭晓', '#f8be72', '#251c19'],
  ['错位消失', '把一句话演成误会，展示真实操作，再回放结果', '突然离场', '残影回放', '错位归来', '#e9ff40', '#231b36']
] as const

export const STORY_STYLES: TrackStyle[] = ACTS.map(([name, oneLine,,,,accent,paper],i) => {
  const source = TRACK_STYLES[0]!
  const dir = ['left','right','top','bottom'] as const
  const directions: Parameters<typeof transTable>[0] = [['cut',undefined,0]]
  for (const speed of [0.24,0.38,0.52]) for (let j=0;j<4;j++) {
    const from = dir[(j+i)%4]!
    directions.push(['push',from,speed],['whip',from,speed*0.8,35+speed*32])
  }
  const subs = subTable(i).filter(x=>!['type','thinRule','keyNumber'].includes(x.kind))
  return style({
    ...source, number:i+1, story:true, name, oneLine, subDefault:subs[0]!.id,
    cfg:{...source.cfg, accent, paper, inkAccent:accent, accent2:'#fff6ec', glow:accent,
      head:i===4||i===7?'Noto Serif SC':'Noto Sans SC', headW:i===4||i===7?700:900,
      bodyW:700, spacing:0.015, textShadow:.145,brightShadow:1.45, fitPad:0.06, mgPickBigger:true},
    fullBgs:['gradient','grain','grid','dim','solid'],
    kws:kwTable(['rise','wipe','fade'],i).filter(x=>!['rule','bracket','tagEar','leader'].includes(x.kind)),
    lists:flowListTable(['fade','rise','wipe'],['bRow','bStack','bPyramid','bArc','bEquation','bVs','bGrid','sCol','sSplit','sCheck','sLadder','sVs']),
    subs, zooms:zoomTable(i*2), trans:transTable(directions),
    mgs:FIGURES.map((label,j)=>({id:'m'+String(j+1).padStart(2,'0'),name:label,kind:'flow',storyIndex:j,place:(j+i)%3===0?'full':'below'}))
  })
})
