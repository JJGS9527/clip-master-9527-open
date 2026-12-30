#version 330
uniform vec2 size;
uniform float t;
uniform int mode;
uniform vec2 shift;
uniform vec4 params;
uniform vec3 dye[3];
uniform vec4 cam; // y,z,lookatY, focal
uniform int count;
uniform vec4 poses[3]; // x,ground, radius, lift
uniform vec4 move[3]; // yaw,pitch,roll,squash
uniform vec4 face[3]; // blink, shock, gaze.x, gaze.y
uniform vec4 act[3]; // slide, mouth, ear, twitch
uniform vec2 jitter;
out vec4 fragColor;
const float PI=3.14159265;
float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));q+=dot(q,q.yzx+19.19);return fract((q.x+q.y)*q.z);}
float sat(float a){return clamp(a,0.,1.);}
float sq(float a){return a*a;}
float s(float a,float b,float x){return smoothstep(0.,1.,(x-a)/(b-a));}
float pill(vec2 p,vec2 a,vec2 b){vec2 u=b-a;return length(p-a-u*sat(dot(p-a,u)/dot(u,u)));}
float rbox(vec2 p,vec2 h,float r){vec2 a=abs(p)-h+r;return length(max(a,vec2(0)))+min(max(a.x,a.y),0.)-r;}
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float hitS(vec3 o,vec3 d,float r){
 float a=dot(d,d),b=dot(o,d),c=dot(o,o)-r*r,h=b*b-a*c;
 return h<0.?10000.:(-b-sqrt(h))/a;
}
vec3 environment(vec3 dir){
 float k=s(-.12,.94,dir.y);
 vec3 c=mix(vec3(.015,.024,.036),vec3(.46,.84,.91),k);
 c+=vec3(1.,.96,.84)*s(.95,.996,dot(dir,normalize(vec3(-.5,.68,.55))));
 c+=vec3(.73,.9,1.)*s(.97,.992,dot(dir,normalize(vec3(.84,.3,-.27))));
 return c;
}
vec3 studio(vec2 q){
 vec2 p=q+vec2(0,.09);
 float d=length(p);
 vec3 c=mix(vec3(.018,.31,.43),vec3(.57,1.,.91),s(1.32,.14,d));
 c=mix(c,vec3(.11,.69,.755),.35*s(.03,.88,q.y));
 float theta=atan(p.y,p.x);
 c+=.065*vec3(.56,1.,.97)*s(.4,.9,d)*pow(.5+.5*sin(26.*theta),2.);
 float rad=length(p*vec2(1.,.94));
 c+=vec3(.73,1.,.93)*(.107*s(.05,0.,abs(rad-.61))+.18*s(.016,.0,abs(rad-.69))+.053*s(.062,.0,abs(rad-.79)));
 float h=q.y+.29;
 float bars=pow(.5+.5*cos(83.*p.x),2.);
 c=mix(c,mix(vec3(.007,.111,.202),vec3(.049,.52,.57),.43+.32*bars+.28*s(-.53,-.1,q.y)),s(.17,-.12,h));
 c+=vec3(.8,1.,.87)*.32*s(.021,.0,abs(h-.045-.15*p.x*p.x));
 c+=vec3(.4,.9,1.)*.12*s(.055,.0,abs(h-.041-.15*p.x*p.x));
 c=mix(c,mix(vec3(.033,.42,.48),vec3(.11,.65,.686),s(-.86,-.41,q.y)),s(-.065,-.11,h));
 // defocused grid of stage lights
 for(int i=0;i<16;i++){
  float fi=float(i);
  vec2 a=vec2(hash(vec2(fi,1.4))-.5,hash(vec2(3.9,fi))*1.25-.32);
  a+=.022*vec2(sin(1.9*t+fi),cos(t+fi));
  c+=vec3(.8,1.,.89)*(.04+.12*sq(sin(fi+t)))*s(.03,.016,length(q-a))*s(.21,.36,abs(a.x));
 }
 return c;
}
void base(vec3 o,vec3 d,int i,inout float z,inout vec3 c){
 vec4 b=poses[i]; o-=vec3(mode==3?0.:b.x,b.y,0);
 float R=count==1?1.615:1.075;
 float ground=-.99-b.y;
 if(d.y<0.){
  float k=(ground-o.y)/d.y;
  vec3 p=o+d*k;
  if(length(p.xz)<R*2.7 && k<z){
   float oc=s(R*2.7,R*.82,length((p.xz-vec2(.16,-.04))*vec2(1.,1.02)));
   c*=1.-.13*oc-.52*pow(oc,4.); c*=1.-.78*s(.118,-.02,length(p.xz)-R);
  }
  k=-o.y/d.y;p=o+d*k;
  float r=length(p.xz);
  if(k<z && r<R){
   z=k;
   float height=b.w;
   vec3 col=vec3(.965,.971,.915)*(.88+.125*s(-R,R,-p.x+p.z));
   float outside=s(R-.096,R-.084,r);
   col=mix(col,vec3(1.,.55,.042),outside);
   col+=.55*s(.022,.0,abs(r-R+.057));
   col*=1.-.13*s(.008,.0,abs(r-R+.152));
   float realr=r; if(mode==3){p.x-=b.x;r=length(p.xz);} float soft=length((p.xz-vec2(.21,-.09)*(.8+height))*vec2(.85,1.))/(1.+height*.34);
   col*=1.-.36*exp(-soft*soft*1.63)/(1.+height*1.3);
   col*=1.-.995*exp(-r*r/(.225+height*.53))/(1.+height*6.);
   col+=vec3(.16,.014,.002)*exp(-.95*r*r)/(1.+height*3.); col*=1.-.98*exp(-r*r/.094)/(1.+height*24.);
   c=col;
  }
 }
 float a=dot(d.xz,d.xz),v=dot(o.xz,d.xz),disc=v*v-a*(dot(o.xz,o.xz)-R*R);
 if(disc<=0.)return;
 float k=(-v-sqrt(disc))/a;
 vec3 p=o+k*d;
 if(p.y>0.||p.y<ground||k>z)return;
 z=k;
 vec2 n=p.xz/R;
 float h=-p.y,ang=atan(n.x,n.y);
 float rib=pow(.5+.5*cos(ang*141.),1.6);
 float light=.51+.44*max(0.,dot(n,vec2(-.62,.8)));
 float spec=.7*pow(max(0.,dot(n,vec2(-.66,.7513))),55.)+.57*pow(max(0.,dot(n,vec2(.78,.6258))),37.);
 vec3 blue=vec3(.016,.122,.158)*(.45+.71*rib)*light+vec3(.02,.06,.074)*spec;
 vec3 gold=(vec3(1.,.42,.014)*(.55+.58*light)+vec3(.83,.71,.47)*spec)*(.66+.36*s(.004,.06,h));
 vec3 col=mix(gold,blue,s(.178,.193,h));
 col*=1.-.54*s(.017,.0,abs(h-.168));
 col+=.56*vec3(1.,.86,.35)*s(.022,0.,abs(h-.026));
 col+=.23*vec3(.74,1.,.95)*s(.012,0.,abs(h-.127));
 col+=vec3(.08,.85,.87)*.88*s(.015,0.,abs(h-.232));
 col+=vec3(.21,.86,.76)*s(.018,0.,abs(h+ground+.094))*.75;
 col+=vec3(.022,.22,.22)*s(.066,0.,abs(h+ground+.095));
 col*=.54+.46*s(0.,.085,p.y-ground);
 c=col;
}
vec2 uvBall(vec3 p){return vec2(atan(p.x,p.z),p.y/length(p));}
float frameD(vec2 u,float slide){
 u.x=abs(u.x);
 u.y+=slide;
 vec2 a=u-vec2(.414,.026);
 a.x-=a.y*.12;
 a.y+=.024*a.x;
 float rr=rbox(a,vec2(.34,.239),.141);
 float rim=abs(rr)-.029;
 float nose=pill(u,vec2(0.,.103),vec2(.086,.088))-.031;
 float arm=pill(u,vec2(.756,.126),vec2(1.57,.062))-.033;
 float hinge=rbox(u-vec2(.79,.126),vec2(.07,.05),.022);
 return min(min(rim,nose),min(hinge,arm));
}
float glass3(vec3 p,float slide){
 float r=length(p);
 return length(vec2(max(0.,frameD(uvBall(p),slide)+.023),r-(1.044-.048*s(.85,1.52,abs(uvBall(p).x)))))-.023;
}
vec3 paint(vec3 n,vec3 N,vec3 D,int i,float aa, vec2 pixel){
 vec4 f=face[i],a=act[i];vec2 u=uvBall(n);
 float grain=hash(pixel);
 vec3 l=normalize(vec3(-.61,.94,.64));
 float ndl=sat((dot(N,l)+.41)/1.41);
 float rim=1.-sat(dot(-D,N));
 vec3 c=dye[i]*(.31+.81*ndl);
 c+=min(dye[i]*.2,vec3(.18))*s(-.58,-1.,N.y); c*=1.-.70*s(-.84,-1.,N.y)/(1.+poses[i].w*7.);
 c+=(dye[i]*.16+.012)*pow(rim,3.);
 c+=vec3(.47,.192,.138)*pow(sat(dot(N,normalize(vec3(.71,.49,-.67)))),2.);
 vec3 refl=reflect(D,N);
 float spec=pow(max(dot(N,normalize(l-D)),0.),54.);
 c+=vec3(1.,.825,.77)*spec*(.175+.165*grain);
 c+=vec3(.84,.86,1.)*pow(max(dot(N,normalize(vec3(.87,.46,.31))),0.),42.)*.216;
 c+=vec3(.75,.97,1.)*s(.72,.98,N.y)*.155;
 c+=pow(rim,4.)*environment(refl)*.58;
 c*=.974+.052*grain;
 if(mode!=3){float fd=frameD(u-vec2(.031,-.042),a.x);
 c*=1.-.38*s(.063,-.018,fd);
 c*=1.-.12*s(.13,-.04,frameD(u,a.x));
 }
 vec2 p=vec2(abs(u.x)-.396,u.y-.034);
 float shock=f.y,op=(1.-f.x),open=mix(.13,.20,shock)*op;
 float cy=mix(-.05,.006,shock);
 float browY=mix(.421,.50,shock)+.015*sign(u.x);
 float brow=pill(vec2(p.x,u.y+.78*p.x*p.x),vec2(-.148,browY),vec2(.146,browY+.022*sign(u.x)))-.032;
 vec3 ink=vec3(.004,.0027,.006);
 c=mix(c,ink,s(aa,-aa,brow));
 if(abs(p.x)<.31&&abs(p.y)<.26){
  float w=mix(.248,.194,shock);
  float shape=length(vec2(p.x,p.y*w/.19))-w;
  float top=mix(.045,.205,shock)*op-.035*(1.-op);
  float eye=max(shape, max(p.y-top,cy-open-p.y));
  eye=max(eye, -p.y-.18*op+.03*(1.-op));
  float slit=pill(vec2(p.x,p.y),vec2(-w-.006,top),vec2(w+.006,top))-.014;
  c=mix(c,ink,s(aa,-aa,min(eye-.015,slit)));
  vec2 iris=vec2((u.x-sign(u.x)*.396)-f.z*.16,p.y-f.w*.083);
  float pup=length(iris*vec2(1.,.84))-mix(.095,.067,shock);
  vec3 sclera=vec3(1.,.93,.847)*(.82+.18*s(.005,.066,-eye));
  vec3 inner=mix(sclera,ink,s(aa,-aa,pup));
  inner+=vec3(1.,1.,1.)*.95*s(.023,.013,length(iris-vec2(-.029,.029)));
  c=mix(c,inner,s(aa,-aa,eye)*s(.015,.16,op));
  c=mix(c,ink,s(aa,-aa,slit)*(1.-shock));
 }
 vec2 m=u-vec2(.014,-.356);
 float smile=pill(vec2(m.x,m.y-.83*m.x*m.x-.17*m.x),vec2(-.134,0.),vec2(.157,0.))-.019;
 float talk=a.y,rd=.034+talk*.088;
 float oh=length(m*vec2(1.,.067/rd))-.062-.045*talk;
 float mouth=mix(smile,oh,max(shock,sat(6.*talk)));
 vec3 mc=mix(ink,vec3(.99,.16,.17),s(aa,-aa,length(m+vec2(.017,rd*1.38))-.065)*sat(6.*talk));
 c=mix(c,mc,s(aa,-aa,mouth));
 // lens reflection
 vec2 lens=vec2(abs(u.x)-.414,u.y+a.x-.026);
 float gl=s(.0,-.013,rbox(lens,vec2(.310,.209),.116));
 if(mode!=3)c+=gl*vec3(.67,.85,1.)*(.011+.061*s(.085,.0,abs(lens.x+.52*lens.y+.138))+.05*s(.026,.0,abs(lens.x+.52*lens.y+.24)));
 if(a.z>.25){
  float b=abs(u.x);
  for(int j=-1;j<2;j++){
   float d=float(j);
   float whisker=pill(vec2(b,u.y),vec2(.46,-.343+d*.039),vec2(.796,-.385+d*.083));
   c=mix(c,ink,s(.011+aa,.008-aa,whisker)*s(.25,.8,a.z));
  }
  c=mix(c,vec3(.16,.014,.03),s(.033+aa,.033-aa,length(vec2(u.x*.8,u.y+.253)))*s(.25,.88,a.z));
 }
 return c;
}
float earDist(vec3 p, float side,float ear,float tw,out float pink){
 p.x*=side;
 p.xy-=vec2(.535,.656);
 p.z-=.04;
 p.xy=rot(.32+tw*side)*p.xy;
 p.y+=.65*(1.-ear);
 float y=clamp(p.y,0.,.69);
 float off=length(vec3(p.x,p.y-y,p.z*1.33))-.345+y*.417;
 float yp=clamp(p.y,.135,.565);
 pink=length(vec2(p.x,p.y-yp))-.212+yp*.346;
 return off*.64;
}
void character(vec3 o,vec3 d,int i,inout float z,inout vec3 c,vec2 px){
 vec4 b=poses[i],m=move[i],a=act[i];
 vec3 scale=vec3(inversesqrt(m.w),m.w,inversesqrt(m.w))*b.z;
 o-=vec3(b.x,b.y+b.w+scale.y,0.);
 vec3 O=o/scale,D=d/scale;
 if(hitS(O,D,1.63)>=z)return;
 mat3 M=mat3(1.);
 for(int j=0;j<3;j++){M[j].xy=rot(-m.z)*M[j].xy; M[j].yz=rot(-m.y)*M[j].yz;M[j].xz=rot(m.x)*M[j].xz;}
 O=M*O;D=M*D;
 float k=hitS(O,D,1.);
 float aa=1.0/size.x*cam.y/cam.w/b.z*.69;
 if(k<z){
   vec3 n=normalize(O+k*D);
   vec3 N=normalize(transpose(M)*n/scale);
   c=paint(n,N,d,i,aa,px);
   z=k;
 }
 if(a.z>.01){
  for(int p=0;p<2;p++){
   float side=p==1?1.:-1.;
   float h=hitS(O-vec3(.68*side,.98,.04),D,.655);
   for(int j=0;j<36&&h<z;j++){
    vec3 P=O+h*D;
    float pink,dd=earDist(P,side,a.z,a.w,pink);
    if(dd<.0008){
     vec2 v=vec2(.001,0);float tmp;
     vec3 n=normalize(vec3(earDist(P+v.xyy,side,a.z,a.w,tmp),earDist(P+v.yxy,side,a.z,a.w,tmp),earDist(P+v.yyx,side,a.z,a.w,tmp))-dd);
     vec3 N=normalize(transpose(M)*n/scale);
     c=mix(vec3(.97,.012,.016),vec3(1.,.375,.314),s(.013,-.012,pink)*s(.0,.26,n.z));
     c*=.41+.69*sat(dot(N,normalize(vec3(-.52,1.,.48))));
     c+=.18*pow(1.-sat(dot(N,-d)),2.);
     c*=s(.8,1.19,length(P))*.45+.55;
     z=h;break;
    }
    h+=dd/length(D);
   }
  }
 }
 if(mode==3)return;float g=hitS(O,D,1.069);
 for(int j=0;j<32&&g<z;j++){
  vec3 P=O+g*D;
  float dd=glass3(P,a.x);
  if(dd<.00054){
   vec2 v=vec2(.00036,0);
   vec3 n=normalize(vec3(glass3(P+v.xyy,a.x),glass3(P+v.yxy,a.x),glass3(P+v.yyx,a.x))-dd);
   vec3 N=normalize(transpose(M)*n/scale);
   float fr=1.-sat(dot(N,-d));
   c=vec3(.005,.004,.008)+environment(reflect(d,N))*(.059+.268*pow(fr,4.));
   c+=vec3(.16,.15,.14)*pow(sat(dot(N,normalize(vec3(-.48,.76,.55)-d))),40.);
   z=g;break;
  }
  g+=dd*.82/length(D);
 }
}

