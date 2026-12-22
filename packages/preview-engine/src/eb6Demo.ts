import { C, R, T } from './fxWgKit'
import { motion } from './motionLib/kit'

type Canvas = CanvasRenderingContext2D
const ease = (v:number) => { const u=Math.max(0,Math.min(1,v)); return u*u*(3-2*u) }
const font = (c: Canvas, px: number, bold=false) => { c.font=(bold?650:400)+' '+px+'px "Microsoft YaHei UI", "Microsoft YaHei", sans-serif' }
function lines(c:Canvas, text:string, max:number) {
  const result:string[]=[]
  for(const para of text.split('\n')){
    let s=''
    for(const ch of para){
      if(s && c.measureText(s+ch).width>max){result.push(s);s=''}
      s+=ch
    }
    result.push(s)
  }
  return result
}
function box(c: Canvas,x:number,y:number,w:number,h:number,r:number,col:string){
  c.fillStyle=col;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()
}
const typeScale=R('typeScale','字号比例','transform',.72,1.25,.01,1)
const face=C('ink','文字颜色','#fafafa')
const intro=R('arrive','入场用时','anim',.1,1,.02,.36,'秒')

export const DEMO_GUIDE=motion({
  id:'eb6t-demo-guide',cat:'tutorial',name:'实录演示 · 操作提示',note:'实录下方的操作提示，支持双行片名与单句步骤',sec:3,build:.36,exit:.2,exitMode:'self',
  params:[T('headline','操作文字','从空白工程开始'),T('above','引导语',''),face,C('shade','暗部颜色','#090b11'),
    typeScale,intro,R('bottom','下边距','transform',.04,.42,.01,.087),R('strength','暗部浓度','look',.1,1,.01,.85)],
  draw(m) {
    const {c,w,h}=m, s=h/1080, top=m.s('above',''), a=ease(m.t/m.n('arrive',.36))*(1-ease(1-(m.D-m.t)/.18))
    c.save();c.globalAlpha*=a
    const y=h*(1-m.n('bottom',.087))+(1-a)*22*s
    const grad=c.createLinearGradient(0,y-(top?320:176)*s,0,h)
    grad.addColorStop(0,'transparent');grad.addColorStop(1,m.s('shade','#090b11'))
    c.save();c.globalAlpha*=m.n('strength',.85);c.fillStyle=grad;c.fillRect(0,0,w,h);c.restore()
    c.fillStyle=m.s('ink','#fafafa');c.textAlign=top?'left':'center';c.textBaseline='bottom'
    const u=m.n('typeScale',1)*s
    c.shadowColor='rgba(0,0,0,.8)';c.shadowBlur=8*s
    if(top){font(c,42*u);c.fillText(top,w*.074,y-103*u,w*.84)}
    font(c,(top?73:43)*u,true);c.fillText(m.s('headline','从空白工程开始'),top?w*.074:w/2,y,w*.86);c.restore()
  }
})

export const DEMO_PAIR=motion({
  id:'eb6t-demo-pair',cat:'tutorial',name:'实录演示 · 同步对照底板',note:'放在原片与成片下方，配合两条独立视频轨同步播放',sec:9,build:.36,exit:0,
  params:[T('before','原片标签','原片'),T('after','成片标签','成片'),T('center','中间文字','同一时间点'),
    C('paper','纸色','#f5f2eb'),C('ink','标题色','#252826'),C('accent','强调色','#237476'),typeScale,intro],
  draw(m) {
    const {c,w,h}=m, k=ease(m.t/m.n('arrive',.36)),a=m.s('accent','#237476')
    c.save();c.scale(w/1920,h/1080);c.fillStyle=m.s('paper','#f5f2eb');c.fillRect(0,0,1920,1080)
    c.textAlign='center';c.textBaseline='middle';c.globalAlpha*=k
    font(c,51*m.n('typeScale',1),true);c.fillStyle=m.s('ink','#252826');c.fillText(m.s('before','原片'),473,74+18*(1-k),782)
    c.fillStyle=a;c.fillText(m.s('after','成片'),1447,74+18*(1-k),782)
    const desc=m.s('center','同一时间点')
    if(desc){
      font(c,36*m.n('typeScale',1),true);c.fillText(desc,960,510,315)
      const x=953+21*Math.sin(2.5*m.t)
      c.beginPath();c.moveTo(x-42,598);c.lineTo(x+42,598);c.lineTo(x+22,578);c.moveTo(x+42,598);c.lineTo(x+22,618)
      c.lineCap='round';c.lineJoin='round';c.lineWidth=8;c.strokeStyle=a;c.stroke()
    }
    c.restore()
  }
})

