// 几何图元与纸上图案。闭合轮廓可在宿主逐层换色。
function paintOf(fill,stroke,width){return Object.assign({},fill?{fill}:{},stroke?{stroke,width:width||2}:{})}
function box(x,y,w,h,fill,r=0,stroke,width){return {op:'box',x,y,w,h,radius:r,...paintOf(fill,stroke,width)}}
function oval(x,y,w,h,fill,stroke,width){return {op:'oval',x,y,w,h,...paintOf(fill,stroke,width)}}
function path(steps,fill,stroke,width,x=0,y=0){return {op:'path',x,y,commands:steps.map(a=>a.map((v,i)=>i?Math.round(v*100)/100:v)),...paintOf(fill,stroke,width)}}
function line(steps,color,width=3,x=0,y=0){return path(steps,null,color,width,x,y)}
function poly(t,fill,stroke,w){return path(t.map((xy,i)=>[i?'L':'M',...xy]).concat([['Z']]),fill,stroke,w)}
const txt=(text,x,y,size,maxWidth,fill,font='serif',weight=800,outline=0)=>({op:'text',x,y,size,maxWidth,fill,font,weight,outline,text:String(text)});
function arrow(x,y,X,Y,ink,width=4,bend=0){
 const a=Math.atan2(Y-y-2*bend,X-x),r=Math.min(23,Math.hypot(Y-y,X-x)*.38);
 return line([['M',x,y],['Q',(x+X)/2,(y+Y)/2+bend,X,Y],['M',X-r*Math.cos(a-.55),Y-r*Math.sin(a-.55)],['L',X,Y],['L',X-r*Math.cos(a+.55),Y-r*Math.sin(a+.55)]],ink,width)
}
function drawnLine(x,y,w,c=R,f=6){return path([['M',x,y],['Q',x+.41*w,y-1.25*f,x+w,y-.3*f],['Q',x+w*.65,y+.05*f,x+.97*w,y+f*.8],['Q',x+w*.35,y+.15*f,x,y+1.25*f],['Z']],c)}
function scatter(h,x,y,w,g,color,z=.03,alpha=.13){
 if(h.long)return;
 const a=[];for(let j=-4;j<=4;j++)for(let i=-5;i<=5;i++){
  const r=3.66*Math.pow(Math.max(.05,1-.028*(i*i+j*j)),.6),u=i*w/10,v=j*g/8;
  a.push(['M',u-r,v],['L',u,v-r],['L',u+r,v],['L',u,v+r],['Z']);
 }
 // 将网点交错分成两组，避免最偏远的一点独占一个填色控件。
 const dots=[[],[]];
 for(let i=0;i<a.length;i+=5)dots[(i/5)%2].push(...a.slice(i,i+5));
 const paths=dots.map(v=>path(v,color));
 layer(full(h),'screen_'+h.serial++,'印刷网点',x,y,z,paths,[{at:0,alpha}])
}
function frameBox(w,h,c=R,r=4,s=3){
 return [box(0,0,w,h,null,0,c,s),...[-1,1].flatMap(i=>[-1,1].map(j=>box(i*w/2,j*h/2,r*2,r*2,C,.1,c,Math.min(3,s))))]
}
function pointerShape(x=0,y=0){return path([['M',0,0],['L',4,40],['L',16,31],['L',26,48],['L',34,44],['L',24,27],['L',39,25],['Z']],I,C,2,x,y)}
function foil(m,id,x,y,w,h,r,face,z=.04,keys=stat,extra=[]){
 layer(m,id,'厚纸与投影',x,y,z,[box(9,13,w,h,N,r),box(0,0,w,h,face,r),...extra],keys)
}
function tinyPage(x,y,w,h,ink,paper,rows=6){
 let d=[box(x,y,w,h,paper,2),box(x-w*.1,y-h*.32,.60*w,.055*h,ink,1)];
 const c=[];for(let i=0;i<rows;i++){const yy=y-h*.14+h*.62*i/rows;c.push(['M',x-w*.38,yy],['L',x+w*(i===rows-1?.05:i===1?.23:.36),yy])}
 d.push(line(c,ink,Math.max(1,w*.017)));return d
}
function seal(m,id,x,y,kind,w,z=.23,at=.19){
 const color=kind==='no'?R:'#1D8477'
 const d=kind==='no'?[['M',-48,-41],['Q',-2,-14,46,48],['M',48,-42],['Q',8,-15,-49,42]]:[['M',-52,1],['L',-14,40],['Q',17,0,55,-42]]
 layer(m,id,kind==='no'?'划掉错误':'确认选项',x,y,z,[line(d,color,12)],[{at,scale:1.55,alpha:0},{at:Math.min(.97,at+.11),scale:1,alpha:1,ease:'out'}],w/106)
}
function printing(h,y,color){
 const w=h.W,steps=[];
 for(let i=0;i<27;i++){
  const a=(i/26-.5)*w,d=5+21*(.5+.5*Math.sin(i*1.38))*(.4+.6*Math.sin(i*.8)**2);
  steps.push(['M',a,y-d],['L',a,y+d]);
 }
 return line(steps,color,4)
}
function onPaper(x,y,w,h,source,shade,detail=[]){
 const bg=source===B?N:source===I?'#02071B':'#DACAB0'
 return [box(x+6,y+7,w,h,bg,5),box(x,y,w,h,source,5),box(x,y-h*.067,w*.91,h*.765,shade,2),...detail]
}
function addMark(h){
 const p=h.plan;
 if(!p.wipe||h.short||h.speaker||h.z.subject!=='none'||h.z.objects.length>=43)return;
 const w=h.W,c=h.bg===B?P:B;
 const cols=[];const ww=w/7;
 for(let j=0;j<7;j++){
  const x=(j-3)*ww;
  const edge=j%2===1?12:35;
  cols.push(box(x,-45+edge,ww+3,1230,c))
 }
 layer(full(h),'press_pass','分栏揭纸',w/2,500,.42,cols,[{at:0,y:-80},{at:Math.min(.18,.36/h.sec),y:-1280,ease:inkEase}])
}
function fromEdge(x,y,w,h,f,r,s,t){return box(x+w/2,y+h/2,w,h,f,r,s,t)}