vec3 bead(vec2 uv){
 float r=dot(uv,uv);
 vec3 n=vec3(uv,sqrt(max(0.,1.-r)));
 vec3 l=normalize(vec3(-.46,.71,.63)),v=vec3(0,0,1);
 vec3 c=vec3(.074,.301,.79)*(.48+.61*dot(n,l));
 c+=vec3(.15,.54,.6)*pow(sat(-n.y),3.);
 c+=.3*pow(1.-n.z,2.);
 c+=.63*vec3(.86,.98,1.)*pow(sat(dot(n,normalize(v+l))),63.);
 c+=vec3(.16,.32,.56)*pow(sat(dot(n,normalize(vec3(.84,.42,.09)))),7.);
 return c;
}
vec3 stage(vec2 q){
 vec2 p=q*1080.;float r=length(q);
 vec3 c;
 if(mode==4){
  vec2 u=q+vec2(0.,.025);float l=length(u);
  c=mix(vec3(.023,.013,.158),vec3(.136,.445,.97),s(.77,0.,l));
  c+=vec3(.31,.068,.388)*s(.22,-.74,q.y);
  float d=abs(l-.508);
  c+=vec3(.39,.08,.5)*s(.084,.002,d)+vec3(.46,.96,.98)*s(.004,.001,d);
  c+=.24*vec3(.64,1.,1.)*s(.003,.001,abs(l-.532));
  float ang=atan(u.y,u.x);
  c+=vec3(1.,.76,.31)*s(.026,.0,abs(.567-l))*s(.17,1.,cos(ang*42.-t*1.9));
  c+=vec3(.09,.056,.167)*s(.33,.9,l)*s(-.3,.31,cos(ang*32.+t*.76));
  c+=.06*s(.39,.02,abs(u.y))*cos(.013*p.x);
 }else if(mode==5){
  c=mix(vec3(1.,.495,.197),vec3(1.,.927,.691),s(.67,.19,abs(q.x)+.32*abs(q.y)));
  c+=vec3(.09,.112,.048)*s(.27,.54,abs(q.x))*(sin(.023*(p.y+p.x)-t*.73)*.5+.5);
  for(int j=0;j<2;j++){
   float rad=(j==0?params.x:params.y);
   float L=(j==0?params.z:params.w);
   vec2 u=p-vec2(0.,(j==0?1.:-1.)*L);
   if(params.z<0.)u=p-vec2((j==0?1.:-1.)*params.z,params.w);if(rad<.5||abs(length(u)-(rad+136.))>rad+43.)continue;
   float a=atan(u.y,u.x)-.084*t*(j==0?1.:-1.);
   float stepA=6.2831853/(rad<57.?12.:7.);
   float b=floor(a/stepA+.5)*stepA+.084*t*(j==0?1.:-1.);
   vec2 v=u-vec2(cos(b),sin(b))*(rad+136.);
   c*=1.-.217*s(1.23,.78,length(v/rad+vec2(-.05,.125)));
   float x=length(v);
   if(x<rad+1.)c=mix(c,bead(v/rad),s(rad+.64,rad-.64,x));
  }
 }else if(mode==6){
  float l=studio(q).g;
  c=mix(vec3(.006,.017,.112),vec3(.039,.52,.62),s(.02,.749,l));
  c=mix(c,vec3(.46,1.,.86),s(.73,1.43,l));
  vec2 u=q+vec2(0.,.049);
  float a=atan(u.y,u.x);
  float w=abs(length(u)-.424);
  c+=vec3(.689,.971,.44)*(.35*s(.035,.0,w)+.76*s(.006,.002,w));
  float met=abs(length(u)-.501);
  float lgt=cos(78.*a);
  c+=vec3(.6,1.,.58)*s(.1,.41,lgt)*s(.045+.044*params.x*(.6+.39*cos(a*19.-t*32.)),.011,met);
 }else if(mode==7){
  float l=studio(q).g;
  c=mix(vec3(.046,.019,.27),vec3(.76,.207,.523),s(.05,.84,l));
  c=mix(c,vec3(.99,.74,.71),s(.78,1.24,l));
  c+=vec3(.23,.08,.143)*s(.003,.001,abs(fract((q.x+q.y)*7.+t*.194)-.5)*.1);
  c+=vec3(.13,.219,.133)*s(.002,.0,abs(fract((q.x-q.y)*7.-t*.194)-.5)*.1);
 }else{
  c=mix(vec3(.093,.73,.85),vec3(.015,.25,.56),s(.018,.862,r));
  c+=vec3(.5,.42,.24)*s(.56,.069,r);
  c+=.031*s(.43,.48,abs(fract((p.x+p.y)*.007+t*.06)-.5));
  c+=vec3(.109,.098,.013)*s(-.2,.2,cos(atan(q.y,q.x)*24.+t*.42))*s(.18,.435,r);
 }
 for(int j=0;j<20;j++){
  float i=float(j);
  vec2 u=vec2(hash(vec2(i,1.))-.5,mod(hash(vec2(i,2.))*1.91+t*.016,1.91)-.955);
  u.x+=.018*sin(i+t);
  float d=length(q-u);
  c+=vec3(1.,.87,.8)*s(.33,.43,abs(u.x))*(.54*s(.008,.0,d)+.21*s(.026,.012,d))*(.65+.35*cos(t*3.+i));
 }
 return c;
}


void main(){
 vec2 q=(vec2(gl_FragCoord.x,size.y-gl_FragCoord.y)+jitter-.5*size)/size.x;
 vec3 o=vec3(0,cam.x,cam.y); q+=shift;
 vec3 f=normalize(vec3(0,cam.z,0)-o);
 vec3 d=normalize(f*cam.w+vec3(q.x,-f.z*q.y,f.y*q.y));
 vec3 c=stage(q);float z=1000.;
 if(mode==6||mode==7) for(int i=0;i<count;i++)base(o,d,i,z,c);
 for(int i=0;i<count;i++)character(o,d,i,z,c,q*size.x);
 
 c=pow(max(c,0.),vec3(.45455));
 c*=1.-.071*dot(q,q);
 c+=(hash(gl_FragCoord.xy)-.5)*.009;
 fragColor=vec4(c,1.);
}