export const DEMO_CHAT=motion({
 id:'eb6t-demo-chat',cat:'tutorial',name:'实录演示 · Codex 对话',note:'粘贴风格、补充需求、发送、完成进度与结果，全部本地绘制',sec:16,build:.36,exit:.32,exitMode:'self',
 params:[T('app','窗口名称','Codex'),T('clip','粘贴内容','使用刚复制的剪辑风格。'),T('request','键入内容','保留原声，完成剪辑并导出。'),
   T('progress','进度（换行分隔）','整理原片\n编排镜头\n检查画面与声音'),T('done','结果标题','已完成剪辑'),T('movie','成片名称','成片.mp4'),
   T('project','工程名称','剪辑工程.jjgs9527'),T('details','结果说明','已保存工程和成片。'),T('placeholder','占位提示','描述你的剪辑要求'),
   T('sendLabel','发送提示','发送'),T('pasteLabel','粘贴提示','已粘贴'),face,C('bg','背景','#181818'),C('panel','输入框','#303030'),
   C('accent','文件与进度色','#59b9ff'),typeScale,intro,R('sendAt','发送时刻','anim',.32,.62,.01,.485),R('doneAt','结果时刻','anim',.69,.84,.01,.77),
   R('width','对话宽度','transform',.62,.93,.01,.745),R('blink','光标周期','anim',.35,1.2,.05,.7,'秒')],
 draw(m){
   const {c,w,h}=m
   const t=m.t/m.D, send=m.n('sendAt',.485), done=m.n('doneAt',.77), k=m.n('typeScale',1)
   const ink=m.s('ink','#fafafa'),accent=m.s('accent','#59b9ff'),panel=m.s('panel','#303030'),bg=m.s('bg','#181818')
   const width=1920*m.n('width',.745),x=(1920-width)/2
   const pasted=m.s('clip','使用刚复制的剪辑风格。').trim(), prompt=Array.from(m.s('request','保留原声，完成剪辑并导出。'))
   const typing=Math.max(0,Math.min(1,(t-send*.48)/(send*.4))), typed=prompt.slice(0,Math.floor(prompt.length*typing)).join('')
   const sent=ease((t-send)/.05), finished=ease((t-done)/.04)
   c.save();c.scale(w/1920,h/1080)
   c.fillStyle=bg;c.fillRect(0,0,1920,1080)
   c.globalAlpha*=ease(m.t/m.n('arrive',.36))*ease((m.D-m.t)/.32)
   c.textBaseline='middle';c.textAlign='left'
   const put=(text:string,l:number,y:number,px:number,color=ink,bold=false,max=width-100)=>{
     font(c,px*k,bold);c.fillStyle=color;c.fillText(text,l,y,max)
   }
   put(m.s('app','Codex'),x,76,39,ink,true)
   const user=pasted+'\n'+typed
   const composer=(y:number,content:string)=>{
     const hasText=!!content
     font(c,33*k)
     const rows=hasText?lines(c,content,width-112):[]
     const cap=Math.floor(460/(48*k))
     // 按完整文案预留高度。先读复制的风格名，再滚动到末行输入，打字时不跳行。
     const all=lines(c,pasted+'\n'+prompt.join(''),width-112)
     const opening=ease((t-.075)/.041)
     const visibleCount=Math.min(cap,all.length)
     const bh=hasText?170+opening*(Math.max(215,160+visibleCount*48*k)-170):170
     const offset=Math.max(0,all.length-visibleCount)*ease((t-send*.295)/(send*.175))
     const top=y-bh
     box(c,x,top,width,bh,40,panel)
     if(hasText){
       c.save();c.beginPath();c.rect(x+30,top+26,width-60,bh-127);c.clip()
       rows.forEach((line,i)=>put(line,x+52,top+56+(i-offset)*48*k,33,ink,i>=rows.length-1))
       const last=rows.at(-1)??''
       if(t>send*.47 && m.t%m.n('blink',.7)<m.n('blink',.7)*.64){
         font(c,33*k,true);box(c,x+55+c.measureText(last).width,top+36+(rows.length-1-offset)*48*k,3,40,1,ink)
       }
       c.restore()
     }else{c.save();c.globalAlpha*=.56;put(m.s('placeholder','描述你的剪辑要求'),x+52,top+56,31);c.restore()}
     put('＋',x+44,y-56,43)
     const flash=ease((t-send+.04)/.04)
     if(hasText)put(t<.17?m.s('pasteLabel','已粘贴'):m.s('sendLabel','发送'),x+width-202,y-54,24,accent,false,105)
     const cx=x+width-60,cy=y-58
     box(c,cx-33,cy-33,66,66,33,flash>.5&&hasText?accent:ink)
     c.strokeStyle=bg;c.lineWidth=4;c.lineJoin='round';c.lineCap='round'
     c.beginPath();c.moveTo(cx,cy+13);c.lineTo(cx,cy-14);c.moveTo(cx-13,cy-1);c.lineTo(cx,cy-14);c.lineTo(cx+13,cy-1);c.stroke()
     if(hasText&&typing===1){
       const a=ease((t-send+.055)/.047)
       c.save();c.translate(cx+230*(1-a),cy+68*(1-a));c.beginPath();c.moveTo(0,0);c.lineTo(7,42);c.lineTo(16,28);c.lineTo(38,26);c.closePath()
       c.fillStyle='#fff';c.fill();c.strokeStyle='#111';c.lineWidth=2;c.stroke();c.restore()
     }
   }
   if(sent<.5){c.save();c.globalAlpha*=1-sent*2;composer(960-sent*160,t<.075?'':user);c.restore()}
   if(sent>.5){
     c.save();c.globalAlpha*=sent*2-1
     box(c,x+width*.12,137+(1-sent)*92,width*.88,152,35,panel)
     put(pasted.split('\n').find(line=>/风格[：:]/.test(line))??pasted.split('\n')[0],x+width*.12+40,182+(1-sent)*92,26,accent,false,width*.88-80)
     put(typed,x+width*.12+40,237+(1-sent)*92,31,ink,false,width*.88-80)
     const steps=m.s('progress','整理原片\n编排镜头\n检查画面与声音').split('\n').filter(Boolean).slice(0,5)
     const u=Math.min(1,Math.max(0,(t-send-.03)/(done-send-.03)))
     if(finished<1)steps.forEach((s,i)=>{
       const a=u*steps.length-i
       if(a<0)return
       c.save();c.globalAlpha*=ease(a*4)*Math.max(0,1-2*finished)
       const y=388+79*i
       if(a>=1)put('✓',x,y,36,accent,true)
       else{c.beginPath();c.arc(x+19,y,14,m.t*6,m.t*6+4.5);c.strokeStyle=accent;c.lineWidth=5;c.stroke()}
       put(s,x+68,y,34,ink);c.restore()
     })
     if(finished){
       c.save();c.globalAlpha*=ease((finished-.5)*2);c.translate(0,28*(1-finished))
       put(m.s('done','已完成剪辑'),x,382,43,ink,true)
       c.save();c.globalAlpha*=ease((t-done-.03)/.03);put(m.s('details','已保存工程和成片。'),x,465,31);c.restore()
       ;[m.s('movie','成片.mp4'),m.s('project','剪辑工程.jjgs9527')].forEach((s,i)=>{
         const show=ease((t-done-.04-.028*i)/.035)
         c.save();c.globalAlpha*=show
         const y=562+84*i+16*(1-show)
         c.strokeStyle=accent;c.lineWidth=3;c.beginPath();c.roundRect(x+4,y-22,33,41,6);c.stroke()
         if(i===0){c.beginPath();c.moveTo(x+16,y-10);c.lineTo(x+28,y);c.lineTo(x+16,y+8);c.fillStyle=accent;c.fill()}
         else{box(c,x+10,y-8,20,3,1,accent);box(c,x+10,y+2,14,3,1,accent)}
         put(s,x+62,y,34,accent,true);c.restore()
       })
       c.restore()
     }
     composer(1005,'');c.restore()
   }
   c.restore()
 }
})

