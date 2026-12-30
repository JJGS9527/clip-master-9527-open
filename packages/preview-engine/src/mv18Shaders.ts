// All passes use premultiplied alpha. GL framebuffer textures are bottom-up.
export const screenVS = `#version 300 es
out vec2 uv;
void main(){uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(uv*2.-1.,0.,1.);}`
const head = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 frag;
uniform sampler2D img;
uniform vec2 res;
uniform vec3 base, hot, cold;
uniform float t,beat,phase,amount,grain,lens,glow,opacity,density,rot,baseAlpha;
uniform int preset;
float rand(vec2 p){vec3 r=fract(p.xyx*.1031); r+=dot(r,r.yzx+33.33);return fract((r.x+r.y)*r.z);}
float grid(vec2 p){vec2 v=abs(fract(p-.5)-.5)/max(fwidth(p),vec2(.00001));return 1.-smoothstep(.18,1.25,min(v.x,v.y));}
mat2 R(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
`
export const backFS =
  head +
  `
void main(){
 vec2 p=(uv-.5)*res/min(res.x,res.y);float d=length(p);vec3 c=base;
 if(preset==1){
 vec2 j=R(.56)*p*77.; c*=1.-.19*step(length(fract(j)-.5),.24)*smoothstep(.12,.55,d);
 c=mix(c,cold,1.-smoothstep(.30,.305,length(p+vec2(.46,.48))));
 c=mix(c,hot,step(.65,p.y-p.x*.8));
 }else if(preset==2){
 float y=uv.y-.42; c=mix(cold,base,smoothstep(-.06,.67,y));float w=rand(floor(vec2(p.x*16.,y*270.)+vec2(t*2.,0.)));
 float s=length(p-vec2(.12,.175));c+=vec3(1.,.74,.42)*(.45*exp(-s*6.)+.88*(1.-smoothstep(.115,.121,s)));
 if(y<0.){c=mix(base,hot*.32,-y*1.8)+w*.07;c+=vec3(1.,.66,.35)*exp(-abs(p.x-.12+(w-.5)*.31)*17.)*(.41+w*w);}
 }else if(preset==3){
 c+=mix(hot,cold,smoothstep(-.2,.22,p.x))*exp(-abs(p.y+.22)*5.)*.44;
 vec2 q=vec2(p.x-p.y*.13,p.y+t*1.86)*vec2(223.,9.);q.y+=rand(floor(q.xx)); c+=.21*step(.83,rand(floor(q)))*(1.-smoothstep(0.,.22,fract(q.x)))*sin(fract(q.y)*3.14);
 if(uv.y<.21)c+=mix(hot,cold,step(.0,p.x))*rand(floor(vec2(p.x*33.+sin(p.y*444.+t),p.y*102.)))*.55;
 }else if(preset==4){
 vec2 q=p*vec2(5.,13.);q.x+=mod(floor(q.y),2.)*.5;c*=.74+rand(floor(q))*.4+rand(gl_FragCoord.xy)*.1-.45*grid(q);
 }else if(preset==5){
 vec2 q=floor(p*140.)/140.;c=mix(base,cold,.75-.95*q.y);float x=floor((q.x+t*.08)*14.);
 if(q.y<-.24+.27*rand(vec2(x,5.))) c=base*(.68+step(.82,rand(floor(q*55.)))*.5);
 if(q.y<-.29)c=mix(base*.53,cold,grid(q*vec2(19.,32.)+vec2(t*3.,0.))*.45);
 }else if(preset==6){
 float a=atan(p.y-.29,p.x)+t*.4;c+=mix(cold,hot,.5+.5*sin(a*7.))*pow(max(0.,cos(a*17.)),9.)*.16;
 vec2 h=p-vec2(0.,.31);float r=length(h);c+=cold*exp(-7.*r)*.7;
 if(r<.16){vec3 v=normalize(vec3(h,sqrt(.0256-r*r)));vec2 m=vec2(atan(v.x,v.z)+t*.86,asin(v.y))*7.;
 c=mix(hot,cold,rand(floor(m)))*(.45+.67*sin(floor(m.x)*1.2-floor(m.y)*.57))+.9*step(.9,rand(floor(m)));c*=1.-.83*grid(m);}
 if(p.y<-.22){vec2 q=vec2(p.x,1.)/(.05-p.y);c+=mix(hot,cold,.5+.5*sin(q.y))*grid(q*vec2(3.,2.)+vec2(0.,t))*.66;}
 }else if(preset==8){c=mix(base,mix(cold,hot,exp(-d*3.)*.91),phase)+hot*.09*exp(-d*4.);}
 else if(preset==10){vec2 q=R(.62)*p*5.+t*.08;
 vec2 v=abs(fract(q)-.5);c=mix(base,hot,.21+.4*step(.23,max(v.x,v.y)));c=mix(c,cold,.39*step(.36,min(v.x,v.y)));
 c+=.25*grid(q*2.)+.17*grid(q+.13)+.065*sin((q.x+q.y)*163.)+.046*sin(q.x*294.);}
 else if(preset==11){if(phase<.27)c-=grid(p*19.)*.125;else if(phase<.58)c=hot*.88;else c=vec3(.057+.019*sin(p.x*879.));}
 else if(preset==12){vec2 q=R(rot)*p*(1.+.49*d*d)+vec2(.0,t*.02); c-=.32*grid(q*12.);}
 else if(preset==14){c+=hot*(.18+beat*.11)*exp(-length(p*vec2(1.15,1.78))*4.3)+cold*exp(-7.*d)*.34;}
 else if(preset==16||preset==7){c+=hot*.049*exp(-d*4.);}
 else if(preset==19)c=mix(base,cold,smoothstep(.67,.77,phase))*(1.12-d*.54);
 vec4 a=texture(img,vec2(uv.x,1.-uv.y));frag=(a+vec4(c,1.)*((1.-a.a)*baseAlpha))*opacity;
}`
export const textVS = `#version 300 es
layout(location=0) in vec2 pos;
out vec2 uv;
uniform vec2 view,extent;
uniform vec3 center,turns,orbit;
uniform vec4 curve;
uniform float zoom;
mat2 R(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
vec3 turn(vec3 p,vec3 r){p.yz=R(r.x)*p.yz;p.zx=R(r.y)*p.zx;p.xy=R(r.z)*p.xy;return p;}
void main(){
 uv=pos;vec2 v=pos-.5;vec3 q=vec3(v*extent,0.);
 q.x+=q.y*curve.z;
 q.y+=v.x*v.x*curve.y;
 if(abs(curve.x)>.001){float r=extent.x/curve.x;q.x=sin(v.x*curve.x)*r;q.z=(cos(v.x*curve.x)-1.)*r;}
 q.z+=curve.w*(1.-dot(v,v)*2.);
 vec3 p=turn(turn(q,turns)+center,orbit);
 float w=1700.-p.z;
 gl_Position=vec4(p.xy*vec2(1.,-1.)*3400.*zoom/view,w-50.,w);
}`
export const textFS =
  head +
  `
uniform vec3 a,b;
uniform vec4 opts;
void main(){float m=texture(img,uv).a*opts.x*(1.-smoothstep(opts.z-.009,opts.z+.009,uv.x));
 if(m<.006)discard;
 vec3 col=mix(a,b,uv.y);
 if(opts.y>0.) col=mix(col,mix(a,b,fract(uv.y*2.+.13)),opts.y)+pow(max(cos(uv.x*6.+uv.y*2.-opts.w*5.),0.),18.)*.74;
 frag=vec4(col*m,m);}`
export const finishFS =
  head +
  `
void main(){
 vec2 p=uv-.5;vec2 q=.5+p*(1.+lens*dot(p,p));
 vec2 dx=vec2(amount,0.)/res;
 vec4 v=texture(img,q);v.r=texture(img,q+dx).r;v.b=texture(img,q-dx).b;
 if(phase>.001){vec4 sum=vec4(0.);for(int i=-3;i<=3;i++)sum+=texture(img,q+p*.021*phase*float(i));v=sum/7.;}
 if(glow>0.){vec4 b=(textureLod(img,q,3.)*.52+textureLod(img,q,5.)*.48); v.rgb+=glow*max(vec3(0.),b.rgb-.06);v.a=max(v.a,b.a*min(1.,glow));}
 float fleck=rand(gl_FragCoord.xy+floor(t*24.))-.5;
 v.rgb*=1.-density*dot(p,p);v.rgb+=v.a*grain*(fleck+.12*sin(uv.y*res.y*2.8));
 if(preset==8||preset==9||preset==11||preset==15)v.rgb+=v.a*step(.999,rand(vec2(floor(q.x*750.),floor(t*6.))))*.18;
 frag=v;
}`
