import type {Box} from './fxWgKit'

// Small ink-and-wash marginalia, in a common 240 x 180 drawing space.
// Read the score by time so scrubbing and a cold render produce the same art.
export function paintPageMargin(c:CanvasRenderingContext2D,b:Box,score:string,t:number,alpha:number,size:number,speed:number,blue:string,gold:string){
  if(alpha<.001 || !score || b.w<1 || b.h<1)return
  const rows=score.split('|').map(s=>s.trim().split(/\s+/))
  let i=rows.length-1
  while(i>=0 && !(Number(rows[i][0])<=t+.00001))i--
  if(i<0)return
  const key=rows[i][1],age=t-Number(rows[i][0]),remaining=Number(rows[i+1]?.[0]??Infinity)-t
  if(!key || key==='none')return
  const fade=Math.max(0,Math.min(1,age/.37,remaining/.26))
  if(!fade)return
  const a=t*speed,drift=Math.sin(1.38*a),s=Math.min(b.w/240,b.h/180)*size
  c.save()
  c.beginPath();c.rect(b.x,b.y,b.w,b.h);c.clip()
  c.globalAlpha*=alpha*fade*fade*(3-2*fade)
  c.translate(b.x+b.w/2,b.y+b.h/2+4*s*(1-fade));c.scale(s,s);c.translate(-120,-90)
  c.lineJoin='round';c.lineCap='round'
  const ink='#334F58',ice='#C2E2E1',leaf='#39786F',light='#FCFCF1',sage='#84ABA0'
  type Paint=CanvasGradient|string
  function wash(x:number,y:number,end:number,top:string,bottom:string){
    const g=c.createLinearGradient(x,y,x,end);g.addColorStop(0,top);g.addColorStop(1,bottom);return g
  }
  function path(d:string,fill:Paint='',stroke='',w=1.4,opacity=1){
    const p=new Path2D(d)
    c.save();c.globalAlpha*=opacity
    if(fill){c.fillStyle=fill;c.fill(p)}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke(p)}
    c.restore()
  }
  function oval(x:number,y:number,rx:number,ry:number,fill:Paint,op=1,line='',w=1.3){
    c.save();c.globalAlpha*=op;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2)
    if(fill){c.fillStyle=fill;c.fill()}
    if(line){c.strokeStyle=line;c.lineWidth=w;c.stroke()}
    c.restore()
  }
  function at(x:number,y:number,k:number,f:()=>void,angle=0){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(k,k);f();c.restore()
  }
  const ripples=(y:number)=>{
    oval(118,y,102,15,blue,.10);oval(121,y-1,72+2*drift,8,'',.62,blue)
    oval(124,y-1,42+4*drift,4,'',.6,blue)
    path('M7 '+(y+1)+'q13 3 26 1m138 11q22 -1 34 -5m-42 -19l34 2','',ink,1.1,.65)
  }
  function bubbles(x:number,y:number,n:number){
    for(let j=0;j<n;j++){
      const u=(j/n+a*.086)%1,r=1.7+j%3
      const height=y-68*u,px=x+6*Math.sin(8*u+j*4)
      oval(px,height,r,r,light,Math.sin(Math.PI*u)*.88,blue)
    }
  }
  function reeds(x:number,y:number,k:number){
    at(x,y,k,()=>{
      for(let j=-2;j<=2;j++)at(0,0,(1-.12*Math.abs(j))*(1+.16*Math.sin(j*5)),()=>{
        path('M0 0Q-16 -28 2 -60Q2 -78 -4 -85Q18 -67 6 -41Q-4 -16 0 0',j%2?sage:leaf,ink,.85,.88)
        path('M0 -2Q-4 -27 4 -52','',ice,1,.75)
      },j*.31+.04*drift)
    })
  }
  function fish(x:number,y:number,k:number){
    at(x+5*drift,y+2*Math.sin(a*2),k,()=>{
      path('M-29 -2Q-55 -19 -64 -17L-59 -2L-63 19Q-45 16 -29 3M-14 -12Q-6 -28 10 -19L19 -11M-13 11L-5 24L6 13',gold,ink,1.5)
      path('M-39 0Q-4 -31 35 -10Q44 -5 47 0 Q14 31 -39 0',wash(0,-14,15,gold,'#FCE6AE'),ink,1.7)
      path('M24 -11Q13 -2 24 10M13 2L1 12L4 2Z','',ink,1.5)
      oval(32,-3,3,3,ink);oval(33,-4,1,1,light)
      for(let j=-2;j<2;j++)path('M'+(j*7)+' -6q-5 3 -1 6','',light,1.4)
    },-.08+.045*drift)
  }
  function shard(x:number,y:number,k:number){
    at(x,y,k,()=>{
      path('M-47 -20L-11 -38L42 -28L49 3L26 28L-34 20Z',ice,ink,1.6)
      path('M-46 -20L-12 -37L42 -28L12 -11Z',light,blue)
      path('M12 -11L42 -28L49 3L26 28Z',blue,ink,1,.68)
      path('M-34 -8l13 18m-2 -16l9 12m-8 -36l33 7','',light,3)
    },-.14)
  }
  function flake(x:number,y:number,k:number){
    at(x,y,k,()=>{for(let j=0;j<6;j++)at(0,0,1,()=>{
      path('M0 0V-45M-11 -38L0 -27L11 -38M-9 -23L0 -14L9 -23','',blue,2.7)
      oval(0,-45,2.6,2.6,ice,1,ink)
    },j*Math.PI/3)},a*.035)
  }
  function vial(x:number,y:number,water:string,k:number){
    at(x,y,k,()=>{
      path('M-10 -90V-73Q-10 -67 -24 -59L-25 -9Q-24 0 -17 0H17Q25 0 25 -9L24 -59Q10 -68 10 -73V-90Z','#FAF7E9',ink,2)
      path('M-22 -48Q0 -44 22 -48V-7Q22 -3 18 -3H-17Q-22 -3 -22 -9Z',water,'',1,.72)
      oval(0,-48,22,3,ice,.79,blue);path('M-14 -50V-15','',light,3)
      path('M15 -37H22M17 -31H22M15 -25H22M17 -19H22','',ink,1.3)
      path('M-13 -92H13V-84H-13Z','#BF8A59',ink,1.4)
    })
  }
  function mountains(snow:boolean){
    oval(161,40,21,21,gold,.75)
    path('M14 93L64 42L87 67L119 20L170 71L188 53L227 96Z',wash(0,24,104,'#92B9BC',blue),ink,1.25,.83)
    path('M89 66L119 20L150 54L129 45L124 53L115 42L108 51ZM48 59L64 42L81 60L63 52Z',light)
    path('M20 96 Q49 72 91 91Q156 100 206 77L227 100L108 113Z',snow?ice:leaf,ink,1,.94)
    path('M61 96L62 57M46 87L61 60L72 87L64 84L83 95L40 95Z',leaf,ink)
  }
  function ball(x:number,y:number,r:number,color:string){
    const g=c.createRadialGradient(x-r*.32,y-r*.46,1,x,y,r)
    g.addColorStop(0,light);g.addColorStop(.38,color);g.addColorStop(1,ink)
    oval(x,y,r,r,g,.95,ink,.8)
  }
  switch(key){
    case 'probe':case 'shoal':case 'grass':{
      const probe=key==='probe'
      ripples(143)
      reeds(38,145,.92);reeds(185,142,key==='grass'?1.45:.72)
      if(probe){
        shard(65,53,.74)
        at(158,87,1,()=>{
          path('M-7 12V-68Q0 -80 7 -68V12A14 14 0 1 1 -7 12',light,ink,2)
          oval(0,24,9,9,gold);path('M0 24V'+(-39+drift*3),'',gold,5)
          for(let j=0;j<9;j++)path('M4 '+(-61+7*j)+'h'+(j%2?4:8),'',ink,1)
        },.15)
      }
      if(key==='shoal'){fish(143,40,.73);fish(99,78,1.1);fish(125,117,.64)}
      else fish(89,probe?104:83,probe?.71:.83)
      if(key==='grass'){reeds(125,147,.69);reeds(72,149,1.34);bubbles(167,91,8)}
      bubbles(121,probe?105:75,5);break
    }
    case 'cold':case 'snow':case 'crystal':{
      if(key==='crystal'){
        for(let j=0;j<6;j++){
          const k=j*Math.PI/3+a*.045
          const px=120+58*Math.cos(k),py=91+58*Math.sin(k)
          ball(px,py,13,blue);oval(px+1,py-2,3,2,light,.7)
        }
        flake(120,91,.86)
      }else if(key==='snow'){mountains(true);ripples(119);flake(42,38,.45);flake(201,56,.35);flake(125,129,.45)}
      else {flake(93,76,1.34);flake(177,49,.58);shard(151,122,.94)}
      break
    }
    case 'molecule':{
      oval(118,147,80,10,blue,.1)
      for(const [x,y,k,angle] of [[74,90,1,.65],[161,47,.61,-2.17],[176,115,.7,1.6]]){
        at(x,y+drift*4,k,()=>{
          for(const sign of [-1,1]){path('M0 0L'+(sign*36)+' -28','',ink,8);ball(sign*36,-28,14,ice)}
          ball(0,0,23,'#CE704A')
        },angle+drift*.07)
      }break
    }
    case 'glass':{
      oval(120,150,97,8,ink,.11)
      vial(76,144,gold,1.26);vial(160,144,blue,1.26)
      break
    }
    case 'drop':{
      ripples(143)
      at(118,67+4*drift,1,()=>{
        path('M0 -54C-6 -31 -39 0 -34 22C-24 68 43 51 34 13Q30 -3 0 -54',wash(0,-34,55,ice,blue),ink,1.6)
        path('M-12 -7Q-31 21 -15 28','',light,5)
      });oval(170,77,7,9,ice,.84,blue);oval(54,109,6,7,ice,1,blue);break
    }
    case 'ripples':{
      ripples(118)
      at(119,52+5*drift,.72,()=>{
        path('M0 -44C-7 -16 -33 -1 -28 22C-17 53 32 43 28 14Q27 4 0 -44',wash(0,-22,43,ice,blue),ink,2)
        path('M-14 2Q-21 12 -13 22','',light,4)
      })
      oval(122,150,42,2,blue,.16);oval(61,68,4,5,ice,1,blue)
      break
    }
    case 'balance':{
      for(let j=0;j<3;j++)at(119,47+j*34,1,()=>{
        path('M-92 0L-28 -25L92 -6L29 23Z',[ice,blue,ink][j],blue,1.25,.83)
        path('M-92 0L29 23L92 -6L91 3L29 33L-92 9Z',blue,ink,1,.55)
        for(let n=0;n<4+j*2;n++)oval(-45+13*n,-8+2*n,2,1.5,light)
      })
      break
    }
    case 'floe':case 'ice':case 'layers':{
      if(key!=='floe')mountains(true)
      path('M19 97Q48 89 117 96T220 97L195 143L59 151Z',wash(0,88,157,ice,blue),'',1,.83)
      if(key==='floe'){shard(99,80+drift*2,1.48);shard(181,102-drift, .6)}
      if(key==='ice')path('M15 88L217 89L205 106L171 115L106 107L67 116L22 105Z',light,blue)
      for(let j=0;j<3;j++)path('M'+(40+j*6)+' '+(109+j*14)+'q47 -6 81 -1t'+(83-j*8)+' -4','',light,2)
      if(key==='layers'){fish(104,126,.57);bubbles(144,132,4)}
      break
    }
    case 'heat':{
      ripples(142);shard(85,117,1.04);shard(157,128,.66)
      for(let j=0;j<3;j++)at(83+36*j,79-j*6,1,()=>{
        path('M0 0C25 -25 -23 -31 5 -58','',j===1?gold:blue,3,.78)
      },drift*.085)
      break
    }
    case 'wind':case 'eddy':{
      if(key==='wind'){
        path('M23 55H129C183 55 162 -2 130 21Q124 27 126 32M73 74H180C220 74 221 32 188 38Q180 40 180 48','',blue,3)
        path('M33 115Q64 111 96 86Q125 119 159 94Q189 113 222 114Q174 157 75 144Z',wash(0,83,156,ice,blue),ink,1.5)
        path('M56 126Q81 121 93 109M158 113l15 5','',light,3)
      }else{
        for(let j=0;j<2;j++)at(119,89,1,()=>{
          path('M-86 -3C-84 -81 72 -89 60 -10C55 12 11 16 13 -8Q13 -22 32 -16Q21 -12 34 -4C58 1 50 -52 -5 -46Q-63 -41 -86 -3',j?gold:blue,ink,1.1,.84)
        },Math.PI*j+drift*.14)
        bubbles(19,107,4);bubbles(217,109,4)
      }break
    }
    case 'sun':case 'pond':case 'peak':{
      if(key==='sun'){
        oval(120,71,52,52,gold,.14);oval(120,71,38,38,gold,.9)
        path('M51 114L120 65L191 114L145 111L121 102Z',light,'',1,.45)
      }else mountains(false)
      ripples(120);if(key==='pond')reeds(50,137,.45)
      if(key==='sun')for(let j=0;j<4;j++)oval(121+5*Math.sin(j+a),111+10*j,33-j*6,1.8,gold,.76)
      break
    }
    case 'leaf': case 'book': case 'orbit':{
      if(key==='orbit'){oval(119,91,52,52,blue);at(119,91,1,()=>oval(0,0,98,16,'',1,ink,3),-.34);ball(195,37,13,gold)}
      if(key==='leaf')for(let j=0;j<3;j++)at(55+j*60,111+drift*6-j*5,.82,()=>{
        path('M0 36C-63 -10 4 -49 0 -83Q66 -5 0 36',j===1?gold:sage,ink)
        path('M0 45V-53M0 0l17 -22M0 -19l-10 -14','',ink,1.6)
      },(j-1)*.47+drift*.1)
      if(key==='book')for(let j=0;j<2;j++){c.save();c.translate(120,87);c.scale(j?1:-1,1)
        path('M0 -32Q40 -54 95 -36V57Q46 42 0 60Z',ice,ink,2)
        path('M0 -32Q33 -68 85 -50V45Q25 31 0 60Z',light,ink,1.6);c.restore()}
      break
    }
  }
  c.restore()
}