export const DEMO_CLICK=motion({
 id:'eb6t-demo-click',cat:'tutorial',name:'实录演示 · 点击提示',note:'按录制位置指向按钮，在操作发生时点按并淡出',sec:.72,build:.25,exit:.16,exitMode:'self',
 params:[R('hitX','点击横坐标','transform',0,1,.001,.5),R('hitY','点击纵坐标','transform',0,1,.001,.5),
   R('size','光标大小','transform',.45,2,.05,1),R('travel','移入距离','anim',0,220,2,82),
   R('hit','点击时刻','anim',.2,.7,.01,.5),R('radius','波纹半径','look',20,132,1,76),
   R('line','描边宽度','look',1,8,.25,3),C('ring','波纹颜色','#6bd7ff'),C('pointer','光标颜色','#ffffff'),C('edge','描边颜色','#151b23')],
 draw(m){
   const {c,w,h}=m,t=m.t/m.D,hit=m.n('hit',.5),q=ease(t/hit),u=ease((t-hit)/(1-hit))
   c.save();c.translate(w*m.n('hitX',.5),h*m.n('hitY',.5));c.scale(h/1080,h/1080)
   c.globalAlpha*=ease(t/.18)*(1-ease((t-.69)/.31))
   c.lineWidth=m.n('line',3)
   if(t>=hit){c.save();c.globalAlpha*=1-u;c.beginPath();c.arc(0,0,10+u*m.n('radius',76),0,Math.PI*2);c.strokeStyle=m.s('ring','#6bd7ff');c.stroke();c.restore()}
   const shift=(1-q)*m.n('travel',82),size=m.n('size',1)*(1-.15*Math.exp(-180*(t-hit)**2))
   c.translate(shift,shift*.46);c.scale(size,size);c.lineJoin='round'
   c.beginPath();c.moveTo(0,0);c.lineTo(11,44);c.lineTo(19,29);c.lineTo(38,27);c.closePath()
   c.fillStyle=m.s('pointer','#ffffff');c.strokeStyle=m.s('edge','#151b23');c.fill();c.stroke();c.restore()
 }
})
