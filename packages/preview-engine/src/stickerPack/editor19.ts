import { PROPS19, drawProp19, type Prop19 } from '../editor19Props'
import { pack, pColor, pRange } from './kit'
import { MARKS, mark } from '../editor19Art'
import { E19_FILM_STICKERS } from './editor19Film'

export const E19_STICKERS = MARKS.map((name,i)=>pack({
  id:'pk-e19-'+(i+1),name:'高级口播2 · '+name,cat:'talk',box:[124,124],at:[.71,.37],
  kw:'人物叙事 高级口播2 追踪 标记 '+name,note:'口播强调贴纸，可调颜色、位置和大小',
  params:[pColor('tint19','笔触颜色','#ffdc5d')],
  draw:s=>{
    const a=s.still?1:s.in(.22)
    mark(s.c,i,0,0,48*a,s.col('tint19','#ffdc5d'),s.t,a)
  }
}))

// 同一物件既可放进竖屏阅读区，也可单独上贴纸轨。入场、翻转、持续动作与色相沿用窗口控件。
for (const id of Object.keys(PROPS19) as Prop19[]) {
  const name=PROPS19[id]
  E19_STICKERS.push(pack({
    id:'pk-e19-object-'+id,name:'高级口播2 · '+name,cat:'talk',box:[244,206],at:[.72,.69],
    kw:'人物叙事 高级口播2 物件 演示 '+name,
    note:'随口播内容切换的物件，独立贴纸可调颜色、轮廓、入场和动作。',
    params:[pColor('fill19','主体颜色','#ffd455'),pColor('line19','轮廓颜色','#121b30'),pColor('paper19','亮部颜色','#fffcf0'),
      pRange('stroke19','轮廓粗细',4,1,9,.5,'look','px'),pRange('pop19','弹入用时',.24,.08,.85,.01,'anim','秒')],
    draw:s=>{
      const u=Math.min(1,s.t/s.num('pop19',.24)),k=1-(1-u)**3+.12*Math.sin(Math.PI*u)
      if(k<=0)return
      s.c.save();s.c.scale(k,k)
      drawProp19(s.c,id,s.t,s.col('fill19','#ffd455'),s.col('line19','#121b30'),s.col('paper19','#fffcf0'),1,0,s.num('stroke19',4))
      s.c.restore()
    }
  }))
}

E19_STICKERS.push(...E19_FILM_STICKERS)
